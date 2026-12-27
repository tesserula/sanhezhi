// SPDX-License-Identifier: MPL-2.0
/* Shared strategic clock. The Worker settles each dispatch exactly once.
 * A deployed soldier retains the original city's registration. A city
 * changing hands never turns an army already on the road into an enemy. */
function liveArmies(world,links,book,officers,districts,report,factions,battleEngine){
  'use strict';
  const {cities,player,peace,cooldown}=world;
  const army=f=>factions[f].name+'军';
  const own=f=>cities.filter(c=>c.f===f);
  const random=()=>((world.seed=(Math.imul(world.seed,1664525)+1013904223)>>>0)/4294967296);
  const treaty=(f,g)=>f!==g&&(f===player?peace[g]:g===player?peace[f]:0)>world.day;
  function disband(id,n,dead=false){
    const home=districts[id];
    const count=Math.min(home.s.out,n);
    home.s.out-=count;
    if(dead){home.s.pop-=count;home.s.loss+=count}
    home.economy();
  }
  // First deploy local trainees, then posted companies, then the historical
  // garrison. A transferred company is never counted as a new citizen.
  function detach(a,n){
    const d=districts[a.id],local=Math.min(n,d.s.trained),units={};
    if(local){d.s.trained-=local;d.s.out+=local;units[a.id]=local;d.economy()}
    let left=n-local;
    for(const [source,count] of Object.entries(a.posts)){
      if(!left)break;
      const take=Math.min(count,left);
      units[source]=(units[source]||0)+take;left-=take;
      a.posts[source]-=take;if(!a.posts[source])delete a.posts[source];
    }
    a.troops-=n;
    return units;
  }
  function losses(units,count){
    for(const [id,n] of Object.entries(units)){
      if(!count)break;
      const lost=Math.min(count,n);
      disband(id,lost,true);
      count-=lost;units[id]-=lost;
      if(!units[id])delete units[id];
    }
  }
  function arrive(b,n,units){
    b.troops+=n;
    for(const [id,count] of Object.entries(units)){
      const home=districts[id];
      if(+id===b.id){
        home.s.out-=count;home.s.trained+=count;home.economy();
      }else b.posts[id]=(b.posts[id]||0)+count;
    }
  }
  function dispatch(from,to,n,tid=0,f=player,manual=false){
    const a=cities[from],b=cities[to];
    if(!a||!b||a.f!==f||!links[from].includes(to))return '请从己方相邻城池发兵';
    if(!Number.isInteger(tid)||!book.tactics[tid])return '请选择战法';
    if(!Number.isInteger(n)||n<100||n%100||a.troops-n<500)return '出兵以百人为单位，至少留守 500 人';
    if(treaty(f,b.f))return '双方正在停战';
    if(a.f===b.f)tid=0;
    const {days,cost}=book.march(a,b,n,districts[from].stats,tid);
    if(a.stock<cost)return '出发地军粮不足';
    a.stock-=cost;
    const units=detach(a,n);
    world.armies.push({mid:++world.sequence,from,to,f,n,start:world.day,startHour:world.hour,startPhase:world.phase,due:world.day+days,tid,units,hero:a.hero,morale:a.morale,manual:!!manual&&f===player});
    const msg=a.name+'发兵 '+n+'，'+days+' 日后抵达'+b.name;
    report(msg,from,'军');return msg;
  }
  function retreat(m,n){
    const a=cities[m.from];
    const home=a.f===m.f?a:own(m.f).sort((u,v)=>Math.hypot(u.x-a.x,u.y-a.y)-Math.hypot(v.x-a.x,v.y-a.y))[0];
    if(home)arrive(home,n,m.units);
    else for(const [id,count] of Object.entries(m.units))disband(id,count);
  }
  function settle(m,interactive=false){
    const a=cities[m.from],b=cities[m.to],f=m.f;
    if(b.f===f){
      arrive(b,m.n,m.units);
      report(b.name+'收到援军 '+m.n+' 人。',b.id,'军');return;
    }
    if(treaty(f,b.f)){
      retreat(m,m.n);report('停战生效，赴'+b.name+'的部队已撤回。',a.id,'盟');return;
    }
    if(battleEngine&&(m.manual&&f===player||interactive&&b.f===player)){
      battleEngine.begin(m,b);
      report(army(f)+'抵达'+b.name+'郊外，两军进入实时野战。',b.id,'战');
      return;
    }
    const defending=b.f,tid=m.tid;
    const {attack,defense}=book.strength(m,b,m.n,tid,officers,factions);
    const power=attack*(.84+random()*.32),win=power>=defense;
    const lost=Math.max(1,Math.min(m.n-1,Math.round(m.n*Math.min(.82,defense/power*.45)*book.tactics[tid].loss)));
    const guardLoss=win?b.troops:Math.min(b.troops-1,Math.max(1,Math.round(b.troops*(power/defense)*.69)));
    losses(m.units,lost);
    losses(detach(b,guardLoss),guardLoss);
    b.wall=Math.max(12,b.wall-(win?22:12));
    b.morale=Math.max(25,b.morale-10);
    if(win){
      b.f=f;b.hero=-1;b.morale=Math.max(40,m.morale-8);
      arrive(b,m.n-lost,m.units);
      const home=districts[b.id];
      home.s.training=[];home.s.target=0;home.s.advisor=0;home.s.policy=0;home.succession();
      home.economy();
    }else retreat(m,m.n-lost);
    report(army(f)+'自'+a.name+(win?'攻取':'进攻')+b.name+(win?'。':'未克。')+'攻方损失 '+lost+'，守方损失 '+guardLoss+'。',b.id,'战');
    if(win&&!cities.some(c=>c.f===defending)){
      world.loyalty=world.loyalty.map(v=>v===defending?f:v);
      const rest=[];
      for(const other of world.armies){
        if(other.f===defending)retreat(other,other.n);else rest.push(other);
      }
      world.armies=rest;
      report(army(defending)+'覆灭，武将归顺'+army(f)+'。',b.id,'战');
    }
  }
  // Convert the tactical result back into the same registration and garrison
  // ledgers used by strategic auto-resolve. No browser object is trusted here.
  function battleResult(battle,result){
    const m=battle.attacker,b=cities[battle.defender.cityId],f=m.f;
    const attacker=Math.max(0,Math.min(m.n,result.attackerRemaining??m.n));
    const defender=Math.max(0,Math.min(battle.defender.n,result.defenderRemaining??battle.defender.n));
    const lost=Math.max(0,m.n-attacker);
    // A captured field cannot leave a hostile remnant in the new garrison.
    // Defenders who survive a tactical defeat are routed away from the city;
    // the first slice keeps their registration model simple and records the
    // whole defending garrison as the strategic loss on capture.
    const guardLoss=result.winner==='attacker'?battle.defender.n:Math.max(0,battle.defender.n-defender);
    losses(m.units,lost);m.n=attacker;
    const guardUnits=detach(b,result.winner==='attacker'?battle.defender.n:guardLoss);losses(guardUnits,guardLoss);
    b.wall=Math.max(12,b.wall-(result.winner==='attacker'?22:8));
    b.morale=Math.max(25,b.morale-(result.winner==='attacker'?10:3));
    let msg;
    if(result.winner==='attacker'){
      b.f=f;b.hero=-1;b.morale=Math.max(40,m.morale-8);arrive(b,attacker,m.units);
      const home=districts[b.id];home.s.training=[];home.s.target=0;home.s.advisor=0;home.s.policy=0;home.succession();
      home.economy();
      const victory=result.reason==='retreat'?army(battle.defender.f)+'野战撤退，'+army(f)+'接管'+b.name:army(f)+'在'+b.name+'野战取胜';
      msg=victory+'，攻方损失 '+lost+'，守方损失 '+guardLoss+'。';
    }else{
      retreat(m,attacker);
      msg=army(f)+'在'+b.name+'野战撤退，攻方损失 '+lost+'，守方损失 '+guardLoss+'。';
    }
    report(msg,b.id,'战');
    if(result.winner==='attacker'&&!cities.some(c=>c.f===battle.defender.f)){
      world.loyalty=world.loyalty.map(v=>v===battle.defender.f?f:v);
      const rest=[];
      for(const other of world.armies){
        if(other.f===battle.defender.f)retreat(other,other.n);else rest.push(other);
      }
      world.armies=rest;
      report(army(battle.defender.f)+'覆灭，武将归顺'+army(f)+'。',b.id,'战');
    }
    return msg;
  }
  function governor(id,hero){
    const city=cities[id];
    if(!city||city.f!==player||!Number.isInteger(hero)||world.loyalty[hero]!==player||!officers[hero])return '此人不可任命';
    const previous=cities.find(c=>c.hero===hero);
    if(previous===city)return '此人已在任';
    if(city.appointed>world.day||previous?.appointed>world.day)return '太守到任未满一旬';
    if(previous){previous.hero=city.hero;previous.appointed=world.day+10}
    city.hero=hero;city.appointed=world.day+10;
    const msg=officers[hero].name+'出任'+city.name+'太守。';
    report(msg,id,'令');return msg;
  }
  function truce(id,f){
    if(!Number.isInteger(f)||f===player||!own(f).length||cities[id]?.f!==player)return '请选择其他势力';
    if(cooldown[f]>world.day)return '尚不能再次议和';
    const local=districts[id].s;
    if(local.gold<2200)return '本城府库不足 2,200 金';
    local.gold-=2200;peace[f]=world.day+90;cooldown[f]=world.day+210;
    const msg='与'+army(f)+'议和，停战九十日。';report(msg,id,'盟');return msg;
  }
  // Each AI considers border roads at a monthly council. It pays the same
  // food, travel time and minimum garrison as the player.
  function council(f){
    const land=own(f);
    if(!land.length)return;
    const level=world.difficulty;
    let best=null;
    for(const a of land){
      const n=Math.floor((a.troops-500)*.83/100)*100;
      if(n<1300)continue;
      for(const to of links[a.id]){
        const b=cities[to];
        if(b.f===f||treaty(f,b.f)||world.armies.some(m=>m.f===f&&m.to===to))continue;
        const tid=level===2?1:0;
        const {cost}=book.march(a,b,n,districts[a.id].stats,tid);
        if(a.stock<cost)continue;
        const strength=book.strength(a,b,n,tid,officers,factions);
        const score=strength.attack/strength.defense+random()*.17;
        if(score>[1.24,1.04,.91][level]&&(!best||best.score<score))best={from:a.id,to,n,score,tid};
      }
    }
    if(best&&random()<[.46,.74,.95][level])dispatch(best.from,best.to,best.n,best.tid,f);
  }
  function arrivals(interactive=false){
    let resolved=false;
    while(true){
      const due=world.armies.findIndex(m=>m.due<world.day||m.due===world.day&&(m.startHour||0)<=world.hour);
      if(due<0)break;
      settle(world.armies.splice(due,1)[0],interactive);resolved=true;
      // A player battle owns the clock from the instant the marching army
      // reaches the field. Do not resolve another arrival in the same hour.
      if(world.battle)break;
    }
    if(!resolved)return;
    if(!cities.some(c=>c.f===player))world.status='lost';
    else if(cities.every(c=>c.f===player))world.status='won';
    return world.battle?'battle':true;
  }
  function advance(interactive=false){
    for(const c of cities){
      const diff=Math.floor(c.farm*(factions[c.f].grain?2.25:1.8)-c.troops*.012);
      c.stock=Math.min(150000,Math.max(0,c.stock+diff));
      c.tax+=c.trade;
      if(world.day%10===0){
        c.morale=c.stock?Math.min(100,c.morale+1):Math.max(20,c.morale-5);
        if(c.stock&&c.wall<100)c.wall=Math.min(100,c.wall+(officers[c.hero]?.gov>=90?2:1));
      }
    }
    arrivals(interactive);
    if(world.status!=='playing')return;
    for(const [f,day] of peace.entries())if(day===world.day)report('与'+army(f)+'的停战期已满。',world.cityId,'盟');
    if(world.day%30===0)for(let i=1;i<factions.length;i++)council((player+i)%factions.length);
  }
  return {advance,arrivals,dispatch,governor,truce,battleResult};
}
if(typeof module!=='undefined')module.exports={liveArmies};
