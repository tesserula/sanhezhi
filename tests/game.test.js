
const {test}=require('node:test'),assert=require('node:assert/strict'),G=require('../game.js');
test('三方开局与地图连通',()=>{
 for(let f=0;f<3;f++){
  const s=G.create(f,201);
  assert.equal(G.cities(s).length,[44,128,57][f]);
  assert.ok(G.validate(s));
  const seen=new Set([s.selected]);
  for(const id of seen)for(const n of G.neighbors[id])seen.add(n);
  assert.equal(seen.size,229);
 }
});
test('征兵花费、政令上限、粮草和存档',()=>{
 const s=G.create(0,42);
 for(let i=0;i<3;i++)assert.equal(G.develop(s,8,'recruit').gain,3500);
 assert.equal(s.nations[0].gold,4250);assert.equal(s.ap,0);
 const prev=JSON.stringify(s);
 assert.ok(G.develop(s,8,'farm').err);assert.equal(prev,JSON.stringify(s));
 const restored=JSON.parse(prev);
 assert.deepEqual(G.next(restored),G.next(s));assert.deepEqual(s,restored);
 assert.ok(G.validate(s));assert.equal(s.ap,3);assert.equal(G.turnDate(s).month,4);
});
test('太守调任与跨城调兵',()=>{
 const s=G.create(0,3);
 G.appoint(s,8,5);assert.equal(s.cities[7].hero,0);
 const total=G.income(s).army;
 assert.ok(G.move(s,8,0,4000).err);
 assert.ok(G.move(s,8,129,18000).err);
 assert.ok(!G.move(s,8,129,6000).err);
 assert.equal(G.income(s).army,total);assert.ok(G.validate(s));
});
test('停战三个月，恢复交战',()=>{
 const s=G.create(0,44);
 G.truce(s,1);assert.ok(G.move(s,7,0,10000).err);
 for(let i=0;i<3;i++)G.next(s);
 assert.equal(s.nations[1].peace,0);assert.ok(G.validate(s));
});
test('从汉中攻下天水，占领与归属变化',()=>{
 const s=G.create(0,21);
 const r=G.move(s,7,0,12200,1);
 assert.ok(r.win);assert.equal(s.cities[0].f,0);assert.equal(s.cities[7].troops,1000);
 assert.equal(G.cities(s).length,45);assert.ok(G.validate(s));
});
test('长局模拟，三势力三难度共 90 局',()=>{
 for(let i=0;i<90;i++){
  const s=G.create(i%3,i,Math.floor(i/3)%3);
  for(let turn=0;turn<60&&s.status==='playing';turn++){
   const a=G.cities(s).sort((x,y)=>y.troops-x.troops).find(c=>G.neighbors[c.id].some(id=>s.cities[id].f!==s.player));
   if(a){
    G.develop(s,a.id,'recruit');
    const b=G.neighbors[a.id].map(id=>s.cities[id]).filter(c=>c.f!==s.player).sort((x,y)=>x.troops-y.troops)[0];
    if(a.troops>b.troops)G.move(s,a.id,b.id,a.troops-1000,1);
   }
   if(s.status==='playing')G.next(s);
   assert.ok(G.validate(s));
  }
 }
});

