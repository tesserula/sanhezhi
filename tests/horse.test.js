// SPDX-License-Identifier: MPL-2.0
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const T=require('../vendor/three.min.js');
const {battleHorseMesh,battleHorse}=require('../src/battle/horse.js');
const {battleRig}=require('../src/battle/rig.js');
const {battleMotion}=require('../src/battle/motion.js');
const raw=fs.readFileSync(require.resolve('../assets/battle_horse_mesh.bin'));
const bytes=raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength);
const levels=battleHorseMesh(T,bytes);
const V=(...p)=>new T.Vector3(...p);

test('战马三档使用同一体型，每片三角形都留在对应表面',()=>{
  assert.throws(()=>battleHorseMesh(T,bytes.slice(0,-1)),/不完整/);
  for(const [lod,limit,edge] of [['close',110000,.23],['mid',20000,.35],['far',2500,.52]]){
    const g=levels[lod],{position:p,normal,uv,coatColor}=g.attributes;
    assert.ok(g.index.count/3<=limit&&g.index.count/3>limit*.8);
    assert.equal((lod==='far'?coatColor:uv).count,p.count);
    g.computeBoundingBox();
    const size=g.boundingBox.getSize(V());
    assert.ok(Math.abs(size.y-1.93)<.014&&Math.abs(size.z-2.12)<.026);
    const a=V(),b=V(),idx=g.index.array;
    for(let i=0;i<p.count;i++)assert.ok(Math.abs(a.fromBufferAttribute(normal,i).length()-1)<.012);
    // A stale index after vertex reordering used to join the flank to
    // the switch of the tail. A bounding box alone cannot catch this.
    for(let i=0;i<idx.length;i++){
      a.fromBufferAttribute(p,idx[i]);b.fromBufferAttribute(p,idx[i%3===2?i-2:i+1]);
      assert.ok(a.distanceToSquared(b)<edge*edge);
    }
  }
});

test('各档马腹与尾毛独立于后腿，四蹄刚性着地，口衔随头',()=>{
  for(const g of Object.values(levels)){
    const {position:p,horseSkin:h}=g.attributes;
    const heights=[Infinity,Infinity,Infinity,Infinity],joints=new Set();
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i),joint=h.getX(i);
      assert.ok(joint<=14&&h.getY(i)<=14);
      joints.add(joint);
      if(Math.abs(z)<.22&&y<1.04){assert.equal(joint,0);assert.equal(h.getZ(i),0)}
      if(z>.768&&y<.84)assert.equal(joint,6);
      if(z<-.92)assert.equal(joint,5);
      if(y>.08)continue;
      const leg=(z>0?2:0)+(x>0?1:0);
      assert.equal(joint,11+leg);assert.equal(h.getZ(i),0);
      assert.ok(Math.abs(Math.abs(x)-.15)<.075&&Math.abs(z-(leg<2?-.5:.517))<.106);
      heights[leg]=Math.min(heights[leg],y);
    }
    assert.equal(joints.size,15);
    assert.ok(heights.every(y=>Math.abs(y)<.008));
  }
});

test('站立承重时前腿伸直，快跑摆腿屈膝，落蹄点与地形一致',()=>{
  const m=battleMotion(),a=m.body('rider',0,0,1.15,.44,1.1),rig=battleRig(T);
  const order={order:'charge',state:'steady',fatigue:10,engaged:false,ammo:0};
  function point(id,x,y,z){
    const data=rig.texture.image.data,k=((a.row+1)*rig.slots+id)*12;
    return V(...[0,1,2].map(i=>data[k+i]*x+data[k+i+4]*y+data[k+i+8]*z+data[k+4*i+3]));
  }
  let fold=0,plants=0;
  const ground=(x,z)=>z*.068;
  for(let j=0;j<132;j++){
    m.begin();m.set(a,Math.max(0,j-6)*.23,0,0,order);
    m.step(1/60,j/60);a.near=true;a.y=ground(a.x,a.z);
    rig.update(m.bodies,j/60,1/60,ground);
    for(let i=0;i<4;i++){
      const x=i%2?.15:-.15,front=i<2,toe=point(i+11,x,.075,front?-.5:.517);
      assert.ok(toe.distanceTo(a.rig.feet[i])<1e-5);
      if(a.rig.planted&(1<<i)){
        assert.ok(Math.abs(toe.y-.075-ground(0,toe.x))<1e-5);plants++;
      }
      if(!front)continue;
      const knee=point(i+1,x,.56,-.5),hip=point(i+1,x,1,-.46);
      const deviation=knee.distanceTo(hip.lerp(toe,.475));
      if(j<6)assert.ok(deviation<.022);
      if(toe.y>.19)fold=Math.max(fold,deviation);
    }
  }
  assert.ok(fold>.22&&plants>60);
});

test('马身挂接后只绘制一份鞍具，沿用骑兵实例、动画和倒地姿势',()=>{
  const rig=battleRig(T);
  const horses=battleHorse(T,{rig,rigGLSL:()=>'',clock:{value:0}},levels,[new T.Texture(),new T.Texture(),new T.Texture()]);
  const g=new T.BufferGeometry();
  g.setIndex([0,1,2,0,2,3]);g.userData.tackStart=3;g.setDrawRange(0,3);
  for(const key of ['anim','action','bfFade'])g.setAttribute(key,new T.InstancedBufferAttribute(new Float32Array(12),4));
  const tack=new T.InstancedMesh(g,new T.MeshBasicMaterial(),3);
  tack.instanceColor=new T.InstancedBufferAttribute(new Float32Array(9),3);
  tack.count=2;tack.frustumCulled=false;
  const mount=horses.attach(tack,'far');
  assert.deepEqual(tack.geometry.drawRange,{start:3,count:3});
  assert.equal(mount.count,2);
  assert.equal(mount.instanceColor,tack.instanceColor);
  assert.equal(mount.instanceMatrix,tack.instanceMatrix);
  assert.equal(mount.frustumCulled,false);
  for(const key of ['anim','action','bfFade'])assert.equal(mount.geometry.attributes[key],g.attributes[key]);
  horses.dispose();rig.texture.dispose();rig.rest.dispose();
});
