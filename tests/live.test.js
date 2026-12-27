// SPDX-License-Identifier: MPL-2.0
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const G=require('../src/game.js');
const {chengduSimulation}=require('../src/campaign/simulation.js');
const land=require('../src/city/works.js').chengduWorks();
function campaign(save,elevation){
  const cities=G.create().cities.map((c,i)=>({...c,x:G.atlas.places[i].x,y:G.atlas.places[i].z}));
  let last;
  const worker=chengduSimulation(data=>{last=data},{legacyEdits:true});
  function send(type,params={}){
    worker.receive({type,...params});
    return last;
  }
  const init=send('init',{cities,links:G.neighbors,save,elevation});
  return {send,init,tick:now=>{last=null;worker.tick(now);return last}};
}
test('成都时令盘按旬更新，跨年仍沿用同一季节的收成',()=>{
  const {send,init}=campaign();
  assert.deepEqual(init.calendar,{year:219,month:3,day:1,hour:8,season:0,rate:1,nextRate:1,
    untilSeason:90,untilTax:10,untilRecruit:5});
  const forward=days=>send('step',{days});
  const may=forward(89).calendar;
  assert.deepEqual([may.month,may.day,may.untilSeason,may.untilTax,may.untilRecruit],[5,30,1,1,1]);
  assert.equal(forward(1).calendar.season,1);
  const autumn=forward(90);
  assert.equal(autumn.stats.gross,autumn.stats.farmers*4*autumn.calendar.rate);
  const winter=forward(90);
  assert.equal(autumn.calendar.nextRate,winter.calendar.rate);
  assert.equal(winter.stats.gross,winter.stats.farmers*4*winter.calendar.rate);
  const jan=forward(30);
  assert.deepEqual([jan.calendar.year,jan.calendar.month,jan.calendar.day,jan.calendar.season],[220,1,1,3]);
  assert.equal('calendar' in JSON.parse(jan.save),false);
  assert.deepEqual(campaign(jan.save).init.calendar,jan.calendar);
  assert.deepEqual(forward(60).calendar,{...init.calendar,year:220});
});
test('成都北门接路、水利、开工和住户名册',()=>{
  const {send,init}=campaign();
  assert.equal(init.stats.net,80);
  assert.equal(init.cities.length,272);
  assert.equal(init.mesh.positions.length,init.mesh.colors.length);
  send('building',{value:true});
  const deny=send('edit',{k:4,ids:[0]});
  assert.equal(deny.gold,init.gold);
  const road=send('edit',{k:1,ids:[287,310,333]});
  assert.equal(road.stats.net,380);
  assert.equal(road.gold,init.gold-24);
  send('edit',{k:7,ids:[286]});
  assert.equal(send('step',{days:4}).stats.gross,1600);
  assert.equal(send('step',{days:1}).stats.gross,2000);
  const residents=init.grid.flatMap((k,i)=>k===2?send('household',{i}).household:[]);
  assert.equal(new Set(residents.map(r=>r.id)).size,1200);
  assert.equal(residents.filter(r=>r.job==='农民').length,400);
  assert.equal(residents.filter(r=>r.job==='在训').length,40);
});
test('镜头切换与读档不改变成都账目，训练人数守恒',()=>{
  const a=campaign(),b=campaign();
  b.send('focus',{value:false});
  const halfway=b.send('step',{days:13});
  const c=campaign(halfway.save);
  const end=a.send('step',{days:30});
  assert.equal(c.send('step',{days:17}).save,end.save);
  assert.equal(b.send('step',{days:17}).save,end.save);
  assert.equal(end.trained,100);
  assert.equal(end.cities[8][0],18700);
  assert.equal(end.village,1);
});
test('援军离城后按行程抵达雒城一次',()=>{
  const {send}=campaign();
  const order=send('march',{from:8,to:129,n:1000});
  assert.equal(order.cities[8][0],17600);
  assert.equal(order.armies[0].due,3);
  assert.equal(send('step',{days:2}).cities[129][0],5400);
  const result=send('step',{days:1});
  assert.equal(result.cities[129][0],6400);
  assert.equal(result.armies.length,0);
});

test('默认禁止施工，切换模式和读档不会恢复建造权限',()=>{
  const {send,init}=campaign();
  const edit=()=>send('edit',{k:1,ids:[287,310,333]});
  assert.equal(edit().msg,'请先进入建造模式');
  assert.equal(send('step',{days:0}).save,init.save);
  send('building',{value:true});
  const road=edit();
  assert.equal(road.grid[333],1);
  send('building',{value:false});
  const remove=()=>send('edit',{k:10,ids:[333]});
  assert.equal(remove().msg,'请先进入建造模式');
  assert.equal(send('step',{days:0}).save,road.save);
  const loaded=campaign(road.save);
  assert.equal(loaded.send('edit',{k:10,ids:[333]}).msg,'请先进入建造模式');
  send('building',{value:true});
  send('focus',{value:false});
  send('building',{value:true});
  send('focus',{value:true});
  assert.equal(remove().msg,'请先进入建造模式');
  send('building',{value:true});
  assert.equal(remove().grid[333],0);
});
test('退出建造后已提交的工程继续完工，正常模式仍可查看户籍',()=>{
  const {send}=campaign();
  send('building',{value:true});
  const canal=send('edit',{k:7,ids:[10+12*23]});
  assert.equal(canal.builds.length,1);
  send('building',{value:false});
  assert.equal(send('household',{i:8+8*23}).household.length,80);
  const complete=send('step',{days:5});
  assert.equal(complete.builds.length,0);
  assert.equal(complete.stats.gross,2000);
});

test('旧档保留北郊账目和工程，城内空地按稳定编号追加',()=>{
  const old=campaign();
  old.send('building',{value:true});
  const start=old.send('edit',{k:4,ids:[283]});
  const save=JSON.parse(start.save);
  delete save.infill;
  const {init,send}=campaign(JSON.stringify(save));
  assert.equal(init.grid.length,land.size+land.vacant.length);
  assert.equal(init.stats.inner,0);
  assert.equal(init.stats.vacant,12);
  assert.deepEqual(land.vacant.map(o=>o.id),Array.from({length:12},(_,j)=>345+j));
  assert.deepEqual(JSON.parse(init.save),JSON.parse(start.save));
  assert.deepEqual(JSON.parse(send('step',{days:4}).save),JSON.parse(old.send('step',{days:4}).save));
});

test('城内已有建筑、街道和空地受保护，跨城墙拆除整笔拒绝',()=>{
  const {init,send}=campaign();
  const i=land.vacant[0].id,old=land.size+land.vacant.length;
  assert.match(send('edit',{k:2,ids:[i]}).msg,/建造模式/);
  send('building',{value:true});
  for(const [k,ids] of [[10,[i]],[10,[old]],[1,[i]],[2,[old]],[4,[283,i]],[10,[8+8*23,i]],[3,[999]]]){
    const reject=send('edit',{k,ids});
    assert.match(reject.msg,/城内/);
    assert.equal(reject.save,undefined);
    assert.equal(reject.mesh,undefined);
    assert.equal(send('step',{days:0}).save,init.save);
  }
  const start=send('edit',{k:2,ids:[i]});
  assert.equal(start.gold,init.gold-45);
  assert.equal(start.stats.vacant,11);
  assert.equal(start.stats.homes,1200);
  assert.equal(start.mesh.pieces.works.length,1);
  assert.match(send('edit',{k:10,ids:[i]}).msg,/不能拆/);
  assert.match(send('edit',{k:3,ids:[i]}).msg,/不可改建/);
  assert.equal(send('step',{days:0}).save,start.save);
  const restored=campaign(start.save);
  assert.equal(restored.send('step',{days:2}).stats.inner,0);
  const complete=restored.send('step',{days:1});
  assert.equal(complete.stats.inner,1);
  assert.equal(complete.stats.homes,1280);
  assert.equal(complete.live[i],true);
  assert.equal(complete.mesh.pieces.works,undefined);
  const loaded=campaign(complete.save);
  loaded.send('building',{value:true});
  assert.match(loaded.send('edit',{k:10,ids:[i]}).msg,/不能拆/);
  assert.equal(loaded.send('step',{days:0}).save,complete.save);
  loaded.send('step',{days:2});
  const people=loaded.send('household',{i}).household;
  assert.equal(people.length,40);
  assert.equal(people[0].id,1201);
});
test('城内分区与设施按期接入既有街道，北郊断路不影响城内供给',()=>{
  const {send}=campaign();
  send('building',{value:true});
  for(const [j,o] of land.vacant.entries()){
    const k=2+j%8;
    const begin=send('edit',{k,ids:[o.id]});
    assert.equal(begin.grid[o.id],k);
    assert.equal(begin.live[o.id],false);
  }
  assert.equal(send('step',{days:3}).stats.inner,8);
  const done=send('step',{days:2});
  assert.equal(done.stats.inner,12);
  assert.equal(done.stats.vacant,0);
  assert.ok(land.vacant.every(o=>done.live[o.id]));
  assert.ok(done.mesh.homes.filter(h=>h.z>-600).every(h=>h.h>2.5));
  const closed=send('edit',{k:10,ids:[6+13*23]});
  assert.ok(closed.stats.offline>0);
  assert.equal(closed.stats.counts[2],2);
  assert.equal(closed.stats.counts[5],2);
  assert.ok(land.vacant.every(o=>closed.live[o.id]));
});
test('街道和院门共用接入点，三维地面、实例和行人使用有效几何数据',()=>{
  const {init}=campaign();
  const {positions,colors,surfaces,normals,indices,homes,trees,agents}=init.mesh;
  for(const values of [positions,colors,surfaces,normals,agents]){
    assert.ok(values instanceof Float32Array);
    assert.ok(values.every(Number.isFinite));
  }
  assert.ok(indices instanceof Uint32Array);
  assert.equal(positions.length,colors.length);
  assert.equal(positions.length,surfaces.length);
  assert.equal(positions.length,normals.length);
  assert.ok(indices.every(i=>i<positions.length/3));
  assert.ok(surfaces.some((m,i)=>i%3===2&&m===14));
  assert.ok(homes.length>100&&trees.length>70);
  assert.equal(agents.length%land.poseSize,0);
  assert.ok(agents.length>0);
  const fronts=land.entrances(init.grid);
  for(let i=0;i<land.size;i++)if(init.grid[i]>1){
    const j=fronts[i];
    assert.equal(init.grid[j],1);
    assert.equal(Math.abs(j%23-i%23)+Math.abs(Math.floor(j/23)-Math.floor(i/23)),1);
  }
  const junction=Array(land.size).fill(0);
  junction[24]=2;junction[25]=junction[47]=1;
  const dist=Array(land.size).fill(-1);dist[25]=9;
  assert.equal(land.entrances(junction,dist)[24],25);
});
test('行人位置在 Worker 更新，拉远、暂停或隐藏时停止发送',()=>{
  const {send,tick,init}=campaign();
  send('speed',{value:1});
  const now=performance.now();
  const {agents}=tick(now+80);
  assert.notDeepEqual(agents,init.mesh.agents);
  assert.equal(agents.length,init.mesh.agents.length);
  send('traffic',{value:false});assert.equal(tick(now+120),null);
  assert.ok(send('traffic',{value:true}).agents);
  send('focus',{value:false});assert.equal(tick(now+160),null);
  send('focus',{value:true});assert.ok(tick(now+240).agents);
  send('hidden',{value:true});assert.equal(tick(now+320),null);
  send('hidden',{value:false});send('speed',{value:0});assert.equal(tick(now+400),null);
});
test('Worker 按实测地形抬高宅地和街面，读档与重算不改变路网',()=>{
  const elevation=new Float32Array(land.terrainWidth*land.terrainHeight);
  elevation[(2*8+1)*land.terrainWidth+2*8+1]=1.2;
  elevation[2*7*land.terrainWidth+2*7]=.65;
  const {init}=campaign(null,elevation);
  const levels=init.mesh.levels;
  assert.ok(Math.abs(levels[8*23+8]-1.43)<.001);
  for(const i of [6*23+6,6*23+7,7*23+6,7*23+7])assert.ok(Math.abs(levels[i]-.88)<.001);
  const {x,z}=land.point(8,8);
  const courtyard=init.mesh.homes.filter(h=>Math.abs(h.x-x)<24&&Math.abs(h.z-z)<24);
  assert.ok(courtyard.length>1&&courtyard.every(h=>h.y>1.43));
  const other=campaign();
  assert.deepEqual(init.save,other.init.save);
  assert.notDeepEqual(levels,other.init.mesh.levels);
  assert.deepEqual(init.mesh.levels,campaign(init.save,elevation).init.mesh.levels);
});

const catalog=require('../src/city/catalog.js').chengduCatalog();
const {tools}=catalog;
function works(save){
  const c=campaign(save);
  c.send('building',{value:true});
  return {...c,build:(k,...ids)=>c.send('edit',{k,ids}),advance:days=>c.send('step',{days})};
}

test('七组 30 种项目各有稳定编号、名称、说明，拆除始终是工具 10',()=>{
  const groups=Object.values(catalog.groups);
  assert.deepEqual(groups.map(g=>g.name),['规划','道路','民用','农桑','工商','军事','政治']);
  const items=groups.flatMap(g=>g.tools);
  assert.equal(items.length,30);
  assert.equal(new Set(items).size,items.length);
  assert.deepEqual(items.slice(0,8),[2,3,4,5,29,1,30,31]);
  assert.equal(tools[10].name,'拆除');
  assert.equal(tools[10].group,undefined);
  for(const id of items){
    const t=tools[id];
    assert.ok(t.name&&t.hint&&t.detail&&t.cost>0&&/^#[\da-f]{6}$/.test(t.color));
    assert.equal(t.id,id);
    if(t.group==='road')assert.ok(t.speed>0&&t.width>0&&!t.days);
    else if(id>5)assert.ok(t.job&&t.crew>0&&t.upkeep>0&&t.days>0);
  }
  const c=works();
  for(const k of [0,-1,29,4.5,'19',null])assert.match(c.build(k,283).msg,/工具/);
  assert.equal(c.advance(0).save,c.init.save);
});
test('新增 18 种设施均能在城内外施工、保存、运营和查看三维构件',()=>{
  for(const t of tools.slice(11).filter(t=>t.group!=='road')){
    const c=works();
    const i=t.id%2?283:345;
    const start=c.build(t.id,i);
    assert.equal(start.gold,c.init.gold-t.cost,t.name);
    assert.equal(start.stats.placed[t.id],1);
    assert.equal(start.stats.ops[t.id],0);
    assert.equal(start.builds[0].due,t.days);
    const reload=works(start.save);
    assert.equal(reload.init.grid[i],t.id);
    assert.equal(reload.advance(t.days-1).stats.ops[t.id],0);
    const done=reload.advance(1);
    assert.equal(done.stats.ops[t.id],1,t.name);
    assert.ok(done.stats.roles.some(([job,n])=>job===t.job&&n===t.crew));
    assert.equal(done.mesh.pieces.works,undefined,t.name);
    assert.equal(done.stats.roles.reduce((v,[,n])=>v+n,0),done.pop);
    assert.equal(campaign(done.save).init.grid[i],t.id);
    if(i>=land.size)assert.match(reload.build(10,i).msg,/不能拆/);
    else assert.equal(reload.build(10,i).stats.ops[t.id],0,t.name);
    // Bake both of the small urban and suburban variants for every id.
    for(const id of [25,345,347]){
      const grid=Array(land.size+12).fill(0);grid[id]=t.id;
      const mesh=land.bake(grid,[]);
      assert.ok(mesh.pieces.wall||mesh.pieces.stockade,t.name);
      assert.ok(mesh.indices.length>0&&mesh.homes.length+Object.keys(mesh.pieces).length>2,t.name);
      assert.ok(Object.values(mesh.pieces).flat(2).every(Number.isFinite),t.name);
      assert.ok(mesh.positions.every(Number.isFinite)&&mesh.normals.every(Number.isFinite));
    }
  }
});
test('新旧存档兼容，18 种新增设施在城内也不会被当成拆除或空地',()=>{
  const base=JSON.parse(campaign().init.save);
  for(const k of ['policy','advisor','arms','silk','brocade','reserve'])delete base[k];
  base.infill=[9,10,11,12,13,14,15,16,17,18,19,20];
  const a=campaign(JSON.stringify(base)).init;
  assert.deepEqual(a.grid.slice(345),[9,0,11,12,13,14,15,16,17,18,19,20]);
  for(const k of ['policy','advisor','arms','silk','brocade','reserve'])assert.equal(a[k],0);
  base.infill=[21,22,23,24,25,26,27,28,2,1,-23,129];
  const b=campaign(JSON.stringify(base)).init;
  assert.deepEqual(b.grid.slice(345),[21,22,23,24,25,26,27,28,2,0,0,0]);
});
test('水井沿路供应附近四坊，重叠供水不重复计算，医舍增加本地安置速度',()=>{
  const c=works();
  const expected=c.init.waterPreview[283].gained;
  assert.equal(expected.length,4);
  c.build(11,283);c.build(12,284);
  const wet=c.advance(4);
  assert.deepEqual(wet.stats.byWell[283],expected);
  assert.equal(wet.stats.homes,1264);
  const settled=c.advance(1);
  assert.equal(settled.stats.settle,60);
  assert.equal(settled.pop,1260);
  c.build(11,285,286);
  const extended=c.advance(5);
  const all=Object.values(extended.stats.byWell).flat();
  assert.equal(all.length,new Set(all).size);
  assert.ok(Object.values(extended.stats.byWell).every(l=>l.length<=4));
  assert.equal(extended.stats.homes,1200+16*all.length);
  const ids=c.init.grid.flatMap((k,i)=>k===2?c.send('household',{i}).household.map(o=>o.id):[]);
  assert.equal(new Set(ids).size,extended.pop);
  assert.equal(c.build(10,283,285,286).stats.homes,1200);
  const inner=works();
  inner.build(2,345,347);inner.build(11,346);
  assert.deepEqual(inner.advance(4).stats.watered,[345]);
});
test('义仓按日存放和赈济，拆除时余额归还民粮，没有重复发放',()=>{
  const c=works(),control=works();
  c.build(13,283);
  const a=c.advance(9),normal=control.advance(9);
  assert.ok(a.reserve>0);
  assert.equal(a.reserve+a.food,normal.food);
  const restored=works(a.save);
  const closed=restored.build(10,283);
  assert.equal(closed.food,normal.food);
  assert.equal(closed.reserve,0);
  c.build(10,5+10*23);
  const b=c.advance(1);
  assert.equal(b.reserve,a.reserve-12);
  assert.equal(b.stats.cap,300);
});
test('农桑与工商联动，入仓受运力限制，缺料停织，销路不足存锦',()=>{
  const c=works();
  c.build(15,283);c.build(20,284);c.build(19,285);
  const initial=c.advance(10);
  assert.equal(initial.stats.cap,1700);
  assert.equal(initial.stats.gross,1680);
  assert.equal(initial.stats.arrivals,1680);
  assert.equal(initial.stats.revenue,0);
  c.build(16,286);
  const blocked=c.advance(10);
  assert.equal(blocked.stats.woven,6);
  assert.equal(blocked.stats.sales,4);
  assert.equal(blocked.silk,0);
  assert.equal(blocked.brocade,2);
  c.build(17,287);c.build(18,288);
  const selling=c.advance(10);
  assert.equal(selling.brocade,0);
  assert.equal(selling.stats.merchants,100);
  assert.equal(selling.stats.demand,13);
  assert.ok(selling.log.some(l=>l.msg.includes('售出 8 匹，得 112 金')));
  c.build(10,286);
  const out=c.advance(10);
  assert.equal(out.stats.silk+out.stats.woven+out.stats.sales,0);
  assert.equal(out.stats.revenue,0);
});
test('县署调赋，户曹安置，学舍减支，工曹只改变后续工程',()=>{
  const c=works();
  assert.match(c.send('policy',{id:2}).msg,/县署/);
  assert.match(c.build(25,283,284).msg,/限建/);
  assert.equal(c.advance(0).save,c.init.save);
  c.build(25,283);
  assert.match(c.build(25,345).msg,/全城限建/);
  c.build(26,284);c.build(27,285);c.build(14,286);
  const after=c.advance(6);
  assert.equal(after.stats.registry,2800);
  assert.equal(after.stats.poll,24);
  assert.equal(after.stats.saved,12);
  assert.equal(after.costs[2],41);assert.equal(after.days[2],2);
  assert.equal(after.costs[1],8);assert.equal(after.days[1],0);
  assert.equal(after.costs[10],5);
  assert.equal(after.builds[0].due,8);
  const start=c.build(19,345);
  assert.equal(after.gold-start.gold,176);
  assert.equal(start.builds.find(b=>b.i===345).due,11);
  assert.equal(c.build(10,285).days[19],6);
  const defaults=c.advance(2);
  assert.equal(defaults.stats.villageDays,20);
  assert.equal(defaults.stats.order,84);
  assert.equal(defaults.stats.business,264);
  const low=c.send('policy',{id:1});
  assert.equal(low.stats.order,99);assert.equal(low.stats.business,220);assert.equal(low.stats.settle,60);
  const high=c.send('policy',{id:2});
  assert.equal(high.stats.order,69);assert.equal(high.stats.business,300);assert.equal(high.stats.settle,20);
  const end=c.advance(12);
  assert.equal(end.village,1);
  assert.equal(end.stats.ops[19],1);
  const idle=c.build(10,283);
  assert.equal(idle.stats.policy,0);
  assert.equal(idle.stats.business,240);
  assert.match(c.send('policy',{id:1}).msg,/县署/);
});
test('招贤馆从现有户籍任用一人，职位互斥，免职或断路会停用专长',()=>{
  const c=works();
  assert.match(c.send('advisor',{id:1}).msg,/招贤馆/);
  c.build(28,285);
  const active=c.advance(7);
  const farm=c.send('advisor',{id:1});
  assert.equal(farm.stats.gross,1920);
  assert.equal(farm.gold,active.gold-60);
  assert.equal(c.send('advisor',{id:1}).gold,farm.gold);
  const silk=c.send('advisor',{id:2});
  assert.equal(silk.stats.gross,1600);assert.equal(silk.stats.unitPrice,20);
  const recruit=c.send('advisor',{id:3});
  assert.equal(recruit.stats.batch,60);
  assert.equal(recruit.stats.drill,8);
  assert.equal(recruit.stats.unitPrice,14);
  const officer=c.init.candidates[3];
  const roster=c.init.grid.flatMap((k,i)=>k===2?c.send('household',{i}).household:[]);
  assert.equal(roster.length,recruit.pop);
  assert.deepEqual(roster.filter(p=>p.job==='军司马'),[{...officer,job:'军司马'}]);
  assert.equal(roster.filter(p=>p.job==='馆吏').length,5);
  assert.equal(campaign(recruit.save).init.stats.advisor,3);
  const cut=c.build(10,262);
  assert.equal(cut.stats.ops[28],0);
  assert.equal(cut.stats.drill,10);
  assert.equal(cut.stats.advisor,0);
  assert.equal(c.build(1,262).stats.advisor,3);
  const dismissed=c.send('advisor',{id:0});
  assert.equal(dismissed.stats.batch,40);
  assert.equal(dismissed.stats.advisor,0);
  const broke=campaign(JSON.stringify({...JSON.parse(dismissed.save),gold:59}));
  assert.match(broke.send('advisor',{id:1}).msg,/府库不足/);
  assert.equal(broke.send('step',{days:0}).save,broke.init.save);
});
test('军械抵扣募兵开支，马厩和军仓只影响成都新发部队，望楼护商',()=>{
  const c=works();
  c.build(21,283);c.build(22,284);c.build(23,285);c.build(24,286);c.build(8,287);
  const before=c.advance(5);
  assert.equal(before.stats.training,80);
  assert.equal(before.stats.drill,5);
  assert.equal(before.stats.order,84);
  const first=c.send('march',{from:8,to:129,n:1000});
  assert.equal(first.armies[0].due,8);
  const after=c.advance(1);
  const second=c.send('march',{from:8,to:129,n:1000});
  assert.equal(second.armies[0].due,8);
  assert.equal(second.armies[1].due,8);
  assert.equal(after.cities[8][1]-second.cities[8][1],320);
  const nondiscount=catalog.march({id:129,x:0,y:0},{x:55,y:0},1000,second.stats.ops);
  assert.deepEqual(nondiscount,{days:3,cost:500});
  const turn=c.advance(4);
  assert.equal(turn.arms,20);
  assert.equal(turn.trained,80);
  assert.ok(turn.log.some(l=>l.msg.includes('领械 20 套')));
  assert.ok(turn.log.some(l=>l.msg.includes('军仓转入 500')));
  assert.equal(turn.gold,second.gold-20+turn.stats.trade);
  const full=c.advance(25);
  assert.equal(full.arms,120);
});
test('人力不够时整处停工，不能凭空增加岗位或产出',()=>{
  const seed=JSON.parse(campaign().init.save);
  seed.pop=140;seed.infill[0]=16;seed.infill[1]=19;
  const c=works(JSON.stringify(seed));
  assert.equal(c.init.stats.counts[16],1);
  assert.equal(c.init.stats.ops[16],0);
  assert.equal(c.init.stats.silk,0);
  assert.equal(c.init.stats.woven,0);
  assert.deepEqual(c.init.stats.short,[345,346]);
  const r=c.advance(20);
  assert.equal(r.stats.ops[16],1);
  assert.equal(r.stats.ops[19],1);
  assert.equal(r.stats.roles.reduce((n,[,c])=>n+c,0),r.pop);
});
test('设施、赋税、选贤、库存与收支在远近视角、跨季和读档后保持一致',()=>{
  const c=works();
  for(const [i,k] of [11,12,13,14,15,16,17,18,19,20,25,28].entries())c.build(k,345+i);
  c.advance(8);c.send('policy',{id:1});const start=c.send('advisor',{id:2});
  const far=campaign(start.save);far.send('focus',{value:false});
  const checkpoint=far.send('step',{days:77});
  const loaded=campaign(checkpoint.save);
  const end=c.advance(370);
  assert.equal(far.send('step',{days:293}).save,end.save);
  assert.equal(loaded.send('step',{days:293}).save,end.save);
  assert.ok([end.food,end.gold,end.reserve,end.arms,end.silk,end.brocade].every(n=>Number.isSafeInteger(n)&&n>=0));
});
test('跨井调配的预览与实际增容相同，零头户也只分配一个职业',()=>{
  const c=works();
  c.build(11,289);
  const first=c.advance(5);
  const old=first.stats.watered.slice(),next=first.waterPreview[283];
  c.build(11,283);
  const second=c.advance(5);
  assert.deepEqual(next.gained,second.stats.watered.filter(i=>!old.includes(i)));
  assert.deepEqual(next.lost,old.filter(i=>!second.stats.watered.includes(i)));
  assert.deepEqual(second.facilities.civil,[283,289]);
  const saved=JSON.parse(second.save);
  saved.pop=1202;
  const load=campaign(JSON.stringify(saved));
  const residents=load.init.grid.flatMap((k,i)=>k===2?load.send('household',{i}).household:[]);
  assert.equal(residents.length,1202);
  for(const [job,n] of load.init.stats.roles)assert.equal(residents.filter(r=>r.job===job).length,n,job);
});
test('地图分组索引覆盖城内外、在建和断路设施，普通日界无需重算布局',()=>{
  const c=works();
  c.build(25,345);c.build(28,285);c.build(23,284);
  const first=c.advance(1);
  assert.equal(first.mesh,undefined);assert.equal(first.waterPreview,undefined);
  const finished=c.advance(7);
  assert.deepEqual(finished.facilities.politics,[285,290,345]);
  assert.deepEqual(finished.facilities.military,[284]);
  assert.deepEqual(finished.facilities.farm,[235]);
  const cut=c.build(10,262);
  assert.equal(cut.live[285],false);
  assert.ok(cut.facilities.politics.includes(285));
  assert.equal(cut.stats.ops[28],0);
  const remove=c.build(10,285);
  assert.deepEqual(remove.facilities.politics,[290,345]);
});
