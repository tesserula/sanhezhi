// SPDX-License-Identifier: MPL-2.0
// Metres, facing +Z. Bind transforms are all in model space. Two neighbouring
// joints per vertex are enough for cloth, with separate front/back hem bones.
(function(root){
  'use strict';
  const bone={
    hips:0,chest:1,head:2,front:3,back:4,
    thigh:5,calf:7,foot:9,arm:11,sleeve:13,hand:15,
    load:17,cover:18,bag:19,panier:20
  };
  const count=22,hip=.884,thigh=.418,calf=.394,ankle=hip-thigh-calf;
  const shoulder=1.382,upper=.306,lower=.266,toeOut=.075;
  const TAU=Math.PI*2,clamp=x=>Math.min(1,Math.max(0,x));
  function smooth(x){x=clamp(x);return x*x*(3-2*x)}
  function softMax(a,b,r){
    const d=Math.max(0,r-Math.abs(a-b));
    return Math.max(a,b)+.25*d*d/r;
  }
  function blink(time,seed){
    const period=3.22+seed%2.74;
    const t=time+seed,age=t-period*Math.floor(t/period);
    return age<.18?smooth(age/.058)*(1-smooth((age-.074)/.106)):0;
  }
  // Stance is the fraction of a cycle on the ground. A longer overlap
  // gives the next foot time to take the weight before the trailing toes leave.
  // Radians for joint angles, metres in the registered model for distances.
  const young={stance:.56,push:.522,heel:.183,flexion:.006,bounce:.017,lag:.185,neck:0};
  const adult={stance:.574,push:.471,heel:.158,flexion:.008,bounce:.016,lag:.24,neck:.004};
  const middle={stance:.587,push:.425,heel:.144,flexion:.014,bounce:.016,lag:.274,neck:.009};
  const senior={stance:.607,push:.327,heel:.097,flexion:.021,bounce:.014,lag:.334,neck:.028};
  // Character direction for this cast. The weaver has quick, close steps,
  // the silk dress a quiet upper body. The merchant walks upright while
  // the porter keeps a broad base even when he sets the baskets down.
  // Rest is the upper arm's pitch. Spread and cuff clear the actual
  // sleeve and hip. Inward is the forearm's return towards the waist.
  const walks={
    commoner:{...young,span:1.018,track:.068,lean:.028,twist:.115,
      turn:.119,sway:.027,swing:.274,elbow:.322,
      rest:.084,spread:.215,cuff:.179,inward:.325},
    weaver:{...young,span:.966,track:.059,lean:.023,twist:.132,
      turn:.089,sway:.031,swing:.211,elbow:.405,
      rest:.082,spread:.179,cuff:.194,inward:.35},
    porter:{...adult,span:1.024,track:.086,lean:.064,twist:.089,
      turn:.106,sway:.033,swing:.236,elbow:.36,
      rest:.092,spread:.273,cuff:.148,inward:.279},
    silk:{...adult,span:.934,track:.056,lean:.016,twist:.112,
      turn:.065,sway:.028,swing:.164,elbow:.559,
      rest:.066,spread:.175,cuff:.186,inward:.305},
    merchant:{...middle,span:.992,track:.085,lean:.04,twist:.08,
      turn:.074,sway:.029,swing:.19,elbow:.351,
      rest:.071,spread:.265,cuff:.17,inward:.281},
    vendor:{...middle,span:.956,track:.07,lean:.066,twist:.099,
      turn:.084,sway:.035,swing:.188,elbow:.44,
      rest:.086,spread:.291,cuff:.235,inward:.35},
    elder:{...senior,span:.935,track:.087,lean:.174,twist:.056,
      turn:.046,sway:.043,swing:.137,elbow:.454,
      rest:.050,spread:.228,cuff:.17,inward:.235},
    matron:{...senior,span:.902,track:.078,lean:.135,twist:.069,
      turn:.052,sway:.04,swing:.118,elbow:.559,stance:.616,push:.293,neck:.022,
      rest:.058,spread:.18,cuff:.174,inward:.29}
  };
  function walk(look){
    return walks[look.key]||(look.elder?walks.elder:walks.commoner);
  }
  // Distance for a complete left/right pair, measured at the actual speed.
  function stride(speed,height,look={},seed=0){
    const style=walk(look),loaded=look.porter||look.yoke||look.handle;
    const scale=style.span*(loaded?.922:look.bundle?.959:1);
    const limit=look.elder?1.085:loaded?1.2:1.28;
    return Math.min(limit,(.51+.602*Math.abs(speed)/height)*scale*(1+.033*Math.sin(seed)));
  }
  // Roll through the heel, load the flat of the foot, then lift the heel
  // before leaving the ground. The toe trails the knee on the way past.
  function plant(foot,phase,distance,soleProfile,grade=0,style=young){
    // With a longer stride the rear heel needs to rise a little sooner
    // to keep the trailing knee within reach through the weight transfer.
    const stretch=smooth((distance-.89)/.34);
    const delay=(style.stance-.56)*(1-.78*stretch),stance=.56+delay;
    const f=phase-Math.floor(phase),air=clamp((f-stance)/(1-stance)),u=air*(1-air);
    const toe=smooth((f-.365+delay*.23)/.273)**2*(1-smooth((air-.177)/.55));
    const heel=1-smooth(f/.091)+smooth((air-.595)/.325);
    const push=style.push+(.522-style.push)*stretch*.49;
    const angle=(push*toe-style.heel*heel)*Math.min(1,distance);
    // Find the tangent on the curved shoe sole. Roll around the contact
    // point, not the ankle, so the toe doesn't drift or lift on push-off.
    const sample=angle*64+12,i=Math.max(0,Math.min(soleProfile.length-2,Math.floor(sample)));
    const t=clamp(sample-i),a=soleProfile[i],b=soleProfile[i+1];
    const scale=Math.sqrt(1+grade*grade);
    foot.pitch=angle-Math.atan(grade);
    // Both ends of the swing match the planted shoe\'s speed (-distance).
    // Recover the toe earlier in a short swing, without changing either
    // the speed of the planted shoe or its zero vertical velocity at lift.
    const recovery=air+delay*13*u*(1-2*air),arc=4*recovery*(1-recovery);
    const lift=distance*arc*arc*(.054+.049*recovery**5);
    const through=smooth(air)+(1.08+air*(1.84-4.28*air)-delay*6)*u*u;
    // Bring the base of support uphill so that the downhill knee can
    // extend without pulling the pelvis down at the end of each step.
    foot.progress=.24+.16*delay-f+through;
    foot.z=grade*.61+distance*foot.progress+(a[1]+(b[1]-a[1])*t)/scale;
    foot.y=foot.z*grade+.0018+(a[0]+(b[0]-a[0])*t)*scale+lift;
    foot.arc=16*u*u;
  }

  // Grip points in chest space are also the construction points of the
  // straps, pole and bundle. The palm is centred between thumb and fingers.
  const grips={porter:[.171,1.224,.147],yoke:[.156,1.408,.321],bundle:[.159,1.126,.332]};
  // Tool handles stay with the chassis, unlike a bundle held to the chest.
  // Coordinates are measured from the walker's feet in the road frame.
  const handles={cart:[.316,.914,.047],plough:[.205,1.11,.28]};
  // The scanned shoes are not symmetrical about the two ankle joints.
  // Centre the heel tracks, measured on the registered high-detail meshes.
  const heels={
    commoner:[-.124,.097],weaver:[-.090,.090],porter:[-.134,.092],merchant:[-.127,.094],
    vendor:[-.137,.088],elder:[-.130,.096],matron:[-.124,.095],silk:[-.112,.093]
  };
  function rig(T){
    const joints=Array.from({length:count},()=>new T.Matrix4());
    const turn=new T.Euler(0,0,0,'ZXY'),at=new T.Vector3(),to=new T.Vector3();
    const steps=[{},{}],elbow=new T.Vector3(),hand=new T.Vector3(),corner=new T.Matrix4();
    // Rotate about a bind pivot, attaching that pivot to its posed location.
    function place(id,x,y,z,X,Y,Z,rx,ry=0,rz=0,parent,rotation){
      const m=joints[id].makeRotationFromEuler(turn.set(rx,ry,rz));
      if(rotation)m.premultiply(rotation);
      at.set(x,y,z).applyMatrix4(m);
      m.setPosition(X-at.x,Y-at.y,Z-at.z);
      if(parent!==undefined)m.premultiply(joints[parent]);
      return m;
    }
    function pivot(id,parent,x,y,z,rx,ry,rz){
      return place(id,x,y,z,x,y,z,rx,ry,rz,parent);
    }
    function grab(s,target){
      const start=new T.Vector3(.2*s,shoulder,0);
      const end=new T.Vector3(s*target[0],target[1],target[2]);
      const hinge=start.clone();hinge.y-=upper;
      const palm=new T.Vector3(s*.181,shoulder-upper-lower-.081,.01);
      const x=s*(target===grips.porter?.339:target===grips.bundle?.315:.272),dy=shoulder-end.y,dz=end.z;
      const u=Math.sqrt(upper*upper-(x-start.x)**2);
      const v=Math.sqrt(palm.distanceToSquared(hinge)-(end.x-x)**2);
      const d=Math.hypot(dy,dz);
      const a=Math.atan2(-dz,dy)+Math.acos((d*d+u*u-v*v)/(2*d*u));
      const bend=new T.Vector3(x,shoulder-u*Math.cos(a),-u*Math.sin(a));
      function align(p,q,a,b){
        const from=q.clone().sub(p).normalize(),to=b.clone().sub(a).normalize();
        const m=new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(from,to));
        return m.setPosition(a.clone().sub(p.clone().applyMatrix4(m)));
      }
      return [align(start,hinge,start,bend),align(hinge,palm,bend,end)];
    }
    const gripsBySide=Object.fromEntries(Object.entries(grips).map(([name,p])=>[name,[grab(-1,p),grab(1,p)]]));
    const start=new T.Vector3(),axis=new T.Vector3(),pole=new T.Vector3(),direction=new T.Vector3();
    const turnArm=new T.Quaternion(),free=new T.Quaternion(),down=new T.Vector3(0,-1,0);
    const forearms=[-1,1].map(s=>new T.Vector3(-.019*s,-lower-.081,.01));
    const forearm=forearms[0].length();
    for(const v of forearms)v.normalize();
    function orient(id,x,y,from,k){
      const m=joints[id];
      m.makeRotationFromQuaternion(k<1?free.setFromRotationMatrix(m).slerp(turnArm,k):turnArm);
      at.set(x,y,0).applyMatrix4(m);
      m.setPosition(at.subVectors(from,at));
    }
    function align(id,x,y,bind,from,end,k){
      direction.subVectors(end,from).normalize();
      turnArm.setFromUnitVectors(bind,direction);
      orient(id,x,y,from,k);
    }
    function reach(i,s,x,blend,k=1){
      start.set(x,shoulder,0).applyMatrix4(joints[bone.chest]);
      axis.subVectors(hand,start);
      const d=Math.max(.001,axis.length());
      axis.multiplyScalar(1/d);
      // The elbow bends behind and slightly out from the shoulder.
      if(blend===undefined)pole.set(s*.41,-.26,-1);
      else{
        // Relax the elbow beside the waist. As the hand crosses the body
        // (stowing a purchase or clasping hands), bring the elbow forward
        // to keep the sleeve clear of the ribs and ease out of the swing.
        const cross=smooth((.276-s*hand.x)/.213);
        pole.subVectors(elbow,start).normalize().lerp(
          to.set(s*(.453+.337*cross),-1,-.399+.902*cross),blend);
      }
      pole.addScaledVector(axis,-axis.dot(pole)).normalize();
      const b=Math.min(upper,Math.max(-upper,(d*d+upper*upper-forearm*forearm)/(2*d)));
      elbow.copy(start).addScaledVector(axis,b).addScaledVector(pole,Math.sqrt(upper*upper-b*b));
      // The first bit of a reach also blends out the free wrist's twist.
      // Reattach the next segment to the blended joint at each step.
      align(bone.arm+i,x,shoulder,down,start,elbow,k);
      if(k<1)elbow.set(x,shoulder-upper,0).applyMatrix4(joints[bone.arm+i]);
      align(bone.sleeve+i,x,shoulder-upper,forearms[i],elbow,hand,k);
      if(k<1){
        const sleeve=joints[bone.sleeve+i];
        direction.set(x,shoulder-upper-lower,0).applyMatrix4(sleeve);
        turnArm.setFromRotationMatrix(sleeve);
        orient(bone.hand+i,x,shoulder-upper-lower,direction,k);
      }else joints[bone.hand+i].copy(joints[bone.sleeve+i]);
    }
    // Traders have no pack or shoulder pole. Borrow their unused palette
    // entries for the parcel and coins without widening every pose texture.
    function prop(id,p){
      joints[id].makeScale(p.sign*p.width,p.height,p.sign*p.height);
      at.set(p.x,p.y,p.z);
      if(p.stowed){
        // The base sits inside the rim even on a short person's stride.
        to.set(.121,-.376,0).applyMatrix4(joints[bone.bag]);
        to.y+=.163*p.height;
        at.lerp(to,p.stowed);
      }
      joints[id].setPosition(at);
    }
    function pose(look,phase,stride,time,seed,covered,activity=1,contact){
      const {porter,elder,female,yoke,market,key,grade=0,bend=0,steer=0,social}=look;
      const rad=phase*TAU,breath=Math.sin(time*1.92+seed*.49);
      const pause=Math.sin(time*.91+seed*2.1);
      const drive=activity*stride,weight=Math.min(1.12,drive);
      const load=porter||yoke||look.handle||look.bundle;
      const gait=walk(look),style=Math.sin(seed*1.47),lag=gait.lag+.078*style;
      const step=Math.cos(rad-lag)*weight,beat=Math.cos(2*rad-.58)*weight;
      // Centre the pelvis over the supporting leg. The free side drops
      // just after contact, well before the other foot swings through.
      const sway=-(load?.034:gait.sway)*Math.sin(rad+.32-lag)*weight+.012*pause*(1-activity);
      const twist=gait.twist*(load?.83:1)*Math.cos(rad+.08)*drive;
      const bank=-(female?.056:.043)*(elder?.74:1)*Math.sin(rad+.59)*weight;
      const track=load?Math.max(.081,gait.track):gait.track;
      const spacing=.114+activity*smooth(stride/.6)*(track-.114);
      const lean=(porter?.144:yoke?.088:look.handle?.123:gait.lean)
        +.012*Math.sin(2*rad-.1)*weight-.008*breath+.01*style+.33*grade+(social?.lean||0);
      const pelvis=place(bone.hips,0,hip,0,sway,hip,0,0,twist,bank);
      let drop=gait.flexion+gait.bounce*drive*drive*(1+Math.cos(2*rad-gait.lag));
      for(let i=0;i<2;i++){
        const p=steps[i],s=i*2-1;
        plant(p,phase+i*.5,drive,contact[i],grade,gait);
        const z=p.z;
        const offset=heels[key]?heels[key][i]-s*.092:0;
        p.x=s*(spacing+.013*p.arc*weight)-offset;
        if(bend){
          // Each foot describes its own arc about the turn centre. The
          // inside foot takes a shorter step, pivoting on the road normal.
          const radius=drive/bend-p.x,angle=bend*p.progress;
          const a=Math.sin(angle),b=Math.cos(angle),roll=z-drive*p.progress;
          p.x+=radius*(1-b)+roll*a;
          p.z=radius*a+roll*b;
        }else p.z+=(1-activity)*s*(market?.096:.038);
        p.y+=(p.z-z)*grade;
        // Find reach from the rotated socket, then ease into the limit.
        // A hard height clamp here makes the knee snap just before landing.
        to.set(s*.092,hip,0).applyMatrix4(pelvis);
        const dz=p.z-to.z,dx=p.x-to.x;
        const reach=to.y-p.y-Math.sqrt(Math.max(.01,.81**2-dz*dz-dx*dx));
        drop=softMax(drop,reach,.009);
      }
      pelvis.elements[13]-=drop;
      // Counter-rotate the shoulders, damping the motion for a carrier.
      // Let the neck absorb most of the roll rather than tilting the gaze.
      const attention=social?.focus||0;
      const turn=-(yoke?.032:load?.054:gait.turn)*step+.038*pause*(1-activity)
        +(social?(load?.085:.239)*social.yaw-.056*social.side*social.gesture:0);
      const roll=(load?.019:elder?.025:.034)*Math.sin(rad+.52)*weight+.004*breath-.022*bend-.061*steer;
      place(bone.chest,0,.98,0,sway,.98-drop+.0035*breath,0,
        lean,turn,roll);
      const gaze=Math.sin(time*(elder?.62:.85)+seed*.13),side=Math.sin(time*.411+seed*1.617);
      const glance=(side**5*(market?.55:elder?.246:.37)*(1-.7*Math.abs(steer))+.126*bend-.51*steer)
        *(1-attention)+(social?.yaw||0);
      place(bone.head,0,1.463,.015,0,1.445+.005*beat-.31*gait.neck,.022+gait.neck,
        -lean*.63+.96*gait.neck+.009*beat+.026*gaze+.037*(covered?1:0)+(social?.pitch||0),
        glance-(.78+.22*attention)*turn+.032*gaze,.012*pause-.74*roll+(social?.tilt||0),bone.chest);
      // Aim each knee towards its toes by rotating the bend plane around
      // the hip-to-ankle line. On an ascent, guide the lifted knee forward
      // under the hem. Neither operation displaces a planted shoe.
      const kneeYaw=toeOut*(1-smooth(grade/.252));
      for(let i=0;i<2;i++){
        const p=steps[i],s=i*2-1,x=s*.092;
        to.set(x,hip,0).applyMatrix4(pelvis);
        const dy=to.y-p.y,dx=p.x-to.x,dz=p.z-to.z;
        const pitch=Math.atan2(-dz,Math.hypot(dy,dx)),roll=Math.atan2(dx,dy);
        const d=Math.min(.8119,Math.hypot(dx,dy,dz));
        const knee=pitch-Math.acos((d*d+thigh*thigh-calf*calf)/(2*d*thigh));
        const shin=pitch+Math.acos((d*d+calf*calf-thigh*thigh)/(2*d*calf));
        const plane=corner.makeRotationAxis(axis.set(-dx,dy,-dz).normalize(),s*kneeYaw);
        const leg=place(bone.thigh+i,x,hip,0,to.x,to.y,to.z,knee,0,roll,undefined,plane);
        to.set(x,hip-thigh,0).applyMatrix4(leg);
        place(bone.calf+i,x,hip-thigh,0,to.x,to.y,to.z,shin,0,roll,undefined,plane);
        if(bend)corner.makeRotationAxis(axis.set(0,1,-grade).normalize(),bend*p.progress);
        place(bone.foot+i,x,ankle,0,p.x,p.y,p.z,p.pitch,s*toeOut,0,undefined,bend?corner:null);
      }
      // A robe hangs across both knees. It never closes around individual
      // legs. Move only the free edge and let it trail the lifting foot.
      for(let i=0;i<2;i++){
        // Let the free edge finish its swing after the foot has passed.
        // Keep the trailing pleats open between steps, without storing a
        // per-walker simulation that could jump on a camera cut.
        const wave=Math.cos(2*rad-(i?2.67:2.49));
        const trail=(i?-.159-.10*wave:.158+.103*wave)*drive;
        const m=place(bone.front+i,0,.91,0,sway,.91-drop+.006*weight,0,
          0,.084*Math.cos(rad-.87)*weight,.031*Math.sin(rad-1.1)*drive);
        m.elements[6]-=trail;
        m.elements[14]+=trail*.94;
        if(female||look.long){
          const rise=Math.max(0,grade*(i?-1:1))*.66;
          m.elements[5]-=rise;m.elements[13]+=rise*.91;
        }
      }
      for(let i=0;i<2;i++){
        const s=i*2-1,x=s*.2,umbrella=covered&&s===1;
        if(look.handle){
          const [w,h,z]=look.handle,k=1/Math.sqrt(1+grade*grade);
          hand.set(s*w,(h+grade*z)*k,(z-grade*h)*k);
          reach(i,s,x);
          continue;
        }
        const grip=porter?'porter':look.bundle?'bundle':yoke&&s===1?'yoke':null;
        if(grip){
          const [a,b]=gripsBySide[grip][i];
          joints[bone.arm+i].multiplyMatrices(joints[bone.chest],a);
          joints[bone.sleeve+i].multiplyMatrices(joints[bone.chest],b);
          joints[bone.hand+i].copy(joints[bone.sleeve+i]);
          continue;
        }
        const basket=market&&s===-1;
        // The upper arm leads. The elbow opens behind the body and folds
        // on the way forward. Let the loose hand finish each swing last.
        const bias=Math.cos(seed*.714)*s;
        const amplitude=(load?.192:gait.swing)*(1+.119*style+.085*bias+.06*s*pause);
        const swing=s*Math.cos(rad-lag+.26)*drive;
        const follow=s*Math.cos(rad-lag-.232)*drive;
        const flex=gait.elbow+(elder?.097:.141)*follow+.047*breath+.034*bias;
        let a=gait.rest-amplitude*swing+.039*pause+.024*bias;
        let b=a-flex+(.111+.136*gait.lag)*(swing-follow);
        // Keep the relaxed hand clear of a full sleeve, hip and moving hem.
        // Let it fall slightly closer to the body at the ends of the swing.
        const {spread}=gait;
        let out=s*(spread-.013*step*step-.009*swing);
        if(umbrella){
          a=-.082;b=-1.57-Math.min(.28,Math.hypot(look.tipX||0,look.tipZ||0)*1.2);
          out=s*(spread+.042);
        }
        if(basket){a=.061-.069*swing;b=-.085-.066*follow;out=s*.417}
        if(!umbrella&&!basket&&market){
          b-=.135+.39*(1-activity)*(.5+.5*breath);
        }
        const loose=!umbrella&&!basket;
        if(loose&&social){
          const wave=s===social.side?social.greet:0;
          const offer=social.gesture*(s===social.side?1:.21)*(elder?.79:1);
          const ask=Math.min(1,offer+wave);
          a+=ask*(-.43-a)-.262*wave;
          b+=ask*(-1.86-b)-.894*wave;
          out+=s*(.109*wave+.052*offer);
        }
        // The two sleeves rotate independently. Folded elbows allow the
        // hands to wrap around a strap or a shaft instead of swinging through it.
        const arm=pivot(bone.arm+i,bone.chest,x,shoulder,0,a,0,out);
        elbow.set(x,shoulder-upper,0).applyMatrix4(arm);
        // Come in towards the belt only once the hand has cleared the
        // moving pleats. The elbow can lead by a different amount per arm.
        const ahead=elbow.z-.36*Math.sin(b+lean)-Math.max(0,grade);
        const looseRoll=gait.cuff-gait.inward*smooth((ahead-.17)/.235);
        const cross=s*(umbrella?-.061:basket?.147:looseRoll);
        const cuff=place(bone.sleeve+i,x,shoulder-upper,0,elbow.x,elbow.y,elbow.z,
          b+lean,0,cross);
        hand.set(x,shoulder-upper-lower,0).applyMatrix4(cuff);
        const flick=loose?.078*s*Math.sin(rad-lag-.28)*drive:0;
        const signal=loose&&social?.side===s?social.greet:0;
        const pitch=(b+lean)*(loose?.79+.205*signal:1)-flick;
        const wrist=place(bone.hand+i,x,shoulder-upper-lower,0,hand.x,hand.y,hand.z,pitch,
          s*(umbrella?.08:basket?-.086:-.302-.159*follow),cross+(umbrella?0:-s*.018));
        // Blend a free swing into a precise palm target in model space.
        // Re-solve the elbow, never stretch the sleeve to meet the object.
        const target=social&&(i?social.right:social.left);
        if(target?.weight&&!umbrella){
          // Blend orientation during the first quarter of the reach.
          // Compensate the position so the palm doesn't ease in twice.
          const k=smooth(2*Math.sqrt(target.weight));
          hand.set(s*.181,shoulder-upper-lower-.081,.01).applyMatrix4(wrist);
          hand.lerp(to.set(target.x,target.y,target.z),target.weight/k);
          reach(i,s,x,target.weight,k);
        }
        if(umbrella||basket){
          to.set(x-.017*s,shoulder-upper-lower-.082,.01).applyMatrix4(wrist);
          if(umbrella)place(bone.cover,0,0,0,to.x,to.y,to.z,
            -.25+.012*beat+Math.max(-.29,Math.min(.29,look.tipZ||0)),.024*pause,
            .16+.018*step-Math.max(-.29,Math.min(.29,look.tipX||0)));
          else place(bone.bag,0,0,0,to.x,to.y,to.z,.093*Math.cos(rad-lag-.55)*weight,0,-.061-.028*pause);
        }
      }
      if(porter)pivot(bone.load,bone.chest,0,1.32,-.119,.017*beat,.016*pause,.023*step);
      if(social?.goods)prop(bone.load,social.goods);
      if(social?.cash)prop(bone.panier,social.cash);
      if(yoke)for(let i=0;i<2;i++){
        // A hanging basket stays vertical as the carrier leans, with a
        // short delay after each footfall. Keep the suspension knot fixed.
        const z=(2*i-1)*.92;
        at.set(.158,1.36,z).applyMatrix4(joints[bone.chest]);
        place(bone.panier+i,.158,1.36,z,at.x,at.y,at.z,.069*Math.sin(rad+.31*i)*drive,
          .042*Math.cos(rad+.37*i),.043*Math.sin(rad-.83)*drive);
      }
      return joints;
    }
    // Three RGBA texels per affine transform. Reused by every material and
    // reflection pass without updating a single vertex buffer.
    function pack(data,offset){
      for(let i=0;i<count;i++){
        const e=joints[i].elements;
        for(let j=0;j<3;j++){
          data[offset++]=e[j];data[offset++]=e[j+4];data[offset++]=e[j+8];data[offset++]=e[j+12];
        }
      }
    }
    return {pose,pack};
  }
  const api={bone,count,rig,plant,stride,blink,grips,handles,shoulder,upper,lower,hip,ankle,thigh,toeOut};
  if(typeof module!=='undefined')module.exports=api;
  else root.HanGait=api;
})(globalThis);
