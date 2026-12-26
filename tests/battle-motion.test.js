// SPDX-License-Identifier: MPL-2.0
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const T=require('../vendor/three.min.js');
const {battleRanks,battleContact,liveBattle}=require('../src/battle/simulation.js');
const {battleMotion}=require('../src/battle/motion.js');
const {battleRig}=require('../src/battle/rig.js');

const close=(x,y,eps=1e-5)=>assert.ok(Math.abs(x-y)<eps,`${x} ≠ ${y}`);
const vector=(a,b,eps)=>close(a.distanceTo(b),0,eps);
const V=(...p)=>new T.Vector3(...p);
function field(attacker,defender,gap,amount=3200){
  const world={seed:10,sequence:0,player:0,battle:null};
  const engine=liveBattle(world,[],[],()=>{});
  const b=engine.begin({mid:1,from:0,to:1,f:0,n:amount,units:{},hero:-1,morale:86},
    {id:1,name:'城',f:1,troops:amount,hero:-1,morale:82,kind:'plain'});
  const a=b.groups.find(g=>g.side==='a'&&g.type===attacker);
  const d=b.groups.find(g=>g.side==='d'&&g.type===defender);
  b.groups=[a,d];b.weather='晴';
  const depth=u=>{const f=battleRanks(u);return (f.rows-1)*f.pitch*.5};
  a.x=40;a.y=d.y=50;d.x=a.x+(depth(a)+depth(d)+gap)/6.2;
  const command=(command,opts)=>engine.command({command,ids:[a.id],target:d.id,...opts});
  command('start');
  return {world,engine,b,a,d,command};
}
test('接触法线跟随真实排面，锋矢尖端、单骑、侧翼及互换双方',()=>{
  const measure=battleContact();
  for(const n of [16,160,10000]){
    const {a,d}=field('cavalry','cavalry',4,n);
    const hit=measure(a,d);close(hit.gap,4,.016);close(hit.nx,1);
    close(hit.stop,3.43);
    d.y+=3.2;d.heading+=.36;
    const forward=measure(a,d),reverse=measure(d,a);
    close(forward.nx,-reverse.nx);close(forward.ny,-reverse.ny);
    close(forward.gap,reverse.gap);close(forward.stop,reverse.stop);
    assert.ok(forward.gap>0);
  }
  const {a,d}=field('sword','cavalry',2);
  const frontal=measure(a,d);d.heading=Math.PI*.5;
  assert.ok(measure(a,d).stop<frontal.stop);
});
test('冲锋取决于助跑，原地重新下令不会重复冲击，列枪减轻撞击',()=>{
  function charge(kind,space){
    const s=field('cavalry',kind,space);
    const {a,d,engine,command}=s;
    // The AI holds a spear line for the first six seconds while
    // another infantry group is available to manoeuvre.
    if(kind==='spear')s.b.groups.push({...d,id:'d1',type:'sword',x:87,y:81});
    command('charge');
    for(let j=0;j<250&&a.swingAt==null;j++)engine.tick(.02);
    assert.equal(a.opponent,d.id);
    return s;
  }
  const run=charge('sword',23),idle=charge('sword',2.53),line=charge('spear',23);
  assert.ok(run.d.impactPower>.7);
  assert.ok(line.d.impactPower<run.d.impactPower*.35);
  assert.equal(idle.a.impactAt,undefined);
  const at=run.a.impactAt;
  for(let j=0;j<100;j++){run.command('hold');run.command('charge');run.engine.tick(.02)}
  assert.equal(run.a.impactAt,at);
});
test('行军命令也不能穿过敌军，四倍速下能沿碰撞面撤走',()=>{
  const {a,d,engine,command}=field('cavalry','spear',12);
  const measure=battleContact();
  command('speed',{value:4});command('move',{x:78,y:50});
  for(let i=0;i<18;i++){
    engine.tick(.05);
    assert.ok(a.x<d.x);
    assert.ok(measure(a,d).gap>2.75);
  }
  const x=a.x;
  command('move',{x:20,y:50});engine.tick(1);
  assert.ok(a.x<x);
});
test('箭雨出弦后才结算，飞行中暂停与存读档不会提前命中或重复扣兵',()=>{
  const {world,b,a,d,engine,command}=field('archer','spear',96);
  command('attack');engine.tick(1.2);
  assert.equal(d.count,d.max);assert.equal(b.volleys.length,1);assert.equal(a.ammo,17);
  const shot=b.volleys[0],saved=JSON.stringify(world);
  assert.ok(shot.at>b.elapsed+1);
  const restored=liveBattle(JSON.parse(saved),[],[],()=>{});restored.restore();
  command('speed',{value:0});engine.tick(2);
  assert.equal(d.count,d.max);assert.equal(b.volleys.length,1);
  command('speed',{value:1});
  const delta=shot.at-b.elapsed+.13;
  engine.tick(delta);restored.tick(delta);
  assert.ok(d.count<d.max);
  assert.equal(d.count,restored.current.groups[1].count);
  const left=d.count;
  engine.tick(.2);assert.equal(d.count,left);
});


const order={order:'attack',state:'steady',fatigue:10,engaged:true,ammo:0};
function vertex(rig,row,id,p,data=rig.texture.image.data){
  const i=(row*rig.slots+id)*12,{x,y,z}=p;
  return V(data[i]*x+data[i+4]*y+data[i+8]*z+data[i+3],
    data[i+1]*x+data[i+5]*y+data[i+9]*z+data[i+7],
    data[i+2]*x+data[i+6]*y+data[i+10]*z+data[i+11]);
}
test('碰撞体允许并骑和沿侧面擦过，正面冲刺不能在一帧内穿过步兵',()=>{
  const m=battleMotion(),side=m.body('rider',0,1,1.2,.87,0);
  const rider=m.body('rider',0,0,1.2,.27,0),foot=m.body('sword',1,0,1.1,.31,0);
  m.set(rider,-3.2,0,0,order);m.set(side,-3.2,1.43,0,order);
  assert.ok(m.clearance(rider,side)>0);
  m.set(foot,0,0,Math.PI,order);
  rider.vx=16;side.vx=16;
  m.begin();m.set(rider,3.3,0,0,order);m.set(foot,0,0,Math.PI,order);
  m.step(.4,.4);
  assert.ok(rider.x<foot.x&&m.clearance(rider,foot)>-.003);
  assert.ok(foot.x>0);
});
test('步伐由行程驱动，支撑脚落地且膝盖上下两段始终接合',()=>{
  for(const [kind,speed] of [['sword',1.7],['sword',6.1],['rider',5.7],['rider',15.7]]){
    const m=battleMotion(),a=m.body(kind,0,0,1.15,.44,1.1),rig=battleRig(T);
    const last=[];let support=0;
    for(let j=0;j<280;j++){
      m.begin();m.set(a,j*speed/60,0,0,order);
      m.step(1/60,j/60);rig.update(m.bodies,j/60,1/60);
      if(j<120)continue;
      const feet=a.horse?a.rig.feet:[a.rig.leftBoot,a.rig.rightBoot];
      for(let i=0;i<feet.length;i++){
        const p=feet[i],x=a.x-p.z*a.scale,down=a.rig.planted&(1<<i);
        if(last[i]?.down&&down){close(x,last[i].x,.012);support++}
        if(down)close(p.y,a.horse?.075:.085);
        const k=a.horse?V(i%2?.15:-.15,i<2?.56:.6,i<2?-.5:.6):V(i?.1:-.1,.49,0);
        const row=a.horse?1:0;
        vector(vertex(rig,row,i+1,k),vertex(rig,row,i+7,k));
        last[i]={x,down};
      }
    }
    assert.ok(support>60);
    const before=[a.h,a.x,a.phase,a.beat,a.gait];
    m.step(0,18);assert.deepEqual([a.h,a.x,a.phase,a.beat,a.gait],before);
  }
});


test('骑手掌心接住两根缰绳，口衔、肩甲、武器和倒地快照都使用同一姿势',()=>{
  const m=battleMotion(),rig=battleRig(T),a=m.body('rider',0,0,1.23,.62,1,{style:1});
  for(let j=0;j<159;j++){
    m.begin();m.set(a,.181*j,Math.sin(j*.11)*.54,Math.sin(j*.053)*.52,order);
    m.step(1/60,j/60);a.signal=Math.min(1,j/106);rig.update(m.bodies,j/60,1/60);
    const r=a.rig,P=r.P;
    vector(vertex(rig,a.row,13,P.handL),r.left);
    vector(vertex(rig,a.row,14,P.handR),r.right);
    vector(vertex(rig,a.row,9,P.handL),r.left);
    vector(vertex(rig,a.row,10,P.handR),r.right);
    vector(vertex(rig,a.row,5,P.handR),r.right.clone().addScaledVector(r.dir,r.exposed-r.length));
    for(let i=0;i<2;i++){
      const strap=rig.straps[i],first=15+i*4;
      vector(vertex(rig,1,5,strap[0]),vertex(rig,1,first,strap[0]));
      for(let k=1;k<4;k++){
        vector(vertex(rig,1,first+k-1,strap[k]),vertex(rig,1,first+k,strap[k]));
      }
      vector(vertex(rig,1,first+3,strap[4]),r.left.clone().add(V(i?.023:-.023,0,0)));
    }
  }
  const neck=V(0,1.4,-.94),before=vertex(rig,1,5,neck);
  const saved=rig.capture(a);
  rig.update(m.bodies,5.32,.1);
  vector(vertex(rig,saved+1,5,neck,rig.rest.image.data),before);
  assert.ok(rig.texture.image.data.every(Number.isFinite));
});
test('弓弦两端跟随弓梢，箭尾与拉弦手对齐，放弦后仍接在弓上',()=>{
  const m=battleMotion(),a=m.body('archer',0,0,1.12,.24,0),rig=battleRig(T);
  const u={...order,firing:true};
  for(let j=0;j<90;j++){
    m.begin();m.set(a,0,0,.1,u);m.step(1/60,j/60);
    a.draw=j/90;rig.update(m.bodies,j/60,1/60);
    const r=a.rig,hand=r.P.handL,notch=hand.clone().add(V(0,0,.18));
    for(let i=0;i<2;i++){
      const tip=hand.clone().add(V(0,i?.64:-.64,.05));
      const end=tip.clone().add(V(0,0,.107*r.draw));
      vector(vertex(rig,0,i?17:15,tip),vertex(rig,0,6,end));
      vector(vertex(rig,0,i?17:15,notch),vertex(rig,0,16,notch));
    }
    if(j===59){
      assert.ok(r.draw>.995);
      vector(vertex(rig,0,14,r.P.handR),vertex(rig,0,16,notch),.03);
    }
    if(j===72)close(r.draw,0);
  }
});
test('对打按刃尖扫过的路径接触，受击有回弹且不能持续穿过对手',()=>{
  const cases=[['sword','sword',1.65],['spear','spear',3.11],['rider','rider',3.43],
    ['archer','sword',1.65],['spear','sword',1.525],['rider','spear',3.36],['rider','sword',2.54]];
  const rig=battleRig(T),point=V();
  for(const [type,target,gap] of cases){
    let contacts=0,recoils=0;
    for(let j=0;j<5;j++){
      const m=battleMotion(),a=m.body(type,0,0,1.08+j*.03,.17*j,.42,type==='rider'?{style:j%3}:null);
      const b=m.body(target,1,0,1.22-j*.03,.113*j,.57);
      const dt=1/(j%2?30:60);
      for(let i=0;i<3/dt;i++){
        m.begin();m.set(a,-gap/2,0,0,order);m.set(b,gap/2,.36*Math.sin(j*1.9),Math.PI,order);
        m.step(dt,i*dt);rig.update(m.bodies,i*dt,dt,null,(attacker,defender,tip,part,force)=>{
          if(attacker===a)contacts++;
          assert.ok(Number.isFinite(tip.lengthSq())&&force>0);
        });
        const r=a.rig;
        if(b.flinch>.08&&a.rebound>.12)recoils++;
        if(rig.trace(r.grip,r.tip,b,point))assert.ok(point.distanceTo(r.tip)<.06,`${type}/${target} frame ${i}`);
        if(i>0)assert.ok(r.tip.distanceTo(r.lastTip)<38*dt,`${type} frame ${i}`);
        if(a.horse||a.kind==='spear'){
          const ferrule=r.right.y-r.dir.y*(1.012+r.length-r.exposed);
          assert.ok(ferrule>-.003);
        }
      }
    }
    assert.ok(contacts>0&&recoils>0,`${type} / ${target}`);
  }
});


test('队角擦碰只计算接触到的排面，冲到阵前的步兵需要出刀时间',()=>{
  const {a,d,engine,command,b}=field('sword','sword',14);
  const measure=battleContact(),whole=measure.frontage(a,d,measure(a,d));
  d.y+=battleRanks(d).span*.88/6.2;
  const edge=measure.frontage(a,d,measure(a,d));
  assert.ok(whole>.95&&edge>0&&edge<.62);
  close(edge,measure.frontage(d,a,measure(d,a)));
  d.y=a.y;command('attack');
  for(let i=0;i<180&&!a.engaged;i++)engine.tick(.02);
  assert.ok(a.engaged);
  assert.equal(d.count,d.max);
  const at=b.elapsed;
  engine.tick(.12);
  assert.equal(d.count,d.max);
  engine.tick(.2);
  assert.ok(d.count<d.max&&d.hitAt-at>.17);
});

test('格挡只发出一次接触，双方停刃、回弹再收招，刀身不穿自己的盾',()=>{
  for(const kind of ['sword','rider']){
    const m=battleMotion(),rig=battleRig(T);
    const a=m.body(kind,0,0,1.08,1/23,.08,kind==='rider'?{style:0}:null);
    const b=m.body(kind,1,0,1.22,1/17,.08);
    const gap=a.horse?3.43:1.65,point=V();
    let parries=0,last=-1,kick=false,recovered=false;
    for(let i=0;i<210;i++){
      m.begin();m.set(a,-gap/2,0,0,order);m.set(b,gap/2,0,Math.PI,order);
      m.step(1/60,i/60);
      rig.update(m.bodies,i/60,1/60,null,(u,v,at,part)=>{
        if(part!=='parry')return;
        assert.ok(i>last+3);
        last=i;parries++;
      });
      for(const u of m.bodies){
        const r=u.rig;
        if(i)assert.ok(r.tip.distanceTo(r.lastTip)<.55);
        assert.equal(rig.trace(r.grip,r.tip,u,point),null);
        if(i===last)assert.ok(r.held&&u.blocked);
      }
      if(i===last+5&&last>=0)kick=a.rebound>.7&&b.rebound>.7;
      if(kick&&i>last+30&&a.rebound<.1&&b.rebound<.1)recovered=true;
    }
    assert.ok(parries>0&&kick&&recovered,kind);
  }
});


test('高速飞箭先撞上近盾，忽略友军，嵌入后跟随举盾和转向',()=>{
  const m=battleMotion(),rig=battleRig(T);
  const ally=m.body('spear',0,0,1.11,.23,0);
  const far=m.body('sword',1,1,1.15,.66,0),near=m.body('spear',1,0,1.14,.25,0);
  const actors=[far,ally,near],xs=[2.28,-3.5,0];
  function step(i){
    m.begin();actors.forEach((a,j)=>{if(!i||a!==ally)m.set(a,xs[j],.016*i,Math.PI+.022*i,order)});
    m.step(1/60,i/60);rig.update(m.bodies,i/60,1/60);
  }
  step(0);
  const p=V(),d=V(),start=V(-8,1.3,.16),end=V(8,1.3,.16);
  const hit=rig.intercept(m,0,start,end,.22,p);
  assert.equal(hit?.actor,near);assert.equal(hit.part,'shield');
  assert.ok(near.hit>0&&ally.hit===0&&far.hit===0);
  ally.live=false; // Leave the shield bearer free to turn after the hit.
  assert.equal(rig.intercept(m,0,V(-8,4,0),V(8,4,0),.22,p),null);
  for(let i=1;i<=30;i++){
    step(i);
    rig.pinned(hit,p,d);
    const r=near.rig;
    const delta=p.clone().sub(r.block);
    close(d.length(),1);
    close(r.blockX.dot(delta),hit.at.x);close(r.blockY.dot(delta),hit.at.y);
    close(r.blockZ.dot(delta),hit.at.z);
    assert.ok(d.dot(r.blockZ)<-.9);
  }
  assert.ok(d.z>.4);
});


test('跑步与冲锋时抬膝不穿盾，坡面上持盾手不跳变',()=>{
  const rig=battleRig(T);
  const elevation=(x,z)=>.25*Math.sin(x*.43)+.24*Math.sin(z*.71);
  for(const kind of ['spear','sword']){
    const m=battleMotion(),a=m.body(kind,0,0,1.16,.69,.76);
    const half=kind==='spear'?.455:.395,width=kind==='spear'?.305:.27;
    const previous=V();
    let x=0,z=0,frame=0;
    for(const speed of [1.53,3.2,5.4,6.42,7.88,.71]){
      for(let i=0;i<258;i++){
        const h=.007*i;
        x+=speed*Math.cos(h)/60;z+=speed*Math.sin(h)/60;
        m.begin();m.set(a,x,z,h,{...order,order:i>109?'charge':'move',engaged:false});
        m.step(1/60,frame/60);
        a.near=true;a.y=elevation(a.x,a.z);
        rig.update(m.bodies,frame/60,1/60,elevation);
        const r=a.rig;
        for(const k of r.knees){
          const p=V(a.x-(k.x*a.fz+k.z*a.fx)*a.scale,a.y+k.y*a.scale,
            a.z+(k.x*a.fx-k.z*a.fz)*a.scale).sub(r.block).multiplyScalar(1/a.scale);
          const sx=p.dot(r.blockX),sy=p.dot(r.blockY),sz=p.dot(r.blockZ);
          const gap=Math.hypot(Math.max(0,Math.abs(sx)-width),Math.max(0,Math.abs(sy)-half),
            Math.max(0,-sz-.022-sx*sx/2.2));
          assert.ok(gap>.083);
        }
        if(frame)assert.ok(previous.distanceTo(r.left)<.081);
        previous.copy(r.left);frame++;
      }
    }
  }
});


test('部署区边缘和同一行军终点自动给友军留位，未选中的部队不挪动',()=>{
  const engine=liveBattle({sequence:0,seed:37,player:0},[],[],()=>{});
  const b=engine.begin({mid:1,from:0,to:1,f:0,n:10000,units:{},hero:-1,morale:86},
    {id:1,name:'城',f:1,troops:7100,hero:-1,morale:82,kind:'plain'});
  const measure=battleContact(),friends=b.groups.filter(u=>u.side==='a');
  for(const u of friends)engine.command({command:'move',ids:[u.id],x:44,y:12});
  assert.deepEqual([friends[0].x,friends[0].y],[44,12]);
  const separate=units=>{
    units.forEach((a,j)=>{
      for(const b of units.slice(j+1))assert.ok(measure(a,b).gap>=1.17);
    });
  };
  for(const u of friends)assert.ok(u.x>=8&&u.x<=44&&u.y>=12&&u.y<=88);
  separate(friends);
  engine.command({command:'start'});
  for(const u of friends)engine.command({command:'move',ids:[u.id],x:21,y:54,heading:.13});
  assert.deepEqual([friends[0].goalX,friends[0].goalY],[21,54]);
  separate(friends.map(u=>({...u,x:u.goalX,y:u.goalY,heading:u.goalHeading})));
});
