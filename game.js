/* 山河志 · 三国 — deterministic, self-contained campaign rules. */
(function (root) {
  'use strict';
  const factions = [
    {name:'蜀', lord:'刘备', color:'#227664', home:8, trait:'仁德', perk:'每次征兵多得 600 人', desc:'据有西川与荆州西部，沿江出兵，亦可北取关中。'},
    {name:'魏', lord:'曹操', color:'#365e99', home:4, trait:'屯田', perk:'每月粮收增加 25%', desc:'据有中原、河北与河西，南下可直指荆扬。'},
    {name:'吴', lord:'孙权', color:'#ae4034', home:12, trait:'江东', perk:'守城战力提升 12%', desc:'凭长江天险，西争荆州，北上可夺淮南。'}
  ];
  // Name, original faction, command, civil affairs, strategy.
  const officers = [
    ['刘备',0,89,84,83],['曹操',1,97,95,94],['孙权',2,85,91,89],['诸葛亮',0,92,98,100],
    ['关羽',0,97,63,79],['张飞',0,94,35,53],['赵云',0,96,71,80],['马超',0,95,44,65],
    ['夏侯惇',1,91,70,65],['司马懿',1,96,93,98],['张辽',1,95,65,81],['荀彧',1,66,99,96],
    ['徐晃',1,89,54,75],['夏侯渊',1,90,61,68],['甘宁',2,93,42,76],['陆逊',2,96,87,97],
    ['吕蒙',2,92,74,90],['张昭',2,56,97,87],['孙韶',2,84,62,71],['鲁肃',2,81,92,93]
  ].map(([name,f,war,gov,wit],id)=>({name,f,war,gov,wit,id}));
  // Scenario statistics are keyed by the historical seat. Geography and
  // regional names always come from the projected gazetteer.
  const preset={
    天水:[7100,45,41,55,63],长安:[12000,66,75,80,76],洛阳:[10600,72,88,81,70],
    邺城:[9100,77,61,57,65],许昌:[16800,78,82,78,87],下邳:[8100,56,58,54,62],
    襄阳:[9700,65,72,67,74],汉中:[13200,61,48,71,82],成都:[18600,82,76,85,88],
    永安:[9200,55,52,63,75],江陵:[12600,69,73,64,80],合肥:[11400,57,59,66,80],
    建业:[16300,74,83,78,84],柴桑:[10800,63,63,70,75],长沙:[7600,66,51,55,72],
    会稽:[8000,71,71,52,60]
  };
  const commanders={
    天水:13,长安:9,洛阳:11,邺城:12,许昌:1,襄阳:10,汉中:5,成都:0,永安:6,江陵:4,
    合肥:8,建业:2,柴桑:15,长沙:14,会稽:17,葭萌:7,阴平:3,京口:18,吴郡:16,夏口:19
  };
  const atlas=typeof module!=='undefined'?require('./data/gazetteer.js'):root.HanRecords;
  const roads=atlas.roads;
  const places=atlas.places.map((k,i)=>{
    const gov=commanders[k.name]??-1;
    const rand=seed=>Math.floor((Math.sin((i+37)*seed)*317.31%1+1)%1*16);
    const pass=['pass','gorge','frontier'].includes(k.kind);
    const stats=preset[k.name]??[(14+12*k.rank+rand(149))*100,23+k.rank*10+rand(19),18+k.rank*10+rand(32),23+k.rank*9+(pass?10:0)+rand(7),52+k.rank*5+rand(5)];
    return [k.name,k.region,k.x*100/atlas.width,k.z*100/atlas.height,gov,...stats,k.f];
  });
  const neighbors=places.map((_,i)=>roads.filter(r=>r.includes(i)).map(([a,b])=>i===a?b:a));
  const orders={
    farm:{name:'开垦',g:450,r:0,field:'farm',label:'农业'},
    trade:{name:'通商',g:500,r:0,field:'trade',label:'商业'},
    recruit:{name:'征兵',g:850,r:1400,field:'troops',label:'驻军'},
    drill:{name:'训练',g:200,r:650,field:'morale',label:'士气'},
    repair:{name:'筑城',g:550,r:0,field:'wall',label:'城防'}
  };
  const tactics = [
    {name:'稳进',food:.24,bonus:1,loss:.86,desc:'步步为营，减少战损'},
    {name:'强攻',food:.38,bonus:1.19,loss:1.17,desc:'战力提高 19%，伤亡较多'},
    {name:'奇袭',food:.30,bonus:1,loss:.97,desc:'双方智略差距决定战力'}
  ];
  const seasons=['春','夏','秋','冬'];
  const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
  const round=n=>Math.round(n/100)*100;
  const cities=(s,f=s.player)=>s.cities.filter(c=>c.f===f);
  const factionName=f=>factions[f].name+'军';
  const sum=(list,key)=>list.reduce((acc,c)=>acc+c[key],0);
  const general=c=>officers[c.hero]||{name:'守将',id:-1,war:65,gov:60,wit:60};
  const apMax=s=>Math.min(10,3+Math.max(0,Math.floor((cities(s).length-startCount[s.player]+8)/14)));
  const startCount=factions.map((_,f)=>atlas.places.filter(p=>p.f===f).length);
  const turnDate=s=>({year:215+Math.floor((s.turn+2)/12),month:(s.turn+2)%12+1,season:seasons[Math.floor((s.turn%12)/3)]});
  function random(s){
    s.seed=(Math.imul(s.seed,1664525)+1013904223)>>>0;
    return s.seed/4294967296;
  }
  function log(s,msg,type='令'){
    const {year,month}=turnDate(s);
    s.log.unshift({msg,type,date:year+'年'+month+'月'});
    s.log.length=Math.min(100,s.log.length);
  }
  function create(player=0,seed=Date.now(),difficulty=1){
    const s={v:3,player,seed:seed>>>0,difficulty,turn:0,ap:3,status:'playing',log:[],selected:factions[player].home,
      nations:factions.map((_,i)=>({gold:6800,rice:28400,peace:0,cooldown:0,heroes:officers.filter(o=>o.f===i).map(o=>o.id)})),
      cities:places.map(([name,region,x,y,hero,troops,farm,trade,wall,morale],id)=>({id,name,region,x,y,hero,f:places[id][10],troops,farm,trade,wall,morale}))};
    log(s,'占领全部 '+places.length+' 城，完成一统大业。','诏');
    log(s,['汉中可出兵天水，成都可向雒城调兵。','天水与汉中隔山相望，合肥南望巢湖。','守住长江渡口，北出居巢可进合肥。'][player],'策');
    return s;
  }
  function income(s,f=s.player){
    const land=cities(s,f),army=sum(land,'troops');
    const gold=land.length?Math.round(sum(land,'trade')*.55+380):0;
    const gross=Math.round(sum(land,'farm')*6.6*(f===1?1.25:1)*(turnDate(s).season==='秋'?1.4:1));
    const upkeep=Math.ceil(army*.04);
    return {army,gold,gross,upkeep,rice:gross-upkeep};
  }
  function effect(c,key){
    const hero=general(c);
    const values={farm:7+Math.floor(hero.gov/12),trade:7+Math.floor(hero.gov/12),repair:12+Math.floor(hero.gov/10),recruit:2000+round(hero.war*10)+(c.f===0?600:0),drill:9+Math.floor(hero.war/12)};
    const o=orders[key],cap=key==='recruit'?60000:100;
    return Math.min(values[key],cap-c[o.field]);
  }
  function check(s,c,g=0,r=0){
    if(s.status!=='playing') return '本局已经结束';
    if(!c||c.f!==s.player)return '请先选择己方城池';
    if(s.ap<=0)return '本月政令已用尽，请结束本月';
    const n=s.nations[s.player];
    if(n.gold<g)return '金钱不足';
    if(n.rice<r)return '粮草不足';
    return '';
  }
  function orderError(s,c,key){
    const o=orders[key];
    return !o?'未知指令':check(s,c,o.g,o.r)||(effect(c,key)<=0?o.label+'已达上限':'');
  }
  function develop(s,id,key){
    const c=s.cities[id],err=orderError(s,c,key);
    if(err)return {err};
    const o=orders[key],n=s.nations[c.f],gain=effect(c,key);
    n.gold-=o.g;n.rice-=o.r;s.ap--;c[o.field]+=gain;
    const msg=c.name+o.name+'，'+o.label+'提升 '+gain.toLocaleString('en-US')+(key==='recruit'?' 人。':'。');
    log(s,msg);
    return {msg,gain};
  }
  function appoint(s,id,hero){
    const c=s.cities[id],err=check(s,c);
    if(err)return {err};
    if(!s.nations[s.player].heroes.includes(hero)||hero===c.hero)return {err:'不能任命此人'};
    const from=s.cities.find(city=>city.hero===hero);
    if(from)from.hero=c.hero;
    c.hero=hero;s.ap--;
    const msg='任命'+officers[hero].name+'为'+c.name+'太守。';
    log(s,msg);return {msg};
  }
  const peace=(s,a,b)=>a===s.player?s.nations[b].peace:b===s.player?s.nations[a].peace:0;
  function estimate(s,a,b,troops,tid=0){
    const tactic=tactics[tid],atk=general(a),def=general(b);
    const factor=tid===2?clamp(1.06+(atk.wit-def.wit)*.009,.74,1.4):tactic.bonus;
    const attack=troops*(.54+atk.war*.004+a.morale*.0026)*factor;
    const defense=b.troops*(.51+def.war*.003+b.morale*.002+b.wall*.0028)*(b.f===2?1.12:1);
    const cost=Math.ceil(troops*(a.f===b.f?.08:tactic.food));
    const chance=clamp(Math.round((1.16-defense/Math.max(attack,1))/.32*100),0,100);
    return {attack,defense,cost,chance,factor};
  }
  function moveError(s,a,b,count,tid=0){
    if(!a||!b||!neighbors[a.id].includes(b.id))return '两城之间没有直达道路';
    if(!Number.isInteger(tid)||!tactics[tid])return '请选用有效战法';
    if(!Number.isInteger(count)||count<1000||count%100||a.troops-count<1000)return '出兵与留守均须至少 1,000 人';
    if(a.f===b.f&&b.troops+count>60000)return '目标驻军上限为 60,000 人';
    if(peace(s,a.f,b.f)>0)return '双方尚在停战期';
    return check(s,a,0,estimate(s,a,b,count,tid).cost);
  }
  function station(s,f){
    const owned=cities(s,f);
    const pool=s.nations[f].heroes.filter(id=>!owned.some(c=>c.hero===id)).sort((a,b)=>officers[b].war-officers[a].war);
    for(const c of owned)if(c.hero===-1&&pool.length)c.hero=pool.shift();
  }
  function adjudicate(s){
    const owned=cities(s);
    if(!owned.length)s.status='lost';
    else if(owned.length===s.cities.length)s.status='won';
    else if(s.cities[s.selected]?.f!==s.player)s.selected=owned[0].id;
  }
  function battle(s,a,b,count,tid){
    const att=a.f,def=b.f,t=tactics[tid],e=estimate(s,a,b,count,tid);
    const power=e.attack*(.84+random(s)*.32),win=power>=e.defense;
    const before=b.troops,guard=general(b).name,commander=general(a).name;
    const atkLoss=clamp(round(count*Math.min(.82,e.defense/power*.45)*t.loss),100,count-500);
    const defLoss=win?before:Math.min(before-500,Math.max(100,round(before*(power/e.defense)*.69)));
    a.troops-=count;a.morale=Math.max(35,a.morale-6);
    b.wall=Math.max(12,b.wall-(win?22:12));
    b.morale=Math.max(35,b.morale-10);
    let fallen=false;
    if(win){
      b.f=att;b.troops=count-atkLoss;b.hero=-1;b.morale=Math.max(52,a.morale-8);
      if(!cities(s,def).length){
        fallen=true;
        s.nations[att].heroes.push(...s.nations[def].heroes);
        s.nations[def].heroes=[];
        s.nations[att].gold+=1500;
        log(s,factionName(def)+'覆灭，所属武将归顺'+factionName(att)+'。','报');
      }
      station(s,def);station(s,att);
    }else{
      a.troops+=count-atkLoss;b.troops-=defLoss;
    }
    const msg=factionName(att)+'自'+a.name+(win?'攻取':'进攻')+b.name+(win?'，折损 '+atkLoss+' 人。':'未克，双方损兵 '+atkLoss+' / '+defLoss+'。');
    log(s,msg,'战');adjudicate(s);
    return {win,msg,att,def,count,before,atkLoss,defLoss,guard,commander,fallen,from:a.id,to:b.id,tid};
  }
  function move(s,from,to,count,tid=0){
    const a=s.cities[from],b=s.cities[to],err=moveError(s,a,b,count,tid);
    if(err)return {err};
    s.ap--;s.nations[a.f].rice-=estimate(s,a,b,count,tid).cost;
    if(a.f!==b.f){
      const report=battle(s,a,b,count,tid);
      s.selected=report.win?to:from;return report;
    }
    b.morale=Math.round((b.morale*b.troops+a.morale*count)/(b.troops+count));
    a.troops-=count;b.troops+=count;s.selected=to;
    const msg=a.name+'调 '+count.toLocaleString('en-US')+' 人增援'+b.name+'。';
    log(s,msg);return {msg};
  }
  function truce(s,f){
    const n=s.nations[f],err=check(s,cities(s)[0],2200);
    if(err)return {err};
    if(!n||n.cooldown||f===s.player||!cities(s,f).length)return {err:'目前无法缔结停战'};
    n.peace=3;n.cooldown=7;s.ap--;s.nations[s.player].gold-=2200;
    const msg='与'+factionName(f)+'议和，停战三个月。';log(s,msg,'盟');return {msg};
  }
  function ai(s,f){
    const land=cities(s,f),n=s.nations[f],d=s.difficulty;
    if(!land.length)return;
    const fronts=land.filter(c=>neighbors[c.id].some(i=>s.cities[i].f!==f));
    const sorted=fronts.slice().sort((a,b)=>a.troops-b.troops);
    if(sorted.length&&n.gold>=850&&n.rice>=1400){
      const c=sorted[Math.floor(random(s)*Math.min(12,sorted.length))];
      c.troops=Math.min(60000,c.troops+([1200,1900,2700][d]));
      n.gold-=850;n.rice-=1400;
    }
    const candidates=[];
    for(const a of fronts){
      const count=round((a.troops-1000)*.84);
      if(count<3000)continue;
      for(const id of neighbors[a.id]){
        const b=s.cities[id];
        if(b.f===f||peace(s,f,b.f))continue;
        const e=estimate(s,a,b,count,0);
        if(n.rice<e.cost)continue;
        const score=e.attack/e.defense+(random(s)*.14);
        if(score>[1.21,1.04,.91][d])candidates.push({a,b,count,score,cost:e.cost});
      }
    }
    if(candidates.length&&random(s)<[.36,.59,.84][d]){
      const best=candidates.sort((a,b)=>b.score-a.score)[0];
      n.rice-=best.cost;return battle(s,best.a,best.b,best.count,0);
    }
    const rear=land.find(c=>!fronts.includes(c)&&c.troops>7500&&neighbors[c.id].some(i=>fronts.includes(s.cities[i])));
    if(rear){
      const dst=neighbors[rear.id].map(i=>s.cities[i]).filter(c=>fronts.includes(c)).sort((a,b)=>a.troops-b.troops)[0];
      const count=Math.min(1800,60000-dst.troops);rear.troops-=count;dst.troops+=count;
    }
  }
  function next(s){
    if(s.status!=='playing')return {err:'战局已定'};
    const reports=[],news=[],inc=income(s);
    for(const [f,n] of s.nations.entries()){
      const rev=income(s,f);n.gold+=rev.gold;n.rice+=rev.rice;
      const short=n.rice<0;
      for(const c of cities(s,f)){
        c.morale=clamp(c.morale+(short?-12:2),20,100);
        if(short)c.troops=Math.max(500,c.troops-round(c.troops*.08));
      }
      if(short&&f===s.player)news.push('军粮耗尽，各城兵力损失约 8%，士气下降。');
      n.rice=Math.max(0,n.rice);
    }
    for(let j=1;j<=2&&s.status==='playing';j++){
      const report=ai(s,(s.player+j)%3);if(report)reports.push(report);
    }
    s.turn++;
    for(const [f,n] of s.nations.entries()){
      if(n.peace&&!--n.peace)news.push('与'+factionName(f)+'的停战约定到期。');
      if(n.cooldown)n.cooldown--;
    }
    if(s.turn%3===0&&s.status==='playing'){
      const n=s.nations[s.player],land=cities(s),chosen=land[Math.floor(random(s)*land.length)];
      const season=turnDate(s).season;
      if(season==='春'){n.rice+=3500;news.push('春耕有成，粮草增加 3,500。');}
      if(season==='夏'){n.gold+=1200;news.push('商旅云集，金钱增加 1,200。');}
      if(season==='秋')news.push('秋收时节，接下来三个月粮收提高 40%。');
      if(season==='冬'){chosen.wall=Math.min(100,chosen.wall+15);news.push('冬月修缮，'+chosen.name+'城防提升至 '+chosen.wall+'。');}
    }
    s.ap=apMax(s);
    if(!reports.length&&!news.length)log(s,'边境安定，诸军休整，士气恢复。','报');
    for(const msg of news)log(s,msg,'报');
    return {inc,reports,news};
  }
  function validate(s){
    try{
      const whole=x=>Number.isSafeInteger(x)&&x>=0;
      if(s.v!==3||!factions[s.player]||!whole(s.player)||!whole(s.turn)||!whole(s.seed)||!whole(s.difficulty)||s.difficulty>2||!whole(s.ap)||s.ap>10||!['playing','won','lost'].includes(s.status)||s.cities.length!==places.length||!s.cities[s.selected]||s.nations.length!==3||!Array.isArray(s.log))return false;
      const heroes=s.nations.flatMap(n=>n.heroes);
      if(heroes.length!==officers.length||new Set(heroes).size!==officers.length||heroes.some(h=>!whole(h)||!officers[h]))return false;
      const deployed=s.cities.map(c=>c.hero).filter(id=>id!==-1);
      return new Set(deployed).size===deployed.length&&s.nations.every(n=>[n.gold,n.rice,n.cooldown,n.peace].every(whole))&&s.cities.every((c,i)=>c.id===i&&c.name===places[i][0]&&c.region===places[i][1]&&c.x===places[i][2]&&c.y===places[i][3]&&whole(c.f)&&factions[c.f]&&(c.hero===-1||s.nations[c.f].heroes.includes(c.hero))&&whole(c.troops)&&c.troops>=500&&c.troops<=60000&&[c.farm,c.trade,c.wall,c.morale].every(v=>whole(v)&&v<=100));
    }catch{return false;}
  }
  const api={atlas,startCount,factions,officers,roads,neighbors,orders,tactics,cities,general,apMax,turnDate,create,income,effect,check,orderError,develop,appoint,peace,estimate,moveError,move,truce,next,validate};
  if(typeof module!=='undefined')module.exports=api;
  root.Han=api;
})(globalThis);
