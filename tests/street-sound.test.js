// SPDX-License-Identifier: MPL-2.0
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const sound=require('../src/world/people/sound.js');

function scene(){
  const ctx={scenic:true,distance:.01,pitch:.14,view:{width:.013},
    uniforms:{localAir:{value:{y:0,w:0}},night:{value:0}}};
  const out={mix:null,cues:[]};
  const listener=sound.create(ctx,{
    street(mix){out.mix=mix},
    play(key,gain,pan){out.cues.push({key,gain,pan})}
  });
  const residents=Array.from({length:36},()=>({look:{}}));
  function render({time=0,n=7,x=0,z=ctx.distance*1000,walk=0,activity=1,boards=false,port,market,yaw=0}={}){
    listener.begin(time);
    if(listener.active){
      if(port!=null)listener.quay(port);
      if(market!=null)listener.market({x:0,z:0,w:32,d:40},market,0,yaw);
      for(let i=0;i<n;i++)listener.person(residents[i],walk,activity,x,0,z+i,boards);
    }
    listener.finish();
    return out.mix;
  }
  return {out,ctx,render,residents};
}

test('市集由实际人群和分区共同决定，竖屏、雨雪、昼夜和拉远各自混音',()=>{
  const {render,ctx}=scene();
  assert.equal(render({n:0,market:0}),null);
  assert.equal(render({n:1}),null);
  const close=render({n:4,market:0});
  assert.equal(close.theme,'market');
  assert.ok(close.vendors>0&&close.crowd>0);
  assert.equal(close.awning,0);
  const packed=render({n:34,market:0});
  assert.ok(packed.crowd>close.crowd);
  ctx.uniforms.localAir.value.y=.88;
  const wet=render({n:4,market:0});
  assert.ok(wet.awning>0&&wet.vendors<close.vendors);
  ctx.uniforms.localAir.value.w=.88;
  assert.equal(render({n:4,market:0}).awning,0);
  ctx.uniforms.night.value=1;
  const dark=render({n:4,market:0});
  assert.equal(dark.theme,'street');
  assert.ok(dark.vendors<close.vendors);
  ctx.uniforms.night.value=0;
  ctx.view.width=.14;ctx.distance=.39;
  const wide=render({n:4,market:0});
  assert.equal(wide.theme,'market');
  assert.ok(wide.crowd>0);
  assert.equal(wide.vendors,0);
  ctx.view.width=.033;ctx.distance=.094;
  assert.equal(render({market:45,yaw:-Math.PI/2}).theme,'market');
  assert.equal(render({market:45,yaw:Math.PI/2}).theme,'street');
  ctx.view.width=1.2;
  assert.equal(render({n:34,market:0}),null);
});

test('离开摊区先退掉买卖声，空栈桥保留水声，山水远景清场',()=>{
  const {ctx,render}=scene();
  assert.equal(render({market:0}).theme,'market');
  assert.equal(render({market:26}).theme,'market');
  assert.equal(render({market:44}).theme,'street');
  assert.equal(render({market:26}).theme,'street');
  const pier=render({port:18});
  assert.equal(pier.theme,'street');
  assert.ok(pier.quay>0);
  const empty=render({n:0,port:60});
  assert.ok(empty.quay>0&&!empty.crowd&&!empty.vendors&&!empty.theme);
  assert.equal(render({n:0,port:400}),null);
  ctx.scenic=false;
  assert.equal(render({market:0}).scenic,false);
  assert.equal(render({n:8,z:155}),null);
});

test('落脚点、方位与地面控制脚步，停步、暂停、跳帧和镜头回切不补放',()=>{
  const {render,residents,out}=scene();
  residents[0].look.social={speak:.92};
  const step=(time,walk,x,extra)=>render({time,walk,x,z:3,market:0,...extra});
  assert.ok(step(1,.48,-1).pan<0);
  step(1.04,.51,-1);
  assert.equal(out.cues.length,1);
  assert.equal(out.cues[0].key,'earth');
  assert.ok(out.cues[0].pan<0);
  step(1.09,.94,2);
  assert.ok(step(1.15,1.01,2,{boards:true}).pan>0);
  assert.equal(out.cues[1].key,'boards');
  assert.ok(out.cues[1].pan>0);
  step(1.16,1.42,1);
  step(1.18,1.52,1,{activity:0});
  step(1.18,1.12,1);
  step(3,1.53,1);
  step(2.99,1.44,1);
  step(3.01,1.46,1,{n:0});
  step(3.03,1.55,1);
  assert.equal(out.cues.length,2);
});
