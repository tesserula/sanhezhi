// SPDX-License-Identifier: MPL-2.0
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const G=require('../src/game.js');
const sites=require('../data/live-sites.js');
const {chengduWorks}=require('../src/city/works.js');
const {chengduSimulation}=require('../src/campaign/simulation.js');
const {chengduCatalog}=require('../src/city/catalog.js');
const book=chengduCatalog();
const table=G.create().cities.map((c,i)=>{
  const t=G.atlas.places[i];
  return {...c,x:t.x,y:t.z,rank:t.rank};
});
function run(options={}){
  let last;
  const game=chengduSimulation(row=>{last=row},{legacyEdits:true});
  function send(type,params={}){
    last=undefined;game.receive({type,...params});
    return last;
  }
  const init=send('init',{cities:table,links:G.neighbors,sites,seed:215,...options});
  return {init,send,step:days=>send('step',{days}),go:id=>send('switch',{id}),
    build:(k,...ids)=>{send('building',{value:true});return send('edit',{k,ids})},
    save:()=>JSON.parse(send('save').manual)};
}
const district=(save,id)=>id===save.cityId?save:save.districts[id];
function balance(save){
  const out=save.cities.map(()=>0);
  for(const {posts} of save.cities)for(const [id,n] of Object.entries(posts))out[id]+=n;
  for(const {units} of save.armies)for(const [id,n] of Object.entries(units))out[id]+=n;
  for(const c of save.cities){
    const d=district(save,c.id);
    assert.equal(out[c.id],d.out,c.name+' 外派军籍');
    assert.ok(c.troops>=d.trained+Object.values(c.posts).reduce((s,n)=>s+n,0),c.name+' 驻军数');
    assert.ok(d.pop>=d.trained+d.out&&d.gold>=0&&d.food>=0&&c.stock>=0,c.name+' 存量');
  }
}
test('全图测绘可逆，四向主路通门，关城临街补建位都在城内',()=>{
  assert.equal(sites.length,table.length);
  assert.equal(sites.reduce((n,o)=>n+o.lots.length,0),1307);
  assert.equal(new Set(sites.map(o=>o.turn)).size,4);
  for(const [i,site] of sites.entries()){
    assert.equal(site.id,i);
    const land=chengduWorks(site);
    assert.equal(land.cityId,i);assert.ok(land.vacant.length);
    for(let n=0;n<land.size;n++){
      const x=n%23,y=Math.floor(n/23),p=land.point(x,y),v=land.local(p.x,p.z);
      assert.ok(Math.hypot(x-v.x,y-v.y)<1e-6);
      assert.ok(!land.inner(p.x,p.z)&&land.contains(p.x,p.z));
    }
    for(const p of land.vacant)assert.ok(land.inner(p.x,p.z)&&!land.contains(p.x,p.z));
    const gate=land.gates[0],o=land.local(gate.x,gate.z);
    assert.ok(Math.abs(o.x-6)<.01&&o.y>14);
  }
});
test('长安大城临街空地分散在不同街区',()=>{
  const lots=sites[1].lots;
  assert.equal(lots.length,12);
  for(const axis of [0,1]){
    const v=lots.map(o=>o[axis]);
    assert.ok(Math.max(...v)-Math.min(...v)>4000);
  }
});
test('各势力开局均可轮换全部己方城关，逐城加载实体，拒绝越境和过期施工',()=>{
  const seen=new Set();
  for(const f of G.factions.keys()){
    const game=run({player:f}),{init,go,send}=game;
    assert.equal(init.player,f);assert.equal(init.cityId,G.factions[f].home);
    const hostile=table.find(c=>c.f!==f).id;
    const denied=go(hostile);
    assert.equal(denied.epoch,init.epoch);assert.equal(denied.cityId,init.cityId);
    assert.match(denied.msg,/不在我军/);
    for(const c of table.filter(c=>c.f===f)){
      const d=go(c.id);seen.add(c.id);
      assert.equal(d.cityId,c.id);assert.equal(d.stats.id,c.id);
      assert.equal(d.provinces.length,table.length);
      assert.equal(d.stats.offline,0,c.name);
      assert.equal(d.pop,d.stats.roles.reduce((n,[,v])=>n+v,0));
      assert.equal(d.grid.length,345+sites[c.id].lots.length);
      assert.equal(d.stats.vacant,sites[c.id].lots.length);
      assert.equal(d.mesh.positions.length,d.mesh.colors.length);
      assert.ok(d.mesh.positions.length>0&&d.mesh.positions.every(Number.isFinite));
      assert.ok(d.mesh.agents.every(Number.isFinite));
      assert.equal(d.grid[d.gate],1);
      const cell=d.grid.indexOf(2);
      const fam=send('household',{i:cell}).household;
      assert.ok(fam.length&&fam.every(v=>v.job&&v.name));
      assert.equal(send('edit',{ids:[345],k:2}).gold,d.gold);
      send('building',{value:true});
      assert.equal(send('edit',{epoch:d.epoch-1,k:2,ids:[345]}),undefined);
      assert.ok(send('edit',{k:10,ids:[345]}).msg.includes('保护'));
    }
  }
  assert.equal(seen.size,272);
});
test('切城暂停街景，工程、水井、人口与收支继续走同一个时钟',()=>{
  const a=run(),b=run();
  for(const game of [a,b]){
    game.go(129);
    const d=game.build(11,345);
    assert.equal(d.stats.pending[11],1);
    const h=game.build(2,287);
    assert.equal(h.stats.pending[2],1);
    assert.equal(h.grid[345],11);
    game.step(1);
  }
  const chengdu=a.go(8);
  assert.equal(chengdu.provinces[129].works,2);assert.equal(chengdu.grid[345],0);
  assert.equal(chengdu.gold,2800);
  a.send('focus',{value:false});
  const mid=a.step(2);
  assert.equal(mid.mesh,undefined);assert.equal(mid.provinces[129].works,1);
  const restored=run({save:mid.save});
  const d=restored.step(101);assert.equal(d.provinces[129].works,0);
  const result=restored.go(129),hot=b.step(103);
  assert.equal(result.grid[345],11);assert.equal(result.stats.ops[11],1);
  assert.equal(result.stats.ops[2],hot.stats.ops[2]);
  assert.deepEqual(result.provinces,hot.provinces);
  assert.deepEqual(result.cities,hot.cities);
  assert.deepEqual(result.stats,hot.stats);
  assert.equal(restored.build(10,345).gold,result.gold);
  assert.equal(restored.go(8).grid[345],0);
});
test('原成都档保留在建、军籍与途中援军，存读后只到达一次',()=>{
  const a=run();
  a.build(2,345);
  const legacy=a.save();
  legacy.v=1;delete legacy.districts;delete legacy.cityId;delete legacy.player;
  legacy.armies=[{from:8,to:129,n:1000,due:3,local:20}];legacy.out=20;
  legacy.cities[8].troops-=1000;
  const b=run({save:JSON.stringify(legacy)});
  assert.equal(b.init.grid[345],2);assert.equal(b.init.cityId,8);
  assert.equal(b.init.armies[0].units[8],20);
  const before=b.go(129);
  assert.equal(b.step(2).cities[129][0],before.cities[129][0]);
  const c=run({save:b.send('save').manual});
  const delivered=c.step(1);
  assert.equal(delivered.cities[129][0],before.cities[129][0]+1000);
  assert.equal(delivered.armies.length,0);
  assert.equal(c.save().cities[129].posts[8],20);
  assert.equal(c.step(1).cities[129][0],delivered.cities[129][0]);
  assert.equal(c.go(8).stats.inner,1);
  balance(c.save());
});

test('异地驻防和回师不迁民，军籍与原籍城兵额始终一致',()=>{
  const a=run();
  a.step(25);
  const home=a.save();
  assert.equal(home.trained,100);
  const {armies}=a.send('march',{from:8,to:129,n:100});
  assert.equal(armies[0].units[8],100);
  assert.equal(a.save().out,100);balance(a.save());
  a.step(armies[0].due-home.day);
  const received=a.save();
  assert.equal(received.cities[129].posts[8],100);
  assert.equal(received.pop,home.pop);
  balance(received);
  const b=run({save:a.go(129).save});
  const back=b.send('march',{from:129,to:8,n:200}).armies.find(m=>m.from===129);
  assert.equal(back.units[8],100);
  balance(b.save());b.step(back.due-back.start);
  const returned=b.save();
  balance(returned);
  assert.equal(returned.districts[8].out,0);
  assert.equal(returned.districts[8].trained,100);
  assert.equal(returned.districts[8].pop,home.pop);
  assert.equal(returned.cities[8].posts[129],100);
});
test('旧版抵达后只留外派总数，迁移时区分已到、在途与驻地不详的军籍',()=>{
  const v1=run().save();
  v1.v=1;delete v1.districts;delete v1.cityId;
  v1.log=[{day:0,msg:'成都开市。'}];
  v1.out=100;v1.cities[8].troops-=200;
  v1.cities[129].troops+=60;
  v1.armies=[{from:8,to:128,n:100,due:5,local:30}];
  const a=run({save:JSON.stringify(v1)});
  const saved=a.save();
  assert.equal(saved.cities[129].troops,v1.cities[129].troops);
  assert.equal(saved.cities[129].posts[8],60);
  assert.equal(saved.out,90);
  assert.equal(saved.pop,v1.pop);
  assert.match(saved.log[0].msg,/10 人驻地不详/);
  assert.equal(saved.log[1].id,8);
  balance(saved);
  const b=run({save:JSON.stringify(saved)});
  assert.deepEqual(b.save(),saved);
  b.step(5);assert.equal(b.save().cities[128].posts[8],30);
  balance(b.save());
});
test('军粮与马厩以出发城为准，同日后到的友军不会再攻新城',()=>{
  const a=run();
  a.build(22,345);a.build(24,346);a.step(7);
  const home=a.save();
  assert.equal(home.armies.length,0);
  const cost=(from,to,n,tid=0)=>book.march(table[from],table[to],n,null,tid);
  const fromOther=a.send('march',{from:7,to:0,n:12000,tid:1});
  const foreign=cost(7,0,12000,1);
  assert.equal(fromOther.armies[0].due-home.day,foreign.days);
  assert.equal(fromOther.cities[7][1],home.cities[7].stock-foreign.cost);
  const fromHere=a.send('march',{from:8,to:128,n:1000});
  const local=cost(8,128,1000);
  assert.equal(fromHere.armies[1].due-home.day,local.days-1);
  assert.equal(fromHere.cities[8][1],home.cities[8].stock-(local.days+1)*80);
  const b=run({save:fromHere.save});
  assert.match(a.send('march',{from:7,to:0,n:700}).msg,/发兵/);
  const captured=a.step(foreign.days),solo=b.step(foreign.days);
  assert.equal(captured.cities[0][2],0);
  assert.equal(captured.cities[0][0],solo.cities[0][0]+700);
  assert.equal(captured.cities[0][5],solo.cities[0][5]);
  assert.equal(captured.log.filter(l=>l.type==='战'&&l.id===0).length,1);
  assert.equal(a.go(0).cityId,0);
  assert.equal(a.build(25,345).stats.pending[25],1);
  balance(a.save());
});
test('太守不可重复任职，议和按本城扣款，到达前停战会撤军',()=>{
  const a=run();
  const t=a.send('governor',{hero:5});
  assert.equal(t.cities[8][6],5);assert.equal(t.cities[7][6],0);
  assert.match(a.send('governor',{hero:0}).msg,/未满/);
  assert.match(a.send('governor',{hero:1}).msg,/不可/);
  const m=a.send('march',{from:7,to:0,n:12000,tid:1});
  const pact=a.send('truce',{f:1});
  assert.equal(pact.gold,m.gold-2200);
  assert.deepEqual([pact.peace[1],pact.cooldown[1]],[90,210]);
  assert.match(a.send('truce',{f:1}).msg,/尚不能/);
  assert.match(a.send('march',{from:7,to:0,n:100}).msg,/停战/);
  const b=run({save:pact.save});
  const after=b.step(m.armies[0].due);
  assert.equal(after.cities[7][0],table[7].troops);
  assert.equal(after.cities[0][2],1);
  assert.equal(after.armies.length,0);
  assert.equal(b.send('governor',{hero:0}).cities[8][6],0);
  assert.equal(b.go(7).cities[7][6],5);
  balance(b.save());
});
test('三个势力推进四年，后台不出街景，恢复存档不改变战局或各城账本',()=>{
  for(const player of [0,1,2]){
    const a=run({player,difficulty:2});
    a.send('focus',{value:false});
    const midway=a.step(367);
    assert.equal(midway.mesh,undefined);
    assert.ok(midway.log.some(l=>l.type==='战'));
    const b=run({save:midway.save});
    const cold=a.step(1073),warm=b.step(1073);
    assert.equal(cold.day,1440);
    assert.equal(cold.mesh,undefined);
    assert.deepEqual(cold.provinces,warm.provinces);
    assert.deepEqual(cold.cities,warm.cities);
    assert.equal(cold.save,warm.save);
    balance(a.save());balance(b.save());
  }
});

test('前线告急按抵达日期排序，议和会即时取消相应警报',()=>{
  const a=run({player:1,seed:213});
  const st=a.step(30);
  assert.ok(st.threats.length);
  const threats=st.threats.map(i=>st.armies[i]);
  assert.ok(threats.every((m,i)=>m.f!==1&&st.cities[m.to][2]===1&&(!i||m.due>=threats[i-1].due)));
  const f=threats[0].f;
  const peace=a.send('truce',{f});
  assert.equal(peace.peace[f],120);
  assert.ok(peace.threats.every(i=>peace.armies[i].f!==f));
  assert.equal(a.step(10).cities[threats[0].to][2],1);
});
test('失守后不能继续施工，夺完最后一城或失去最后一城会停表',()=>{
  function finish(win){
    const a=run(),data=a.save();
    const from=7,to=0,att=win?0:1,def=win?1:0;
    for(const c of data.cities)c.f=att;
    data.cities[to].f=def;data.cities[to].troops=200;
    data.cityId=to;
    data.armies=[{f:att,from,to,n:10000,tid:0,hero:-1,start:0,due:1,morale:80,units:{}}];
    const game=run({save:JSON.stringify(data)});
    game.send('speed',{value:8});
    const end=game.step(20);
    assert.equal(end.status,win?'won':'lost');
    assert.equal(end.day,1);assert.equal(end.speed,0);
    assert.equal(end.cities[to][2],att);
    assert.equal(end.armies.length,0);
    assert.equal(game.build(2,345).msg,'战局已定');
    assert.equal(run({save:end.save}).init.status,end.status);
  }
  finish(true);finish(false);
});
test('四类城郊有不同街路和设施，开局住宅充足，标注只绑定同类地块',()=>{
  const a=run();
  for(const [city,facility] of [[7,23],[129,15],[4,14],[12,17]]){
    a.send('reset',{player:table[city].f});
    const d=a.go(city);
    assert.equal(d.stats.ops[facility],1);
    assert.ok(d.stats.homes>=d.pop);
    for(const [k,i] of Object.entries(d.anchors)){
      assert.equal(d.grid[i],+k);
      assert.ok(d.live[i]&&i<345);
    }
  }
});
