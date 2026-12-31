// SPDX-License-Identifier: MPL-2.0
// A temporary, close-range mustering of the existing field ranks. The
// army's actor identities, MoonBit slots and recorded casualties stay put.
// One dynamic draw at the actual meeting of the two edges. The chips
// travel in world space under gravity. Deriving their age from the
// exchange clock keeps the same pattern on pause, slow motion and seek.
function duelSparks(T){
  'use strict';
  const steps=18,chips=36,size=(2*steps+chips)*9;
  const geo=new T.BufferGeometry(),xyz=new Float32Array(size),rgb=new Float32Array(size);
  for(const [id,data] of [['position',xyz],['color',rgb]]){
    geo.setAttribute(id,new T.BufferAttribute(data,3).setUsage(T.DynamicDrawUsage));
  }
  const mat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,
    depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,fog:false});
  mat.forceSinglePass=true;
  const mesh=new T.Mesh(geo,mat);
  mesh.frustumCulled=false;mesh.renderOrder=3;geo.setDrawRange(0,0);
  const right=new T.Vector3(),up=new T.Vector3(),eye=new T.Vector3();
  let n=0;
  function vertex(x,y,z,k,g=.56,b=.17){
    xyz[n]=x;rgb[n++]=k;
    xyz[n]=y;rgb[n++]=g*k;
    xyz[n]=z;rgb[n++]=b*k;
  }
  function halo(r,light,g,b){
    // A few centimetres towards the eye prevents the steel itself from
    // occluding the entire bright core. Other objects still occlude it.
    const x=.057*eye.x,y=.057*eye.y,z=.057*eye.z;
    for(let j=0;j<steps;j++){
      vertex(x,y,z,light,g,b);
      for(let i=j;i<=j+1;i++){
        const a=Math.PI*2*i/steps,u=r*Math.cos(a),v=r*Math.sin(a);
        vertex(x+right.x*u+up.x*v,y+right.y*u+up.y*v,z+right.z*u+up.z*v,0);
      }
    }
  }
  function clear(){mesh.visible=false;geo.setDrawRange(0,0)}
  function draw(camera,at,age,heavy,serial,pitch=0,soft=false){
    if(age<0||age>(soft?.18:.42)){clear();return}
    mesh.position.copy(at);n=0;
    right.setFromMatrixColumn(camera.matrixWorld,0);
    up.setFromMatrixColumn(camera.matrixWorld,1);
    eye.setFromMatrixColumn(camera.matrixWorld,2);
    const power=soft?.42:heavy?1.18:.92,flash=power*Math.exp(-age*16);
    halo(.29*power,.74*flash,.5,.14);
    halo(.072*power,5.2*flash,.74,.36);
    const sample=i=>{const x=Math.sin(i*13.83+serial*7.3)*7813.94;return x-Math.floor(x)};
    for(let i=0;i<(soft?4:heavy?chips:23);i++){
      const life=.147+.262*sample(i+10);
      if(age>=life)continue;
      const a=2.4*i+serial,f=1-age/life;
      const v=(1.13+sample(i)*2.31)*power,t=age+.012;
      const vx=v*Math.cos(a),vz=v*Math.sin(a),vy=(4.65*sample(i+38)-1.69+pitch*1.78)*(soft?.41:1);
      const x=vx*t,y=t*(vy-4.905*t),z=vz*t;
      const len=.016+.031*f,width=.0031+.0056*f*sample(i+79);
      const dx=vx*len,dy=(vy-9.81*t)*len,dz=vz*len;
      const wx=eye.y*dz-eye.z*dy,wy=eye.z*dx-eye.x*dz,wz=eye.x*dy-eye.y*dx;
      const k=width/Math.max(.001,Math.hypot(wx,wy,wz));
      const glow=f*(3.31+2.45*sample(i+107));
      vertex(x-dx,y-dy,z-dz,0);
      vertex(x+k*wx,y+k*wy,z+k*wz,glow);
      vertex(x-k*wx,y-k*wy,z-k*wz,glow);
    }
    geo.setDrawRange(0,n/3);mesh.visible=true;
    geo.attributes.position.needsUpdate=geo.attributes.color.needsUpdate=true;
  }
  return {mesh,draw,clear,dispose(){geo.dispose();mat.dispose()}};
}

function battleDuelScene(views,cam,camera,focus,floor,rig,draw,impact,clearEffects,sparks,footing){
  'use strict';
  const motion=typeof duelChoreography==='function'?duelChoreography:require('./duel-motion.js').duelChoreography;
  const {ride,bind,stroke,clearing,ease,timing,footwork,stance,sounds,acknowledge}=motion();
  const {body}=(typeof battleMotion==='function'?battleMotion:require('./motion.js').battleMotion)();
  const ranks=typeof battleRanks==='function'?battleRanks:require('./simulation.js').battleRanks;
  const cast=[],riders={},groups=[],audience=[];
  const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const saved={focus:focus.clone(),yaw:cam.yaw,pitch:cam.pitch,dist:cam.dist,user:cam.user};
  const at=clearing(floor),cross=focus.clone(),arcPoint=focus.clone();
  let time=0,clock=0,pass=-1,struck=false,replied=false,salute=0,tell=0,revision,rehearsal;
  cam.cancel();cam.user=true;
  for(const view of views.values()){
    const u=view.unit,horse=view.cav,sign=view.ally?1:-1;
    const n=u.state==='rout'?0:Math.min(ranks(u).n,horse?9:36);
    const row=u.type==='spear'?0:u.type==='sword'?1:u.type==='archer'?2:3;
    // Offset the standards of successive ranks, so the commander's
    // mark is legible down the camera's diagonal at the crossing.
    const z=at.z-10-row*3.12,x=at.x-sign*[8.93,15.48,23.26,13.37][row];
    const company={...view,ceremony:true,x:50+x/6.2,y:50+z/6.2,heading:Math.PI*.5,
      spots:{length:n,span:14,depth:2},actors:[],detail:new Uint8Array(n),speed:0,stampT:0};
    groups.push(company);
    for(let i=0;i<n;i++){
      const leader=horse&&i===0?view.leader:null;
      const a=body(view.kind,u.side,i,leader?1.236:1.06+.15*view.faces[i],view.faces[i],(i*1.97)%6.28,leader);
      a.u=u;a.live=true;a.near=true;a.signal=0;
      if(leader)riders[u.side]=a;
      else{
        const file=i-(horse?1:0),col=file%(horse?8:18);
        a.x=at.x-sign*(1.18+col*(horse?2.2:1.32)+.31*(row%2));
        a.z=z-Math.floor(file/18)*1.35+.12*Math.sin(9*i+row)-.009*(a.x-at.x)**2;
        a.h=Math.atan2(at.z-a.z,at.x-a.x);
        a.fx=Math.cos(a.h);a.fz=Math.sin(a.h);a.y=floor(a.x,a.z);
        audience.push(a);
      }
      company.actors.push(a);cast.push(a);
    }
  }
  const target=focus.clone();
  let strides=null,poise=0,lesson;
  function update(d,dt,place,prime){
    if(d.paused)dt=0;
    time=d.replay?(d.round-1)*timing.end+d.time:time+dt;
    const playing=d.stage==='clash';
    // A seek is a cut. Throw away the previous stance and any sparks
    // without replaying a hoof strike, interpolating an old grip or
    // touching the ranks waiting in the main battle.
    if(revision!==d.revision||rehearsal!==d.rehearsal||lesson!==d.lesson||
        d.replay&&pass===d.round&&d.time<clock){
      revision=d.revision;rehearsal=d.rehearsal;lesson=d.lesson;strides=null;
      clearEffects?.();
      riders.a.rig=riders.d.rig=null;
      pass=-1;
    }
    const h=playing&&d.history[d.round-1],reply=h?.reply;
    if(!playing||pass!==d.round){
      clock=d.time;pass=d.round;struck=d.time>=timing.impact;replied=!!reply?.landed;
    }else if(d.paused||d.replay)clock=d.time;
    else clock=Math.max(clock,Math.min(d.time+.045,Math.max(d.time-.085,clock+dt)));
    // Hold the actual contact pose for the frame that receives the hit.
    // The worker publishes every 80 ms, even on a high-refresh display.
    const frame=!playing?0:d.replay?clock:!struck?Math.min(clock,timing.impact):
      reply&&!replied?Math.min(clock,timing.reply):clock;
    const primary=playing&&bind(d,false),response=reply&&bind(d,true);
    const secondary=!!reply&&frame>=timing.reply;
    const point=secondary?response:primary;
    const soft=!!point?.press&&!h?.lost?.a&&!h?.lost?.d;
    const emphatic=playing&&!soft&&(d.turn.armed||d.turn.enemyArt||d.turn.perfect||d.turn.precise);
    // Give a clean strike weight without lengthening the input window
    // or delaying the next round. Recover at the regular rate by 1.83 s.
    const age=Math.max(0,frame-(secondary?timing.reply:timing.impact));
    const t=frame-(soft?.12:secondary?.39:reply?.45:emphatic?.636:.39)*age*(1-ease(0,secondary?.184:reply?.29:.40,age));
    const closing=ease(0,1.42,t)*(1-ease(reply?2.045:1.56,2.78,t));
    const zoom=reduced?.matches?0:closing;
    const poses={a:ride(d,'a',t,riders.a.leader.weapon),d:ride(d,'d',t,riders.d.leader.weapon)};
    // Either rider can still be holding a preparatory pose on the
    // command to withdraw. Let both hands settle before the bow.
    const releasing=!d.replay&&(playing||d.conceded);
    if(d.stage==='ready')poise=Math.max(0,Math.min(1,poise+(d.turn?.armed?2.9:-3.9)*dt));
    else poise=releasing?Math.max(0,poise-2.68*dt):0;
    if(poise){
      const p=poses[d.player];
      p.form=stance(d[d.player],riders[d.player].leader.weapon);
      p.windup+=.66*ease(0,1,poise)*(1-p.windup);
    }
    const settled=d.history.length>=d.round;
    if(!playing)strides=null;
    else if(!strides||strides.round!==d.round||strides.settled!==settled){
      // Recovery steps depend on the result, which does not exist until
      // contact. The approach footprints are identical on both sides of it.
      strides={round:d.round,settled};
      for(const side of ['a','d'])strides[side]=footwork(d,side,riders[side].scale,rig.hooves);
    }
    for(const side of ['a','d']){
      const p=poses[side];
      p.stroke=stroke(riders[side].leader.weapon,p,t);
    }
    const raised=p=>Math.max(p.form?.overhead?p.windup:0,p.stroke?.high*1.7||0);
    const high=reduced?.matches?0:Math.max(raised(poses.a),raised(poses.d));
    const narrow=ease(.7,1.42,1/camera.aspect);
    const recoil=reduced?.matches||soft?0:Math.sin(age*37)*ease(0,.06,age)*(1-ease(.08,.37,age))*(emphatic?1.28:.72);
    const verdict=d.stage==='verdict',close=verdict&&d.winner!=='draw';
    salute=verdict?(reduced?.matches?2:Math.min(2,salute+dt)):0;
    if(verdict)for(const side of ['a','d'])acknowledge(poses[side],d,side,salute);
    tell=d.stage==='ready'?Math.min(1,tell+dt*2.2):releasing?Math.max(0,tell-dt*(d.conceded?2.36:3)):0;
    const celebrate=close&&!reduced?.matches?ease(0,1.235,salute):0;
    const flank=d.winner===d.player?-1:1;
    // A side-on view of the line between the saddles keeps the apparent
    // sizes of the two riders equal. Frame the winner only after the pass.
    const arc=reduced?.matches?0:Math.sin(time*.42)*.056;
    cam.yaw=Math.PI-.246+arc+zoom*(d.round%2?.035:-.266)-1.02*flank*celebrate;
    cam.pitch=-.06+.03*zoom;
    cam.dist=Math.max(6.76-zoom*1.36,(10.54-.92*narrow-zoom*(3.21-.38*narrow))/camera.aspect)*
      (1-(.35+.17*narrow)*celebrate)+.052*recoil+.68*high;
    target.set(at.x+(3.08-.394*narrow)*flank*celebrate,at.y+1.71+.17*narrow+.27*zoom+.43*celebrate+.049*recoil+.45*high,at.z+.75*flank*celebrate);
    if(d.replay&&d.angle){
      // Frame the rider's shoulder and the rival tip down the line
      // of the two weapons. The side never flips across the cut.
      const left=d.round%2?1:-1;
      cam.yaw=Math.PI-.24+left*(.57-.22*zoom);
      cam.pitch=.035+.095*zoom;
      // Follow the blade up in the tight shot as well. A raised axe or
      // halberd otherwise leaves the frame just before its downswing.
      cam.dist=Math.max(4.62-.66*zoom,(8.2-2.49*zoom)/camera.aspect)+1.095*high;
      target.set(at.x+left*(.68-.47*zoom),at.y+2.27+.19*zoom+.72*high,at.z+left*.16);
    }
    // A portrait screen wastes most of its height on sky and turf in
    // a broadside shot. Sight down the diagonal formed by the two horses,
    // leading the nearer shoulder slightly to keep the blades centred.
    const portrait=(1-ease(.62,1.12,camera.aspect))*(1-celebrate);
    if(portrait){
      const tight=d.replay&&d.angle;
      const yaw=Math.PI+(tight?.68:-1.095)+arc*(reduced?.matches?0:.42);
      const dist=(tight?5.52-1.39*zoom:6.89-1.76*zoom)/camera.aspect+.56*high;
      cam.yaw+=portrait*(yaw-cam.yaw);
      cam.pitch+=portrait*((tight?.073:-.048)-cam.pitch);
      cam.dist+=portrait*(Math.max(tight?5.17:6.18,dist)-cam.dist);
      const bias=(tight?1:-1)*(.387-.23*zoom);
      target.x+=portrait*(at.x+bias-target.x);
      target.z+=portrait*(at.z+.54*bias-target.z);
      target.y+=portrait*(at.y+(tight?1.82:1.096)+.336*zoom+.33*high+.027*recoil-target.y);
    }
    if(d.replay&&d.lens){
      const {yaw,pitch,scale,x,y}=d.lens;
      // Never reverse the sides mid-pass. Zoom towards the crossing
      // and allow the viewer to pan along the haft to either wrist.
      cam.yaw=Math.PI+Math.max(-1.42,Math.min(1.42,cam.yaw-Math.PI+yaw));
      cam.pitch=Math.max(-.241,Math.min(1.184,cam.pitch+pitch));
      const near=1-ease(.37,1,scale);
      const sx=Math.sin(cam.yaw),cz=Math.cos(cam.yaw);
      target.x+=near*(at.x-target.x)-x*cz;
      target.z+=near*(at.z-target.z)+x*sx;
      target.y=Math.max(at.y+.47,target.y+near*(at.y+2.47-target.y)+y);
      cam.dist=Math.max(1.58,cam.dist*scale);
      // Keep the camera outside a rider's back when looking down the
      // line. Centre-to-saddle distance varies throughout a charge.
      for(const side of ['a','d']){
        const dx=at.x+poses[side].x-target.x,dz=at.z+poses[side].z-target.z;
        const across=Math.abs(cz*dx-sx*dz);
        const guard=1-ease(.48,1.74,across);
        const limit=(-sx*dx-cz*dz)*Math.cos(cam.pitch)+(at.y+2.22-target.y)*Math.sin(cam.pitch)+1.51;
        cam.dist=Math.max(cam.dist,guard*limit);
      }
    }
    focus.copy(target);
    place();
    // The tips move across the line during the wind-up. The shower
    // already in flight stays at the original, fixed point in space.
    if(playing){
      cross.set(at.x+point.x,at.y+point.y,at.z+point.z);
      arcPoint.copy(cross);
      // A halberd bears down through the guard. Leave sparks in the
      // air at first contact while both wrists track the falling bind.
      if(point.hammer){
        const fall=ease(timing.impact,1.708,t);
        arcPoint.y-=.587*fall;arcPoint.x+=.062*point.hammer*fall;
      }
      if(response&&!secondary)arcPoint.lerp(target.set(at.x+response.x,at.y+response.y,at.z+response.z),ease(1.554,1.876,t));
    }else arcPoint.set(at.x,at.y+2.76,at.z);
    for(const side of ['a','d']){
      const a=riders[side],p=poses[side];
      a.x=at.x+p.x;a.z=at.z+p.z;a.y=floor(a.x,a.z);
      a.h=p.heading;a.fx=Math.cos(a.h);a.fz=Math.sin(a.h);
      a.speed=p.speed;a.vx=p.vx;a.vz=p.vz;a.gait=p.gait;a.stride=p.stride;a.travel=p.travel;a.sideStep=p.sideStep;
      a.phase=p.phase+(side==='a'?0:.67);a.bank=p.bank;
      a.melee=p.melee;a.wind=p.wind;a.cut=p.cut;a.follow=p.follow;
      a.stagger=p.stagger;a.flinch=p.flinch;a.signal=.38*p.salute;
      a.hitSide=side==='a'?1:-1;a.serial=d.round;
      // Telegraph the scout's reading, never the hidden choice.
      a.duel={...p,cross:arcPoint,tell:side!==d.player?ease(0,1,tell):0,hint:d.turn?.hint,feet:strides?.[side](t,p)};
      a.foe=riders[side==='a'?'d':'a'];
    }
    // The reaction travels through the nearest files. Only the temporary
    // poses move, so no soldier gets an attack, reload or recovery tick.
    const winner=close&&!d.conceded?d.winner:secondary?reply.by:h?.winner;
    const elapsed=close?salute:t-(secondary?timing.reply:timing.impact);
    for(const a of audience){
      const delay=.07+.28*a.seed;
      const pulse=winner&&winner!=='draw'?ease(delay,delay+.27,elapsed)*
        (close?1-ease(1.27+delay,1.6+delay,elapsed):!secondary&&reply?1-ease(.29,.58,elapsed):1-ease(delay+.32,delay+.81,elapsed)):0;
      const lift=winner===a.side?pulse:0;
      a.signal=.105*lift;
      a.guard=lift;a.defend=lift*.79;
      if(a.kind==='sword'){a.melee=lift*.76;a.wind=lift}
      a.flinch=winner!==a.side?.23*pulse:0;
    }
    rig.update(cast,time,dt,floor);
    footing?.(at,riders);
    for(const v of groups)draw(v,v.unit,time,dt);
    if(!prime&&dt&&h&&(secondary?reply.landed&&!replied:t>=timing.impact&&!struck)){
      if(secondary)replied=true;else struck=true;
      impact(riders.a,riders.d,cross,'parry',soft?.42:emphatic?1.36:1.04,
        sounds(d,secondary,secondary&&riders[reply.by].leader.weapon));
    }
    if(playing&&(secondary?replied:struck))
      sparks?.draw(camera,cross,age,emphatic,d.round+(secondary?7:0),point.pitch,soft);
    else sparks?.clear();
    return time;
  }
  function close(){
    sparks?.clear();
    footing?.(null);
    focus.copy(saved.focus);
    cam.yaw=saved.yaw;cam.pitch=saved.pitch;cam.dist=saved.dist;cam.user=saved.user;
  }
  return {update,close};
}
if(typeof module!=='undefined')module.exports={battleDuelScene,duelSparks};
