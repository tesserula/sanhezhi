// SPDX-License-Identifier: MPL-2.0
/* Shared strategic clock. The Worker settles each dispatch exactly once.
 * A deployed soldier retains the original city's registration. A city
 * changing hands never turns an army already on the road into an enemy. */
function liveArmies(world,links,book,officers,districts,report,factions,battleEngine){
  'use strict';
  const {cities,player,peace,cooldown}=world;
  const army=f=>factions[f].name+'军';
  const own=f=>cities.filter(c=>c.f===f);
  const staff=(typeof module==='undefined'?campaignOfficers:require('./officers.js').campaignOfficers)(world,officers,factions,report);
  const supporting=m=>m.purpose==='aid'||m.purpose==='rally'||m.purpose==='rescue'||m.purpose==='guard';
  const {combat}=book;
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
  function dispatch(from,to,n,tid=0,f=player,manual=false,purpose,hero,targetFaction){
    const a=cities[from],b=cities[to];
    if(!a||!b||a.f!==f||!links[from].includes(to))return '请从己方相邻城池发兵';
    if(targetFaction!==undefined&&targetFaction!==b.f)return '目的地已易手，请重新下令';
    if(!Number.isInteger(tid)||!book.tactics[tid])return '请选择战法';
    if(!Number.isInteger(n)||n<100||n%100||a.troops-n<500)return '出兵以百人为单位，至少留守 500 人';
    if(treaty(f,b.f))return '双方正在停战';
    const friendly=a.f===b.f;
    if(friendly){tid=0;purpose??='aid'}
    if(hero===undefined)hero=friendly?-1:combat.leader(a);
    if(!staff.present(a,hero))return '主将不在出发城，无法领兵';
    const {days,cost}=book.march(a,b,n,districts[from].stats,tid);
    if(a.stock<cost)return '出发地军粮不足';
    a.stock-=cost;
    const units=detach(a,n);
    const m={mid:++world.sequence,from,to,f,n,start:world.day,startHour:world.hour,startPhase:world.phase,
      due:world.day+days,tid,units,hero,morale:a.morale,manual:!friendly&&!!manual&&f===player};
    if(purpose)m.purpose=purpose;
    if(!friendly)m.forecast={guards:b.troops,chance:book.strength(m,b,n,tid,officers,factions).chance};
    staff.depart(a,m);
    world.armies.push(m);
    const action=friendly?'增援':book.tactics[tid].name;
    const msg=army(f)+staff.name(hero)+'自'+a.name+'发兵 '+n+'，'+days+' 日后'+action+b.name;
    if(purpose!=='rally'&&purpose!=='guard')report(msg,from,'军');
    return msg;
  }
  function refuge(f,origin){
    const distance=c=>Math.hypot(c.x-origin.x,c.y-origin.y);
    return own(f).filter(c=>c!==origin).sort((a,b)=>distance(a)-distance(b)||a.id-b.id)[0];
  }
  function retreat(m,n){
    const a=cities[m.from];
    const home=a.f===m.f?a:refuge(m.f,a);
    if(home){arrive(home,n,m.units);staff.arrive(home,m,true)}
    else for(const [id,count] of Object.entries(m.units))disband(id,count);
    return home;
  }
  function settle(m,interactive=false){
    const a=cities[m.from],b=cities[m.to],f=m.f;
    if(b.f===f){
      arrive(b,m.n,m.units);staff.arrive(b,m);
      const post=m.hero>=0?'，'+staff.name(m.hero)+'随军驻守':'';
      if(m.purpose!=='rally'&&m.purpose!=='guard')report(b.name+'收到援军 '+m.n+' 人'+post+'。',b.id,'军');
      return;
    }
    if(supporting(m)){
      // A support order is not permission to assault a newly hostile town.
      retreat(m,m.n);report(b.name+'已易手，'+army(f)+'援兵撤回。',b.id,'军');return;
    }
    if(treaty(f,b.f)){
      retreat(m,m.n);report('停战生效，赴'+b.name+'的部队已撤回。',a.id,'盟');return;
    }
    if(battleEngine&&(m.manual&&f===player||interactive&&b.f===player)){
      battleEngine.begin(m,b);
      report(army(f)+'抵达'+b.name+'郊外，两军进入实时野战。',b.id,'战');
      return;
    }
    const stats=book.strength(m,b,m.n,m.tid,officers,factions);
    const result=combat.resolve(stats,combat.draw(world),m.n,b.troops);
    battleResult({attacker:m,defender:{cityId:b.id,f:b.f,n:b.troops,hero:combat.leader(b)}},result);
  }
  // One ledger handles unobserved campaigns, automatic resolution and
  // manually commanded battles. Only actual casualties reduce population.
  function battleResult(battle,result){
    const m=battle.attacker,d=battle.defender,b=cities[d.cityId],f=m.f;
    const attacker=Math.max(0,Math.min(m.n,result.attackerRemaining??m.n));
    const defender=Math.max(0,Math.min(d.n,result.defenderRemaining??d.n));
    const lost=m.n-attacker,guardLoss=d.n-defender,won=result.winner==='attacker';
    const retreating=result.reason==='retreat';
    losses(m.units,lost);
    const guardUnits=detach(b,won?d.n:guardLoss);
    losses(guardUnits,guardLoss);
    if(won){
      for(const [id,count] of Object.entries(guardUnits))disband(id,count);
    }
    // A force that leaves during deployment never touched the walls.
    if(!retreating||lost||guardLoss){
      b.wall=Math.max(0,b.wall-(won?22:8));
      b.morale=Math.max(25,b.morale-(won?10:3));
    }
    let outcome,post='';
    if(won){
      const fallback=refuge(d.f,b);
      staff.evacuate(b,fallback);
      b.f=f;b.taken=world.day;b.morale=Math.max(40,m.morale-8);
      arrive(b,attacker,m.units);staff.arrive(b,m);
      const home=districts[b.id];
      home.s.training=[];home.s.target=0;home.s.advisor=0;home.s.policy=0;home.succession();
      home.economy();
      outcome=retreating?army(d.f)+'野战撤退，'+army(f)+'接管'+b.name:army(f)+'在'+b.name+'野战取胜';
      if(m.hero>=0)post+='，'+staff.name(m.hero)+'驻守'+b.name;
      if(d.hero>=0&&fallback)post+='，'+staff.name(d.hero)+'退往'+fallback.name;
    }else{
      const home=retreat(m,attacker);
      outcome=army(f)+'在'+b.name+(retreating?'野战撤退':'进攻未克');
      if(m.hero>=0&&home)post+='，'+staff.name(m.hero)+'退回'+home.name;
    }
    const tactic=book.tactics[m.tid]?.name||'稳进';
    const mode=result.chance!=null?(result.reason==='stale'?'久战转自动，':'')+'攻方自动胜算 '+result.chance+'%':
      retreating?'撤退':'临阵指挥';
    const routed=won&&defender?'，守军遣散 '+defender:'';
    const msg=outcome+'（'+tactic+' · '+mode+'），攻方损失 '+lost+'，守方损失 '+guardLoss+routed+post+'。';
    if(battle.duel?.report)report(b.name+'阵前单挑，'+battle.duel.report,b.id,'战');
    report(msg,b.id,'战');
    if(won&&!cities.some(c=>c.f===d.f)){
      const rest=[];
      for(const other of world.armies){
        if(other.f===d.f)retreat(other,other.n);else rest.push(other);
      }
      world.armies=rest;
      staff.surrender(d.f,b);
      report(army(d.f)+'覆灭，武将归顺'+army(f)+'。',b.id,'战');
    }
    return msg;
  }
  function truce(id,f){
    if(!Number.isInteger(f)||f===player||!own(f).length||cities[id]?.f!==player)return '请选择其他势力';
    if(cooldown[f]>world.day)return '尚不能再次议和';
    const local=districts[id].s;
    if(local.gold<2200)return '本城府库不足 2,200 金';
    local.gold-=2200;peace[f]=world.day+90;cooldown[f]=world.day+210;
    const msg='与'+army(f)+'议和，停战九十日。';report(msg,id,'盟');return msg;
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
  function provision(){
    for(const c of cities){
      const diff=Math.floor(c.farm*(factions[c.f].grain?2.25:1.8)-c.troops*.012);
      c.stock=Math.min(150000,Math.max(0,c.stock+diff));
      c.tax+=c.trade;
      if(world.day%10===0){
        c.morale=c.stock?Math.min(100,c.morale+1):Math.max(20,c.morale-5);
        if(c.stock&&c.wall<100)c.wall=Math.min(100,c.wall+(officers[c.hero]?.gov>=90?2:1));
      }
    }
    for(const [f,day] of peace.entries())if(day===world.day)report('与'+army(f)+'的停战期已满。',world.cityId,'盟');
  }
  return {provision,arrivals,dispatch,governor:staff.governor,truce,treaty,supporting,battleResult};
}
if(typeof module!=='undefined')module.exports={liveArmies};
