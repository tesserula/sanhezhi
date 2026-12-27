// SPDX-License-Identifier: MPL-2.0
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const G=require('../src/game.js');
const geo=require('../src/world/geography.js').create();
const raster=require('../src/world/raster.js');
const {load,atlas}=require('../tools/site.cjs');
const compiled=new WebAssembly.Module(load(atlas));
const create=(grid,kernel)=>raster.create(grid,kernel,G.palette,error=>{throw error});
function equal(a,b){
  // Avoid formatting a multi-megabyte assertion diff on failure.
  assert.equal(a.length,b.length);
  const bytes=v=>Buffer.from(v.buffer,v.byteOffset,v.byteLength);
  if(!bytes(a).equals(bytes(b))){
    const i=a.findIndex((x,i)=>x!==b[i]);
    assert.equal(a[i],b[i],'首处差异位于 '+i);
  }
}

test('整幅地形纹理在 Wasm 和 JS 中逐字节相同',()=>{
  const m=create(geo,raster.instantiate(compiled));
  assert.equal(m.backend,'moonbit');
  equal(m.surface(),create(geo,null).surface());
});

test('地形分块跨越海岸、湖泊和尾行，第二块出错时重建全图',()=>{
  const W=63,H=164,n=(W+1)*(H+1),towns=[];
  const earth=Int16Array.from({length:n},(_,i)=>i*29%4783-320);
  const coast=Uint8Array.from(earth,(h,i)=>i%89<5?220:i%31===1?1:0);
  for(const lakes of [[],[{},{}]]){
    const grid={W,H,towns,lakes,raw:{earth,coast}};
    const expected=create(grid,null).surface(),k=raster.instantiate(compiled);
    equal(create(grid,k).surface(),expected);
    let calls=0,errors=0;
    const broken={...k,surface(...args){
      if(++calls===2)throw Error('trap');
      const ok=k.surface(...args);
      new Uint8Array(k.memory.buffer,k.pixels(),W*4).fill(0);
      return ok;
    }};
    const m=raster.create(grid,broken,G.palette,()=>errors++);
    equal(m.surface(),expected);
    assert.equal(calls,2);assert.equal(errors,1);assert.equal(m.backend,'js');
  }
});

test('势力范围、空白区域及易主后的边界一致，重绘失败时保留归属快照',()=>{
  const js=create(geo,null),k=raster.instantiate(compiled),cities=G.create().cities;
  const ids=js.partition();
  assert.ok(ids.includes(65535));
  let fail=false,errors=0;
  const m=raster.create(geo,{...k,paint:(...args)=>fail?0:k.paint(...args)},G.palette,()=>errors++);
  equal(m.partition(),ids);
  equal(m.paint(cities),js.paint(cities));
  cities[0].f=(cities[0].f+1)%G.palette.length;
  equal(m.paint(cities),js.paint(cities));
  assert.equal(m.backend,'moonbit');
  fail=true;
  cities[1].f=cities[0].f;
  equal(m.paint(cities),js.paint(cities));
  equal(m.paint([]),js.paint([]));
  assert.equal(errors,1);assert.equal(m.backend,'js');
});

test('西部势力图可跨越零点，编号大于 255 的城池易主后仍能正确着色',()=>{
  const cities=G.create().cities;
  const map=create(geo,raster.instantiate(compiled)).political();
  const js=create(geo,null).political();
  map.draw(cities);js.draw(cities);
  equal(map.image,js.image);
  function color(t){
    const u=Math.round((t.x-map.x)*map.cols/map.width),v=Math.round((t.z-map.z)*map.rows/map.height);
    assert.ok(u>=0&&v>=0&&u<map.cols&&v<map.rows,t.name);
    const k=4*(u+v*map.cols);
    return '#'+Buffer.from(map.image.subarray(k,k+3)).toString('hex');
  }
  for(const t of geo.towns.slice(241))assert.equal(color(t),G.palette[cities[t.id].f],t.name);
  const t=geo.towns.find(t=>t.name==='泰西封');
  assert.ok(t.id>255&&t.x<0&&t.z<0);
  const original=color(geo.towns[8]);
  cities[t.id].f=0;map.draw(cities);
  assert.equal(color(t),G.palette[0]);
  assert.equal(color(geo.towns[8]),original);
});
