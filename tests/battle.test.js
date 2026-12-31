// SPDX-License-Identifier: MPL-2.0
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const G=require('../src/game.js');
const {liveBattle,battleRanks}=require('../src/battle/simulation.js');
const {chengduSimulation}=require('../src/campaign/simulation.js');

const cities=G.create().cities.map((c,i)=>({...c,x:G.atlas.places[i].x,y:G.atlas.places[i].z}));

function campaign(save,player=0){
  let last,state;
  const worker=chengduSimulation(data=>{
    last=data;
    state=data.day===undefined?({...state,...data}):data;
  });
  const send=(type,params={})=>{worker.receive({type,...params});return last};
  const init=send('init',{cities,links:G.neighbors,save,player,seed:372});
  return {worker,init,send,state:()=>state,save:()=>JSON.parse(send('save').manual)};
}

test('实时战场支持部署、暂停、阵型指令和自动结算',()=>{
  const world={seed:17,sequence:0,player:0,battle:null};
  let result;
  const engine=liveBattle(world,[{id:0,name:'主将'},{id:1,name:'守将'}],[],(battle,outcome)=>{result={battle,outcome}});
  engine.begin({mid:1,from:0,to:1,f:0,n:1000,units:{0:1000},hero:0,morale:80},
    {id:1,name:'关城',f:1,troops:500,hero:1,morale:70,wall:50,kind:'plain'});
  engine.command({command:'move',ids:['a0'],x:31,y:33,heading:0.2,width:11});
  assert.equal(engine.current.phase,'deployment');
  assert.deepEqual([engine.current.groups[0].x,engine.current.groups[0].y],[31,33]);
  assert.equal(engine.current.groups[0].heading,0.2);
  assert.equal(engine.current.groups[0].width,11);
  engine.command({command:'move',ids:['a0'],x:70,y:33});
  assert.ok(engine.current.groups[0].x<=44);
  engine.command({command:'formation',ids:['a0'],value:'column'});
  assert.equal(engine.current.groups[0].formation,'column');
  engine.command({command:'start'});
  assert.equal(engine.current.phase,'battle');assert.equal(engine.current.speed,1);
  engine.command({command:'speed',value:0});
  const frozen=engine.current.elapsed;engine.tick(10);assert.equal(engine.current.elapsed,frozen);
  engine.command({command:'speed',value:2});engine.command({command:'auto'});
  assert.equal(engine.current,null);assert.equal(world.battle,null);
  assert.ok(['attacker','defender'].includes(result.outcome.winner));
  assert.ok(result.outcome.attackerRemaining>=0&&result.outcome.defenderRemaining>=0);
});

test('玩家敌对出征创建可存档战场，撤退后回写军籍并返回战略层',()=>{
  const game=campaign();
  const order=game.send('march',{from:7,to:0,n:10000,tid:0,manual:true});
  assert.equal(order.armies[0].manual,true);
  const arrived=game.send('step',{hours:order.armies[0].due*24});
  assert.equal(arrived.battle.phase,'deployment');
  assert.equal(arrived.battle.playerSide,'a');
  assert.equal(arrived.speed,0);
  const saved=JSON.parse(arrived.save);
  assert.equal(saved.battle.phase,'deployment');assert.equal(saved.battle.groups.length,8);
  const restored=campaign(JSON.stringify(saved));
  assert.equal(restored.init.battle.phase,'deployment');
  assert.equal(restored.send('battle',{command:'start'}).battle.phase,'battle');
  const paused=restored.send('battle',{command:'speed',value:0});
  assert.equal(paused.battle.speed,0);assert.equal(paused.speed,0);
  const ended=restored.send('battle',{command:'retreat'});
  assert.equal(ended.battle,undefined);
  assert.match(ended.msg,/野战撤退/);
  assert.equal(ended.armies.length,0);
  assert.ok(ended.cities[7][0]>0);
});

test('实时推进到玩家城池时进入守城战，AI 日结算仍保持自动路径',()=>{
  const game=campaign();
  const base=game.save();
  const due=base.day+1;
  base.armies=[{mid:99,from:1,to:8,f:1,n:4000,start:base.day,startHour:8,startPhase:0,due,tid:0,
    units:{1:4000},hero:base.cities[1].hero,morale:70,manual:false}];
  base.sequence=99;
  const restored=campaign(JSON.stringify(base));
  restored.send('speed',{value:1});
  const clock=performance.now();
  for(let i=1;i<=30&&!restored.state().battle;i++)restored.worker.tick(clock+i*2000);
  const battle=restored.state();
  assert.equal(battle.battle.phase,'deployment');
  assert.equal(battle.battle.playerSide,'d');
  assert.equal(battle.armies.length,0);
  const after=restored.send('battle',{command:'retreat'});
  assert.match(after.msg,/野战撤退/);assert.equal(after.battle,undefined);
  assert.equal(after.cities[8][2],1);assert.equal(after.cities[8][0],4000);
});

test('部署时双方相对列阵并面向敌军',()=>{
  const world={seed:9,sequence:0,player:0,battle:null};
  const engine=liveBattle(world,[{id:0,name:'主将'},{id:1,name:'守将'}],[],()=>{});
  engine.begin({mid:1,from:0,to:1,f:0,n:1600,units:{0:1600},hero:0,morale:80},
    {id:1,name:'关城',f:1,troops:1200,hero:1,morale:70,wall:50,kind:'plain'});
  const ally=engine.current.groups.filter(u=>u.side==='a');
  const foe=engine.current.groups.filter(u=>u.side==='d');
  assert.equal(ally.length,4);assert.equal(foe.length,4);
  assert.ok(ally.every(u=>u.x>=8&&u.x<=44&&Math.abs(u.heading)<1e-6));
  assert.ok(foe.every(u=>u.x>=56&&u.x<=92&&Math.abs(u.heading-Math.PI)<1e-6));
  assert.ok(ally.find(u=>u.type==='archer').x<ally.find(u=>u.type==='spear').x);
  assert.ok(ally.every(u=>u.width>=4.4));
});

test('开战後弓兵可在接敌前射击，部队保持朝向与阵宽',()=>{
  const world={seed:21,sequence:0,player:0,battle:null};
  const engine=liveBattle(world,[{id:0,name:'主将',war:90},{id:1,name:'守将',war:70}],[],()=>{});
  engine.begin({mid:1,from:0,to:1,f:0,n:1200,units:{0:1200},hero:0,morale:82},
    {id:1,name:'关城',f:1,troops:900,hero:1,morale:74,wall:50,kind:'plain'});
  const archer=engine.current.groups.find(u=>u.id==='a2');
  const foe=engine.current.groups.find(u=>u.id==='d2');
  archer.x=40;archer.y=50;foe.x=58;foe.y=50;
  engine.command({command:'start'});
  engine.command({command:'attack',ids:['a2'],target:'d2'});
  const before=foe.count,ammo=archer.ammo;
  engine.tick(3);
  assert.ok(engine.current.groups.find(u=>u.id==='d2').count<before);
  assert.ok(engine.current.groups.find(u=>u.id==='a2').ammo<ammo);
  assert.ok(Number.isFinite(engine.current.groups[0].heading));
  assert.ok(engine.current.groups[0].width>=2.6);
});

function field(n=2400){
  const world={seed:21,sequence:0,player:0,battle:null};
  const engine=liveBattle(world,[{id:0,name:'主将',war:90},{id:1,name:'守将',war:70}],[],()=>{});
  engine.begin({mid:1,from:0,to:1,f:0,n,units:{0:n},hero:0,morale:80},
    {id:1,name:'关城',f:1,troops:n,hero:1,morale:70,wall:50,kind:'plain'});
  return engine;
}

test('锋矢阵从单人前锋逐排展开，窄阵和残部均不重叠',()=>{
  for(const n of [1,4,13,36,600]){
    const f=battleRanks({count:n,max:n,type:'cavalry',formation:'wedge',width:2.6});
    const slots=Array.from({length:f.n},(_,i)=>f.spot(i));
    assert.deepEqual(slots[0],[0,(1-f.rows)*f.pitch/2,0]);
    assert.equal(new Set(slots.map(v=>v.join('/'))).size,f.n);
    for(let row=0;row<f.rows;row++){
      const rank=slots.filter(v=>v[2]===row);
      assert.ok(rank.length>0&&rank.length<=Math.min(2*row+1,f.cols));
      assert.ok(Math.abs(rank.reduce((sum,v)=>sum+v[0],0))<1e-7);
      assert.ok(rank.every(([x,z])=>Math.abs(x)<=f.span/2&&Math.abs(z)<=f.depth/2));
    }
  }
});

test('多选移动保留相对位置，到达指定位置后恢复拖出的朝向',()=>{
  const engine=field(),[a,b]=engine.current.groups;
  const spacing=b.y-a.y;
  engine.command({command:'start'});
  engine.command({command:'move',ids:[a.id,b.id],x:28,y:51,heading:.7});
  for(let i=0;i<4;i++)engine.tick(1);
  assert.deepEqual([a.x,b.x,(a.y+b.y)/2,b.y-a.y],[28,28,51,spacing]);
  assert.ok([a,b].every(u=>u.order==='hold'&&u.heading===.7));
});

test('正面交战以可见前排接触为准，隔空不造成近战伤害',()=>{
  const engine=field();
  engine.current.groups=engine.current.groups.filter(u=>u.type==='sword');
  const [a,d]=engine.current.groups;
  a.x=42;d.x=58;a.y=d.y=50;
  const n=a.count+d.count;
  engine.command({command:'start'});
  engine.command({command:'attack',ids:[a.id],target:d.id});
  for(let i=0;i<160&&n===a.count+d.count;i++)engine.tick(.08);
  assert.ok(n>a.count+d.count);
  const ra=battleRanks(a),rd=battleRanks(d);
  const separation=(d.x-a.x)*6.2-((ra.rows-1)*ra.pitch+(rd.rows-1)*rd.pitch)/2;
  assert.ok(separation>=1&&separation<2);
  assert.equal(a.opponent,d.id);assert.equal(d.opponent,a.id);
});

test('守军接到侧翼攻击时即使无主动攻击指令也会还击',()=>{
  const engine=field();
  engine.current.groups=engine.current.groups.filter(u=>u.type==='sword');
  const [a,d]=engine.current.groups;
  a.x=45;a.y=d.y=50;a.heading=Math.PI/2;
  const ra=battleRanks(a),rd=battleRanks(d);
  d.x=a.x+(ra.span/2+(rd.rows-1)*rd.pitch/2+1)/6.2;
  engine.command({command:'start'});
  engine.tick(.01);
  assert.equal(a.order,'hold');
  assert.ok(a.count<a.max&&d.count<d.max);
});

test('少量骑兵绕侧后能离开迂回点并接敌',()=>{
  const engine=field(120);
  engine.current.groups=engine.current.groups.filter(u=>u.id==='a1'||u.id==='d3');
  const [a,d]=engine.current.groups;
  a.x=42;d.x=58;a.y=d.y=50;
  engine.command({command:'start'});
  for(let i=0;i<150&&a.count===a.max;i++)engine.tick(.08);
  assert.equal(d.order,'charge');
  assert.ok(a.count<a.max);
});

test('阵前单挑走战役指令、自动存档和读档流程，武将胜负写入城邑纪事一次',()=>{
  const game=campaign();
  const order=game.send('march',{from:7,to:0,n:4000,tid:0,manual:true});
  const opening=game.send('step',{hours:order.armies[0].due*24});
  game.send('battle',{command:'duel'});game.send('battle',{command:'duelAccept'});
  game.send('battle',{command:'duelMove',value:1,round:1});
  const now=performance.now();
  game.worker.tick(now+3000);
  const step=game.state();
  assert.equal(step.battleOnly,true);
  assert.equal(step.day,opening.day);
  assert.equal(step.battle.elapsed,0);
  assert.equal(step.battle.duel.time,.15);
  const restored=campaign(step.save);
  assert.deepEqual(restored.init.battle.duel,step.battle.duel);
  const start=performance.now();
  for(let i=1;i<=32;i++)restored.worker.tick(start+i*100);
  assert.equal(restored.state().battle.duel.round,2);
  const verdict=restored.send('battle',{command:'duelYield',round:2});
  const outcome=campaign(verdict.save);
  outcome.send('battle',{command:'duelLeave'});
  const done=outcome.send('battle',{command:'auto'});
  assert.ok(!done.battle);
  const entries=done.log.filter(m=>m.msg.includes('阵前单挑'));
  assert.equal(entries.length,1);
  assert.equal(entries[0].type,'战');assert.equal(entries[0].id,0);
  assert.match(entries[0].msg,/张飞拨马退阵，张郃胜出/);
  assert.equal(done.log.filter(m=>m.msg.includes('攻方损失')).length,1);
});

test('战场推进的自动存档保留战斗进度，战略时钟冻结，结算后恢复完整快照',()=>{
  const game=campaign();
  const order=game.send('march',{from:7,to:0,n:4000,tid:0,manual:true});
  const opening=game.send('step',{hours:order.armies[0].due*24});
  game.send('battle',{command:'start'});
  game.worker.tick(performance.now()+200);
  const step=game.state();
  assert.equal(step.battleOnly,true);
  assert.equal(step.epoch,opening.epoch);
  assert.equal(step.day,opening.day);
  assert.ok(step.battle.elapsed>0);
  const restored=campaign(step.save);
  assert.equal(restored.init.battle.elapsed,step.battle.elapsed);
  assert.equal(restored.init.hour,opening.hour);
  const result=restored.send('battle',{command:'auto'});
  assert.equal(result.battle,undefined);
  assert.ok(result.cities.length>0);
});

test('读档等待战场首帧，旧战场的完成通知无效，恢复时保留原倍速',()=>{
  const game=campaign();
  const order=game.send('march',{from:7,to:0,n:4000,tid:0,manual:true});
  game.send('step',{hours:order.armies[0].due*24});
  game.send('battle',{command:'start'});
  game.send('battle',{command:'speed',value:2});
  game.worker.tick(performance.now()+200);
  const {save}=game.state();
  let state;
  const worker=chengduSimulation(data=>state=data);
  worker.receive({type:'init',cities,links:G.neighbors,save,player:0,seed:372,waitForField:true});
  const {id,elapsed}=state.battle,{epoch}=state;
  const ready={type:'battleReady',epoch,id};
  worker.tick(performance.now()+2000);
  worker.receive({...ready,id:'other'});
  worker.tick(performance.now()+4000);
  worker.receive({...ready,epoch:epoch-1});
  worker.tick(performance.now()+6000);
  assert.equal(state.battle.elapsed,elapsed);
  assert.equal(state.battle.speed,2);
  worker.receive(ready);
  worker.tick(performance.now()+100);
  assert.ok(state.battle.elapsed>elapsed&&state.battle.elapsed<elapsed+.4);
  assert.equal(state.battle.speed,2);
});

function duel(id=5,player=0,defender=9){
  const world={seed:372,sequence:0,player,battle:null};
  const engine=liveBattle(world,G.officers,G.factions,()=>{});
  const battle=engine.begin({mid:7,from:7,to:0,f:0,n:10000,hero:id,morale:80,units:{}},
    {id:0,name:'天水',f:1,troops:10000,hero:defender,morale:80,wall:65,kind:'plain'});
  const unit=id=>battle.groups.find(u=>u.id===id);
  return {world,engine,battle,unit};
}

test('亲骑承载双方主将，调阵更新号令，空任地有校尉且不会增加兵额',()=>{
  const {engine,battle,unit}=duel(5,0,-1),{a,d}=battle.commanders;
  assert.equal(a.name,'张飞');assert.equal(d.name,'守城校尉');
  assert.equal(a.title,'破阵');assert.equal(d.title,'整军');
  assert.equal(a.unit,'a3');assert.equal(unit(a.unit).type,'cavalry');
  assert.equal(engine.total('a'),10000);assert.equal(engine.total('d'),10000);
  assert.equal(a.covered,3);assert.equal(unit('a0').led,false);
  assert.equal(engine.command({command:'tactic'}),false);
  engine.command({command:'move',ids:['a3'],x:31,y:50});
  assert.equal(a.covered,4);assert.equal(unit('a0').led,true);
  engine.command({command:'move',ids:['a3'],x:8,y:12});
  assert.equal(a.covered,1);
});

test('守将和出征将只可各自号令己方，整军受距离和溃退限制',()=>{
  const {engine,battle,unit}=duel(5,1,18);
  const c=battle.commanders.d;
  assert.equal(c.title,'整军');
  for(const u of battle.groups){u.morale=40;u.fatigue=25;u.state='shaken'}
  unit('d2').state='rout';unit('d2').order='rout';
  engine.command({command:'start'});
  engine.tick(.01);
  assert.equal(engine.command({command:'tactic',side:'a',ids:['a3']}),true);
  assert.equal(battle.commanders.a.castAt,null);
  assert.equal(c.covered,2);
  assert.ok(unit('d3').morale>=52&&unit('d3').fatigue<=7);
  assert.equal(unit('d3').state,'steady');
  assert.ok(unit('d1').morale<41);assert.ok(unit('d2').morale<41);
  assert.ok(unit('a3').morale<41);
  assert.equal(engine.command({command:'tactic'}),false);
  assert.match(battle.log[0],/孙韶发动「整军」/);
});

test('相同接战条件下破阵提高近战伤亡，铁壁降低战损，离圈无增益',()=>{
  function loss(player,cast,away=false){
    const {engine,battle,unit}=duel(5,player,9);
    const a=unit('a1'),d=unit('d1');
    a.x=49;d.x=51;a.y=d.y=50;
    const f=battleRanks(a);d.x=a.x+((f.rows-1)*f.pitch+1.52)/6.2;
    unit('a3').x=away?9:40;unit('d3').x=away?91:60;
    unit('a3').y=unit('d3').y=51;
    engine.command({command:'start'});
    engine.tick(.01);
    assert.equal(a.opponent,d.id);
    if(cast)assert.equal(engine.command({command:'tactic'}),true);
    const before=d.count;
    engine.tick(.96);
    assert.equal(d.hitFrom,'a1');assert.equal(d.hitAt,a.swingAt);
    assert.ok(battle.elapsed>0);
    return before-d.count;
  }
  for(const player of [0,1]){
    const normal=loss(player,false),skill=loss(player,true);
    assert.ok(normal>0);
    assert.ok(Math.abs(skill-normal*(player===0?1.25:.75))<=1);
    assert.equal(loss(player,true,true),loss(player,false,true));
  }
});

test('战法冷却与持续时间跟随战场时钟，可读旧档，亲骑败退时中断',()=>{
  const {world,engine,battle,unit}=duel();
  engine.command({command:'start'});engine.command({command:'tactic'});
  const {a}=battle.commanders;
  assert.ok(a.active);assert.equal(a.castAt,0);assert.ok(a.readyAt>8);
  engine.command({command:'speed',value:0});engine.tick(1);
  assert.equal(battle.elapsed,0);
  const reload=()=>{
    const restored=liveBattle(JSON.parse(JSON.stringify(world)),G.officers,G.factions,()=>{});
    restored.restore();return restored;
  };
  const copy=reload();
  assert.deepEqual(copy.current.commanders,battle.commanders);
  assert.equal(copy.command({command:'tactic'}),false);
  copy.command({command:'speed',value:4});copy.tick(1);copy.tick(1);copy.tick(.1);
  assert.equal(copy.current.commanders.a.active,false);
  assert.equal(copy.command({command:'tactic'}),false);
  engine.command({command:'speed',value:1});
  unit('a3').state='rout';unit('a3').order='rout';unit('a3').morale=10;engine.tick(.05);
  assert.equal(a.present,false);assert.equal(a.active,false);assert.equal(a.covered,0);
  assert.ok(!battle.groups.some(u=>u.side==='a'&&u.led));
  delete battle.commanders;
  const old=reload().current;
  assert.equal(old.commanders.a.name,'张飞');assert.equal(old.commanders.a.castAt,null);
  assert.equal(old.commanders.d.name,'司马懿');
});

test('战场胜负与伤亡数回写城池，攻下城池后驻扎幸存兵力',()=>{
  const game=campaign();
  const order=game.send('march',{from:7,to:0,n:10000,tid:0,manual:true});
  const arrival=game.send('step',{hours:order.armies[0].due*24});
  const saved=JSON.parse(arrival.save);
  for(const u of saved.battle.groups)if(u.side==='d')u.count=0;
  saved.battle.groups[0].count-=146;
  const restored=campaign(JSON.stringify(saved));
  restored.send('battle',{command:'start'});restored.worker.tick(performance.now()+200);
  const end=restored.state();
  assert.equal(end.battle,undefined);assert.equal(end.cities[0][2],0);
  assert.equal(end.cities[0][0],9854);assert.match(end.msg,/野战取胜.*146/);
});


test('敌将接战后自主发令，冷却期间不会重复发动',()=>{
  const {engine,battle,unit}=duel(5,0,160);
  const a=unit('a1'),d=unit('d1'),c=battle.commanders.d;
  a.x=48;a.y=d.y=50;
  const f=battleRanks(a);
  d.x=a.x+((f.rows-1)*f.pitch+1.52)/6.2;
  unit('d3').x=60;unit('d3').y=51;
  engine.command({command:'start'});
  assert.equal(c.castAt,null);
  engine.tick(.05);
  assert.equal(c.active,true);assert.equal(d.led,true);
  assert.match(battle.log[0],/敌军张郃发动「破阵」/);
  const next=c.readyAt;engine.tick(1);
  assert.equal(c.readyAt,next);assert.equal(battle.commanders.a.castAt,null);
});
