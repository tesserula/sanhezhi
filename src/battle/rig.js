// SPDX-License-Identifier: MPL-2.0
/* Shared bind coordinates for the mesh builder, contact tests and IK.
 * One palette row per body, another for its mount. The colour and shadow
 * shaders use the same transforms, regardless of the current LOD. */
function battleAnatomy(){
  const RIG={hipX:.1,hip:.9,knee:.49,shoulderX:.215,shoulder:1.4};
  const HANDS={
    spear:{r:[.25,1.07,-.25],l:[-.21,1.08,-.24]},
    sword:{r:[.26,1.0,-.2],l:[-.2,1.1,-.23]},
    archer:{r:[.24,.95,-.07],l:[-.25,.93,-.1]},
    rider:{r:[.25,1.07,-.24],l:[-.14,1.12,-.33]}
  };
  const SEAT=[0,.5,.04];
  const HORSE={fl:[-.15,1.0,-.46],fr:[.15,1.0,-.46],bl:[-.15,1.02,.46],br:[.15,1.02,.46],kneeF:.56,hockB:.6,neck:[0,1.22,-.5],tail:[0,1.26,.7]};
  function pivots(kind){
    const o=kind==='rider'?SEAT:[0,0,0],at=a=>[a[0]+o[0],a[1]+o[1],a[2]+o[2]],h=HANDS[kind]||HANDS.spear;
    return {o,hipL:at([-RIG.hipX,RIG.hip,0]),hipR:at([RIG.hipX,RIG.hip,0]),kneeL:at([-RIG.hipX,RIG.knee,0]),kneeR:at([RIG.hipX,RIG.knee,0]),
      elbowL:at([-.255,1.133,.019]),elbowR:at([.255,1.133,.019]),
      shL:at([-RIG.shoulderX,RIG.shoulder,0]),shR:at([RIG.shoulderX,RIG.shoulder,0]),handL:at(h.l),handR:at(h.r)};
  }
  return {RIG,HORSE,pivots};
}
function battleRig(T){
  'use strict';
  const {pivots,HORSE}=battleAnatomy();
  const TAU=Math.PI*2,clamp=(x,l,h)=>Math.max(l,Math.min(h,x)),mix=(a,b,k)=>a+(b-a)*k;
  const ease=(l,h,x)=>{const t=clamp((x-l)/(h-l),0,1);return t*t*(3-2*t)};
  const fract=x=>x-Math.floor(x);
  const Vec=T.Vector3,Quat=T.Quaternion;
  const vectors=Array.from({length:128},()=>new Vec());
  const quaternions=Array.from({length:48},()=>new Quat());
  const euler=new T.Euler(),O=new Vec(),Y=new Vec(0,1,0),I=new Quat();
  let vi=0,qi=0,row=0;
  const v=(x=0,y=0,z=0)=>vectors[vi++].set(x,y,z);
  const q=()=>quaternions[qi++];
  const rot=(x=0,y=0,z=0)=>q().setFromEuler(euler.set(x,y,z,'YXZ'));
  const point=(p,origin,r,at)=>v().subVectors(p,origin).applyQuaternion(r).add(at);
  const slots=24,width=slots*3*4,height=576;
  // 6 infantry groups of 280 and two mounted groups of 108 pairs at most.
  let data=new Float32Array(width*height*4);
  const texture=new T.DataTexture(data,width,height,T.RGBAFormat,T.FloatType);
  // Copy the final live pose once. Fallen soldiers no longer occupy
  // an active row and never read the pose of their replacement.
  const rest=new T.DataTexture(new Float32Array(data.length),width,height,T.RGBAFormat,T.FloatType);
  let recorded=0;
  function capture(a){
    const n=(a.horse?2:1)*slots*12;
    const start=a.row*slots*12;
    rest.image.data.set(data.subarray(start,start+n),recorded*slots*12);
    const saved=recorded;recorded+=a.horse?2:1;
    rest.needsUpdate=true;return saved;
  }
  const bind={};
  for(const k of ['sword','spear','rider','archer']){
    const P=pivots(k);
    for(const key in P)P[key]=new Vec(...P[key]);
    P.base=new Vec(0,.94,0).add(P.o);P.neck=new Vec(0,1.486,0).add(P.o);
    P.ankleL=new Vec(-.105,.085,.01);P.ankleR=new Vec(.105,.085,.01);
    bind[k]=P;
  }

  // Three RGBA texels store an affine transform. The rotations are
  // rigid for armour, weapons, boots and hooves. For covered joints
  // scale only along the bone axis to keep the sleeves joined.
  const src=new Vec(),dst=new Vec(),axis=new Quat();
  function write(id,o,r,at,stretch=0){
    const i=(row*slots+id)*12;
    const {x,y,z,w}=r;
    let a=1-2*(y*y+z*z),b=2*(x*y+w*z),c=2*(x*z-w*y);
    let d=2*(x*y-w*z),e=1-2*(x*x+z*z),f=2*(y*z+w*x);
    let g=2*(x*z+w*y),h=2*(y*z-w*x),k=1-2*(x*x+y*y);
    if(stretch){
      const u=src.x*stretch,j=src.y*stretch,l=src.z*stretch;
      a+=dst.x*u;b+=dst.y*u;c+=dst.z*u;
      d+=dst.x*j;e+=dst.y*j;f+=dst.z*j;
      g+=dst.x*l;h+=dst.y*l;k+=dst.z*l;
    }
    data[i]=a;data[i+1]=b;data[i+2]=c;data[i+3]=at.x-o.x*a-o.y*d-o.z*g;
    data[i+4]=d;data[i+5]=e;data[i+6]=f;data[i+7]=at.y-o.x*b-o.y*e-o.z*h;
    data[i+8]=g;data[i+9]=h;data[i+10]=k;data[i+11]=at.z-o.x*c-o.y*f-o.z*k;
  }
  function bone(id,a,b,c,d){
    src.subVectors(b,a);dst.subVectors(d,c);
    const l=src.length(),m=dst.length();
    src.multiplyScalar(1/l);dst.multiplyScalar(1/Math.max(.00001,m));
    axis.setFromUnitVectors(src,dst);
    write(id,a,axis,c,m/l-1);
  }
  function hinge(a,b,pole,l1,l2=l1){
    const d=v().subVectors(b,a),l=Math.max(.001,d.length());
    d.multiplyScalar(1/l);
    const along=(l*l+l1*l1-l2*l2)/(2*l);
    pole.addScaledVector(d,-pole.dot(d)).normalize();
    return d.multiplyScalar(along).add(a).addScaledVector(pole,Math.sqrt(Math.max(.00012,l1*l1-along*along)));
  }
  function world(a,p,out){
    return out.set(a.x-(p.x*a.fz+p.z*a.fx)*a.scale,a.y+p.y*a.scale,a.z+(p.x*a.fx-p.z*a.fz)*a.scale);
  }
  function local(a,p){
    const x=p.x-a.x,z=p.z-a.z;
    return v(z*a.fx-x*a.fz,p.y-a.y,-x*a.fx-z*a.fz).multiplyScalar(1/a.scale);
  }
  function normal(a,p,out){
    return out.set(-p.x*a.fz-p.z*a.fx,p.y,p.x*a.fx-p.z*a.fz);
  }
  function holder(a){
    const rig={
      P:bind[a.kind],root:new Vec(),chest:new Quat(),pelvis:new Vec(),
      head:new Vec(),breast:new Vec(),belt:new Vec(),left:new Vec(),right:new Vec(),
      grip:new Vec(),dir:new Vec(),tip:new Vec(),base:new Vec(),touch:new Vec(),
      lastGrip:new Vec(),lastTip:new Vec(),lastDir:new Vec(),previous:new Vec(),lockedGrip:new Vec(),lockedDir:new Vec(),ready:false,held:false,
      block:new Vec(),blockX:new Vec(),blockY:new Vec(),blockZ:new Vec(),shield:false,
      avoidX:0,avoidZ:0,avoidAngle:0,slide:0,cut:0,ward:0,
      bow:new Vec(),nock:new Vec(),bowDir:new Vec(),fingers:new Vec(),draw:0,
      leftBoot:new Vec(),rightBoot:new Vec(),knees:[new Vec(),new Vec()],planted:0,down:0,
      anchors:Array.from({length:a.horse?4:2},()=>new Vec())
    };
    if(a.horse){
      rig.reins=[new Vec(),new Vec()];rig.muzzle=new Vec();rig.neck=new Vec();
      rig.shoulder=new Vec();rig.barrel=new Vec();rig.croup=new Vec();
      rig.feet=Array.from({length:4},()=>new Vec());
    }
    a.rig=rig;return rig;
  }

  function ground(a,p,floor){
    if(!floor)return 0;
    const x=a.x-(p.x*a.fz+p.z*a.fx)*a.scale,z=a.z+(p.x*a.fx-p.z*a.fz)*a.scale;
    return clamp((floor(x,z)-a.y)/a.scale,-.24,.24);
  }
  // Remember an actual ground point while loaded. Turning, impacts and
  // acceleration can otherwise make a planted hoof skate sideways.
  function plant(a,r,i,p,phase,duty,floor){
    const mask=1<<i,anchor=r.anchors[i];
    if(phase<duty&&a.gait>.44){
      if(r.planted&mask){
        const x=anchor.x-a.x,z=anchor.z-a.z;
        const lateral=(z*a.fx-x*a.fz)/a.scale,forward=(-x*a.fx-z*a.fz)/a.scale;
        // Roll off the toe once the stride or an impact pulls the
        // ankle beyond the reach of the support leg.
        const d=(lateral-p.x)**2+(forward-p.z)**2;
        const k=(1-ease(.026,.112,d))*(1-ease(duty*.81,duty,phase));
        p.x=mix(p.x,lateral,k);p.z=mix(p.z,forward,k);
      }else{
        world(a,p,anchor);
        r.planted|=mask;r.down|=mask;
      }
    }else r.planted&=~mask;
    p.y+=ground(a,p,floor);
  }

  // The support section is linear in distance. A smoothstep returns
  // the leg during flight, matching both velocity and position on wrap.
  function flight(p,support){return clamp((p-support)/(1-support),0,1)}
  function legs(a,r,floor){
    const P=r.P,t=a.phase/TAU,w=a.gait;
    const speed=a.speed/a.scale;
    const run=ease(1.25,5.4,speed);
    const duty=Math.min(.59-.266*run,.93/a.stride);
    for(let i=0;i<2;i++){
      const side=2*i-1,c=fract(t+.5*i),u=flight(c,duty),lift=Math.sin(Math.PI*u)**2;
      const hip=i?P.hipR:P.hipL,knee=i?P.kneeR:P.kneeL,ankle=i?P.ankleR:P.ankleL;
      const step=(c-.5*duty-ease(0,1,u))*a.stride;
      const h=v().addVectors(hip,r.pelvis);
      const boot=i?r.rightBoot:r.leftBoot;
      const brace=a.melee*(1-.7*w);
      boot.copy(ankle);
      boot.x+=side*(.035*brace+.011*w*lift)-step*a.sideStep;
      boot.z+=step*a.travel+side*(.128*brace+.069*r.cut)+.084*a.flinch*i;
      boot.y+=lift*w*(.112+.131*run)+.026*a.flinch*i;
      plant(a,r,i,boot,c,duty,floor);
      // Pelvis rotation carries the leading hip over the foot.
      h.z+=clamp((boot.z-h.z)*.212,-.102,.102);
      const joint=hinge(h,boot,v(side*.13,0,-1),.419,.416);
      r.knees[i].copy(joint);
      bone(1+i,hip,knee,h,joint);bone(7+i,knee,ankle,joint,boot);
      const roll=-lift*w*(.21+.56*run)*Math.sin(Math.PI*(u+.26));
      write(18+i,ankle,rot(roll,-side*.063),boot);
    }
  }

  // Close feet still sample the local ground under each boot. Small batches
  // keep leg transforms and the subsequent shield test in the same cache.
  const pending=[],legWidth=40;
  let batch=null,queued=0;
  function useKernel(kernel,onFallback=error=>console.warn('步态计算切换到 JavaScript',error)){
    queued=0;
    if(batch){
      data=texture.image.data=data.slice();
      texture.needsUpdate=true;
      batch=null;
    }
    if(!kernel)return;
    try{
      const mem=kernel.memory.buffer;
      const joints=new Float64Array(mem,kernel.legBind(),18);
      for(const [i,name] of ['hipL','kneeL','ankleL','hipR','kneeR','ankleR'].entries())
        bind.spear[name].toArray(joints,i*3);
      const capacity=kernel.prepareLegs(legWidth,data.length);
      if(!capacity)throw Error('骨骼和步态缓冲区不匹配');
      const frame=new Float64Array(mem,kernel.legFrame(),capacity*legWidth);
      const palette=new Float32Array(mem,kernel.bones(),data.length);
      palette.set(data);
      data=texture.image.data=palette;
      texture.needsUpdate=true;
      batch={kernel,frame,capacity,onFallback};
    }catch(error){onFallback(error)}
  }
  function queueLegs(a,r){
    const v=batch.frame,k=queued*legWidth;
    pending[queued++]=a;
    v[k]=a.row;v[k+1]=a.phase;v[k+2]=a.gait;v[k+3]=a.speed;v[k+4]=a.scale;
    v[k+5]=a.stride;v[k+6]=a.travel;v[k+7]=a.sideStep;v[k+8]=a.melee;
    v[k+9]=a.flinch;v[k+10]=r.cut;r.pelvis.toArray(v,k+11);
    v[k+14]=a.x;v[k+15]=a.y;v[k+16]=a.z;v[k+17]=a.fx;v[k+18]=a.fz;
    v[k+19]=r.planted;
    r.anchors[0].toArray(v,k+20);r.anchors[1].toArray(v,k+23);
  }
  function finishLegs(time){
    const {kernel,frame:v,onFallback}=batch;
    try{
      if(!kernel.solveLegs(queued))throw Error('步态缓冲区超限');
    }catch(error){
      // No anchor has been committed. Rebuild every queued leg, including
      // any palette rows already written before a trap.
      batch=null;
      data=texture.image.data=data.slice();
      onFallback(error);
    }
    for(let i=0,k=0;i<queued;i++,k+=legWidth){
      const a=pending[i],r=a.rig;
      pending[i]=null;
      vi=qi=0;row=a.row;
      if(batch){
        r.planted=v[k+19];r.down=v[k+26];
        if(r.down&1)r.anchors[0].fromArray(v,k+20);
        if(r.down&2)r.anchors[1].fromArray(v,k+23);
        r.leftBoot.fromArray(v,k+27);r.knees[0].fromArray(v,k+30);
        r.rightBoot.fromArray(v,k+33);r.knees[1].fromArray(v,k+36);
      }else legs(a,r,null);
      // A low shield must clear this frame's knee before weapons are cast.
      if(a.kind!=='archer')guard(a,r,time);
    }
    queued=0;
  }

  const hocks=[HORSE.fl,HORSE.fr,HORSE.bl,HORSE.br].map((p,i)=>{
    const fore=i<2,x=p[0];
    return {hip:new Vec(...p),knee:new Vec(x,fore?HORSE.kneeF:HORSE.hockB,fore?-.5:.6),
      toe:new Vec(x,.075,fore?-.5:.517)};
  });
  const nape=new Vec(...HORSE.neck),tail=new Vec(...HORSE.tail);
  function mount(a,r,time,floor){
    const t=a.phase,w=a.gait,v0=a.speed/a.scale;
    const trot=ease(1.38,3.7,v0),gallop=ease(4.1,9.8,v0);
    const bounce=w*mix(-.018-.029*Math.sin(t*2-.27),-.016-.067*Math.sin(t-.24),gallop);
    const pulse=w*mix(.012*Math.cos(2*t),.066*Math.cos(t-.42),gallop);
    const stop=.113*a.stagger+.061*a.press;
    const bank=clamp(-a.bank*w*.028,-.068,.068);
    // A short collection onto the hindquarters before the first step.
    // Rotate about the haunches, lifting the saddle with the barrel.
    const duel=a.duel,rear=duel?.rear||0;
    const check=duel?.checked||0,knock=duel?.knock||0;
    const breath=(duel?.winded||0)*Math.sin(time*3.31+5*a.seed);
    const pitch=pulse-stop+.235*rear;
    const root=v(0,1.05,0),seat=v(0,1.05+bounce-.034*a.stagger+.104*rear,.016*rear);
    const saddle=rot(pitch,0,bank);
    const nose=rot(pitch+(.052*w*Math.sin(t*2+.3)-.107*a.charge+.032*Math.sin(time*1.6+a.seed*6)+.178*a.stagger-.12*rear)+
      .17*check-.055*knock+.041*breath,clamp(-.11*a.bank,-.19,.19)-.129*check+.102*knock,bank-.052*check);
    const throat=point(nape,root,saddle,seat);
    write(0,root,saddle,seat);
    write(5,nape,nose,throat);
    write(6,tail,rot(-.48*w+.15*Math.sin(time*2+a.seed*9)-.197*check,
      .114*Math.sin(time*3+a.seed*5)+.239*check-.17*knock),point(tail,root,saddle,seat));
    world(a,point(v(0,1.44,-1.035),nape,nose,throat),r.muzzle);
    world(a,point(v(0,1.39,-.64),nape,nose,throat),r.neck);
    world(a,point(v(0,1.058,-.424),root,saddle,seat),r.shoulder);
    world(a,seat,r.barrel);
    world(a,point(v(0,1.06,.43),root,saddle,seat),r.croup);
    for(let i=0;i<2;i++){
      const side=2*i-1;
      r.reins[i].copy(point(v(side*.089,1.401,-1.043),nape,nose,throat));
    }
    const duty=Math.min(.615-.227*trot-.19*gallop,1.06/a.stride);
    for(let i=0;i<4;i++){
      const {hip,knee,toe}=hocks[i],fore=i<2;
      const off=i===0?0:i===1?mix(-.5,-.126,gallop):i===2?.25+.25*trot-.061*gallop:-.25+.25*trot+.308*gallop;
      const c=fract(t/TAU+off),u=flight(c,duty),lift=Math.sin(Math.PI*u)**2;
      const step=(c-.5*duty-ease(0,1,u))*a.stride;
      const h=point(hip,root,saddle,seat);
      const foot=r.feet[i].copy(toe);
      const curl=fore?rear*(i===0?1:.87):0;
      const path=a.duel?.feet?.[i];
      if(path){
        foot.set(path.x,toe.y+path.y+.345*curl,path.z+.108*curl);
        foot.y+=ground(a,foot,floor);
        const mask=1<<i;
        if(path.planted&&!curl){
          world(a,foot,r.anchors[i]);
          if(r.ready&&!(r.planted&mask))r.down|=mask;
          r.planted|=mask;
        }else r.planted&=~mask;
      }else{
        foot.x-=step*a.sideStep*.67;
        foot.z+=step*a.travel;
        foot.y+=w*lift*(.128+.073*trot+.114*gallop)+.345*curl;
        foot.z+=.108*curl;
        plant(a,r,i,foot,curl>.02?1:c,duty,floor);
      }
      // The scapula slides as the foreleg reaches out. Let the hock
      // trail the hip a little, especially in the suspension phase.
      h.z+=clamp((foot.z-h.z)*(fore?.238:.17),-.143,.143);
      const extent=fore?1.017:1.043;
      // Yield at the shoulder while loaded. Clamping the foot here
      // would drag a planted hoof forward on every fast stride.
      const reach=Math.sqrt(Math.max(.08,extent*extent-(h.y-foot.y-.12)**2));
      if(!path&&u>0)foot.z=h.z+clamp(foot.z-h.z,-reach,reach);
      h.y=Math.min(h.y,foot.y+Math.sqrt(Math.max(.25,extent*extent-(foot.z-h.z)**2)));
      const joint=hinge(h,foot,v(Math.sign(toe.x)*.043,0,fore?-1:1),fore?.46:.468,fore?.494:.536);
      // Loaded forelegs form a nearly straight column. Reserve the
      // full knee fold for the swing, keeping both ends anchored.
      const support=v().lerpVectors(h,foot,fore?.475:.445);
      support.z+=fore?-.012:.108;
      joint.lerp(support,(fore?.98:.77)*(1-ease(.005,.68,(path?path.lift:w*lift)+curl)));
      bone(i+1,hip,knee,h,joint);bone(i+7,knee,toe,joint,foot);
      const tilt=path?path.tilt:-lift*w*(.37+.55*gallop)*Math.sin((u+.28)*Math.PI);
      write(i+11,toe,rot(tilt-.46*curl),foot);
    }
    // The thighs wrap around the saddle, boots stay in the irons.
    // Only the torso absorbs the high-frequency part of the trot.
    row--;
    write(12,root,saddle,seat);
    const base=r.P.base;
    r.pelvis.copy(point(base,root,saddle,seat)).sub(base);
    r.pelvis.y+=.016+w*(.012+.013*Math.sin(t*2-.24));
  }

  // Solve the elbow after setting the hand. Shoulder plates follow
  // only part of the upper-arm rotation, avoiding the chin on a high cut.
  function arm(r,right,grip,wrist,pole){
    const P=r.P,side=right?1:-1;
    const sh=right?P.shR:P.shL,elbow=right?P.elbowR:P.elbowL,hand=right?P.handR:P.handL;
    const anchor=point(sh,P.base,r.chest,r.root);
    const joint=hinge(anchor,grip,pole,.303,.308);
    const L=right?4:3;
    bone(L,sh,elbow,anchor,joint);
    const plate=q().slerpQuaternions(r.chest,axis,.42);
    write(right?21:20,sh,plate,anchor.add(v(.014*side,.008,0)));
    bone(L+6,elbow,hand,joint,grip);
    write(L+10,hand,wrist,grip);
  }
  // Leave a slight bend at full reach. Constrain the requested hand
  // before aiming the pole or the reins so both still meet the palm.
  function reachGrip(r,shoulder,grip){
    const from=point(shoulder,r.P.base,r.chest,r.root),length=grip.distanceTo(from);
    if(length>.552){
      const allowed=.552+.045*Math.tanh((length-.552)/.045);
      grip.lerp(from,1-allowed/length);
    }
  }
  const straps=[-1,1].map(s=>[new Vec(s*.089,1.401,-1.043),new Vec(s*.155,1.4,-.867),
    new Vec(s*.233,1.439,-.653),new Vec(s*.216,1.53,-.449),new Vec(s*.03-.14,1.622,-.29)]);
  function rein(a,r,g,time){
    row++;
    for(let i=0;i<2;i++){
      const s=2*i-1,bind=straps[i],start=r.reins[i];
      const end=v().copy(g);end.x+=s*.023;
      const sag=.027+.093*clamp((.865-start.distanceTo(end))*3,0,1);
      const ripple=Math.sin(time*5+i+a.seed*3)*.009+.014*Math.sin(a.phase*2)*a.gait;
      let last=start;
      for(let j=1;j<=4;j++){
        const t=j*.25,k=Math.sin(t*Math.PI);
        const to=v().lerpVectors(start,end,t);
        to.x+=k*s*(.143+.18*i);
        to.y+=k*(ripple-sag)+i*.074*ease(.37,.78,t)*(1-ease(.76,1,t));
        to.z+=k*(.046+.067*i);
        bone(15+i*4+j-1,bind[j-1],bind[j],last,to);
        last=to;
      }
    }
    row--;
  }
  function guard(a,r,time){
    const P=r.P,horse=a.horse,t=a.phase;
    const swing=a.gait*Math.sin(t-.5);
    // Raising the guard is slower after a hit or during our own cut.
    // Turn the rim towards the attacking arm rather than lifting flat.
    const low=a.defend*(1-.56*a.flinch)*(1-.69*r.cut),brace=a.guard;
    let wrist;
    const g=r.left;
    if(horse){
      g.set(-.147-.011*a.bank,1.628+.103*a.stagger-.024*a.charge,
        -.307+.084*a.stagger-.043*a.charge).add(r.pelvis);
      wrist=rot(-.51,.07,.26);
      if(a.duel){
        const d=a.duel;
        const pull=.76*d.rear+.35*d.fake+.27*d.chamber+.46*d.secondHit+.4*d.wheel+.4*d.retire+.636*d.checked;
        const give=.62*d.cut+.35*d.riposte;
        g.y+=.103*pull-.025*give;
        g.z+=.118*pull-.083*give;
        g.x+=.077*d.fake-.068*d.roll-.077*d.rear-.135*d.wheel+.081*d.knock-.048*d.overreach;
        wrist=rot(-.51-.13*pull,.07+.21*d.fake,.26-.16*give);
        const hold=d.stroke?.grasp;
        if(hold){
          // Keep the rein loop in the palm as the left hand comes up
          // under the staff. Solve from the final, collision-safe haft.
          const brace=v().copy(r.right).addScaledVector(r.dir,.362);
          g.lerp(brace,hold);
          g.z-=.031*Math.sin(Math.PI*hold);
          const fore=q().setFromUnitVectors(Y,r.dir).multiply(rot(0,-.72,0));
          wrist.slerp(fore,hold);
        }
        reachGrip(r,P.shL,g);
      }
      rein(a,r,g,time);
    }else{
      const block=clamp(.38*brace+.19*a.charge+.61*low+.16*a.wind+.51*a.flinch-.14*r.cut,0,1)*(1-.73*r.ward);
      const shove=r.cut*a.tight;
      g.set(-.219+.025*block-.026*r.cut+.108*a.tuck,1.074+.244*block+.024*swing,
        -.28-.157*block-.041*swing+.068*a.flinch);
      g.lerp(v(-.105,1.323,-.646),shove);
      g.z+=.105*r.ward;g.y-=.071*r.ward;
      g.add(r.pelvis);
      const run=ease(1.58,4.12,a.speed/a.scale)*a.gait;
      wrist=rot(.159*run-.106*block+.153*a.flinch,.072*block+.153*low-.159*r.cut-.246*a.tuck,.043*swing-.12*low);
      // A running knee can overtake the bottom of a low shield.
      // Test in the panel's frame, including the curved wooden back.
      const X=v(1).applyQuaternion(wrist),Y=v(0,1).applyQuaternion(wrist),Z=v(0,0,-1).applyQuaternion(wrist);
      const large=a.kind==='spear',half=large?.455:.395;
      g.y+=(.103*a.gait+.051*run)*(1-block);
      g.z-=(.054*a.gait+.064*run)*(1-.55*block);
      const center=v(.03,-.06,-.07).applyQuaternion(wrist).add(g);
      let extend=0;
      for(let i=0;i<2;i++){
        const k=v().subVectors(r.knees[i],center);
        const x=Math.abs(k.dot(X)),y=k.dot(Y)+half+.102;
        const side=1-ease(large?.39:.355,large?.46:.424,x);
        const reach=k.dot(Z)+.116+x*x/2.2;
        const push=side*ease(-.147,.004,y)*Math.max(0,reach)/Math.max(.72,-Z.z);
        extend=Math.max(extend,push);
      }
      g.z-=extend;center.z-=extend;
      write(6,P.handL,wrist,g);
      world(a,center,r.block);
      normal(a,X,r.blockX);normal(a,Y,r.blockY);normal(a,Z,r.blockZ);
      r.shield=true;
    }
    arm(r,false,g,wrist,v(-.74,-.94,.68));
  }
  function archery(a,r){
    const P=r.P,hand=P.handL;
    const c=fract(a.draw),shoot=a.shoot;
    const lift=r.lift;
    const draw=ease(.225,.635,c)*(1-ease(.69,.727,c))*shoot;
    const release=ease(.684,.725,c)*(1-ease(.744,.915,c))*shoot;
    const wrist=rot(mix(-.23,a.elevation,lift)+.038*release,a.aimYaw*lift,.18*a.melee);
    const raised=v(.117,1.549,-.075).add(v(-.034,-.072,-.572).applyQuaternion(wrist));
    const g=r.left.copy(hand).lerp(raised,lift);
    g.x-=.095*a.melee;g.y+=.177*a.melee-.026*release;
    g.z+=.036*a.gait*Math.sin(a.phase)+.057*release;
    g.add(r.pelvis);
    write(6,hand,wrist,g);
    arm(r,false,g,wrist,v(-.55,-.83,.14));
    const nock=v(hand.x,hand.y,hand.z+.18),pull=v(.029+.005*draw,.072,.392*draw);
    const notch=point(nock,hand,wrist,g).add(pull.applyQuaternion(wrist));
    for(let i=0;i<2;i++){
      const tip=v(hand.x,hand.y+(i?1:-1)*.64,hand.z+.05);
      const end=point(tip,hand,wrist,g).add(v(0,0,.107*draw).applyQuaternion(wrist));
      bone(i?17:15,tip,nock,end,notch);
    }
    write(16,nock,wrist,notch);
    world(a,notch,r.nock);
    normal(a,v(0,0,-1).applyQuaternion(wrist),r.bowDir);
    world(a,g,r.bow);
    r.draw=draw;
    // On release the fingers travel back past the jaw. Let the bow
    // string spring forward independently, then reach for the quiver.
    const follow=ease(.689,.722,c)*(1-ease(.779,.997,c));
    const retrieve=(ease(.781,.971,c)+1-ease(.016,.222,c))*shoot;
    const palm=r.fingers.copy(P.handR).add(r.pelvis);
    palm.lerp(notch.add(v(.018,0,0)),lift);
    palm.lerp(v(.166,1.54,.086).add(r.pelvis),follow);
    const quiver=point(v(.256,1.454,.214),P.base,r.chest,r.root);
    palm.lerp(quiver,retrieve);
    palm.y+=.177*Math.sin(Math.PI*retrieve);
    palm.x+=.174*Math.sin(Math.PI*retrieve);
  }

  function support(a,time,dt,floor){
    vi=qi=0;row=a.row;
    const r=a.rig||holder(a),P=r.P;
    const t=a.phase,w=a.gait,beat=a.beat;
    r.down=0;
    const walk=w*Math.sin(t-.47);
    const variant=fract(a.seed*13.79);
    const foe=a.foe;
    const distance=foe?Math.hypot(a.x-foe.x,a.z-foe.z):10;
    const tight=a.kind==='spear'?1-ease(1.97,2.58,distance):0;
    a.tight=((a.tight??tight)-tight)*Math.exp(-dt*19)+tight;
    const age=r.held?Math.max(0,time-r.at):10;
    a.rebound=r.held?ease(.0,.068,age)*(1-ease(.1,.353,age)):0;
    if(age>.19&&(beat<0||r.serial!==a.serial))r.held=false;
    const hit=a.flinch,horse=a.horse;
    const deferred=!horse&&!floor&&batch;
    const attack=a.melee*a.open*(1-.48*hit);
    const wind=a.wind*attack,cut=r.cut=a.cut*attack*(1-.71*a.rebound);
    let lean=.071*w+.084*a.charge+.157*cut-.088*wind-.172*hit-.126*a.stagger-.094*a.rebound;
    let twist=.242*cut-.257*wind-.091*walk-.12*hit+.096*a.follow*attack;
    if(a.duel){
      const d=a.duel;
      lean+=(d.guard?-.115:.081)*cut-.11*d.lift+.185*d.riposte;
      twist+=.36*d.fake+(d.hint===2?.31*d.tell:0)-.22*d.follow*hit+d.roll;
      lean+=(d.guard?-.086:.096)*d.force+.067*d.miss;
      twist+=(d.move===2?-.196:.137)*d.force-.163*d.miss;
      lean+=d.crush*(d.crush>0?.16:.096);
      lean+=.17*d.nod-.07*d.salute;
      twist+=.156*d.retire-.174*d.salute;
      lean+=.149*d.overreach-.092*d.checked-.105*d.knock+.093*d.winded;
      twist+=.236*d.knock-.085*d.cover-.261*d.overreach+.177*d.checked;
      if(d.stroke){
        lean+=d.stroke.lean;
        twist+=d.stroke.twist;
      }
      if(d.form){
        lean+=d.form.lean*d.windup;
        twist+=d.form.twist*d.windup;
      }
      lean+=(d.counter?.lean??-.09)*d.chamber+(d.move===2?-.155:.045)*d.chain;
      twist+=(d.counter?.turn??.11)*d.chamber-(d.counter?.turn||0)*d.riposte*.49+
        (d.guard?.347:d.move===0?-.302:.17)*d.chain;
    }
    if(a.kind==='archer'){
      const c=fract(a.draw);
      r.lift=a.shoot*(.12+.88*ease(0,.255,c)*(1-ease(.76,1,c)));
      // Turn the bow-side shoulder forward before drawing. The wrist
      // can reach full extension without lengthening the upper arm.
      const shoulder=ease(.122,.53,c)*(1-ease(.782,.991,c));
      twist+=(a.aimYaw-.451-.406*shoulder)*r.lift;
    }
    const bank=-.016*walk-.074*hit*a.hitSide-clamp(a.bank,-2,2)*w*(horse?.044:.018);
    if(horse){row++;mount(a,r,time,floor)}
    else{
      const dip=(-.04-.037*Math.sin(t*2-.48))*w;
      r.pelvis.set(.021*walk,dip-.054*a.melee-.054*cut-.052*hit-.032*a.press,-.024*w-.043*cut+.021*wind);
      write(12,O,rot(0,-.048*walk,.026*walk),r.pelvis);
      if(deferred)queueLegs(a,r);
      else legs(a,r,floor);
    }
    const breath=.005*Math.sin(time*2+a.seed*TAU)+.015*(a.duel?.winded||0)*Math.sin(time*3.465+a.seed*TAU);
    r.root.copy(P.base).add(r.pelvis);
    r.root.x+=.009*walk-.023*hit*a.hitSide;
    r.root.y+=breath;
    r.root.z+=.063*hit-.041*cut+.018*wind;
    r.chest.copy(rot(-lean,twist,bank));
    write(0,P.base,r.chest,r.root);
    const glance=(.058*Math.sin(time*1.44+a.seed*TAU)+.132*(variant-.5))*(1-.86*a.melee);
    // Counter-rotate at the neck so the eyes keep tracking the opposite
    // rider while the shoulder winds back for the second stroke.
    const look=a.duel?Math.atan2(foe.z-a.z,foe.x-a.x)-a.h:0;
    const gaze=a.duel?-.79*Math.atan2(Math.sin(look),Math.cos(look))+.13*twist:.19*twist;
    const nod=a.duel?a.duel.nod+.27*a.duel.winded+.17*a.duel.overreach-.105*a.duel.checked:0;
    const head=rot(-lean*.3+.072*hit+breath+(a.duel?.lift||0)*.13-.349*nod,gaze+glance,.41*bank-.061*hit*a.hitSide);
    const neck=point(P.neck,P.base,r.chest,r.root);
    write(11,P.neck,head,neck);
    if(horse&&a.leader){
      // The clasp follows the shoulders exactly, the hem hangs under
      // gravity. A full torso rotation would drive it through the mount.
      const pin=v(0,1.947,.135),pinAt=point(pin,P.base,r.chest,r.root);
      const d=a.duel;
      const cloth=rot(lean*.055-.043*a.gait+.085*hit,
        .196*twist-.196*a.bank+.179*(d?.wheel||0),.21*bank);
      write(17,pin,cloth,pinAt);
      const crest=v(0,2.352,.038),base=point(crest,P.neck,head,neck);
      const flex=rot(.076*hit-.106*a.gait+.08*(d?.flutter||0),-.22*a.bank-.094*twist,.054*walk);
      write(22,crest,q().copy(head).multiply(flex),base);
    }
    world(a,point(v(0,.122,-.03),O,head,neck),r.head);
    world(a,point(v(0,.354,0),O,r.chest,r.root),r.breast);
    world(a,r.root,r.belt);
    let ward=0;
    if(foe&&foe.kind===a.kind){
      const guard=a.defend*a.melee*a.open*(1-a.rebound);
      if(horse&&fract(a.seed*5.031+foe.serial*.392)<.48)
        ward=guard*(1-a.charge)*(1-ease(.24,.86,cut));
      if(a.kind==='sword'&&fract(a.seed*4.411+foe.serial*.427)<.54)
        ward=guard*(1-ease(.19,.63,cut));
    }
    r.ward+=(ward-r.ward)*(1-Math.exp(-dt*26));
    if(a.kind==='archer')archery(a,r);
    else if(!deferred&&!a.duel?.stroke?.grasp)guard(a,r,time);
  }

  // Ray parameters are in [0,1] on the current segment. Test the shield
  // as an oriented slab before the chest, head or horse it covers.
  const rel=new Vec(),ray=new Vec();
  function sphere(start,c,r){
    rel.subVectors(start,c);
    const b=rel.dot(ray),d=rel.lengthSq()-r*r,len=ray.lengthSq();
    if(d<=0)return 0;
    const disc=b*b-d*len;
    return b>=0||disc<0?Infinity:(-b-Math.sqrt(disc))/len;
  }
  function shield(start,b){
    const r=b.rig,s=b.scale,long=b.kind==='spear';
    rel.subVectors(start,r.block);
    let lo=0,hi=1;
    for(let j=0;j<3;j++){
      const axis=j===0?r.blockZ:j===1?r.blockX:r.blockY;
      const half=(j===0?.045:j===1?(long?.317:.279):(long?.446:.391))*s;
      const o=rel.dot(axis),d=ray.dot(axis);
      if(Math.abs(d)<1e-7){if(Math.abs(o)>half)return Infinity;continue}
      const u=(-half-o)/d,v=(half-o)/d;
      lo=Math.max(lo,Math.min(u,v));hi=Math.min(hi,Math.max(u,v));
      if(hi<lo)return Infinity;
    }
    return lo;
  }
  function trace(start,end,b,out){
    const r=b.rig;
    ray.subVectors(end,start);
    let k=r.shield?shield(start,b):Infinity;
    let part='shield';
    const man=Math.min(sphere(start,r.breast,.237*b.scale),sphere(start,r.head,.164*b.scale),
      sphere(start,r.belt,.188*b.scale));
    if(man<k){k=man;part='armour'}
    if(b.horse){
      const horse=Math.min(sphere(start,r.neck,.232*b.scale),sphere(start,r.muzzle,.154*b.scale),
        sphere(start,r.shoulder,.278*b.scale),sphere(start,r.barrel,.29*b.scale),sphere(start,r.croup,.284*b.scale));
      if(horse<k){k=horse;part='mount'}
    }
    if(k<=1){out.copy(start).addScaledVector(ray,k);return part}
    return null;
  }
  // Bring the previous arrow tip into each moving body's frame. Pick
  // the earliest time of impact, independent of grid traversal order.
  const prior=new Vec(),pointHit=new Vec(),relative=new Vec();
  function intercept(motion,side,start,end,dt,hit){
    const pad=1.92+Math.min(4,dt*18);
    let first=Infinity,actor=null,part=null;
    motion.visit(Math.min(start.x,end.x)-pad,Math.min(start.z,end.z)-pad,
      Math.max(start.x,end.x)+pad,Math.max(start.z,end.z)+pad,side,b=>{
        if(Math.min(start.y,end.y)>b.y+(b.horse?2.4:1.9)*b.scale)return;
        prior.copy(start);prior.x+=b.x-b.px;prior.z+=b.z-b.pz;
        const contact=trace(prior,end,b,pointHit);
        if(!contact)return;
        const t=prior.distanceToSquared(pointHit)/Math.max(1e-9,prior.distanceToSquared(end));
        if(t<first){first=t;actor=b;part=contact;hit.copy(pointHit)}
      });
    if(!actor)return null;
    const r=actor.rig,dir=new Vec().subVectors(end,start).normalize();
    if(actor.hitAge>.17){
      actor.hitAge=0;actor.hit=part==='shield'?.233:.41;
      actor.hitX=dir.x;actor.hitZ=dir.z;
      actor.hitSide=Math.sign((hit.z-actor.z)*actor.fx-(hit.x-actor.x)*actor.fz)||1;
    }
    if(part!=='shield'||dir.dot(r.blockZ)>-.15)return {actor,part};
    const bind=p=>new Vec(p.dot(r.blockX),p.dot(r.blockY),p.dot(r.blockZ));
    const at=bind(relative.subVectors(hit,r.block));
    // The face is slightly curved. Sink just the point into the panel.
    at.z=-.011*actor.scale-at.x*at.x/(2.2*actor.scale);
    return {actor,part,at,axis:bind(dir)};
  }
  function pinned(impact,at,dir){
    const {actor,axis}=impact,r=actor.rig;
    const place=(p,out)=>out.copy(r.blockX).multiplyScalar(p.x)
      .addScaledVector(r.blockY,p.y).addScaledVector(r.blockZ,p.z);
    place(impact.at,at).add(r.block);place(axis,dir);
  }
  const g0=new Vec(),g1=new Vec(),g2=new Vec(),g3=new Vec(),tmp=new Vec();
  function sweep(a,b){
    const r=a.rig;
    // Sweep the cutting edge between poses. A sub-frame cut through the
    // rim of a shield must not be lost even at 4x simulation speed.
    g0.copy(r.lastGrip);g1.copy(r.lastTip);
    const delta=Math.max(g0.distanceTo(r.grip),g1.distanceTo(r.tip));
    const steps=clamp(Math.ceil(delta/.095),1,12);
    for(let j=1;j<=steps;j++){
      const t=j/steps;
      g2.lerpVectors(g0,r.grip,t);g3.lerpVectors(g1,r.tip,t);
      const part=trace(g2,g3,b,r.touch);
      if(!part)continue;
      // Use the last clear direction, then recoil along the haft or
      // roll the sword back. The blade keeps its original length.
      const before=(j-1)/steps;
      r.stop=mix(before,t,.42);
      return part;
    }
    const part=trace(g1,r.tip,b,r.touch);
    if(part)r.stop=g1.distanceTo(r.touch)/Math.max(.001,g1.distanceTo(r.tip));
    return part;
  }

  function contact(a,b,part,time,dt,onImpact){
    const r=a.rig;
    const arm=r.tip.distanceTo(r.grip);
    const sweet=clamp(r.touch.distanceTo(r.grip)/Math.max(.01,arm),.13,1);
    const velocity=tmp.subVectors(r.tip,r.lastTip).multiplyScalar(1/Math.max(.008,dt));
    velocity.x-=b.vx;velocity.z-=b.vz;
    const force=clamp((.17+.073*velocity.length())*(.46+.54*sweet),.16,1.14);
    const block=part==='shield'||part==='parry';
    r.at=time;r.held=true;r.serial=a.serial;
    a.blocked=block;
    if(b.hitAge>.2||b.hit<force*.64){
      b.hitAge=0;b.hit=force*(block?.48:part==='mount'?.66:1);
      const range=Math.max(.1,Math.hypot(b.x-a.x,b.z-a.z));
      b.hitX=(b.x-a.x)/range;b.hitZ=(b.z-a.z)/range;
      b.hitSide=Math.sign((r.touch.z-b.z)*b.fx-(r.touch.x-b.x)*b.fz)||1;
    }
    if(onImpact)onImpact(a,b,r.touch,part,force);
  }

  function blade(a,r,foe,time){
    const short=a.kind==='archer',melee=a.melee*a.open;
    const variant=fract(a.serial*.417+a.seed*6.321);
    const deflected=r.held?ease(0,.097,time-r.at):0;
    const cut=r.cut*(1-.8*deflected),wind=a.wind*melee,follow=a.follow*melee*(1-.79*deflected);
    const march=a.gait*Math.sin(a.phase-.47),right=variant>.5?1:-1;
    const jab=ease(.71,.84,variant)*melee*(1-deflected);
    const chamber=jab*ease(.018,.15,a.beat)*(1-ease(.51,.875,a.beat));
    // Let a high diagonal stroke reach the temple above the rim.
    const high=foe?.rig.shield&&variant<.31&&!short;
    const grip=r.right.copy(r.P.handR);
    grip.x+=.049+.041*a.charge-.041*a.inward;
    grip.y+=.08*a.gait+.2*a.charge+.014*Math.sin(time+a.seed*8);
    grip.z+=.116*march-.064*a.charge;
    grip.lerp(v(.355,1.353,-.227),melee);
    grip.x+=.076*wind-.06*cut-.068*follow+.087*a.rebound-.041*a.inward;
    grip.y+=.257*wind-.041*cut-.192*follow+.113*a.rebound;
    grip.z+=.127*wind-.212*cut-.047*follow+.103*a.rebound;
    grip.lerp(v(.348-.061*cut,1.119+.137*cut,-.092-.463*cut),chamber);
    if(high){grip.y+=.267*cut;grip.x-=.111*cut}
    grip.add(r.pelvis);
    // A downhill chop and an oblique backhand use different preparation
    // and recovery paths. The edge passes outside the helmet at the top.
    const seated=-.476+.017*march+.119*a.charge+.324*a.inward;
    const angle=mix(seated,-.356,melee)+.925*wind-1.316*cut-.627*follow+.361*a.rebound;
    const off=.043-.043*a.inward*(1-melee)+melee*.057+(.241+.168*variant)*wind+.13*right*cut-.264*follow;
    const dir=r.dir.set(off,Math.cos(angle),Math.sin(angle)).normalize();
    dir.lerp(v(.037,.398-.456*cut,-.92),chamber).normalize();
    if(foe&&cut>0){
      const aim=high?foe.rig.head:foe.rig.shield&&variant<.78?foe.rig.block:foe.rig.breast;
      const d=local(a,aim);
      d.y+=high?.089:variant>.53?.188:.059;
      d.x=high?clamp(d.x-.046,-.273,.21):clamp(d.x,.046,.52);
      d.sub(grip).normalize();
      dir.lerp(d,(high?.958:.8)*cut).normalize();
    }
    // Turn the forte across an incoming cut while the sword hand
    // is free. A hand already committed to a cut cannot also guard.
    if(r.ward>0){
      grip.lerp(v(.304,1.398,-.53).add(r.pelvis),r.ward);
      dir.lerp(v(-.719,.511,-.476),r.ward).normalize();
    }
    r.length=short?.714:.965;r.exposed=r.length;
    if(short){
      // Keep the sidearm at the belt until the bow hand has lowered.
      const draw=ease(.266,.993,a.sidearm),angle=2.53*(1-draw);
      const blade=v(.064+.478*Math.sin(angle),Math.cos(angle),Math.sin(angle)).normalize();
      grip.lerp(v(.253,.928,-.048).add(r.pelvis),1-draw);
      grip.x+=.088*Math.sin(Math.PI*draw);
      dir.lerp(blade,1-draw).normalize();
    }
  }

  function polearm(a,r,b,time,dt){
    const horse=a.horse,variant=fract(a.seed*13.79)-.5;
    const melee=a.melee*(1-a.tight);
    const level=Math.max(melee,a.charge*(1-.82*a.melee))*a.open;
    const signal=a.signal||0;
    const order=ease(0,.21,signal)*(1-ease(.51,1,signal));
    const show=order*(1-.85*melee);
    const cut=r.cut*(1-a.tight),wind=a.wind*melee*a.open;
    const carry=level*(1-.91*show);
    const beat=Math.sin(a.phase)*a.gait;
    const grip=r.right.copy(r.P.handR);
    grip.x=horse?.411-.034*a.inward:.318-.052*a.inward;
    grip.z+=.042*beat+.054*a.inward;
    grip.y+=.025*beat;
    grip.lerp(horse?v(.442,1.764+.083*variant,-.241):v(.358,1.18+.183*variant,-.138),carry);
    grip.x+=.046*wind-.021*cut-(.026*a.inward-.118*Math.max(0,a.butt))*carry;
    grip.y+=.048*wind+.064*cut+.081*a.rebound;
    grip.z+=.213*wind-(horse?.204:.293)*cut+.132*a.rebound;
    grip.lerp(v(.481,2.138,-.182),show);
    grip.add(r.pelvis);
    const recover=(.39+.16*variant)*melee*(1-cut)*(1-.87*a.charge);
    const high=a.leader?.style===0||a.leader?.style===3?1:fract(a.seed*9.3+a.serial*.391)>.62?.77:0;
    const arc=high*wind*(1-a.charge);
    grip.y+=.219*arc;grip.x+=.047*arc;
    const lift=(horse?.137:.087)+recover+.297*arc;
    const idle=-.071+.064*variant+.017*Math.sin(time+a.seed*6)+.032*beat;
    const angle=mix(idle,-Math.PI/2+lift+.108*wind-.089*cut+.218*a.rebound,carry)-.44*show;
    const dir=r.dir.set(.017-.034*a.inward+.058*show+.179*arc,Math.cos(angle),Math.sin(angle)).normalize();
    const weapon=horse?(a.leader?.reach??(a.leader?.style===0?2.53:a.leader?2.58:2.57)):2.77;
    let slide=0;
    if(b&&carry>.05){
      const target=b.rig.shield?b.rig.block:b.rig.breast;
      const aim=local(a,target);
      aim.y+=.062+.177*variant;
      // Bring the point around the horse's cheek, never through its
      // neck. Leave room on the outside of our own helmet and shield.
      aim.x=clamp(aim.x,horse?-.068:.014,horse?.662:.549);
      if(horse&&b.horse)aim.y=Math.max(1.81,aim.y);
      const d=aim.sub(grip);
      d.z=Math.min(-.48,d.z);
      const length=d.length();
      d.normalize();
      d.x=clamp(d.x,horse?-.166:-.198,.104);
      dir.lerp(d.normalize(),carry*(.093+.864*cut)).normalize();
      dir.x-=a.butt*.061*carry;
      dir.normalize();
      // Choke up on the shaft as the target closes. The butt moves
      // back the same distance and the blade remains full length.
      slide=clamp(weapon-length+.069-.266*cut+.18*wind+.148*a.rebound,0,horse?1.06:1.03)*carry;
    }
    // A mounted guard carries the point across the line of the
    // oncoming haft, above the ears. Keep the initial lance couched.
    if(r.ward>0){
      grip.lerp(v(.414,1.89,-.302).add(r.pelvis),r.ward);
      dir.lerp(v(-.439,.013,-.899),r.ward).normalize();
    }
    if(a.duel){
      // Place both shafts on the same contact point. Solve the bracing
      // hand afterwards, once the final line of the weapon is known.
      const {guard,gather,lock,fake,cross,tell,hint,rest,form,windup,riposte,
        chain,counter,chamber,second,lift,roll,stroke,force,miss}=a.duel;
      // Lower the idle pole into view. Grip it nearer the head so the
      // two points stay separated even before a cue has been revealed.
      dir.lerp(v(.048,.54+.052*variant+.014*Math.sin(time*1.3+a.seed*6),-.84),rest*(1-show)).normalize();
      slide+=.32*rest*(1-show);
      if(a.duel.retire){
        const lower=a.duel.retire;
        grip.lerp(v(.437,1.688+.012*Math.sin(time*2),-.228).add(r.pelvis),lower);
        dir.lerp(v(.126,.142-.085*a.duel.nod,-.982),lower);
        slide+=.343*lower;
      }
      if(tell){
        // Three distinct starting silhouettes. The weapon drops for a
        // thrust, rises across the body for a block, or draws back.
        const aim=hint===0?v(.04,.12,-.99):hint===1?v(-.34,.54,-.77):v(.12,.92,-.37);
        dir.lerp(aim,tell).normalize();
        grip.z+=(hint===2?.19:-.07)*tell;
        grip.y+=(hint===1?.19:-.045)*tell;
      }
      if(guard){
        const brace=wind*(1-lock);
        dir.lerp(v(-.36,.45,-.81),brace).normalize();
        grip.y+=.178*brace;grip.z-=.11*brace;
      }
      grip.y+=(guard?.17:-.095)*lock+.13*fake;
      grip.x+=.065*fake;
      dir.y-=.42*fake;dir.x+=.11*fake;
      const rebound=a.duel.follow*(.34+.27*a.flinch);
      dir.x+=.112*gather;dir.y+=rebound;
      if(stroke){
        grip.x+=stroke.x;grip.y+=stroke.y;grip.z+=stroke.z;
        dir.lerp(v(...stroke.aim),stroke.set);
        dir.x+=stroke.yaw;dir.y+=stroke.pitch;
        if(stroke.cradle){
          const rise=stroke.aim[1];
          grip.lerp(v(.36,1.829+.118*rise,-.173).add(r.pelvis),stroke.cradle);
          dir.lerp(v(-.75-.097*rise,.78*rise,-.526),stroke.cradle);
        }
      }
      if(form){
        grip.y+=form.lift*windup;
        grip.z+=form.draw*windup;
        if(windup)dir.lerp(v(...form.aim),windup);
      }
      if(chain){
        const amount=chain*(1-.61*windup);
        if(guard){
          dir.lerp(v(.075,.06,-.994),amount*.71);
          grip.y-=.169*amount;grip.z+=.125*amount;
        }else if(a.duel.move===0){
          dir.lerp(v(-.29,.689,-.66),amount);
          grip.y+=.116*amount;grip.z+=.076*amount;
        }else{
          dir.lerp(v(.024,.29,-.95),amount*.76);
          grip.z+=.218*amount;
        }
      }
      // Drive a successful thrust from the shoulder, brace a block
      // higher, or roll underneath the guard on a feint. A mistimed
      // stroke checks short and has to be recovered before contact.
      grip.y+=(guard?.094:-.051)*force-.098*miss;
      grip.z-=(guard?.036:.107)*force-.088*miss;
      dir.y+=((guard?.198:-.087)*force-.232*miss)*(1-lock);
      dir.x+=.094*miss*(1-lock);
      grip.y+=.142*lift;grip.x+=.114*roll;
      dir.y+=lift;dir.x+=.35*roll;
      if(chamber){
        grip.y+=(counter?.lift??.15)*chamber;
        grip.z+=(counter?.draw??.08)*chamber;
        dir.lerp(counter?v(...counter.aim):v(-.177,.58,-.796),chamber);
      }
      grip.y+=.076*second-.161*riposte-.16*Math.abs(a.duel.crush);
      grip.y+=.101*a.duel.cover+.08*a.duel.knock-.122*a.duel.overreach;
      grip.z+=.047*a.duel.checked+.073*a.duel.secondHit;
      dir.y+=(.235*a.duel.knock-.266*a.duel.overreach)*(1-lock);
      dir.x-=.174*a.duel.secondHit*(1-lock);
      grip.z-=.133*riposte;
      reachGrip(r,r.P.shR,grip);
      // Set the crossing on the steel beyond the tassels. Choke up on
      // the shaft until both horses have separated on the release.
      const target=local(a,cross).sub(grip);
      const length=target.length()-.09+(guard?.47:.42)*lock;
      dir.normalize().lerp(target.normalize(),lock).normalize();
      slide=mix(slide,clamp(weapon-length,0,1.48),gather);
      // Neither palm slides while both fists are closed on the haft.
      if(stroke?.cradle)slide=mix(slide,.256,stroke.cradle);
      if(a.duel.form?.overhead){
        // Draw the butt down for leverage before extending into the cut.
        slide=Math.max(slide,.72*windup);
      }
      // These curves already include gathering, bracing and release.
      // A temporal filter here makes the blade creep past a paused bind.
      r.slide=slide;
    }else r.slide+=(slide-r.slide)*(1-Math.exp(-dt*22));
    r.length=weapon;r.exposed=weapon-r.slide;
  }

  // Test the entire shaft (including the ferrule behind the hand), not
  // just the cutting point. Slide the hand across a small neighbourhood
  // on the outside of the body, preserving both length and tip aim.
  const butt=new Vec(),nearHit=new Vec(),from=new Vec(),to=new Vec();
  const alternatives=[
    [0,.061],[.052,0],[-.052,0],[0,-.071],[.056,.071],[-.056,.071],
    [.101,.026],[-.089,.037],[.057,-.09],[-.062,-.09],
    [.115,-.061],[.126,.086],[0,.134],[-.053,.127],[.062,.127],
    [-.135,.11],[-.12,-.095],[-.106,-.144],[.091,-.141],[.003,-.149],
    [0,0,.104],[0,0,-.112],[.084,.035,-.137],[-.104,.06,.112],
    [.077,-.056,-.14],[-.098,-.08,.112]
  ];
  function obstructed(a,r,hand,dir,pole){
    world(a,hand,from);
    world(a,to.copy(hand).addScaledVector(dir,r.exposed),to);
    if(pole)world(a,butt.copy(hand).addScaledVector(dir,r.exposed-r.length-.95),butt);
    // The solver must not trade a neighbour's shield for our own.
    if(trace(pole?butt:from,to,a,nearHit))return true;
    const friends=a.friends;
    for(let i=0;i<friends.length;i++){
      const b=friends[i];
      if(trace(pole?butt:from,to,b,nearHit))return true;
    }
    return false;
  }
  function clearAllies(a,r,dt){
    const pole=a.horse||a.kind==='spear';
    if(a.kind==='archer'&&a.sidearm<.28){r.avoidX=r.avoidZ=0;return}
    const min=a.horse?.349:pole?.274:.239,max=a.horse?.565:.476;
    const hand=v(),dir=v();
    const keep=Math.exp(-dt*4);
    let x=r.avoidX*keep,z=r.avoidZ*keep,angle=r.avoidAngle*keep;
    for(let i=-1;i<alternatives.length;i++){
      if(i>=0){
        const p=alternatives[i];
        if(!pole&&(i>3&&a.striking||p.length>2))break;
        x=p[0];z=p[1];angle=p[2]||0;
        if(Math.abs(x-r.avoidX)>.147||Math.abs(z-r.avoidZ)>.165){x=z=angle=0;continue}
      }
      hand.copy(r.right);hand.x+=x;hand.z+=z;
      if(i>=0){
        hand.x=clamp(hand.x,min,max);
        hand.z=Math.min(hand.z,hand.y<1.34?-.044:.136);
        x=hand.x-r.right.x;z=hand.z-r.right.z;
      }
      dir.copy(r.dir);
      if(pole){dir.x+=angle-x*.62;dir.normalize()}
      if(!obstructed(a,r,hand,dir,pole))break;
      x=z=angle=0;
    }
    const step=dt*2.51;
    r.avoidX+=clamp(x-r.avoidX,-step,step);
    r.avoidZ+=clamp(z-r.avoidZ,-step,step);
    r.right.x+=r.avoidX;r.right.z+=r.avoidZ;
    if(pole){
      r.avoidAngle+=clamp(angle-r.avoidAngle,-step,step);
      r.dir.x+=r.avoidAngle-r.avoidX*.62;r.dir.normalize();
    }
  }

  function minPoint(r){
    // Allow the hand to slide up the shaft only as far as the ground
    // permits. Otherwise a raised spear can stick through the terrain.
    return r.length-clamp((r.right.y-.029)/Math.max(.1,r.dir.y)-1.012,0,1.53);
  }
  function propose(a,time,dt,floor){
    vi=qi=0;
    const r=a.rig;
    r.lastGrip.copy(r.grip);r.lastTip.copy(r.tip);r.lastDir.copy(r.dir);
    r.lastLength=r.exposed;
    if(a.horse||a.kind==='spear')polearm(a,r,a.foe,time,dt);
    else blade(a,r,a.foe,time);
    // Bound the rotation in joint space, independent of the speed of
    // the mount. Retargeting across the ranks must not whip the point
    // across a neighbour in a single frame.
    if(!a.duel&&r.ready&&dt>0){
      const rate=a.horse||a.kind==='spear'?6.83:a.kind==='archer'?12.6:17;
      const dot=clamp(r.lastDir.dot(r.dir),-1,1),angle=rate*dt;
      const speed=a.horse?3.8:a.kind==='archer'?6.45:5.64;
      const travel=r.right.distanceToSquared(r.previous);
      if(travel>(speed*dt)**2)r.right.lerp(r.previous,1-speed*dt/Math.sqrt(travel));
      if(angle<Math.PI&&dot<Math.cos(angle)){
        const side=v().copy(r.dir).addScaledVector(r.lastDir,-dot).normalize();
        r.dir.copy(r.lastDir).multiplyScalar(Math.cos(angle)).addScaledVector(side,Math.sin(angle));
      }
      r.exposed=clamp(r.exposed,r.lastLength-6.5*dt,r.lastLength+6.5*dt);
    }
    if(!a.duel)clearAllies(a,r,dt);
    if(r.held){
      const block=1-ease(.013,a.blocked?.186:.177,time-r.at);
      r.dir.lerp(r.lockedDir,block).normalize();
      r.right.lerp(r.lockedGrip,block);
      r.exposed=mix(r.exposed,r.lockedLength,block);
    }
    if(a.horse||a.kind==='spear'){
      // The hand and the butt pass outside the breastplate. Forbid
      // aiming back through the bearer when another rider cuts across.
      const cross=a.horse?ease(1.78,1.87,r.right.y+.63*r.dir.y):0;
      r.dir.x=clamp(r.dir.x,-.222-.216*cross-.49*(a.duel?.stroke?.cradle||0),.148);r.dir.normalize();
      r.right.x=Math.max(r.right.x,(a.horse?.353:.269)+Math.max(0,r.dir.x)*.46);
      r.right.y=Math.max(r.right.y,1.012*r.dir.y+.034);
      if(a.duel){
        // The ferrule clearance above may have shifted the hand further
        // out. Preserve the new lateral offset and yield at the elbow.
        const shoulder=point(r.P.shR,r.P.base,r.chest,r.root);
        const dx=r.right.x-shoulder.x,dy=r.right.y-shoulder.y,dz=r.right.z-shoulder.z;
        const span=dy*dy+dz*dz,limit=.602**2-dx*dx;
        if(span>limit&&span>0){
          const k=Math.sqrt(Math.max(0,limit)/span);
          r.right.y=shoulder.y+k*dy;r.right.z=shoulder.z+k*dz;
        }
        // Resolve the final line from the constrained hand. A residual
        // clearance offset from the backswing must not pull the edge off
        // the bind, especially after a wheel on the hindquarters.
        const settle=ease(.79,.995,a.duel.lock);
        if(settle){
          const target=local(a,a.duel.cross).sub(r.right).normalize();
          r.dir.lerp(target,settle).normalize();
        }
        // The two duel lanes are clear of allies. On the backswing it
        // is the rider's own haunches that can catch the long ferrule.
        // Rotate the haft out around the palm without a last-frame bias.
        if(r.dir.x>0){
          const out=v().subVectors(r.right,local(a,r.croup));
          const along=out.dot(r.dir);
          if(along>.1){
            const gap=.32-out.addScaledVector(r.dir,-along).length();
            if(gap>0){
              // While the edges are bound, yield at the elbow instead
              // of pulling the tip away from the opposing blade.
              if(settle){
                const room=Math.sqrt(Math.max(0,.602**2-span))-dx;
                const shift=Math.min(.9*gap*settle,Math.max(0,room));
                const reach=local(a,a.duel.cross).distanceTo(r.right);
                r.right.x+=shift;
                r.dir.x-=shift/Math.max(.1,reach);
              }
              r.dir.x-=1.1*gap/along*(1-settle);
              r.dir.normalize();
            }
          }
        }
      }
      r.exposed=Math.max(r.exposed,minPoint(r));
      if(a.duel&&floor&&r.dir.y>.39){
        // The actual ground under a raised pole can sit higher than
        // the horse. Feed the shaft forward through the palm to clear it.
        world(a,butt.copy(r.right).addScaledVector(r.dir,r.exposed-r.length-.95),butt);
        const lift=floor(butt.x,butt.z)+.105-butt.y;
        if(lift>0)r.exposed=Math.min(r.length,r.exposed+lift/(a.scale*r.dir.y));
      }
    }
    world(a,r.right,r.grip);
    world(a,v().copy(r.right).addScaledVector(r.dir,r.exposed),r.tip);
  }

  // Test both moving weapons at the same instant. A parry is a
  // single event shared by the two combatants, regardless of draw order.
  const pa=new Vec(),pb=new Vec(),ea=new Vec(),eb=new Vec();
  function parry(a,b,time,dt,onImpact){
    const r=a.rig,t=b.rig;
    if(!r.ready||!t.ready||r.held||t.held||b.foe!==a)return;
    if(!b.striking&&b.defend<.32||a.open<.3||b.open<.3)return;
    if(a.kind==='archer'&&a.sidearm<.95||b.kind==='archer'&&b.sidearm<.95)return;
    const steps=clamp(Math.ceil(Math.max(r.tip.distanceTo(r.lastTip),t.tip.distanceTo(t.lastTip))/.075),1,14);
    for(let j=1;j<=steps;j++){
      const at=j/steps;
      pa.lerpVectors(r.lastGrip,r.grip,at);pb.lerpVectors(t.lastGrip,t.grip,at);
      ea.lerpVectors(r.lastTip,r.tip,at);eb.lerpVectors(t.lastTip,t.tip,at);
      const x=g0.subVectors(ea,pa),y=g1.subVectors(eb,pb),d=g2.subVectors(pb,pa);
      const dx=d.dot(x),dy=d.dot(y),xx=x.lengthSq(),yy=y.lengthSq(),xy=x.dot(y);
      const l=xx*yy-xy*xy;
      if(l<.00001)continue;
      let s=clamp((dx*yy-dy*xy)/l,.19,1);
      const u=clamp((s*xy-dy)/yy,.19,1);
      s=clamp((dx+u*xy)/xx,.19,1);
      const p=r.touch.copy(pa).addScaledVector(x,s),q=t.touch.copy(pb).addScaledVector(y,u);
      if(p.distanceToSquared(q)>.003844)continue;
      // Armour and shields in front of a possible crossing win.
      if(trace(pa,p,b,g3)||trace(pb,q,a,g3))return;
      p.lerp(q,.5);q.copy(p);
      r.stop=t.stop=at;
      contact(a,b,'parry',time,dt,onImpact);
      contact(b,a,'parry',time,dt,null);
      stopCut(a,true);stopCut(b,true);
      return;
    }
  }
  function stopCut(a,parried=false){
    vi=0;
    const r=a.rig,k=1-r.stop;
    r.dir.lerp(r.lastDir,k).normalize();
    r.right.lerp(r.previous,k);
    r.exposed=mix(r.exposed,r.lastLength,k);
    if(!parried&&(a.horse||a.kind==='spear')){
      const limit=local(a,r.touch).sub(r.right).length();
      r.right.y=Math.max(r.right.y,1.012*r.dir.y+.034);
      r.exposed=Math.max(minPoint(r),Math.min(r.exposed,limit));
    }
    world(a,r.right,r.grip);
    world(a,v().copy(r.right).addScaledVector(r.dir,r.exposed),r.tip);
  }
  // An opponent can raise the shield while our blade is already
  // against the rim. Find the nearest clear pose on the return arc.
  const lifted=new Vec(),edge=new Vec(),safe=new Vec();
  function clearEdge(a,b,pole){
    const r=a.rig;
    if(!trace(r.grip,r.tip,b,edge))return;
    if(pole){
      r.exposed=clamp(edge.distanceTo(r.grip)/a.scale-.006,minPoint(r),r.exposed);
      r.slide=r.length-r.exposed;
    }else{
      const to=v();
      let lo=0,hi=1;
      lifted.set(.12,.99,-.078).normalize();
      for(let j=0;j<8;j++){
        const k=.5*(lo+hi);
        safe.lerpVectors(r.dir,lifted,k).normalize();
        world(a,to.copy(r.right).addScaledVector(safe,r.exposed),r.tip);
        if(trace(r.grip,r.tip,b,edge))lo=k;
        else hi=k;
      }
      r.dir.lerp(lifted,hi).normalize();
    }
    world(a,v().copy(r.right).addScaledVector(r.dir,r.exposed),r.tip);
  }
  // The rider has two free joints where the archer carries a bowstring.
  // Run the knotted section along the pole, then let the loose ends hang
  // from a second hinge. Both joints share the seam below the ferrule.
  function silk(a,r,hand,at,time){
    const stem=(a.leader.socket??1.97)-.061;
    const root=v().copy(hand).addScaledVector(Y,stem);
    const knot=v().copy(at).addScaledVector(r.dir,stem);
    const angle=time*6.2+a.seed*5,gravity=v(.054*Math.sin(angle),1,-.06);
    const d=a.duel;
    if(d){
      gravity.x+=.25*d.roll+.092*d.fake-.129*a.sideStep;
      gravity.y+=d.flutter;
      gravity.z-=.155*a.travel+.55*d.cut+.25*d.flutter-.34*d.chamber;
    }else gravity.z-=.23*a.gait+.49*a.charge;
    gravity.y=Math.max(.23,gravity.y);
    const close=v().copy(r.dir).multiplyScalar(.88).addScaledVector(gravity,.37).normalize();
    const end=v().copy(gravity).addScaledVector(close,.21).normalize();
    const fixed=q().setFromUnitVectors(Y,close);
    write(15,root,fixed,knot);
    root.y-=.122;knot.addScaledVector(close,-.122);
    write(16,root,q().setFromUnitVectors(Y,end),knot);
  }
  function finish(a,time,dt,onImpact){
    vi=qi=0;row=a.row;
    const r=a.rig,b=a.foe,pole=a.horse||a.kind==='spear';
    const hand=r.P.handR;
    const swing=a.striking||(pole&&a.charge>.49&&a.melee>.2);
    if(dt&&a.tight>.65&&r.cut>.49&&b&&r.bash!==a.serial){
      const rim=v().copy(r.block).addScaledVector(r.blockX,.24*a.scale);
      const boss=v().copy(rim).addScaledVector(r.blockZ,.077*a.scale);
      if(trace(rim,boss,b,r.touch)){
        r.bash=a.serial;
        contact(a,b,'shield',time,dt,onImpact);
      }
    }
    if(dt&&r.ready&&!r.held&&swing&&b&&a.open>.3){
      const part=sweep(a,b);
      if(part){contact(a,b,part,time,dt,onImpact);stopCut(a)}
    }
    for(let i=0;i<a.others.length;i++){
      const neighbor=a.others[i];
      if(neighbor!==b)clearEdge(a,neighbor,pole);
    }
    if(b){
      clearEdge(a,b,pole);
      if(r.at===time&&dt>0){
        r.lockedDir.copy(r.dir);r.lockedGrip.copy(r.right);r.lockedLength=r.exposed;
      }
    }
    const orientation=q().setFromUnitVectors(Y,r.dir);
    if(a.duel){
      if(a.duel.stroke?.grasp)guard(a,r,time);
      // Roll the forearm to receive on the flat and turn the edge back
      // into the cut. The weapon and the fingers use the same rotation.
      const d=a.duel;
      const roll=(d.guard?.61:-.31)*a.wind-.52*d.fake+.68*d.roll+.27*d.lift+
        .74*d.chamber-.25*d.riposte-.48*(d.form?.twist||0)*d.windup;
      orientation.multiply(rot(0,roll+(d.stroke?.roll??0)+.217*d.force-.31*d.miss+.35*d.cover-.314*d.knock,0));
    }
    // The dao mesh is authored at a carrying angle. Undo that angle
    // for the weapon only. The fingers wrap the hilt in its local frame.
    const wrist=pole?orientation:q().copy(orientation).multiply(rot(.55));
    const at=v().copy(r.right).addScaledVector(r.dir,r.exposed-r.length);
    write(a.kind==='archer'?22:5,hand,wrist,at);
    if(a.horse&&a.leader)silk(a,r,hand,at,time);
    if(a.kind==='archer'){
      const draw=ease(.022,.28,a.sidearm),lift=r.lift;
      const handAngle=rot(-.15*lift,.17*lift,-.86*lift).slerp(orientation,draw);
      arm(r,true,r.fingers.lerp(r.right,draw),handAngle,v(.77,-.81+1.09*lift,.81));
    }else arm(r,true,r.right,orientation,v(.71+.4*a.wind,-.76+.58*a.wind+(a.duel?.stroke?.elbow??0),.62));
    r.ready=true;r.previous.copy(r.right);
  }
  function update(bodies,time,dt,floor,onImpact){
    let next=0;
    for(let i=0;i<bodies.length;i++){
      const a=bodies[i];a.row=next;next+=a.horse?2:1;
      support(a,time,dt,a.near?floor:null);
      if(batch&&queued===batch.capacity)finishLegs(time);
    }
    if(queued)finishLegs(time);
    for(let i=0;i<bodies.length;i++)propose(bodies[i],time,dt,floor);
    if(dt)for(let i=0;i<bodies.length;i++){
      const a=bodies[i],b=a.foe;
      if(a.striking&&b&&(!b.striking||a.row<b.row))parry(a,b,time,dt,onImpact);
    }
    for(let i=0;i<bodies.length;i++)finish(bodies[i],time,dt,onImpact);
    texture.needsUpdate=true;
  }
  return {texture,rest,update,trace,intercept,pinned,straps,slots,capture,useKernel,hooves:hocks.map(h=>h.toe),
    get backend(){return batch?'moonbit':'js'},reset(){recorded=0}};

}
if(typeof module!=='undefined')module.exports={battleAnatomy,battleRig};
