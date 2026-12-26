// SPDX-License-Identifier: MPL-2.0
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {battleKernel,createBattleMotion,loadBattleKernel}=require('../src/battle/engine.js');
const {battleContact}=require('../src/battle/simulation.js');
const {drill}=require('../tools/bench-battle.cjs');
const {battleRig}=require('../src/battle/rig.js');
const T=require('../vendor/three.min.js');
const bytes=fs.readFileSync(path.join(__dirname,'../assets/field.wasm'));
const compiled=new WebAssembly.Module(bytes);
function create(){
  const k=battleKernel(compiled);
  assert.ok(k);
  return k;
}

test('MoonBit 离线版和强制 JS 模式不请求网络，各战场实例内存独立',async()=>{
  let calls=0;
  const request=async()=>{calls++;throw Error('意外请求')};
  assert.equal(await loadBattleKernel('js',undefined,request),null);
  const embedded=await loadBattleKernel(null,bytes.toString('base64'),request);
  assert.equal(calls,0);
  const offline=battleKernel(embedded),other=create();
  assert.equal(offline.version(),1);
  assert.notEqual(offline.memory.buffer,other.memory.buffer);
  assert.ok(offline.capacity()>=6*280+2*108);
  const served=await loadBattleKernel(null,undefined,async url=>{
    assert.equal(url,'assets/field.wasm');
    return {ok:true,arrayBuffer:async()=>bytes};
  });
  assert.equal(battleKernel(served).capacity(),offline.capacity());
});

test('缓存中的旧模块缺少接口时，在进入战场前回退到 JavaScript',t=>{
  const warning=t.mock.method(console,'warn',()=>{});
  const empty=new WebAssembly.Module(Uint8Array.of(0,97,115,109,1,0,0,0));
  assert.equal(battleKernel(empty),null);
  assert.equal(warning.mock.callCount(),1);
});

test('阵型投影对齐，含单人、锋矢侧击、残缺末排和远距离',()=>{
  const js=battleContact(),moon=battleContact(create());
  const a={type:'cavalry',x:14,y:34,max:4000},b={type:'spear',x:16,y:33,max:3000};
  for(const count of [1,4,89,220,3000]){
    for(const formation of ['line','column','wedge','scatter']){
      for(const dx of [0,.4,1.36,5.31,15,65]){
        Object.assign(a,{count,width:4+dx/5,formation,heading:dx*.37});
        Object.assign(b,{count,x:a.x+dx,y:34+Math.sin(dx),width:13,formation:'line',heading:-dx*.27});
        const expected=js(a,b),actual=moon(a,b);
        assert.deepEqual(actual,expected);
        assert.equal(moon.frontage(a,b,actual),js.frontage(a,b,expected));
      }
    }
  }
});

test('两套引擎从天水开战到分出胜负，兵力、士气、号令和箭雨相同',()=>{
  let resultA,resultB;
  const a=drill(null,(_,r)=>{resultA=r}),b=drill(create(),(_,r)=>{resultB=r});
  let met=false;
  for(let i=0;i<2500&&a.current;i++){
    if(i===112||i===425){
      for(const e of [a,b])e.command({command:'tactic'});
    }
    a.tick(.1);b.tick(.1);
    met ||= !!a.current?.groups.some(g=>g.engaged);
    if(i%40===0||!a.current||!b.current)assert.deepEqual(b.current,a.current);
  }
  assert.ok(met);
  assert.equal(a.current,null);
  assert.equal(b.current,null);
  assert.ok(resultA?.winner);
  assert.deepEqual(resultB,resultA);
});

function pose(a){
  const {u,foe,others,friends,simSlot,rig,...state}=a;
  return {...state,foe:foe?.index,friends:friends.map(p=>p.index),others:others.map(p=>p.index)};
}
test('单兵跨帧对齐，涵盖骑兵冲锋、拔刀、命中反馈、暂停、变速与阵亡补位',()=>{
  const js=createBattleMotion(null),moon=createBattleMotion(create(),err=>{throw err});
  const fields=[js,moon].map(m=>{
    const actors=Array.from({length:24},(_,i)=>m.body(['spear','sword','archer','rider'][i%4],i%2,i,1.08+i*.004,i/25,i/7));
    return {m,actors};
  });
  let now=0;
  for(let f=0;f<180;f++){
    const dt=f===40?0:f===67?.4:f%5===0?1/15:1/60;
    now+=dt;
    for(const {actors,m} of fields){
      m.begin();
      if(f===53){actors[3].live=false;actors.splice(3,1)}
      if(f===84)actors.reverse();
      for(const a of actors){
        const i=a.index,side=i%2?1:-1;
        const u={state:i===6&&f>95?'rout':'steady',order:f<65?'charge':f<105?'attack':'hold',
          impactAt:.6,impactPower:.82,engaged:f>20,firing:f<43,fatigue:f*.08};
        if(i===9&&f===55){a.hit=.71;a.hitAge=0;a.hitX=.13;a.hitZ=.28}
        m.set(a,side*(Math.max(1,5-now*5)+.7*Math.cos(i)),Math.floor(i/2)*1.37,side>0?Math.PI:0,u,f<2);
      }
      m.step(dt,now,f<2);
    }
    assert.equal(moon.backend,'moonbit');
    assert.deepEqual(moon.bodies.map(pose),js.bodies.map(pose));
    const visit=m=>{const seen=[];m.visit(-4,-2,4,20,0,a=>seen.push(a.index));return seen};
    assert.deepEqual(visit(moon),visit(js));
  }
});

test('盾牌、武器和马匹骨骼使用新引擎姿势，连续格挡与受击可逐步回放',()=>{
  const fields=[null,create()].map(kernel=>{
    const motion=createBattleMotion(kernel),rig=battleRig(T);
    rig.useKernel(kernel,e=>{throw e});
    const actors=['sword','sword','rider','spear'].map((kind,i)=>motion.body(kind,i%2,i,1.14,.02+.21*i,.32));
    return {motion,rig,actors};
  });
  let hits=0;
  for(let i=0;i<130;i++){
    for(const {motion,rig,actors} of fields){
      motion.begin();
      actors.forEach((a,j)=>{
        const sign=j%2?1:-1;
        motion.set(a,sign*(j<2?.82:1.7),j<2?0:5,sign===1?Math.PI:0,
          {order:'attack',state:'steady',fatigue:10,engaged:true});
      });
      motion.step(1/60,i/60);
      rig.update(motion.bodies,i/60,1/60,null,()=>hits++);
    }
    assert.equal(fields[1].motion.backend,'moonbit');
    assert.equal(fields[1].rig.backend,'moonbit');
    assert.deepEqual(fields[0].actors.map(pose),fields[1].actors.map(pose));
    assert.deepEqual(fields[0].rig.texture.image.data.subarray(0,1440),fields[1].rig.texture.image.data.subarray(0,1440));
  }
  assert.ok(hits>0);
});

test('异常密集的队形触发整步回退，不丢弃碰撞对，JS 可以继续下一帧',()=>{
  const failures=[];
  const m=createBattleMotion(create(),e=>failures.push(e.message));
  const js=createBattleMotion(null);
  for(const field of [m,js]){
    for(let i=0;i<370;i++){
      const a=field.body('sword',0,i,1,.5,.1);
      field.set(a,0,0,0,{order:'hold',fatigue:0},true);
    }
    field.step(1/60,0,true);
  }
  assert.equal(failures.length,1);
  assert.equal(m.backend,'js');
  assert.deepEqual(m.bodies.map(pose),js.bodies.map(pose));
  m.step(1/60,1/60);js.step(1/60,1/60);
  assert.deepEqual(m.bodies.map(pose),js.bodies.map(pose));
});

test('战斗中途 Wasm 失效时，从上一帧恢复，步态和攻击进度只推进一次',()=>{
  const kernel=create(),failures=[];
  let steps=0;
  const motion=createBattleMotion({...kernel,step(...args){
    const ok=kernel.step(...args);
    if(++steps===40)throw new WebAssembly.RuntimeError('模拟运行时错误');
    return ok;
  }},error=>failures.push(error));
  const fields=[createBattleMotion(null),motion].map(m=>({
    m,left:m.body('sword',0,0,1,.4,.7),right:m.body('spear',1,1,1,.3,.2)
  }));
  for(let f=1;f<=75;f++){
    for(const {m,left,right} of fields){
      const u={order:'attack',state:'steady',fatigue:5,engaged:true};
      m.begin();
      m.set(left,-.7,f/100,0,u);
      m.set(right,.7,f/100,Math.PI,u);
      m.step(1/60,f/60);
    }
    assert.equal(motion.backend,f<40?'moonbit':'js');
    assert.deepEqual(motion.bodies.map(pose),fields[0].m.bodies.map(pose));
  }
  assert.equal(steps,40);
  assert.equal(failures.length,1);
  assert.ok(failures[0] instanceof WebAssembly.RuntimeError);
});

test('步兵跨越近景坡面、转向和换排时脚步连续，批处理中断可完整重算',()=>{
  const k=create(),errors=[];
  let step=0,contacts=0;
  const fields=[null,{...k,solveLegs(n){
    const result=k.solveLegs(n);
    if(step===91){
      const frame=new Float64Array(k.memory.buffer,k.legFrame(),40);
      const offset=k.bones()+(frame[0]*24+1)*12*4;
      new Float32Array(k.memory.buffer,offset,12).fill(0);
      frame[19]=99;
      throw Error('trap');
    }
    return result;
  }}].map(kernel=>{
    const m=createBattleMotion(null),rig=battleRig(T);
    rig.useKernel(kernel,e=>errors.push(e.message));
    const actors=['sword','spear','rider','archer','sword'].map((kind,i)=>m.body(kind,0,i,1+i*.034,i/7,.15+i*.22));
    return {m,rig,actors};
  });
  const floor=(x,z)=>.09*x+.22*Math.sin(z*.83);
  function state({actors}){
    return actors.map(({rig:r})=>[r.leftBoot,r.rightBoot,r.knees,r.anchors,r.down,r.planted,r.block]);
  }
  for(;step<145;step++){
    const dt=step===65?0:1/60;
    for(const {m,rig,actors} of fields){
      if(step===41)actors.reverse();
      m.begin();
      for(const a of actors){
        const x=step*.091+Math.cos(step*.051)*.39;
        m.set(a,x,a.index*3+Math.sin(step*.061),Math.sin(step*.048),{order:'move',state:'steady',fatigue:4});
      }
      m.step(dt,step/60);
      for(const a of actors){
        a.near=(a.index+Math.floor(step/16))%3===1;
        a.y=floor(a.x,a.z);
      }
      rig.update(m.bodies,step/60,dt,floor,()=>{});
    }
    for(const a of fields[1].actors)if(!a.near&&!a.horse&&a.rig.down)contacts++;
    assert.equal(fields[1].rig.backend,step<91?'moonbit':'js');
    assert.deepEqual(state(fields[0]),state(fields[1]));
    const palette=f=>f.rig.texture.image.data.subarray(0,6*24*12);
    assert.deepEqual(palette(fields[0]),palette(fields[1]));
  }
  assert.ok(contacts>4);
  assert.deepEqual(errors,['trap']);
});
