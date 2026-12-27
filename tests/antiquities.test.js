// SPDX-License-Identifier: MPL-2.0
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {create,coordinates}=require('../src/world/geography.js');
const {locate}=require('../src/world/render/dujiang.js');
const {describe,pose,routes,create:directory}=require('../src/world/antiquities.js');
const geo=create(),{sites,chain,all}=directory(locate(geo));

test('城外遗迹有独立地望、史料与关联城池，书签不占用城池编号',()=>{
  assert.equal(sites.length,8);
  assert.equal(chain.length,16);
  assert.equal(new Set(all.map(a=>a.name)).size,23);
  assert.equal(all.filter(a=>a.name==='马圈湾').length,1);
  for(const a of all){
    assert.equal(a.i,sites[a.i].i);
    assert.ok(!geo.towns.some(t=>t.name===a.name));
    assert.ok(geo.towns.some(t=>t.name===a.city),a.name);
    assert.ok(a.note&&a.inference&&a.source[0]&&new URL(a.source[1]).protocol==='https:');
    if(a.id!=='water'){
      assert.ok(geo.shore(a.x,a.z)>a.radius,a.name);
      assert.ok(geo.townDistance(geo.nearest(a.x,a.z),a.x,a.z)>a.radius);
    }
    for(const aspect of [.47,1.66,2.3]){
      const close=pose(a,false,aspect),wide=pose(a,true,aspect);
      assert.ok(wide.width>close.width);
      for(const c of [close,wide,pose(a,false,aspect,true)]){
        assert.ok(Object.values(c).every(Number.isFinite),a.name);
        assert.ok(c.width>0&&c.elevation>.128);
      }
      if(a.study)assert.ok(pose(a,false,aspect,true).width<close.width);
    }
  }
});

test('悬泉置沿用申遗位置，三座汉陵按咸阳原东西次序排列',()=>{
  const station=sites.find(a=>a.id==='relay');
  const {lon,lat}=coordinates(station.x,station.z);
  assert.ok(Math.abs(lon-(95+19/60+46/3600))<.00001);
  assert.ok(Math.abs(lat-(40+15/60+53/3600))<.00001);
  const hills=sites.filter(a=>a.hills).sort((a,b)=>a.x-b.x);
  assert.deepEqual(hills.map(a=>a.name),['茂陵','长陵','阳陵']);
  assert.equal(hills[1].hills[1][0]-hills[1].hills[0][0],250);
  assert.ok(hills.every(a=>a.hills.every(([, ,w,d,h,tx,tz])=>tx<w&&tz<d&&h>30)));
});

test('许城东南在建安元年换为屯田仓院，回到早期剧本时名称恢复',()=>{
  const a=sites.find(a=>a.id==='farm'),t=geo.towns.find(t=>t.name==='许昌');
  assert.ok(a.x>t.x&&a.z>t.z);
  for(const year of [184,196,219,195]){
    const current=describe(a,year);
    assert.equal(current.name,year<196?'颍川田庄':'许下屯田');
    assert.equal(current.x,a.x);
    assert.equal(current.z,a.z);
  }
});

test('路名与战役道路共享几何，仅在考证路段标注井陉与太行陉',()=>{
  const records=routes(geo);
  assert.equal(records.size,23);
  assert.equal(new Set([...records.values()].map(a=>a.name)).size,11);
  for(const [line,{name,start,end}] of records){
    assert.ok(geo.tracks.includes(line)&&!line.sea);
    assert.ok(start>=0&&end<=line.total&&start<end,name);
    if(name==='井陉道'||name==='太行陉')assert.ok(end-start<line.total*.4);
  }
  for(const [id,name] of [[13,'崤函道'],[39,'褒斜道'],[9,'武关道'],[406,'金牛道'],[457,'河西驿路']]){
    assert.equal(records.get(geo.tracks[id]).name,name);
  }
  assert.ok(!records.has(geo.tracks[111]));
});
