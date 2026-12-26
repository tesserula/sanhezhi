// SPDX-License-Identifier: MPL-2.0
/* The Worker resolves opposing formations. The field resolves bodies in
 * metres, completely independent of zoom and of how instances are sorted
 * for drawing. A rider and horse share one moving capsule. */
function battleMotion(head){
  'use strict';
  head??=new Int32Array(256*256);
  const TAU=Math.PI*2,clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
  const smooth=(l,h,x)=>{x=clamp((x-l)/(h-l),0,1);return x*x*(3-2*x)};
  const wrap=a=>a-TAU*Math.floor(.5+a/TAU);
  const bodies=[];
  const cell=(x,z)=>((z&255)<<8)|(x&255);
  const SIZE=3.75;
  const shifts=[-257,-256,-255,-1,0,1,255,256,257];
  function begin(){bodies.length=0}
  function body(kind,side,index,scale,seed,phase,leader){
    const horse=kind==='rider';
    return {kind,side,index,scale,seed,phase,horse,leader,
      // Planar support segment from the croup to just behind the bit.
      back:horse?-.5*scale:0,front:horse?.84*scale:0,radius:(horse?.43:.394)*scale,
      weight:horse?.27:kind==='spear'?.82:1,slot:index,live:false,next:-1,simSlot:-1,snap:false,
      x:0,z:0,y:0,h:0,fx:1,fz:0,vx:0,vz:0,px:0,pz:0,
      gx:0,gz:0,tx:0,tz:0,th:0,postX:0,postZ:0,stepX:0,stepZ:0,speed:0,gait:0,stride:0,bank:0,travel:0,
      tight:0,inward:0,tuck:0,butt:0,sideRoom:0,space:1,cover:1,charge:0,guard:0,melee:0,open:1,clear:1,shoot:0,impact:0,impactAge:10,
      friends:[],others:[],foe:null,beat:-1,span:1,wind:0,cut:0,follow:0,
      hit:0,hitAge:10,hitSide:0,hitX:0,hitZ:0,flinch:0,rebound:0,blocked:false,serial:0,
      delay:0,sidearm:0,draw:0,elevation:.16,aimYaw:0,stagger:0,sideStep:0,press:0,defend:0};
  }
  function set(a,x,z,heading,u,snap){
    a.snap=snap||!a.live;
    if(a.snap){
      a.x=a.gx=a.tx=x;a.z=a.gz=a.tz=z;a.h=heading;
      a.fx=Math.cos(heading);a.fz=Math.sin(heading);
      a.vx=a.vz=a.speed=a.gait=a.stride=a.stepX=a.stepZ=0;
    }
    a.live=true;a.u=u;a.px=a.x;a.pz=a.z;
    const press=a.melee*(.055*a.cut-.091*a.wind)*(1-a.gait);
    const shift=press+.146*a.tight*a.cut*a.melee-.061*a.press;
    const push=(a.horse?.109:.173)*a.flinch;
    a.postX=x;a.postZ=z;
    a.tx=x+a.stepX+a.fx*shift+a.hitX*push;a.tz=z+a.stepZ+a.fz*shift+a.hitZ*push;a.th=heading;
    bodies.push(a);
  }
  function grid(){
    head.fill(-1);
    for(let i=0;i<bodies.length;i++){
      const a=bodies[i],k=cell(Math.floor(a.x/SIZE)+128,Math.floor(a.z/SIZE)+128);
      a.next=head[k];a.cell=k;head[k]=i;
    }
  }
  // Keep elbows clear even when two
  // friendly formations pass through the same waypoint. Only remove
  // normal velocity. Sliding past a shoulder retains tangential speed.
  function pair(a,b,resolve){
    let x=b.x-a.x,z=b.z-a.z;
    const r=a.radius+b.radius;
    if(a.horse||b.horse){
      const da=x*a.fx+z*a.fz,db=x*b.fx+z*b.fz,k=a.fx*b.fx+a.fz*b.fz;
      let s=clamp((da-k*db)/Math.max(1e-7,1-k*k),a.back,a.front);
      const t=clamp(k*s-db,b.back,b.front);
      s=clamp(da+k*t,a.back,a.front);
      x+=t*b.fx-s*a.fx;z+=t*b.fz-s*a.fz;
    }
    const d2=x*x+z*z;
    if(!resolve)return Math.sqrt(d2)-r;
    if(d2>=(r-.0002)*(r-.0002))return 0;
    const d=Math.sqrt(d2);
    if(d>.0001){x/=d;z/=d}
    else{
      x=-a.fz;z=a.fx;
      if((b.x-a.x)*x+(b.z-a.z)*z<0){x=-x;z=-z}
    }
    const wa=a.weight/(a.weight+b.weight),wb=1-wa;
    const dist=r-d;
    // Resolve a little past contact to carry a correction along a
    // tightly packed file. Cap the extra clearance at one centimetre.
    const push=dist+Math.min(.01,.33*dist);
    a.x-=x*push*wa;a.z-=z*push*wa;
    b.x+=x*push*wb;b.z+=z*push*wb;
    const v=(a.vx-b.vx)*x+(a.vz-b.vz)*z;
    if(v>0){
      a.vx-=x*v*wa;a.vz-=z*v*wa;
      b.vx+=x*v*wb;b.vz+=z*v*wb;
      if(v>1.25){
        a.press=Math.max(a.press,Math.min(.95,wa*v*.26));
        b.press=Math.max(b.press,Math.min(.95,wb*v*.26));
      }
    }
    return dist;
  }
  // Keep a short list of close pairs during one solver substep. The
  // next iterations only touch these pairs, even if the other wing is
  // still marching. Rebuild on large corrections or accumulating drift.
  let pairs=new Uint32Array(16384);
  function candidates(){
    grid();
    let n=0;
    for(let i=0;i<bodies.length;i++){
      const a=bodies[i];
      for(let k=0;k<9;k++){
        for(let j=head[(a.cell+shifts[k])&65535];j>i;){
          const b=bodies[j],dx=a.x-b.x,dz=a.z-b.z;
          const bound=a.front+b.front+a.radius+b.radius+.154;
          if(dx*dx+dz*dz<bound*bound){
            if(n===pairs.length){
              const more=new Uint32Array(n*2);more.set(pairs);pairs=more;
            }
            pairs[n++]=(i<<16)|j;
          }
          j=b.next;
        }
      }
    }
    return n;
  }
  function constrain(passes){
    let n=candidates(),drift=0;
    for(let pass=0;pass<passes;pass++){
      let worst=0;
      for(let k=0;k<n;k++){
        const c=pairs[k];
        worst=Math.max(worst,pair(bodies[c>>>16],bodies[c&65535],true));
      }
      if(worst<.002||pass>=3&&worst<.013)break;
      drift+=worst;
      if(worst>.089||drift>.23){n=candidates();drift=0}
    }
  }

  function advance(a,dt,t,inv){
    const gx=a.gx+(a.tx-a.gx)*t,gz=a.gz+(a.tz-a.gz)*t;
    const dx=gx-a.x,dz=gz-a.z;
    // Follow the velocity of a moving slot. A new layout is a destination,
    // never a teleport, even when changing files in a wide formation.
    const desiredX=(a.tx-a.gx)*inv,desiredZ=(a.tz-a.gz)*inv;
    const x=desiredX+(dx-desiredX*dt)*8,z=desiredZ+(dz-desiredZ*dt)*8;
    const cap=a.horse?17.5:8.6,v2=x*x+z*z;
    const k=v2>cap*cap?cap/Math.sqrt(v2):1;
    const ax=x*k-a.vx,az=z*k-a.vz,acc=(a.horse?22:18)*dt;
    const slowing=a.vx*ax+a.vz*az<0;
    const k2=slowing?1-Math.exp(-dt*(a.horse?28:32)):
      ax*ax+az*az>acc*acc?acc/Math.sqrt(ax*ax+az*az):1;
    a.vx+=k2*ax;a.vz+=k2*az;
    const u=a.u;
    let h=a.th;
    if(a.foe?.live&&u.state!=='rout'&&a.speed<(a.horse?4:2.5)){
      const toward=Math.atan2(a.foe.z-a.z,a.foe.x-a.x);
      const arc=a.open<.48?.146:Math.PI;
      h+=clamp(wrap(toward-h),-arc,arc);
    }else if(v2>1.5&&a.speed>1.4){
      const turn=wrap(Math.atan2(a.vz,a.vx)-h);
      h+=turn*smooth(1.4,3.8,a.speed);
    }
    const rate=(a.horse?2.4:4.9)*dt;
    const turn=clamp(wrap(h-a.h),-rate,rate);
    a.h=wrap(a.h+turn);a.fx=Math.cos(a.h);a.fz=Math.sin(a.h);
    a.bank+=(turn/dt-a.bank)*(1-Math.exp(-dt*7));
    a.x+=a.vx*dt;a.z+=a.vz*dt;
  }

  function sense(a){
    const u=a.u,pole=a.horse||a.kind==='spear',rout=u.state==='rout';
    let target=null,score=1e6,clear=1,space=1,cover=1,sideRoom=0;
    const friends=a.friends,others=a.others;
    friends.length=others.length=0;
    const lane=(a.horse?.405:.304)*a.scale;
    const near=a.horse||a.kind==='spear'?7.45:3.68;
    const n=near>SIZE?2:1;
    for(let cz=-n;cz<=n;cz++)for(let cx=-n;cx<=n;cx++){
      let i=head[(a.cell+256*cz+cx)&65535];
      while(i>=0){
        const b=bodies[i];i=b.next;
        if(b===a)continue;
        const x=b.x-a.x,z=b.z-a.z,d2=x*x+z*z;
        if(d2>near*near)continue;
        const along=x*a.fx+z*a.fz,right=z*a.fx-x*a.fz;
        if(b.side===a.side){
          if(right>-.83&&right<1.54&&along>(pole?-2.43:-.61)&&along<(pole?3.8:1.84))friends.push(b);
          if(Math.abs(along)<.84&&Math.abs(right)<1.54){
            const gap=(Math.abs(right)+.27*Math.abs(along))/(a.scale+b.scale);
            if(right>0)space=Math.min(space,smooth(.396,.573,gap));
            else cover=Math.min(cover,smooth(.396,.573,gap));
          }
          if((b.kind==='spear'||b.kind==='sword')&&along>-2.4&&along<3.8&&right>-.85&&right<1.58){
            // The rim of the shield projects farther into the lane than
            // its owner's shoulders, especially when files turn inward.
            const c=a.fx*b.fx+a.fz*b.fz,s=a.fx*b.fz-a.fz*b.fx;
            const center=right+(.39*s-.184*c)*b.scale;
            const lateral=Math.abs(center-lane)-(.33*Math.abs(c)+.052)*b.scale;
            const ahead=along+(.39*c+.184*s)*b.scale;
            if(ahead>.11){
              const end=smooth(pole?3.13:1.45,pole?3.91:1.97,ahead);
              clear=Math.min(clear,Math.max(smooth(-.014,.093,lateral),end));
            }else if(pole&&ahead>-1.88&&lateral<.14){
              const shift=(1-smooth(-.06,.14,lateral))*(center<lane?1:-.7);
              if(Math.abs(shift)>Math.abs(sideRoom))sideRoom=shift;
            }
          }
          if(along>.08&&along<(pole?3.84:1.96)+b.front){
            // Test the blade lane on the sword arm side, not the centre
            // line. A spear in a rear file must be carried upright.
            const cross=b.fz*a.fx-b.fx*a.fz;
            const width=b.radius+Math.abs(cross)*b.front;
            const lateral=Math.abs(right-(a.horse?.39:.27))-width;
            const end=smooth(pole?3.25:1.36,pole?3.84:1.96,along-b.front);
            clear=Math.min(clear,Math.max(smooth(-.04,.18,lateral),end));
          }
          continue;
        }
        if(rout||b.u.state==='rout'||along<-.4&&a.speed>2)continue;
        if(along>0&&along<(pole?4.37:2.59)&&Math.abs(right-.24)<1.28)others.push(b);
        const weight=d2+.75*Math.abs(right-.32)+Math.max(-along,0)*2.6;
        const rank=weight*(a.foe===b?.76:1);
        if(rank<score){score=rank;target=b}
      }
    }
    a.foe=target;a.clear=clear;a.space=space;a.cover=cover;a.sideRoom=sideRoom;
  }

  // At an oblique meeting only a few files touch initially. Let the
  // exposed fighters close the gap from their assigned posts. Measure
  // from both posts so two opponents stepping in cannot chase each
  // other backwards. Hold, withdrawal and a blocked file stay in rank.
  function closeFile(a,b,dt,now){
    let x=0,z=0;
    const u=a.u;
    if(b&&a.clear>.5&&(u.order==='attack'||u.order==='charge')&&
      (u.engaged||now-u.contactAt<.6)&&a.speed<(a.horse?6.25:4.8)){
      const dx=b.postX-a.postX,dz=b.postZ-a.postZ,len=Math.hypot(dx,dz);
      const facing=(dx*a.fx+dz*a.fz)/Math.max(.01,len);
      if(facing>.42){
        const pole=a.kind==='spear'||b.kind==='spear';
        const space=a.horse&&b.horse?3.38:a.horse||b.horse?(pole?3.16:2.51):
          pole?3.02:1.55;
        const share=b.clear>.5&&b.u.order!=='hold'?.5:.92;
        const amount=clamp((len-space-.048)*share,0,a.horse?2.15:pole?1.98:1.35);
        const k=amount*a.open/len;
        x=dx*k;z=dz*k;
      }
    }
    const dx=x-a.stepX,dz=z-a.stepZ;
    const rate=clamp((a.horse?4.33:2.87)*dt/Math.max(.01,Math.hypot(dx,dz)),0,1-Math.exp(-dt*6.7));
    a.stepX+=dx*rate;a.stepZ+=dz*rate;
  }
  function react(a,dt,now){
    const u=a.u,b=a.foe,horse=a.horse,rout=u.state==='rout';
    const walk=1-Math.exp(-dt*12),ready=1-Math.exp(-dt*15);
    closeFile(a,b,dt,now);
    const charging=!rout&&u.order==='charge'&&a.speed>(horse?3.3:2.45);
    a.open+=(a.clear-a.open)*(1-Math.exp(-dt*(a.clear<a.open?21:9)));
    a.inward+=((1-a.space)-a.inward)*ready;
    a.butt+=(a.sideRoom-a.butt)*walk;
    a.tuck+=((1-a.cover)-a.tuck)*ready;
    a.charge+=((charging?1:0)-a.charge)*walk;
    const impact=now-(u.impactAt??-100);
    if(impact>=0&&impact<.6&&b&&impact<a.impactAge){
      a.impactAge=impact;a.impact=u.impactPower||0;
    }
    a.impactAge+=dt;a.hitAge+=dt;
    a.flinch=a.hit*smooth(0,.063,a.hitAge)*(1-smooth(.087,.41,a.hitAge));
    a.stagger=a.impact*smooth(0,.083,a.impactAge)*(1-smooth(.1,.54,a.impactAge));
    a.press*=Math.exp(-dt*6);
    let want=0,fire=0,approach=0,threat=false;
    if(b&&!rout){
      const x=b.x-a.x,z=b.z-a.z;
      const f=x*a.fx+z*a.fz,r=z*a.fx-x*a.fz;
      const speed=(a.vx-b.vx)*a.fx+(a.vz-b.vz)*a.fz;
      const reach=horse?3.66:a.kind==='spear'?3.46:(a.kind==='archer'?1.64:1.95);
      const limit=reach+(b.horse&&!horse?.9:0);
      const d=Math.hypot(x,z);
      threat=d<limit+.93;
      // Aim through the near edge of an opponent. In a ride-by or
      // a flank engagement turn into range before committing the arm.
      const aligned=f>0&&Math.abs(r)<(horse?1.72:1.15);
      const time=(d-limit)/Math.max(.08,speed);
      if(aligned&&a.clear>.65){
        want=Math.max(1-smooth(limit+.11,limit+.91,d),1-smooth(.13,.45,time));
        if(time<.29)approach=1;
      }
    }
    if(u.firing&&a.kind==='archer'&&!rout&&!threat)fire=1;
    if(a.kind==='archer'){
      const draw=threat&&!rout&&!fire;
      a.sidearm=clamp(a.sidearm+(draw?1:-1)*dt/.58,0,1);
      if(a.sidearm>.05)fire=0;
    }
    a.shoot+=(fire-a.shoot)*walk;
    a.melee+=(want-a.melee)*ready;
    a.guard+=((!rout&&(threat||u.engaged||charging)?1:0)-a.guard)*walk;
    const was=a.beat;
    if(a.beat>=0){
      a.beat+=dt/a.span;
      if(a.beat>=1)a.beat=-1;
    }
    if(!approach)a.delay=Math.min(.24,a.seed*.25);
    else if(a.beat<0)a.delay-=dt;
    if(approach&&a.beat<0&&(a.kind!=='archer'||a.sidearm>.93)&&(charging||a.delay<=0)&&a.shoot<.21&&a.flinch<.48){
      a.serial++;
      a.delay=.035+.097*((a.serial*.57+a.seed)%1);
      a.span=(horse?1.03:a.kind==='spear'?.96:.91)+.16*(a.seed-.5)+u.fatigue*.0016;
      // The charge is already wound up on the approach. Match the
      // release to the remaining time to contact, even at a gallop.
      const closing=b?Math.max(.1,(a.vx-b.vx)*a.fx+(a.vz-b.vz)*a.fz):0;
      const eta=b?(Math.hypot(a.x-b.x,a.z-b.z)-(horse?3.42:1.7))/closing:1;
      a.beat=charging&&closing>3?clamp(.376-Math.max(0,eta)/a.span,0,.278):0;
      a.blocked=false;a.rebound=0;
    }
    const phi=a.beat;
    a.wind=smooth(0,.204,phi)*(1-smooth(.204,.388,phi))*(1-.83*a.charge);
    a.cut=smooth(.15,.406,phi)*(1-smooth(.427,.743,phi));
    a.follow=smooth(.37,.55,phi)*(1-smooth(.57,.963,phi));
    a.striking=phi>.168&&phi<.585||was>=.168&&was<.42;
    a.defend+=((b&&b.beat>=0&&b.beat<.41&&b.foe===a?1:0)-a.defend)*ready;
  }

  function locomotion(a,dt){
    const dx=a.x-a.px,dz=a.z-a.pz;
    const distance=Math.hypot(dx,dz);
    const speed=Math.min(a.horse?18:9,distance/dt);
    const blend=1-Math.exp(-dt*15);
    a.speed+=(speed-a.speed)*blend;
    const v=a.speed/a.scale;
    a.gait+=(smooth(.05,.94,v)-a.gait)*blend;
    // One full cycle is two human steps, or one canter stride. Integrate
    // *travel*, so speed changes and tactical pause cannot reset the feet.
    const stride=a.horse?clamp(1.55+.32*v,1.55,6.25):clamp(1.12+.263*v,1.12,3);
    a.stride=stride;
    a.phase=(a.phase+TAU*Math.min(distance,dt*(a.horse?18:9))/(stride*a.scale))%TAU;
    const k=a.gait/Math.max(distance,dt*.6);
    a.travel+=((dx*a.fx+dz*a.fz)*k-a.travel)*blend;
    a.sideStep+=((dz*a.fx-dx*a.fz)*k-a.sideStep)*blend;
    a.gx=a.tx;a.gz=a.tz;
  }
  function step(dt,now,deployment){
    if(!(dt>0))return;
    if(deployment){
      constrain(4);
      return;
    }
    // Keep a galloping horse from skipping a foot soldier between
    // worker updates, including during accelerated playback.
    const steps=Math.max(1,Math.ceil(dt*32)),h=dt/steps;
    for(let j=1;j<=steps;j++){
      for(let i=0;i<bodies.length;i++)advance(bodies[i],h,j/steps,1/dt);
      constrain(j===steps?29:8);
    }
    for(let i=0;i<bodies.length;i++){
      const a=bodies[i];locomotion(a,dt);sense(a);
    }
    for(let i=0;i<bodies.length;i++)react(bodies[i],dt,now);
  }
  // A fast projectile may traverse several cells between two poses.
  // Visit the swept strip once, using the same grid as body contact.
  function visit(x0,z0,x1,z1,side,fn){
    const l=Math.floor(x0/SIZE)+128,r=Math.floor(x1/SIZE)+128;
    const lo=Math.floor(z0/SIZE)+128,hi=Math.floor(z1/SIZE)+128;
    for(let z=lo;z<=hi;z++)for(let x=l;x<=r;x++){
      for(let i=head[cell(x,z)];i>=0;){
        const a=bodies[i];i=a.next;
        if(a.side!==side&&a.x>=x0&&a.x<=x1&&a.z>=z0&&a.z<=z1)fn(a);
      }
    }
  }
  return {backend:'js',body,begin,set,step,bodies,visit,clearance:(a,b)=>pair(a,b,false)};

}
if(typeof module!=='undefined')module.exports={battleMotion};
