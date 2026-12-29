// SPDX-License-Identifier: MPL-2.0
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const T=require('../vendor/three.min.js');
const population=require('../src/world/people/models.js');
const gait=require('../src/world/people/motion.js');
const {stroll,lanes}=require('../src/world/people/paths.js');
const {shoulder,upper,lower,bone,ankle}=gait;
const raw=fs.readFileSync(require.resolve('../assets/town_mesh.bin'));
const bytes=raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength);
const models=population.decode(bytes,T);
const point=(...v)=>new T.Vector3(...v);

test('八位行人的五档网格共用关节，近景保留 UV，远景使用顶点色',()=>{
  const limits=[37000,9600,2700,800,240];
  assert.equal(models.length,8);
  assert.equal(new Set(population.maps).size,16);
  for(const key of population.maps)assert.ok(fs.statSync(require.resolve('../assets/'+key+'.webp')).size>1024);
  for(const [id,{meshes,key}] of models.entries()){
    assert.equal(key,population.cast[id].key);
    assert.equal(meshes.length,limits.length);
    for(const [level,g] of meshes.entries()){
      const {position:p,joint,normal,occlusion,uv,pigment}=g.attributes;
      const indices=g.index.array;
      assert.ok(indices.length/3<=limits[level]&&indices.length/3>limits[level]*.66);
      assert.ok(indices.every(k=>k<p.count));
      assert.equal((level<2?uv:pigment).count,p.count);
      assert.equal(level<2?pigment:uv,undefined);
      assert.equal(joint.count,p.count);
      assert.equal(occlusion.count,p.count);
      g.computeBoundingBox();
      const {min,max}=g.boundingBox;
      assert.ok(min.y>=-.01&&min.y<.08&&max.y>=1.61&&max.y<1.8,key);
      const n=point();
      for(let i=0;i<p.count;i++){
        assert.ok(Math.abs(n.fromBufferAttribute(normal,i).length()-1)<.009);
        assert.ok(joint.getX(i)<=bone.hand+1&&joint.getY(i)<=bone.hand+1);
        assert.ok(occlusion.getX(i)>=0);
      }
      const a=point(),b=point(),c=point();
      for(let i=0;i<indices.length;i+=3){
        a.fromBufferAttribute(p,indices[i]);
        b.fromBufferAttribute(p,indices[i+1]).sub(a);
        c.fromBufferAttribute(p,indices[i+2]).sub(a);
        assert.ok(b.cross(c).lengthSq()>0,'退化三角形 '+g.name);
      }
    }
  }
});

test('损坏的网格、关节采样或角色次序不能混进场景',()=>{
  assert.throws(()=>population.decode(bytes.slice(0,-2),T));
  const extended=new Uint8Array(bytes.byteLength+8);
  extended.set(raw);
  assert.throws(()=>population.decode(extended.buffer,T),/长度/);
  for(const [a,b,re] of [['"version":1','"version":0',/版本/],['"commoner"','"merchant"',/资料/],
    ['"contact"','"missing"',/资料/],['"offset":0','"offset":2',/网格/]]){
    const corrupt=Buffer.from(raw),at=corrupt.indexOf(a);
    assert.ok(at>0);
    corrupt.write(b,at);
    assert.throws(()=>population.decode(corrupt.buffer,T),re);
  }
});

test('足跟至趾尖的支撑跟随每双鞋底，上下坡不穿入地面，抬腿时脚尖离地',()=>{
  const rig=gait.rig(T),v=point();
  for(const [id,actor] of models.entries()){
    const {position,joint}=actor.meshes[0].attributes,feet=[[],[]];
    for(let i=0;i<position.count;i++){
      const side=joint.getY(i)-bone.foot;
      if(feet[side]&&joint.getZ(i)===255)feet[side].push(point().fromBufferAttribute(position,i));
    }
    for(const grade of [-.15,0,.15])for(const length of [.86,1.24]){
      const look={...population.cast[id],grade};
      for(let i=0;i<64;i++){
        const phase=i/64;
        const m=rig.pose(look,phase,length,5,3,false,1,actor.contact);
        for(const side of [0,1]){
          const t=(phase+side*.5)%1,foot=m[bone.foot+side];
          let low=Infinity;
          for(const p of feet[side]){
            v.copy(p).applyMatrix4(foot);
            low=Math.min(low,v.y-v.z*grade);
          }
          assert.ok(low>=0&&low<.08,actor.key);
          if(t<=.56)assert.ok(low<.0026,'支撑足悬空 '+actor.key);
          if(t>.71&&t<.82)assert.ok(low>.035,'回摆足拖地 '+actor.key);
          const pivot=point((side*2-1)*.092,ankle,0);
          assert.ok(pivot.clone().applyMatrix4(foot).distanceTo(pivot.applyMatrix4(m[bone.calf+side]))<.0005);
        }
      }
    }
  }
});

test('一整步首尾姿态连续，手掌、伞柄、提篮、肩带和担箩跟随同一帧',()=>{
  const rig=gait.rig(T),contact=models[2].contact;
  const row=gait.count*12,out=new Float32Array(row*2);
  for(const prop of ['market','porter','bundle','yoke']){
    const look={...population.cast[2],[prop]:true};
    for(let i=0;i<=24;i++){
      const m=rig.pose(look,i/24,1.19,7,13,prop==='market',1,contact);
      if(!i||i===24)rig.pack(out,i===0?0:row);
      for(const j of [0,1]){
        const s=j*2-1,hand=m[bone.hand+j];
        if(prop==='market'){
          const grip=point(.183*s,shoulder-upper-lower-.082,.01).applyMatrix4(hand);
          assert.ok(grip.distanceTo(point().applyMatrix4(m[j?bone.cover:bone.bag]))<1e-6);
        }else{
          if(prop==='yoke'){
            const knot=point(.158,1.36,s*.92);
            assert.ok(knot.clone().applyMatrix4(m[bone.chest]).distanceTo(knot.applyMatrix4(m[bone.panier+j]))<1e-6);
            if(!j)continue;
          }
          const [x,y,z]=gait.grips[prop],handle=point(s*x,y,z).applyMatrix4(m[bone.chest]);
          const grip=point(.181*s,shoulder-upper-lower-.081,.01).applyMatrix4(hand);
          assert.ok(grip.distanceTo(handle)<1e-6);
        }
      }
    }
    for(let i=0;i<row;i++)assert.ok(Math.abs(out[i]-out[i+row])<1e-6);
  }
});

test('车辕和犁柄在路面坐标系中固定，随行人的身高和坡向反解双臂',()=>{
  const rig=gait.rig(T),actor=models[0];
  for(const [task,[x,y,z]] of Object.entries(gait.handles)){
    for(const scale of [.944,1,1.101])for(const grade of task==='cart'?[-.28,0,.28]:[0]){
      const w=scale*.971,look={task,grade,handle:[x/w,y/scale,z/scale]};
      for(let i=0;i<24;i++){
        const m=rig.pose(look,i/24,1.11,6,37,false,1,actor.contact);
        for(const j of [0,1]){
          const s=2*j-1;
          const hand=point(.181*s,shoulder-upper-lower-.081,.01)
            .applyMatrix4(m[bone.hand+j]).multiply(point(w,scale,scale));
          const handle=point(s*x,y,z).applyEuler(new T.Euler(-Math.atan(grade),0,0));
          const error=hand.distanceTo(handle);
          assert.ok(error<.002,task+' '+scale+' '+grade+' '+error);
        }
      }
    }
  }
});

function walker(id,x,z,angle,extra={}){
  return {x,z,angle,length:24,phase:0,speed:1,who:{id,height:1,stride:1.12,look:{}},...extra};
}
test('行人避让可重复，天气只改变持伞，摊主不被挤走，桥上桥下各行其道',()=>{
  const solve=lanes(),a=walker(1,.2,0,0),b=walker(2,.2,0,Math.PI);
  function run(t,rain){
    for(const o of [a,b])stroll(o,t,rain);
    solve([a,b]);
    return [a.px,a.pz,b.px,b.pz];
  }
  const expected=run(12,0);
  assert.ok(!a.cover&&!b.cover);
  let last;
  for(let i=-120;i<=120;i++){
    const [x,z,X,Z]=run(12+i/60,1);
    assert.ok(Math.hypot(x-X,z-Z)>.67);
    if(last)assert.ok(Math.hypot(x-last.x,z-last.z)<.042);
    last={x,z};
  }
  assert.deepEqual(run(12,1),expected);
  assert.ok(a.cover&&b.cover);
  a.stall=0;run(12,.2);
  assert.equal(a.px,.2);assert.equal(a.pz,0);assert.equal(a.activity,0);
  a.floor=2.7;b.floor=0;run(12,.4);
  assert.equal(a.px,b.px);assert.equal(a.pz,b.pz);
});
test('栈道反向行走时翻转坡度，折返没有位置或朝向跳变',()=>{
  const path=[{x:0,z:0,y:0},{x:3,z:4,y:.5}];
  for(const dir of [1,-1]){
    const o=walker(3,0,0,0,{length:5,speed:dir,lane:0,path});
    stroll(o,2.5,1);
    assert.equal(o.who.look.grade,dir*.1);
    assert.ok(Math.abs(o.level-.261)<1e-6&&!o.cover);
  }
  const o=walker(4,0,0,0);
  for(const end of [24,48]){
    stroll(o,end-.0001,0);
    const {px,pz,yaw}=o;
    stroll(o,end+.0001,0);
    assert.ok(Math.hypot(o.px-px,o.pz-pz)<.0001);
    assert.ok(Math.cos(o.yaw-yaw)>.99999);
  }
});
