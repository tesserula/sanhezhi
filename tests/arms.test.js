// SPDX-License-Identifier: MPL-2.0
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const T=require('../vendor/three.min.js');
const {battleAnatomy,battleRig}=require('../src/battle/rig.js');
const {battleMotion}=require('../src/battle/motion.js');
const {armoryData,armorySlots,armoryMesh,battleArmory}=require('../src/battle/equipment.js');
const raw=fs.readFileSync(require.resolve('../assets/battle_arms_mesh.bin'));
const bytes=raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength);
const parts=armoryData(bytes),{pivots}=battleAnatomy();
const V=(...args)=>new T.Vector3(...args);

test('刀盾矛两档网格各自使用图集中的正确区域，拒绝截断的数据',()=>{
  assert.equal(parts.size,6);
  for(const name of ['shield','saber','spearhead']){
    const high=parts.get(name+'-high'),mid=parts.get(name+'-mid');
    assert.ok(high.index.length>mid.index.length);
    for(const p of [high,mid]){
      assert.ok(p.index.every(i=>i<p.count));
      for(let i=0;i<p.count;i++){
        const u=p.uv[2*i]/65535,v=p.uv[2*i+1]/65535;
        assert.ok(name==='shield'?u<2/3:u>2/3);
        if(name!=='shield')assert.ok(name==='saber'?v<.5:v>.5);
      }
    }
  }
  assert.throws(()=>armoryData(bytes.slice(0,-1)),/不完整/);
});
function vertex(rig,row,id,{x,y,z}){
  const i=(row*rig.slots+id)*12,d=rig.texture.image.data;
  return V(d[i]*x+d[i+4]*y+d[i+8]*z+d[i+3],
    d[i+1]*x+d[i+5]*y+d[i+9]*z+d[i+7],
    d[i+2]*x+d[i+6]*y+d[i+10]*z+d[i+11]);
}

test('从实际网格取刃尖，核对挥刀、换刀、突刺和收回时的接触位置',()=>{
  const rig=battleRig(T),order={order:'attack',state:'steady',fatigue:10,engaged:true,ammo:0};
  const dt=1/60;
  for(const kind of ['sword','archer','spear','rider']){
    const m=battleMotion(),P=pivots(kind),slots=armorySlots(T,kind,P);
    const weapon=slots.at(-1),hand=V(...P.handR);
    assert.equal(weapon.limb,kind==='archer'?22:5);
    const tips=[false,true].map(detail=>{
      const g=armoryMesh(T,parts,slots,detail),{position,limb}=g.attributes;
      assert.ok(g.index.array.every(i=>i<position.count));
      const dir=V(0,1,0);
      if(weapon.name==='saber')dir.applyAxisAngle(V(1,0,0),-.55);
      const v=V(),tip=V();let best=0;
      for(let i=0;i<position.count;i++)if(limb.getX(i)===weapon.limb){
        v.fromBufferAttribute(position,i).sub(hand);
        const distance=v.dot(dir);
        if(distance>best){tip.copy(v).add(hand);best=distance}
      }
      return tip;
    });
    const a=m.body(kind,0,0,1.15,.31,.2),b=m.body('sword',1,0,1.17,.16,.62);
    const gap=kind==='rider'?2.67:kind==='spear'?2.42:1.61;
    for(let j=0;j<145;j++){
      m.begin();m.set(a,0,0,0,order);m.set(b,gap,.12,Math.PI,order);
      m.step(dt,j*dt);rig.update(m.bodies,j*dt,dt);
      const r=a.rig,target=r.right.clone().addScaledVector(r.dir,r.exposed);
      for(const tip of tips){
        const err=vertex(rig,a.row,weapon.limb,tip).distanceTo(target);
        assert.ok(err<.0012,kind+' frame '+j+' error '+err);
      }
      if(r.shield){
        assert.equal(slots[0].limb,6);
        assert.ok(vertex(rig,a.row,6,V(...P.handL)).distanceTo(r.left)<1e-5);
      }
    }
  }
});

test('装备共享实例、动作和几何数据，士兵替换后依然保留握把和枪杆',()=>{
  const troops={pivots},factory=battleArmory(T,troops,parts,Array.from({length:4},()=>new T.Texture()));
  const bind=first=>{
    const g=new T.BufferGeometry();g.userData.replaceStart=258;g.setDrawRange(first,360-first);
    for(const name of ['anim','action','bfFade'])g.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(8),4));
    const man=new T.InstancedMesh(g,new T.MeshBasicMaterial(),2);
    const gear=factory.attach(man,'spear',false,'#236744');
    assert.equal(man.geometry.drawRange.start,first);assert.equal(man.geometry.drawRange.count,258-first);
    assert.equal(gear.instanceMatrix,man.instanceMatrix);
    for(const k of ['action','anim','bfFade'])assert.equal(gear.geometry.attributes[k],g.attributes[k]);
    return gear;
  };
  const a=bind(0),b=bind(93);
  assert.equal(a.geometry.index,b.geometry.index);
  assert.equal(a.material,b.material);assert.equal(a.customDepthMaterial,b.customDepthMaterial);
  factory.dispose();
});
