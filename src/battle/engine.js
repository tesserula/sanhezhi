// SPDX-License-Identifier: MPL-2.0
'use strict';

// Compile during the battle loading screen. The campaign Worker can clone
// a compiled module, but it must never share the renderer's mutable heap.
function loadBattleKernel(mode,embedded,request){
  const load=typeof module==='undefined'?loadSimulationModule:require('../wasm.js').loadSimulationModule;
  return load('assets/field.wasm',mode,embedded,request);
}

// This function is also serialized into the campaign Worker.
function battleKernel(compiled){
  if(!compiled)return null;
  try{
    const e=new WebAssembly.Instance(compiled,{math:Math}).exports;
    const required=['version','capacity','inputs','outputs','neighbors','heads','step',
      'hull','measure','frontage','strike','melee','volley','bones','legFrame','legBind','prepareLegs','solveLegs'];
    if(!e.memory||!required.every(key=>typeof e[key]==='function')||e.version()!==1){
      throw Error('战场模块接口或版本不匹配');
    }
    return e;
  }catch(error){
    console.warn('战场模块初始化失败，使用 JavaScript',error);
    return null;
  }
}

function createBattleMotion(kernel,onFallback=error=>console.warn('切换到 JavaScript 战场模拟',error)){
  const original=typeof module==='undefined'?battleMotion:require('./motion.js').battleMotion;
  if(!kernel)return original();
  // state.mbt owns these arrays for the lifetime of one battle. No allocation
  // or per-body host callbacks are required by the solver. The projectile
  // visitor reads the very same grid as the contact and sensing passes.
  const memory=kernel.memory.buffer,capacity=kernel.capacity();
  const input=new Float64Array(memory,kernel.inputs(),capacity*24);
  const pose=new Float64Array(memory,kernel.outputs(),capacity*51);
  const neighbors=new Int32Array(memory,kernel.neighbors(),capacity*24);
  const heads=new Int32Array(memory,kernel.heads(),65536);
  const js=original(heads),bodies=js.bodies;
  let issued=0;
  const motion={...js,backend:'moonbit',step};

  function submit(now){
    for(let i=0,k=0;i<bodies.length;i++,k+=24){
      const a=bodies[i],u=a.u;
      const spawn=a.simSlot<0||a.snap;
      if(a.simSlot<0)a.simSlot=issued++;
      const charge=u.order==='charge';
      const advancing=(charge||u.order==='attack')&&(u.engaged||now-u.contactAt<.6);
      input[k]=a.simSlot;
      input[k+1]=(u.state==='rout'?1:0)|(advancing?2:0)|(charge?4:0)|(u.order==='hold'?8:0)|
        (u.firing?16:0)|(u.engaged?32:0)|(spawn?64:0);
      input[k+2]=a.tx;input[k+3]=a.tz;input[k+4]=a.th;
      input[k+5]=a.postX;input[k+6]=a.postZ;
      input[k+7]=u.fatigue??0;input[k+8]=u.impactAt??-100;input[k+9]=u.impactPower||0;
      input[k+10]=a.hit;input[k+11]=a.hitAge;
      if(!spawn)continue;
      input[k+12]=a.horse?3:a.kind==='spear'?1:a.kind==='sword'?2:4;
      input[k+13]=a.side==='a'||a.side===0?0:1;
      input[k+14]=a.scale;input[k+15]=a.seed;input[k+16]=a.phase;
      input[k+17]=a.x;input[k+18]=a.z;input[k+19]=a.h;
      input[k+20]=a.vx;input[k+21]=a.vz;input[k+22]=a.gx;input[k+23]=a.gz;
    }
  }

  // Keep the existing rig, glints and arrow code on actor references. The
  // last complete pose doubles as the restart point for the JS solver.
  function publish(deploying){
    for(let i=0,k=0;i<bodies.length;i++,k+=51){
      const a=bodies[i];
      a.x=pose[k];a.z=pose[k+1];a.vx=pose[k+2];a.vz=pose[k+3];
      a.h=pose[k+4];a.fx=pose[k+5];a.fz=pose[k+6];
      a.gx=pose[k+7];a.gz=pose[k+8];a.stepX=pose[k+9];a.stepZ=pose[k+10];
      a.cell=pose[k+45];a.next=pose[k+46];
      if(deploying)continue;
      a.speed=pose[k+11];a.gait=pose[k+12];a.stride=pose[k+13];a.bank=pose[k+14];
      a.travel=pose[k+15];a.inward=pose[k+16];a.tuck=pose[k+17];a.butt=pose[k+18];
      a.sideRoom=pose[k+19];a.space=pose[k+20];a.cover=pose[k+21];a.charge=pose[k+22];
      a.guard=pose[k+23];a.melee=pose[k+24];a.open=pose[k+25];a.clear=pose[k+26];
      a.shoot=pose[k+27];a.impact=pose[k+28];a.impactAge=pose[k+29];a.beat=pose[k+30];
      a.span=pose[k+31];a.wind=pose[k+32];a.cut=pose[k+33];a.follow=pose[k+34];
      a.hitAge=pose[k+35];a.flinch=pose[k+36];a.delay=pose[k+37];a.sidearm=pose[k+38];
      a.stagger=pose[k+39];a.sideStep=pose[k+40];a.press=pose[k+41];a.defend=pose[k+42];
      a.phase=pose[k+43];
      if(a.serial!==pose[k+44]){a.blocked=false;a.rebound=0;a.serial=pose[k+44]}
      a.foe=pose[k+47]<0?null:bodies[pose[k+47]];
      a.friends.length=a.others.length=0;
      for(let j=pose[k+48];j<pose[k+49];j++){
        const id=neighbors[j];
        if(id<0)a.others.push(bodies[~id]);else a.friends.push(bodies[id]);
      }
      a.striking=!!pose[k+50];
    }
  }

  function step(dt,now,deployment=false){
    if(!(dt>0))return;
    try{
      if(bodies.length>capacity)throw RangeError('战场人数超出容量');
      submit(now);
      if(issued>capacity)throw RangeError('战场角色编号超出容量 '+issued+'/'+capacity);
      if(!kernel.step(bodies.length,dt,now,+deployment))throw RangeError('战场空间索引超出容量');
    }catch(error){
      // The Wasm pass only writes its own buffers. No JS body has moved yet.
      motion.backend='js';motion.step=js.step;
      onFallback(error);
      return js.step(dt,now,deployment);
    }
    publish(deployment);
  }
  return motion;
}
if(typeof module!=='undefined')module.exports={loadBattleKernel,battleKernel,createBattleMotion};
