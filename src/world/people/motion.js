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
  function blink(time,seed){
    const period=3.22+seed%2.74;
    const t=time+seed,age=t-period*Math.floor(t/period);
    return age<.18?smooth(age/.058)*(1-smooth((age-.074)/.106)):0;
  }
  function stride(speed,height){
    return Math.min(1.24,.49+.51*Math.abs(speed)/height);
  }
  // Heel to toe for 56% of a cycle, then a low return arc. During support the
  // foot travels backwards at exactly the character's forward velocity.
  function plant(foot,phase,distance,soleProfile,grade=0){
    const f=phase-Math.floor(phase),air=clamp((f-.56)/.44),u=air*(1-air);
    const flex=smooth((f-.414)/.16)*(1-smooth((f-.61)/.26));
    const rock=.41*flex-.135*(1-smooth(f/.106)+smooth((f-.793)/.207));
    const angle=rock*distance;
    // Find the tangent on the curved shoe sole. Roll around the contact
    // point, not the ankle, so the toe doesn't drift or lift on push-off.
    const sample=angle*64+12,i=Math.max(0,Math.min(soleProfile.length-2,Math.floor(sample)));
    const t=clamp(sample-i),a=soleProfile[i],b=soleProfile[i+1];
    const scale=Math.sqrt(1+grade*grade);
    foot.pitch=angle-Math.atan(grade);
    foot.z=distance*(.28-f+smooth(air))+(a[1]+(b[1]-a[1])*t)/scale;
    foot.y=foot.z*grade+.0018+(a[0]+(b[0]-a[0])*t)*scale+.057*u*u*16*distance;
  }

  // Grip points in chest space are also the construction points of the
  // straps, pole and bundle. The palm is centred between thumb and fingers.
  const grips={porter:[.171,1.224,.147],yoke:[.156,1.408,.321],bundle:[.159,1.126,.332]};
  // Tool handles stay with the chassis, unlike a bundle held to the chest.
  // Coordinates are measured from the walker's feet in the road frame.
  const handles={cart:[.316,.914,.047],plough:[.205,1.11,.28]};
  function rig(T){
    const joints=Array.from({length:count},()=>new T.Matrix4());
    const turn=new T.Euler(0,0,0,'ZXY'),at=new T.Vector3(),to=new T.Vector3();
    const steps=[{},{}],elbow=new T.Vector3(),hand=new T.Vector3();
    // Rotate about a bind pivot, attaching that pivot to its posed location.
    function place(id,x,y,z,X,Y,Z,rx,ry=0,rz=0,parent){
      const m=joints[id].makeRotationFromEuler(turn.set(rx,ry,rz));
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
    const turnArm=new T.Quaternion(),down=new T.Vector3(0,-1,0);
    const forearms=[-1,1].map(s=>new T.Vector3(-.019*s,-lower-.081,.01));
    const forearm=forearms[0].length();
    for(const v of forearms)v.normalize();
    function align(id,base,bind,from,end){
      direction.subVectors(end,from).normalize();
      const m=joints[id].makeRotationFromQuaternion(turnArm.setFromUnitVectors(bind,direction));
      at.set(base.x,base.y,0).applyMatrix4(m);
      m.setPosition(at.subVectors(from,at));
    }
    function handle(i,s,x,point,grade){
      start.set(x,shoulder,0).applyMatrix4(joints[bone.chest]);
      const [w,h,z]=point,k=1/Math.sqrt(1+grade*grade);
      hand.set(s*w,(h+grade*z)*k,(z-grade*h)*k);
      axis.subVectors(hand,start);
      const d=Math.max(.001,axis.length());
      axis.multiplyScalar(1/d);
      // The elbow bends behind and slightly out from the shoulder.
      pole.set(s*.41,-.26,-1);
      pole.addScaledVector(axis,-axis.dot(pole)).normalize();
      const b=Math.min(upper,Math.max(-upper,(d*d+upper*upper-forearm*forearm)/(2*d)));
      elbow.copy(start).addScaledVector(axis,b).addScaledVector(pole,Math.sqrt(upper*upper-b*b));
      align(bone.arm+i,to.set(x,shoulder,0),down,start,elbow);
      align(bone.sleeve+i,to.set(x,shoulder-upper,0),forearms[i],elbow,hand);
      joints[bone.hand+i].copy(joints[bone.sleeve+i]);
    }
    function pose(look,phase,stride,time,seed,covered,activity=1,contact){
      const {porter,elder,female,yoke,market,key}=look;
      const rad=phase*TAU,breath=Math.sin(time*1.92+seed*.49);
      const pause=Math.sin(time*.91+seed*2.1);
      const drive=activity*stride;
      const step=Math.cos(rad-.24)*drive,beat=Math.cos(2*rad-.36)*drive;
      const sway=-.024*Math.sin(rad-.27)*drive+.012*pause*(1-activity);
      const twist=.142*step;
      const lean=(porter?.144:yoke?.088:look.handle?.123:elder?.092:.036)+.011*beat-.008*breath;
      let drop=.009+.025*drive+.023*beat;
      for(let i=0;i<2;i++){
        const p=steps[i],s=i*2-1;
        plant(p,phase+i*.5,drive,contact[i],look.grade);
        p.z+=(1-activity)*s*(market?.096:.038);
        p.x=s*(.092+.022*(1-activity));
        // Leave enough reach on the outside of a long step, without a
        // completely straight knee or a floating heel.
        const dz=p.z+Math.sin(twist)*s*.092;
        drop=Math.max(drop,hip-p.y-Math.sqrt(Math.max(.01,.81**2-dz*dz-sway*sway)));
      }
      const pelvis=place(bone.hips,0,hip,0,sway,hip-drop,0,0,twist,0);
      place(bone.chest,0,.98,0,sway,.98-drop+.0035*breath,0,
        lean,-(porter?.043:.133)*step+.038*pause*(1-activity),-.48*sway+.004*breath);
      const gaze=Math.sin(time*.85+seed*.13),side=Math.sin(time*.411+seed*1.617);
      const glance=side**5*(market?.55:.37);
      place(bone.head,0,1.463,.015,0,1.445,.022,-lean*.54+.012*beat+.033*gaze+.037*(covered?1:0),
        glance+.108*step+.032*gaze,.012*pause,bone.chest);
      let forward=0,rear=0;
      for(let i=0;i<2;i++){
        const p=steps[i],s=i*2-1,x=s*.092;
        to.set(x,hip,0).applyMatrix4(pelvis);
        const dy=to.y-p.y,dx=p.x-to.x,dz=p.z-to.z;
        const pitch=Math.atan2(-dz,Math.hypot(dy,dx)),roll=Math.atan2(dx,dy);
        const d=Math.min(.8119,Math.hypot(dx,dy,dz));
        const knee=pitch-Math.acos((d*d+thigh*thigh-calf*calf)/(2*d*thigh));
        const shin=pitch+Math.acos((d*d+calf*calf-thigh*thigh)/(2*d*calf));
        const leg=place(bone.thigh+i,x,hip,0,to.x,to.y,to.z,knee,0,roll);
        to.set(x,hip-thigh,0).applyMatrix4(leg);
        place(bone.calf+i,x,hip-thigh,0,to.x,to.y,to.z,shin,0,roll);
        place(bone.foot+i,x,ankle,0,p.x,p.y,p.z,p.pitch,s*toeOut);
        forward=Math.max(forward,to.z,p.z*.61);
        rear=Math.min(rear,to.z,p.z);
      }
      // A robe hangs across both knees. It never closes around individual
      // legs. Move only the free edge and let it trail the lifting foot.
      for(let i=0;i<2;i++){
        // Shear hanging cloth over the bent knee. Rotating a stiff cone
        // instead lifts the whole front edge and exposes the trouser cuff.
        const travel=i?rear:forward;
        const k=i?(female?.24:.16):(female?.27:look.short?.17:.32);
        const m=place(bone.front+i,0,.91,0,sway,.91-drop+.023*Math.abs(travel),0,0,.039*step,.021*Math.sin(rad-.83)*drive);
        m.elements[6]-=k*travel;
        m.elements[14]+=k*travel*1.14;
      }
      for(let i=0;i<2;i++){
        const s=i*2-1,x=s*.2,umbrella=covered&&s===1;
        if(look.handle){
          handle(i,s,x,look.handle,look.grade||0);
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
        const reach=(elder?.226:female?.261:.312)*(.94+.131*Math.cos(seed*.714));
        let a=.094-s*reach*step+.038*pause,b=a-.236-.086*Math.max(0,-s*step);
        // Keep the relaxed hand clear of a full sleeve, hip and moving hem.
        // Let it fall slightly closer to the body at the ends of the swing.
        const girth=key==='vendor'?.333:look.long?.289:key==='porter'?.264:female?.253:.221;
        let out=s*(girth-.031*Math.abs(step));
        if(umbrella){
          a=-.082;b=-1.57-Math.min(.28,Math.hypot(look.tipX||0,look.tipZ||0)*1.2);
          out=s*(girth+.042);
        }
        if(basket){a=.061-s*.088*step;b=a-.146;out=s*.417}
        if(!umbrella&&!basket&&market){
          b-=.135+.39*(1-activity)*(.5+.5*breath);
        }
        if(!umbrella&&(look.task==='sell'||(look.task==='shop'&&!basket))){
          // Slightly different timing on the two sides, with a longer pause
          // between a seller's offers and a shopper's answering gesture.
          const beat=.5+.5*Math.sin((look.task==='sell'?1.29:.94)*time+seed+s*1.4);
          const reach=beat**4*(i?.63:1);
          a=.018-.56*reach;
          b=-.41-(look.task==='sell'?.77:.45)-.96*reach;
          out=s*(girth+.012+.074*beat);
        }
        // The two sleeves rotate independently. Folded elbows allow the
        // hands to wrap around a strap or a shaft instead of swinging through it.
        const arm=pivot(bone.arm+i,bone.chest,x,shoulder,0,a,0,out);
        elbow.set(x,shoulder-upper,0).applyMatrix4(arm);
        const cross=s*(umbrella?-.061:basket?.147:.093);
        const cuff=place(bone.sleeve+i,x,shoulder-upper,0,elbow.x,elbow.y,elbow.z,
          b+lean,0,cross);
        hand.set(x,shoulder-upper-lower,0).applyMatrix4(cuff);
        const wrist=place(bone.hand+i,x,shoulder-upper-lower,0,hand.x,hand.y,hand.z,b+lean,
          s*(umbrella?.08:-.086),cross+(umbrella?0:-s*.018));
        if(umbrella||basket){
          to.set(x-.017*s,shoulder-upper-lower-.082,.01).applyMatrix4(wrist);
          if(umbrella)place(bone.cover,0,0,0,to.x,to.y,to.z,
            -.25+.012*beat+Math.max(-.29,Math.min(.29,look.tipZ||0)),.024*pause,
            .16+.018*step-Math.max(-.29,Math.min(.29,look.tipX||0)));
          else place(bone.bag,0,0,0,to.x,to.y,to.z,.097*step,0,-.061-.028*pause);
        }
      }
      if(porter)pivot(bone.load,bone.chest,0,1.32,-.119,.017*beat,.016*pause,.023*step);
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
