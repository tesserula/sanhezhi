// SPDX-License-Identifier: MPL-2.0
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const G=require('../src/game.js');
const {chengduSimulation}=require('../src/campaign/simulation.js');
const {liveBattle}=require('../src/battle/simulation.js');
const {chengduCatalog}=require('../src/city/catalog.js');
const book=chengduCatalog();
const cities=G.create().cities.map((c,i)=>({...c,x:G.atlas.places[i].x,y:G.atlas.places[i].z}));
const id=name=>cities.find(c=>c.name===name).id;
const han=id('汉中'),tian=id('天水'),mei=id('郿县'),fei=cities[han].hero;
function campaign(save){
  let last;
  const sim=chengduSimulation(v=>last=v);
  const send=(type,args={})=>{last=null;sim.receive({type,...args});return last};
  const init=send('init',{cities,links:G.neighbors,scenarioId:219,player:0,seed:219,save});
  send('focus',{value:false});
  const read=()=>JSON.parse(send('save').manual);
  const march=(n=8000,options={})=>send('march',{from:han,to:tian,n,manual:true,tid:0,...options});
  const step=days=>send('step',{days});
  const order=command=>send('battle',{command});
  const tick=now=>{last=null;sim.tick(now);return last};
  return {send,step,read,init,march,order,tick};
}
function unique(w){
  const seen=new Set();
  function visit(f,g){
    if(g===-1)return;
    assert.equal(w.loyalty[g],f);
    assert.ok(!seen.has(g),G.officers[g].name+' 同时出现在两地');
    seen.add(g);
  }
  for(const c of w.cities){
    visit(c.f,c.hero);
    for(const g of c.stationed)visit(c.f,g);
  }
  for(const m of w.armies)visit(m.f,m.hero);
  if(w.battle){
    visit(w.battle.attacker.f,w.battle.attacker.hero);
    const d=w.battle.defender;
    assert.equal(d.hero,book.combat.leader(w.cities[d.cityId]));
  }
  const living=new Set(w.cities.map(c=>c.f));
  for(const [i,f] of w.loyalty.entries())if(living.has(f))assert.ok(seen.has(i),G.officers[i].name+' 去向不明');
}

test('分兵不能复制张飞，拒绝在途调任及异地领兵，拒绝的军令不动兵粮',()=>{
  const g=campaign();
  const first=g.march();
  assert.equal(first.armies[0].hero,fei);
  assert.equal(first.cities[han][6],-1);
  const before=g.read();
  assert.match(g.send('governor',{hero:fei}).msg,/领兵|行军|在途/);
  for(const hero of [fei,0,cities[tian].hero,9999,null]){
    assert.match(g.march(4000,{to:mei,hero}).msg,/领兵|主将/);
    assert.deepEqual(g.read(),before);
  }
  const second=g.march(4000,{to:mei});
  assert.deepEqual(second.armies.map(m=>m.hero),[fei,-1]);
  const restored=campaign(second.save);
  assert.equal(restored.init.save,second.save);
  const field=restored.step(second.armies[1].due);
  assert.equal(field.battle.commanders.a.name,'随军校尉');
  unique(restored.read());
  restored.order('retreat');
  assert.equal(restored.step(5).battle.commanders.a.name,'张飞');
  unique(restored.read());
});

test('校尉领兵可保留太守，本城待命武将可带援军入驻，落地才能任官',()=>{
  const g=campaign();
  const m=g.march(2000,{hero:-1});
  assert.equal(m.armies[0].hero,-1);
  assert.equal(m.cities[han][6],fei);
  const home=g.read().cities[8],hero=home.stationed[0],to=129;
  const aid=g.march(1200,{from:8,to,hero});
  assert.equal(aid.armies[1].hero,hero);
  assert.equal(aid.cities[8][6],home.hero);
  assert.ok(!g.read().cities[8].stationed.includes(hero));
  const dest=g.step(aid.armies[1].due);
  assert.ok(JSON.parse(dest.save).cities[to].stationed.includes(hero));
  g.send('switch',{id:to});
  assert.equal(g.send('governor',{hero}).cities[to][6],hero);
  unique(g.read());
});

test('张飞北上时汉中遇袭，由统率最高的本地驻将或校尉接防，存读后仍由同一人指挥',()=>{
  const g=campaign();
  g.march(8000);
  for(const reserve of [false,true]){
    const w=g.read();
    const town=w.cities[han],src=w.cities[tian];
    if(reserve)town.stationed=w.cities[8].stationed.splice(0,3).reverse();
    const guard=reserve?town.stationed.reduce((a,b)=>G.officers[a].war>=G.officers[b].war?a:b):-1;
    w.armies.push({from:tian,to:han,f:src.f,hero:src.hero,n:4000,units:{},mid:++w.sequence,
      start:0,startHour:8,due:1,morale:src.morale,tid:1});
    src.troops-=4000;src.hero=-1;
    const game=campaign(JSON.stringify(w));
    game.send('speed',{value:1});
    const now=performance.now();
    let field;
    for(let i=1;i<=25&&!field?.battle;i++)field=game.tick(now+i*2000);
    assert.equal(field.battle.playerSide,'d');
    assert.equal(field.battle.commanders.d.hero,guard);
    assert.equal(field.armies[0].hero,fei);
    unique(game.read());
    const loaded=campaign(field.save);
    assert.equal(loaded.init.battle.commanders.d.hero,guard);
    unique(loaded.read());
    loaded.order('auto');
    const quick=campaign(JSON.stringify(w));quick.step(1);
    assert.deepEqual(loaded.read().cities,quick.read().cities);
    unique(loaded.read());
  }
});

test('旧档同名武将优先留在战场，其次按出发先后接管行军，读档幂等',()=>{
  const g=campaign();g.march();
  const before=g.read();
  for(const c of before.cities)delete c.stationed;
  before.cities[han].hero=fei;
  before.armies.unshift({...before.armies[0],mid:2,start:1,to:mei,due:18,n:1000});
  before.sequence=2;before.cities[han].troops-=1000;
  const loaded=campaign(JSON.stringify(before));
  assert.deepEqual(loaded.init.armies.map(m=>[m.mid,m.hero,m.n]),[[2,-1,1000],[1,fei,8000]]);
  unique(loaded.read());
  const field=JSON.parse(loaded.step(13).save);
  assert.equal(field.battle.attacker.hero,fei);
  field.armies[0].hero=field.cities[han].hero=fei;
  const reloaded=campaign(JSON.stringify(field));
  assert.equal(reloaded.init.battle.attacker.hero,fei);
  assert.equal(reloaded.init.armies[0].hero,-1);
  unique(reloaded.read());
  assert.equal(campaign(reloaded.init.save).init.save,reloaded.init.save);
});

test('撤军前未交锋不损城防与士气，太守归位。城破后随军驻守，败将有归处',()=>{
  for(const [n,cmd] of [[100,'retreat'],[12000,'auto']]){
    const g=campaign();
    const m=g.march(n,{tid:n===100?0:1});
    const field=g.step(m.armies[0].due);
    const v=campaign(field.save);
    if(cmd==='auto')v.order('start');
    const end=v.order(cmd),w=v.read();
    if(cmd==='retreat'){
      assert.deepEqual(end.cities[tian],field.cities[tian]);
      assert.equal(w.cities[han].hero,fei);
    }else{
      assert.equal(w.cities[tian].f,0);
      assert.ok(w.cities[tian].stationed.includes(fei));
      assert.ok(w.cities.some(c=>c.f===1&&c.stationed.includes(cities[tian].hero)));
    }
    unique(w);
  }
});

test('相同出兵与抵达条件下，直接结算和入场自动结算完全一致，奇袭零胜算不能获胜',()=>{
  // The 8,000-man column prompts a relief force. The smaller raid does not.
  for(const [n,tid,cost,departure,guards,arrival,winner] of [
    [6000,2, 9900,  0,7100, 0,1],
    [8000,0,12000,100,9000,28,1],
    [8000,1,16200,100,9000,82,0],
    [8000,2,13200, 18,9000, 0,1]
  ]){
    const g=campaign();
    const stock=g.init.cities[han][1],st=g.march(n,{tid}),due=st.armies[0].due;
    assert.equal(stock-st.cities[han][1],cost);
    assert.deepEqual(st.armies[0].forecast,{guards:7100,chance:departure});
    const base=JSON.parse(st.save);base.armies[0].manual=false;
    const quick=campaign(JSON.stringify(base));quick.step(due);
    const field=g.step(due);
    const {attacker:a,defender:d}=field.battle;
    assert.equal(d.n,guards);
    const stats=book.strength(a,d,a.n,tid,G.officers,G.factions);
    assert.equal(stats.chance,arrival);
    g.order('start');g.order('auto');
    const w=g.read(),v=quick.read();
    assert.equal(w.cities[tian].f,winner);
    // Only the field's additional deployment message may differ.
    assert.deepEqual(w.log[0],v.log[0]);
    assert.deepEqual({...w,log:[]},{...v,log:[]});
    unique(w);unique(v);
  }
});

test('以百分比计粮，强攻、奇袭的整数费用不会因浮点尾数再加一份',()=>{
  assert.equal(book.march(cities[han],cities[tian],10000,null,1).cost,20250);
  assert.equal(book.march(cities[han],cities[tian],10000,null,2).cost,16500);
});

test('相同实时接战中，三种出征策略与城防均改变伤亡',()=>{
  function clash(tid,wall){
    const world={player:0,seed:219,sequence:0};
    const engine=liveBattle(world,G.officers,G.factions,()=>{});
    const b=engine.begin({f:0,n:8000,hero:fei,morale:82,tid,units:{}},{...cities[tian],wall});
    const a=b.groups[1],d=b.groups[5];a.x=49;d.x=51;a.y=d.y=50;
    engine.command({command:'start'});engine.tick(1.99);
    return [a.max-a.count,d.max-d.count];
  }
  const steady=clash(0,60),rush=clash(1,60),ambush=clash(2,60);
  assert.ok(steady[0]>0&&steady[1]>0);
  assert.ok(rush[0]>steady[0]&&rush[1]>steady[1]);
  assert.ok(ambush[1]<steady[1]);
  assert.ok(clash(0,100)[0]>clash(0,0)[0]);
});

test('部署即结算与战略结果逐人一致，极小守军、无骑兵与极端掷值也遵守胜算',()=>{
  const {strength,field,resolve}=book.combat;
  const army={f:0,n:8000,hero:fei,morale:82,units:{}};
  for(const guards of [0,1,2,3,7100,9000,30000])for(const tid of [0,1,2]){
    const city={...cities[tian],troops:guards};
    const world={player:0,seed:219,sequence:0};
    let result;
    const engine=liveBattle(world,G.officers,G.factions,(_,r)=>result=r);
    const b=engine.begin({...army,tid},city);
    const initial=strength(army,city,army.n,tid,G.officers,G.factions);
    const actual=field(b,G.officers,G.factions);
    assert.deepEqual(actual,{...initial,ac:army.n,dc:guards});
    const seed=world.seed;
    engine.command({command:'auto'});
    assert.deepEqual(result,resolve(initial,seed,army.n,guards));
    assert.equal(world.seed,seed);
    if(!initial.chance)assert.equal(resolve(initial,0xffffffff,army.n,guards).winner,'defender');
    if(initial.chance===100)assert.equal(resolve(initial,0,army.n,guards).winner,'attacker');
  }
});

test('战中读档保留同一次判定。士气、疲劳和溃军影响自动结算，溃兵不能复活',()=>{
  const world={player:0,seed:219,sequence:0};
  const engine=liveBattle(world,G.officers,G.factions,()=>{});
  const b=engine.begin({f:0,n:8000,hero:fei,morale:82,tid:0,units:{}},cities[tian]);
  engine.command({command:'start'});
  const inspect=()=>book.combat.field(b,G.officers,G.factions);
  const opening=inspect();
  b.groups[0].morale=40;
  assert.ok(inspect().attack<opening.attack);
  const tired=inspect();b.groups[0].fatigue=80;
  assert.ok(inspect().attack<tired.attack);
  b.groups[1].state='rout';b.groups[2].count=0;b.groups[2].state='dead';
  const ready=inspect();
  assert.equal(ready.ac,b.groups[0].count+b.groups[3].count);
  assert.equal(ready.chance,0);
  const seed=b.seed;
  function resume(){
    const save=structuredClone(world);
    let outcome;
    const game=liveBattle(save,G.officers,G.factions,(field,result)=>{
      assert.equal(field.groups[1].state,'rout');
      assert.equal(field.groups[1].count,b.groups[1].max);
      assert.equal(field.groups[2].count,0);
      assert.equal(game.total('a'),result.attackerRemaining);
      assert.equal(game.total('d'),result.defenderRemaining);
      outcome=result;
    });
    game.restore();game.command({command:'auto'});
    assert.equal(save.seed,seed);
    return outcome;
  }
  const result=resume();
  assert.equal(result.winner,'defender');
  assert.deepEqual(resume(),result);
});

test('四分钟后仍未分胜负，不能凭比守军更多的溃兵占城',()=>{
  const world={player:0,seed:219,sequence:0};
  let result;
  const engine=liveBattle(world,G.officers,G.factions,(_,r)=>result=r);
  const b=engine.begin({f:0,n:12000,hero:fei,morale:82,tid:0,units:{}},cities[tian]);
  engine.command({command:'start'});
  for(const u of b.groups.slice(0,3))u.order=u.state='rout';
  b.elapsed=239.99;
  engine.tick(.1);
  assert.equal(result.reason,'stale');
  assert.equal(result.chance,0);
  assert.equal(result.winner,'defender');
});

test('任命新太守后旧将退回驻守。原城失陷则改投最近的己方城市',()=>{
  for(const lost of [false,true]){
    const g=campaign(),m=g.march(6000),due=m.armies[0].due;
    const saved=g.read(),replacement=saved.cities[8].stationed[0];
    const src=saved.cities[han];
    if(lost)src.f=1;
    const game=campaign(JSON.stringify(saved));
    if(!lost){
      game.send('switch',{id:han});
      assert.equal(game.send('governor',{hero:replacement}).cities[han][6],replacement);
    }
    game.step(due);game.order('retreat');
    const w=game.read(),city=w.cities.find(c=>c.stationed.includes(fei));
    if(lost){
      const dist=c=>Math.hypot(c.x-src.x,c.y-src.y);
      assert.equal(city.f,0);
      assert.equal(dist(city),Math.min(...w.cities.filter(c=>c.f===0).map(dist)));
    }else assert.deepEqual([city.id,city.hero],[han,replacement]);
    unique(w);
  }
});

test('末城失守时，太守、驻将及在途军令中的武将只归顺一次',()=>{
  const g=campaign(),m=g.march(12000,{tid:1}),w=g.read();
  const last=w.cities[tian],f=last.f;
  const previous=w.loyalty.flatMap((owner,i)=>owner===f?[i]:[]);
  const [marching,other]=previous.filter(id=>id!==last.hero);
  for(const c of w.cities)if(c.f===f&&c!==last){
    c.f=2;c.hero=-1;c.stationed=[];
  }
  last.stationed=[other];
  w.armies.push({from:tian,to:han,f,hero:marching,n:100,units:{},mid:++w.sequence,
    start:0,due:50,morale:65,tid:0});
  last.troops-=100;
  const game=campaign(JSON.stringify(w));
  const arrived=game.step(m.armies[0].due);
  assert.equal(arrived.battle.defender.hero,last.hero);
  game.order('auto');
  const ended=game.read();
  assert.equal(ended.cities[tian].f,0);
  assert.ok(!ended.armies.some(m=>m.f===f));
  for(const id of previous){
    assert.equal(ended.loyalty[id],0);
    assert.ok(ended.cities[tian].stationed.includes(id));
  }
  unique(ended);
  unique(campaign(JSON.stringify(ended)).read());
});
