// SPDX-License-Identifier: MPL-2.0
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const geo=require('../src/world/geography.js').create();
const ports=require('../src/world/ports.js');
const framing=require('../src/world/framing.js');
const sites=ports.chart(geo);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

test('港津名录、各城与三段海峡航线对应，泊位与航道分开',()=>{
  assert.equal(sites.length,50);
  assert.equal(sites.filter(p=>!p.sea).length,36);
  assert.equal(sites.filter(p=>p.sailing.length).length,35);
  assert.equal(new Set(sites.map(p=>p.name)).size,sites.length);
  assert.equal(new Set(sites.map(p=>p.town)).size,48);
  assert.equal(new Set(sites.flatMap(p=>p.berths.map(a=>a.type))).size,10);
  assert.deepEqual(new Set(sites.map(p=>p.kind)),new Set(Object.keys(ports.kinds)));
  for(const [id,p] of sites.entries()){
    assert.equal(p.id,id);
    assert.equal(geo.towns[p.town].name,p.city,p.name);
    assert.equal(p.berths.length,3);
    assert.equal(new Set(p.berths.map(a=>a.type)).size,3);
    for(const other of sites)if(other!==p)assert.ok(distance(p,other)>1.48,p.name);
    assert.ok(Math.abs(distance(p,ports.point(p,30,40))-.05)<1e-9);
    assert.ok(ports.occupies(p,p.x,p.z));
    const outside=ports.point(p,p.radius+10,0);
    assert.ok(!ports.occupies(p,outside.x,outside.z));
  }
  for(const path of geo.tracks.filter(o=>o.sea)){
    const pair=sites.filter(o=>o.route===path.id);
    assert.deepEqual(new Set(pair.map(o=>o.town)),new Set([path.a,path.b]));
    for(const p of pair){
      const q=path.sample(path.a===p.town?path.sea.start:path.sea.end);
      assert.equal(p.kind,'strait');
      assert.ok(distance(p,q)<2,p.name);
      assert.equal(ports.level(geo,p),0);
    }
  }
});

test('内河泊位在水中，仓场在陆地，转弯处仍留出过船间隔',()=>{
  for(const p of sites.filter(a=>!a.sea)){
    geo.configure(p.x,p.z,.21);
    assert.ok(p.s>0&&p.s<geo.rivers[p.river].total,p.name);
    const height=ports.level(geo,p);
    for(const berth of p.berths)for(const u of [-15,0,15]){
      const a=ports.point(p,berth.x+u,berth.edge+1);
      const b=ports.point(p,berth.x+u,-18);
      assert.ok(geo.shore(a.x,a.z)<-.009,p.name);
      assert.ok(geo.shore(b.x,b.z)>.014,p.name);
      assert.ok(Math.abs(geo.surface(a.x,a.z)-geo.exaggeration*.00188-height)<.0005,p.name);
    }
    const route=ports.approach(geo,p);
    assert.ok(route.every(a=>geo.shore(a.x,a.z)>.008),p.name);
    const offset=p.side*.337;
    assert.equal(ports.channel([p],p.s,p.width,-offset),-offset);
    assert.equal(ports.channel([p],p.s+.3,p.width,offset),offset);
    const near=ports.channel([p],p.s,p.width,offset);
    assert.ok(Math.sign(near)===p.side&&Math.abs(near)<=Math.abs(offset));
    assert.ok((.5-Math.abs(near))*p.width*1000>p.reach+16,p.name);
    if(!p.sailing.length)continue;
    for(let i=0;i<200;i+=.86){
      const boat=ports.passage(p,i),pos=ports.point(p,boat.x,boat.z);
      const river=geo.river(pos.x,pos.z);
      assert.equal(river.line.id,p.river,p.name);
      assert.ok(river.width*.5-river.distance>.03,p.name);
      const lane=ports.channel([p],river.s,river.width,offset);
      assert.ok(river.distance-Math.abs(lane)*river.width>.014,p.name);
    }
  }
});

test('绕港船匀速转弯且相互避让，循环和长时间运行没有位置跳变',()=>{
  const p=sites.find(p=>p.kind==='sea');
  for(const base of [0,126.92,36000])for(let i=0;i<4000;i++){
    const t=base+i*.054;
    const a=ports.passage(p,t),b=ports.passage(p,t+.01),c=ports.passage(p,t,1);
    assert.ok(Math.abs(distance(a,b)-.0213)<1e-6);
    assert.ok(Math.cos(a.angle-b.angle)>.99999);
    assert.ok(distance(a,c)>55&&a.z>p.reach+27);
    assert.ok((b.x-a.x)*Math.sin(a.angle)+(b.z-a.z)*Math.cos(a.angle)>.02129);
  }
});

test('斜渡两端沿河岸放置，兼容模式和战役视距不受近景机位影响',()=>{
  let count=0;
  for(const o of geo.crossings.filter(o=>o.ferry))for(const dir of [-1,1]){
    const p=ports.ferry(geo,o,dir);
    if(!p)continue;
    count++;
    for(const u of [-8,0,8]){
      const berth=ports.point(p,u,29);
      assert.ok(geo.shore(berth.x,berth.z)<0);
    }
  }
  assert.ok(count>500);
  const p=sites[0];
  const a=framing.limits(p,16/9),b=framing.limits(p,16/9,false,1);
  assert.equal(a.max,b.max);
  assert.ok(a.min>.085&&b.min<.013);
});
