// SPDX-License-Identifier: MPL-2.0
'use strict';
// CPU replay of the default Tianshui drill using the renderer's real
// history, layout and casualty logic. No GPU or browser scheduling.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const G=require('../src/game.js');
const {liveBattle,battleRanks}=require('../src/battle/simulation.js');
const {battleActors}=require('../src/battle/actors.js');
const {battleKernel,createBattleMotion}=require('../src/battle/engine.js');
const {root,field}=require('./site.cjs');
const compiled=new WebAssembly.Module(fs.readFileSync(path.join(root,field)));

function drill(kernel,finish=()=>{}){
  const cities=G.create().cities,army=cities.find(c=>c.name==='汉中'),city=cities.find(c=>c.name==='天水');
  const engine=liveBattle({player:army.f,seed:372,sequence:0},G.officers,G.factions,finish);
  if(kernel)engine.useKernel(kernel);
  engine.begin({from:army.id,to:city.id,f:army.f,n:10000,morale:army.morale,hero:army.hero,units:{}},city);
  for(const [i,x,y] of [[0,43,43],[1,43,57],[2,39,50],[3,43,34]]){
    const ids=['a'+i];
    engine.command({command:'move',ids,x,y});
    engine.command({command:i===3?'charge':'attack',ids,target:'d'+(i===2?1:i)});
  }
  engine.command({command:'select',id:'a3'});
  engine.command({command:'start'});
  return engine;
}

function setup(useMoon,withRig){
  const kernel=useMoon?battleKernel(compiled):null;
  if(useMoon)assert.ok(kernel);
  const motion=createBattleMotion(kernel,error=>{throw error});
  const rig=withRig&&require('../src/battle/rig.js').battleRig(require('../vendor/three.min.js'));
  if(rig)rig.useKernel(kernel,error=>{throw error});
  const floor=(x,z)=>Math.sin(x*.12)+.5*Math.cos(z*.09);
  const units=new Map(),actors=battleActors(units);
  const times=[];
  function snapshot(battle){
    for(const u of battle.groups){
      if(!units.has(u.id)){
        const seed=actors.seedFor(u),cav=u.type==='cavalry';
        // Appearance selection is irrelevant here. Keep stable seeds for
        // strike timing and make both solvers see exactly the same input.
        const faces=Float32Array.from({length:battleRanks(u).cap},(_,i)=>actors.hash(i*.37+seed));
        units.set(u.id,{seed,kind:cav?'rider':u.type,cav,leader:cav,faces,actors:[],history:[],
          speed:0,x:u.x,y:u.y,px:u.x,py:u.y});
      }
      const view=units.get(u.id);
      view.unit=u;
      actors.capture(view,u,battle.elapsed,false);
    }
  }
  function step(now,dt){
    motion.begin();
    for(const view of units.values())actors.gather(view,motion,dt,now,false);
    let start=performance.now();
    motion.step(dt,now,false);
    if(rig){
      const focus=motion.bodies[0];
      for(const a of motion.bodies){
        a.y=floor(a.x,a.z);
        a.near=!!a.leader||(a.x-focus.x)**2+(a.z-focus.z)**2<24*24;
      }
      start=performance.now();
      rig.update(motion.bodies,now,dt,floor,()=>{});
    }
    times.push(performance.now()-start);
  }
  return {motion,snapshot,step,times,rig};
}

function compare(a,b){
  const left=a.motion.bodies,right=b.motion.bodies;
  assert.equal(left.length,right.length);
  for(let i=0;i<left.length;i++){
    const p=left[i],q=right[i];
    if(p.x!==q.x||p.z!==q.z||p.h!==q.h||p.vx!==q.vx||p.vz!==q.vz||
      p.beat!==q.beat||p.gait!==q.gait||p.phase!==q.phase||p.clear!==q.clear||
      p.foe?.slot!==q.foe?.slot||p.foe?.u.id!==q.foe?.u.id){
      throw Error('运动结果不一致 '+p.u.id+' / '+i);
    }
  }
}
function replay(steps,verify=false,withRig=false){
  const a=setup(false,withRig),b=setup(true,withRig),engine=drill(),dt=1/60;
  let min=Infinity,max=0;
  a.snapshot(engine.current);b.snapshot(engine.current);
  for(let f=1;f<=steps;f++){
    if(f%4===1){
      engine.tick(4*dt);
      a.snapshot(engine.current);b.snapshot(engine.current);
    }
    // Alternate order to reduce warm-cache and GC bias.
    if(f%2){a.step(f*dt,dt);b.step(f*dt,dt)}
    else{b.step(f*dt,dt);a.step(f*dt,dt)}
    const count=a.motion.bodies.length;
    min=Math.min(min,count);max=Math.max(max,count);
    if(verify)compare(a,b);
    if(verify&&withRig){
      const palette=rig=>{
        const {buffer,byteOffset,byteLength}=rig.texture.image.data;
        return Buffer.from(buffer,byteOffset,byteLength);
      };
      assert.ok(palette(a.rig).equals(palette(b.rig)),'骨骼矩阵不一致，帧 '+f);
    }
  }
  assert.equal(b.motion.backend,'moonbit');
  if(withRig)assert.equal(b.rig.backend,'moonbit');
  return {js:a.times,moon:b.times,min,max};
}
function stats(values){
  const sorted=values.slice().sort((a,b)=>a-b);
  const at=p=>sorted[Math.ceil(p*values.length)-1];
  return {mean:values.reduce((s,v)=>s+v,0)/values.length,p50:at(.5),p95:at(.95),p99:at(.99)};
}
if(require.main===module&&process.argv.includes('--rig')){
  const {min,max}=replay(180,true,true);
  console.log('天水演武 · '+min+'–'+max+' 个实体 · 180 帧骨骼矩阵逐字节对照通过');
  const {js,moon}=replay(1200,false,true);
  console.log('全身骨骼更新，每组 1,200 帧，单位 ms，含 JS ↔ Wasm 读写，不含移动和 GPU 绘制');
  for(const [name,times] of [['JavaScript',js],['MoonBit',moon]]){
    console.log(name,Object.entries(stats(times)).map(([k,v])=>k+' '+v.toFixed(3)).join('   '));
  }
}else if(require.main===module){
  const {min,max}=replay(1500,true);
  console.log('天水演武 · '+min+'–'+max+' 个实体 · 1,500 步对照通过');
  const js=[],moon=[];
  for(let r=0;r<3;r++){
    const result=replay(1500);
    js.push(...result.js);moon.push(...result.moon);
  }
  console.log('每组 4,500 步，单位 ms，含 JS ↔ Wasm 读写，不含阵型采样、骨骼和绘制');
  for(const [name,times] of [['JavaScript',js],['MoonBit',moon]]){
    console.log(name,Object.entries(stats(times)).map(([k,v])=>k+' '+v.toFixed(3)).join('   '));
  }
}
module.exports={drill,replay};
