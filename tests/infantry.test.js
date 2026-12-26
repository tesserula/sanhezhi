// SPDX-License-Identifier: MPL-2.0
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const T=require('../vendor/three.min.js');
const {battleAnatomy}=require('../src/battle/rig.js');
const {infantryMesh,infantryData,infantryBind}=require('../src/battle/infantry.js');
function load(name){
  const bytes=fs.readFileSync(path.join(__dirname,'..',name));
  return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length);
}
const source=(name='infantry')=>load('assets/battle_'+name+'_mesh.bin');
test('步卒网格使用完整的 Mixamo 骨架，关节权重和索引有效',()=>{
  const data=source(),{g,bones}=infantryMesh(T,data);
  assert.equal(g.index.count/3,18556);
  assert.ok(g.index.array.every(i=>i<g.attributes.position.count));
  assert.equal(bones.length,56);
  assert.ok(bones.every(b=>b.parent>=-1&&b.parent<bones.length));
  assert.ok(g.attributes.joints.array.every(j=>j<bones.length));
  assert.throws(()=>infantryMesh(T,data.slice(0,-1)),/不完整/);
});
// Only the offline importer produces the reference clips. The game and
// its public test fixtures ship the rig without the animation library.
const clips='docs/meshy-field-kit/infantry-motions.bin';
if(fs.existsSync(path.join(__dirname,'..',clips)))test('本机导入的七段动作逐帧匹配步卒骨架',()=>{
  const {bones}=infantryMesh(T,source());
  const motions=load(clips);
  const {meta,start}=infantryData(motions);
  assert.equal(meta.bones,bones.length);
  assert.equal(meta.fps,60);
  assert.equal(meta.clips.length,7);
  const count=meta.clips.reduce((sum,c)=>sum+c.count,0);
  assert.equal(motions.byteLength-start,count*bones.length*12*2);
});
test('近景版保留 FBX 骨架，32 位索引可寻址完整网格',()=>{
  const data=source('sentinel'),{g,bones}=infantryMesh(T,data);
  assert.deepEqual(bones,infantryMesh(T,source()).bones);
  assert.equal(g.index.count/3,131991);
  assert.equal(g.attributes.position.count,103269);
  assert.ok(g.index.array instanceof Uint32Array);
  assert.ok(g.index.array.some(i=>i>65535));
  assert.ok(g.index.array.every(i=>i<g.attributes.position.count));
  assert.ok(g.attributes.joints.array.every(j=>j<bones.length));
  assert.throws(()=>infantryMesh(T,data.slice(0,-1)),/不完整/);
});
test('弓兵两档网格共用骨架，原始权重有效，索引未截断',()=>{
  const high=infantryMesh(T,source('archer')),mid=infantryMesh(T,source('archer_mid'));
  assert.equal(high.g.index.count/3,131992);
  assert.equal(mid.g.index.count/3,19499);
  assert.equal(high.bones.length,17);
  assert.deepEqual(high.bones,mid.bones);
  for(const {g,bones} of [high,mid]){
    assert.ok(g.index.array.every(i=>i<g.attributes.position.count));
    const {joints,weights}=g.attributes;
    for(let i=0;i<weights.array.length;i+=4){
      let sum=0;
      for(let j=i;j<i+4;j++){
        assert.ok(joints.array[j]<bones.length);
        if(!weights.array[j])assert.equal(joints.array[j],0);
        sum+=weights.array[j];
      }
      assert.equal(sum,255);
    }
  }
});
test('步卒和弓兵各档使用同一副骨架，远景保留原件服饰颜色',()=>{
  for(const name of ['sentinel','archer']){
    const high=infantryMesh(T,source(name));
    const mid=infantryMesh(T,source(name+'_mid'));
    const far=infantryMesh(T,source(name+'_far'));
    assert.equal(mid.g.index.count/3,19499);
    assert.equal(far.g.index.count/3,1550);
    assert.ok(mid.g.attributes.uv);
    assert.ok(!far.g.attributes.uv);
    const color=far.g.attributes.bfAlbedo;
    assert.equal(color.count,far.g.attributes.position.count);
    assert.ok(color.normalized&&color.itemSize===4);
    for(const {g,bones} of [mid,far]){
      assert.deepEqual(bones,high.bones);
      assert.ok(g.index.array.every(i=>i<g.attributes.position.count));
      assert.ok(g.attributes.joints.array.every(i=>i<bones.length));
    }
  }
});

for(const name of ['infantry','sentinel','sentinel_mid','archer','archer_mid'])test(name+' 绑定后蒙皮权重归一，肘膝对齐，双手包住各自握点',()=>{
  const archer=name.startsWith('archer');
  const model={...infantryMesh(T,source(name)),archer},fit=infantryBind(T,model);
  const {joints,weights,position}=model.g.attributes;
  const bone=name=>new T.Vector3(...model.bones.find(b=>b.name===name).at);
  const V=a=>new T.Vector3(...a);
  for(let i=0;i<weights.count;i++){
    let sum=0;
    for(let k=0;k<4;k++){
      sum+=weights.array[i*4+k];assert.ok(joints.array[i*4+k]<20);
    }
    assert.equal(sum,255);
  }
  if(archer){
    const release=model.g.attributes.bfRelease;
    let fingers=0;
    for(let i=0;i<position.count;i++){
      const span=new T.Vector3().fromBufferAttribute(release,i).length();
      if(span>0){
        assert.equal(joints.getX(i),14);
        assert.ok(span<.18);
        fingers++;
      }
    }
    assert.ok(fingers>40);
  }
  for(const kind of archer?['archer']:['sword','spear']){
    const pose=battleAnatomy().pivots(kind),bind=fit(pose);
    assert.ok(bind.every(m=>m.elements.every(Number.isFinite)));
    for(const [i,side] of ['Left','Right'].entries()){
      const pivot=s=>V(pose[s+side[0]]);
      for(const [name,joint,a,b] of [['ForeArm','elbow',3,9],['Leg','knee',1,7]]){
        for(const id of [a+i,b+i]){
          assert.ok(bone(side+name).applyMatrix4(bind[id]).distanceTo(pivot(joint))<1e-5);
        }
      }
      const span=new T.Box3(),v=new T.Vector3();
      for(let k=0;k<position.count;k++){
        if(joints.getX(k)===13+i&&weights.getX(k)>.99)
          span.expandByPoint(v.fromBufferAttribute(position,k).applyMatrix4(bind[13+i]));
      }
      assert.ok(span.containsPoint(pivot('hand')));
      assert.ok(span.getSize(v).length()<.26);
    }
  }
});
