// SPDX-License-Identifier: MPL-2.0
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const geo=require('../src/world/geography.js').create();
const weir=require('../src/world/render/dujiang.js');
const {point}=weir.site(geo);

test('湔堋机位沿岷江高精度河段取景，堰头面向上游',()=>{
  const pose=weir.locate(geo);
  geo.configure(pose.x,pose.z,pose.width);
  assert.equal(geo.station.name,'都江堰');
  assert.equal(geo.highWeight,1);
  assert.ok(geo.shore(pose.x,pose.z)<-.1);
  let previous=Infinity;
  for(let z=0;z<=weir.length;z++){
    const {x}=weir.section(z),p=point(x,z);
    const river=geo.river(p.x,p.z);
    assert.equal(river.line.name,'岷江');
    const level=geo.elevation(p.x,p.z);
    assert.ok(level<=previous+.01);
    previous=level;
  }
  const head=point(0,0);
  assert.ok(geo.elevation(head.x,head.z)>previous);
});

test('分水堤两侧的护岸与散石均留在最内侧舟道之外',()=>{
  // Allow six metres for submerged riprap. banks.js places the inmost
  // lane at (0.16 - 0.047/2) times river width. Reserve half a hull, too.
  for(let z=0;z<=weir.length;z++){
    const {x,span}=weir.section(z);
    for(const side of [-1,1]){
      const p=point(x+side*(span+6),z),r=geo.river(p.x,p.z);
      assert.ok(r.distance+.003<r.width*(.16-.047/2),String(z));
      assert.ok(!geo.road(p.x,p.z,.025));
    }
  }
});
