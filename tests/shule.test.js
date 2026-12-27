// SPDX-License-Identifier: MPL-2.0
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const geo=require('../src/world/geography.js').create();
const {sites,chain}=require('../src/world/antiquities.js').create(require('../src/world/render/dujiang.js').locate(geo));
const river=geo.rivers.find(r=>r.name==='疏勒水');
const depot=sites.find(s=>s.name==='河仓城');

test('河仓与玉门诸燧位于疏勒水南岸，塞墙和仓院留在陆地',()=>{
  const near=geo.river(depot.x,depot.z);
  assert.ok(near.line===river);
  assert.ok(near.distance>.6&&near.distance<1.25);
  const west=river.pts.at(-1).x;
  for(const p of [depot,...chain]){
    // The westernmost stations lie beyond the end of the mapped channel.
    if(p.x<west)continue;
    const north=river.pts.find(q=>q.x<=p.x);
    assert.ok(north.z<p.z-.4,p.name);
    assert.ok(geo.shore(p.x,p.z)>.3,p.name);
    geo.configure(p.x,p.z,2);
    assert.ok(geo.elevation(p.x,p.z)>geo.elevation(north.x,north.z),p.name);
  }
});

test('疏勒水西流，局部高程、远景及切换时的水位平滑下降',()=>{
  const start=river.pts.find(p=>p.x===540.726&&p.z===588.215);
  const end=river.pts.at(-1);
  assert.equal(end.x,499.866);
  assert.equal(end.z,587.386);
  for(const width of [.28,2.1,26,40,62]){
    let minimum=Infinity;
    for(let s=start.s;s<river.total;s+=.04){
      const {x,z,angle,width:w}=river.sample(s);
      geo.configure(x,z,width);
      const y=geo.elevation(x,z),u=Math.cos(angle)*w*.45,v=Math.sin(angle)*w*.45;
      const cross=Math.abs(geo.elevation(x+u,z-v)-geo.elevation(x-u,z+v));
      // Heights are stored to the nearest metre in each survey.
      assert.ok(cross<1,'同一断面水位差 '+cross);
      assert.ok(y<minimum+.12,'逆坡 '+x+' '+z+' '+width);
      minimum=Math.min(minimum,y);
    }
    assert.ok(minimum>988&&minimum<992);
  }
});

test('补绘的河曲不新增通行节点，酒泉至渊泉旧桥位置不变',()=>{
  const crossings=geo.crossings.filter(c=>c.riverId===river.id);
  assert.equal(crossings.length,1);
  const bridge=crossings[0],road=geo.tracks[bridge.roadId];
  assert.deepEqual([geo.towns[road.a].name,geo.towns[road.b].name],['酒泉','渊泉']);
  assert.equal(bridge.ferry,false);
  assert.ok(Math.hypot(bridge.x-697.0432,bridge.z-596.63188)<.001);
  assert.equal(geo.tracks.length,610);
  assert.equal(geo.crossings.length,479);
  assert.equal(geo.crossings.filter(c=>c.ferry).length,268);
});
