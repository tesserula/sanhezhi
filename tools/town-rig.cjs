// SPDX-License-Identifier: MPL-2.0
// Registration of the eight A-pose exports onto the common walking rig.
// All measurements below are on the ORIGINAL surfaces, in metres, after
// moving the lowest point of the two soles to the origin. +Z is forward.
'use strict';
const T=require('three');
const gait=require('../src/world/people/motion.js');
const {bone:B,shoulder,upper,lower,hip,thigh,ankle}=gait;
const {min,max,abs,round}=Math;
const sat=t=>max(0,min(1,t));
function smooth(a,b,x){const t=sat((x-a)/(b-a));return t*t*(3-2*t)}
const mix=(a,b,t)=>a+(b-a)*t;
const scale=.923,elbow=shoulder-upper,wrist=elbow-lower;
// Outside the armpit the sleeve and torso are separate surfaces. Measure
// the split for each subject, including the wider vendor and the two elders.
// foot = ankle centre x,z, leg = knee x,z. hem = upper limit of the visible
// trouser/stocking, open edge of garment, height of belt. s/e/w are shoulder,
// elbow and wrist centres. palm is the direction along the outstretched hand.
const landmarks=[
  {s:[.188,1.477,-.026],e:[.287,1.196,-.034],w:[.402,.987,.027],palm:[.087,-.153,.041],twist:.98,
    pit:[.193,1.202,.204,.20],foot:[.158,-.041],leg:[.13,-.018],hem:[.612,.703,1.092]},
  {s:[.169,1.467,-.034],e:[.28,1.203,-.029],w:[.399,.992,.022],palm:[.067,-.157,.035],twist:.84,
    pit:[.167,1.244,.22,.182],foot:[.05,-.036],leg:[.071,-.026],hem:[.179,.222,1.139]},
  {s:[.214,1.475,-.048],e:[.331,1.197,-.042],w:[.453,1.013,.027],palm:[.093,-.18,.05],twist:.45,
    pit:[.211,1.234,.27,.232],foot:[.165,-.042],leg:[.139,-.02],hem:[.748,.803,1.085],inseam:true},
  {s:[.207,1.476,-.019],e:[.316,1.19,-.016],w:[.438,.996,.054],palm:[.068,-.16,.057],twist:.37,
    pit:[.214,1.194,.228,.215],foot:[.164,-.021],leg:[.144,-.025],hem:[.284,.326,1.108]},
  {s:[.204,1.471,-.03],e:[.31,1.191,-.04],w:[.447,1,.02],palm:[.055,-.157,.021],twist:1.21,
    pit:[.212,1.201,.258,.216],foot:[.139,-.023],leg:[.13,-.023],hem:[.204,.273,1.119]},
  {s:[.178,1.47,-.048],e:[.303,1.197,-.033],w:[.443,.995,.028],palm:[.104,-.162,.045],twist:-.27,
    pit:[.192,1.217,.22,.205],foot:[.145,-.033],leg:[.119,-.01],hem:[.485,.544,1.102]},
  {s:[.178,1.484,-.022],e:[.294,1.21,-.016],w:[.429,1.005,.032],palm:[.072,-.182,.04],twist:1.08,
    pit:[.178,1.245,.236,.198],foot:[.153,-.014],leg:[.133,-.014],hem:[.174,.227,1.159]},
  {s:[.165,1.475,-.012],e:[.29,1.21,-.014],w:[.423,.995,.028],palm:[.057,-.168,.034],twist:1.14,
    pit:[.164,1.291,.234,.193],foot:[.15,-.031],leg:[.133,-.018],hem:[.184,.236,1.145]}
];

function arm(side,m){
  const from=([x,y,z])=>new T.Vector3(side*x,y,z);
  const a=from(m.s),b=from(m.e),c=from(m.w),f=from(m.palm);
  const down=new T.Vector3(0,-1,0),ab=b.clone().sub(a),bc=c.clone().sub(b);
  // Untwist the wrist gradually, leaving the thumb forward and the palm
  // facing the hip. Scaling only along the bone retains the width of a cuff.
  function segment(anchor,direction,height,len){
    const rot=new T.Quaternion().setFromUnitVectors(direction.clone().normalize(),down);
    const stretch=len/direction.length();
    return (p,n)=>{
      p.sub(anchor).applyQuaternion(rot);n.applyQuaternion(rot);
      p.x*=scale;p.y*=stretch;p.z*=scale;n.y*=scale/stretch;
      p.x+=side*.2;p.y+=height;
    };
  }
  const humerus=segment(a,ab,shoulder,upper),forearm=segment(b,bc,elbow,lower);
  const palm=segment(c,f,wrist,.165),up=new T.Vector3(0,1,0),rot=new T.Quaternion();
  const tmp=new T.Vector3(),v=new T.Vector3(),n=new T.Vector3();
  return function fit(out,normal,raw,ns){
    const d=tmp.copy(raw).sub(b).dot(bc)/bc.length();
    const w=tmp.copy(raw).sub(c).dot(bc)/bc.length();
    const above=smooth(-.087,.083,d),below=smooth(-.052,.03,w);
    // Blend across the hinge in the same order as the skin weights.
    out.copy(raw);normal.copy(ns);
    if(above<1)humerus(out,normal);
    if(above>0){
      v.copy(raw);n.copy(ns);forearm(v,n);
      out.lerp(v,above);normal.lerp(n,above);
    }
    if(below>0){
      v.copy(raw);n.copy(ns);palm(v,n);
      out.lerp(v,below);normal.lerp(n,below);
    }
    const rotY=-side*m.twist*smooth(-.105,.024,w);
    if(rotY!==0){
      rot.setFromAxisAngle(up,rotY);
      out.x-=side*.2;out.applyQuaternion(rot);out.x+=side*.2;
      normal.applyQuaternion(rot);
    }
    return [above,below];
  };
}

// Meshy closes the bottom of each garment against the leg. Slice between
// the two layers, then extend the hidden stocking up inside the cloth. The
// edge uses interpolated source UVs, not the other side of a texture seam.
function splitHem(mesh,m){
  const [leg,rim]=m.hem;
  const {pos,norm,idx,uv,rgb,ambient}=mesh;
  const positions=[],normals=[],coords=[],colors=[],index=[],kinds=[],light=[];
  const map=new Map(),extended=new Map();
  function vertex(i,j=i,t=0,kind=0){
    if(i>j){const a=i;i=j;j=a;t=1-t}
    const hash=((i*65536+j)*2)+kind;
    let n=map.get(hash);
    if(n!==undefined)return n;
    n=kinds.length;map.set(hash,n);
    for(let k=0;k<3;k++){
      positions.push(mix(pos[i*3+k],pos[j*3+k],t));
      normals.push(mix(norm[i*3+k],norm[j*3+k],t));
      colors.push(mix(rgb[i*3+k],rgb[j*3+k],t));
    }
    coords.push(mix(uv[i*2],uv[j*2],t),mix(uv[i*2+1],uv[j*2+1],t));
    light.push(mix(ambient[i],ambient[j],t)/255);
    kinds.push(kind);return n;
  }
  function prolong(i){
    if(extended.has(i))return extended.get(i);
    const n=kinds.length;
    const x=positions[i*3],z=positions[i*3+2];
    const side=x<0?-1:1,far=idx.length<12000,w=leg>.4?.21:far?.26:.47;
    positions.push(mix(side*m.leg[0],x,w),Math.min(rim+(leg>.4?.135:far?.079:.218),.932),mix(m.leg[1],z,w));
    normals.push(normals[i*3],0,normals[i*3+2]);
    colors.push(colors[i*3],colors[i*3+1],colors[i*3+2]);
    coords.push(coords[i*2],coords[i*2+1]+.00001);
    light.push(light[i]);
    kinds.push(2);extended.set(i,n);
    return n;
  }
  const ids=[0,0,0],polygon=[],edge=[];
  function clip(height,kind){
    polygon.length=edge.length=0;
    const direction=kind?-1:1;
    for(let j=0;j<3;j++){
      const a=ids[j],b=ids[(j+1)%3],p=pos[a*3+1]-height,q=pos[b*3+1]-height;
      if(p*direction>=0)polygon.push(vertex(a,a,0,kind));
      if((p*direction>=0)!==(q*direction>=0)){
        const v=vertex(a,b,p/(p-q),kind);
        edge.push(v);polygon.push(v);
      }
    }
    for(let j=2;j<polygon.length;j++)index.push(polygon[0],polygon[j-1],polygon[j]);
    if(kind&&edge.length===2){
      let [a,b]=edge;
      if(polygon[(polygon.indexOf(a)+1)%polygon.length]!==b)[a,b]=[b,a];
      index.push(b,a,prolong(a),b,prolong(a),prolong(b));
    }
  }
  for(let i=0;i<idx.length;i+=3){
    const a=ids[0]=idx[i],b=ids[1]=idx[i+1],c=ids[2]=idx[i+2];
    const h=min(pos[3*a+1],pos[3*b+1],pos[3*c+1]),u=max(pos[3*a+1],pos[3*b+1],pos[3*c+1]);
    if(h>=rim||h>.72&&abs(pos[3*a])>.36)index.push(vertex(a),vertex(b),vertex(c));
    else if(u<=leg)index.push(vertex(a,a,0,1),vertex(b,b,0,1),vertex(c,c,0,1));
    else{
      if(u>=rim)clip(rim,0);
      if(h<=leg)clip(leg,1);
    }
  }
  // The porter's trousers are welded between the thighs above the knees.
  // Keep the original texture on each leg, separating triangles precisely
  // on the inner seam. The two sides turn inward at the opening below.
  if(m.inseam){
    const seams=new Map(),count=index.length;
    function crossing(a,b,s){
      if(a>b)[a,b]=[b,a];
      const key=(a*65536+b)*2+(s>0?1:0);
      if(seams.has(key))return seams.get(key);
      const id=kinds.length,x=positions[3*a],t=x/(x-positions[3*b]);
      for(const [array,stride] of [[positions,3],[normals,3],[colors,3],[coords,2],[light,1]]){
        for(let j=0;j<stride;j++)array.push(mix(array[stride*a+j],array[stride*b+j],t));
      }
      positions[3*id]=s*.00001;
      kinds.push(kinds[a]===2&&kinds[b]===2?2:1);
      seams.set(key,id);
      return id;
    }
    let to=0;
    const extra=[];
    for(let i=0;i<count;i+=3){
      const a=ids[0]=index[i],b=ids[1]=index[i+1],c=ids[2]=index[i+2];
      const sign=positions[3*a]<0;
      if(!kinds[a]||sign===(positions[3*b]<0)&&sign===(positions[3*c]<0)){
        index[to++]=a;index[to++]=b;index[to++]=c;continue;
      }
      for(const s of [-1,1]){
        polygon.length=0;
        for(let k=0;k<3;k++){
          const p=ids[k],q=ids[(k+1)%3];
          const inside=(positions[p*3]<0)===(s<0);
          if(inside)polygon.push(p);
          if(inside!==((positions[q*3]<0)===(s<0)))polygon.push(crossing(p,q,s));
        }
        for(let k=2;k<polygon.length;k++)extra.push(polygon[0],polygon[k-1],polygon[k]);
      }
    }
    index.length=to;index.push(...extra);
  }
  return {pos:positions,norm:normals,uv:coords,rgb:colors,idx:index,kinds,light};
}

// A sampling of the actual soles at the angles used by the gait. The
// derivative of forward roll with respect to angle is the support height.
// Integrating that support keeps rolling toes from sliding on the paving.
function contacts(positions,joints){
  const samples=[];
  for(let j=0;j<2;j++){
    const heights=[],travel=[];
    // The foot rotates outwards before it rolls in the walking plane.
    const side=j*2-1,sine=Math.sin(side*gait.toeOut),cosine=Math.cos(gait.toeOut);
    for(let k=-12;k<=34;k++){
      const angle=k/64,sn=Math.sin(angle),cs=Math.cos(angle);
      let high=0;
      for(let i=0;i<joints.length;i+=4){
        if(joints[i+1]!==B.foot+j)continue;
        const at=i/4*3;
        const forward=positions[at+2]*cosine-(positions[at]-.092*side)*sine;
        high=Math.max(high,(ankle-positions[at+1])*cs+forward*sn);
      }
      heights.push(high);
      travel.push(k===-12?0:travel.at(-1)+(heights.at(-2)+high)/128);
    }
    const zero=travel[12];
    samples.push(heights.map((h,k)=>[+h.toFixed(6),+(travel[k]-zero).toFixed(6)]));
  }
  return samples;
}
function rig(source,id){
  const m=landmarks[id],left=arm(-1,m),right=arm(1,m);
  const mesh=splitHem(source,m),distant=source.idx.length<3000;
  const {pos,norm,uv,idx,kinds,rgb,light}=mesh;
  const pair=new Uint8Array(4*kinds.length),occlusion=new Uint8Array(kinds.length);
  const raw=new T.Vector3(),ns=new T.Vector3(),p=new T.Vector3(),n=new T.Vector3();
  const ap=new T.Vector3(),an=new T.Vector3();
  for(let i=0;i<kinds.length;i++){
    const x=pos[3*i],y=pos[3*i+1],z=pos[3*i+2],u=abs(x),side=x<0?-1:1,j=x<0?0:1;
    const set=(a,b,t)=>{pair[4*i]=a;pair[4*i+1]=b;pair[4*i+2]=round(255*sat(t))};
    raw.set(x,y,z);ns.fromArray(norm,3*i).normalize();
    p.copy(raw).multiplyScalar(scale);n.copy(ns);
    let tint=0,ao=1,skirt=false;
    const [split,pit,low,high]=m.pit;
    // Below the elbow there is clear space between the torso and the
    // forearm. Extrapolating the sleeve line downwards cuts across fingers.
    const boundary=y<1.10?mix(.304,low,sat((y-.976)/.124)):
      y<1.17?mix(low,high,(y-1.1)/.07):mix(high,split,sat((y-1.17)/(pit-1.17)));
    const upper=smooth(pit-.047,1.461,y);
    const overlap=.003+.109*upper+.019*smooth(pit-.029,pit+.027,y)*(1-upper);
    const strength=smooth(-overlap,overlap,u-boundary+.015*upper-.16*abs(z)*upper)*(1-smooth(1.49,1.565,y));
    if(kinds[i]){
      // Preserve the circumference of each shoe and calf while narrowing
      // the original standing stance to two moving, hip-width leg axes.
      const r=smooth(.13,.493,y),top=smooth(.49,.88,y);
      const axis=mix(m.foot[0],m.leg[0],r),lateral=mix(.092,axis*scale,.28*top);
      const width=m.hem[0]>.4?mix(1,.755,smooth(.26,.54,y)):.97;
      p.x=side*(lateral+(u-axis)*scale*width);
      p.z=(z-mix(m.foot[1],m.leg[1],r))*scale;
      if(m.inseam){
        // Turn the two cut edges into rounded inner thighs, preserving
        // the natural transition to the baggier folds around the knee.
        const tuck=smooth(.492,.583,y)*(1-smooth(.062,.127,u));
        const angle=Math.min(1,u/.134)*Math.PI*.5;
        const depth=Math.sin(angle)*Math.max(-1,Math.min(1,p.z/.026));
        p.x=mix(p.x,side*(.097-.074*Math.cos(angle)),tuck);
        p.z=mix(p.z,.127*depth,tuck);
        n.lerp(an.set(-side*Math.cos(angle),0,depth),tuck);
      }
      const gather=smooth(.43,.65,y);
      p.z*=1-.24*gather;
      // A thigh rotates about the hip. Taper the hidden end of the
      // trouser before it rolls up against the inside of a short coat.
      if(m.hem[0]>.4){
        const top=smooth(m.hem[0]-.16,m.hem[0],y);
        p.z*=1-top*(source.idx.length<12000?.39:.307);
        p.x=mix(p.x,side*.092,top*.115);
      }
      if(distant){
        // Very coarse triangles can bridge from a stocking to the solid
        // underside. Retain the foot, narrow the hidden end of the cuff.
        const t=smooth(m.hem[0]*.52,m.hem[0]*.95,y);
        p.x=mix(p.x,side*.092,t*.58);
        p.z*=1-t*.33;
      }
      p.x=side*max(.003,side*p.x);
      if(p.y>.28)set(B.thigh+j,B.calf+j,1-smooth(hip-thigh-.09,hip-thigh+.105,p.y));
      else set(B.calf+j,B.foot+j,1-smooth(.087,.15,p.y));
      if(kinds[i]===2)ao=.55;
      else ao=.99-.12*smooth(m.hem[0]-.062,m.hem[0],y)-.29*(1-smooth(0,.058,y));
      tint=.19*smooth(.11,.22,y);skirt=true;
    }else if(y>1.536){
      set(B.chest,B.head,smooth(1.544,1.653,y));
      ao=1-.13*smooth(1.58,1.606,y)*(1-smooth(1.61,1.648,y));
    }else if(y>.74&&strength>0){
      const [a,b]=(j?right:left)(ap,an,raw,ns);
      p.lerp(ap,strength);n.lerp(an,strength);
      if(strength<.999&&strength*(1+a)<1)set(B.chest,B.arm+j,strength);
      else if(b>0)set(B.sleeve+j,B.hand+j,b);
      else set(B.arm+j,B.sleeve+j,a*strength);
      const cuff=id===2||id===4?1.14:.986;
      tint=smooth(cuff,cuff+.047,y);
      if(y<cuff+.095)tint*=1-smooth(154,198,rgb[3*i]);
      ao=1-.23*(1-upper)*(1-smooth(boundary,boundary+.074,u));
    }else if(y>=m.hem[2]-.068){
      set(B.hips,B.chest,smooth(m.hem[2]-.034,m.hem[2]+.15,y));
      tint=(.38+.62*smooth(m.hem[2]-.021,m.hem[2]+.054,y))*(1-smooth(1.484,1.545,y));
      ao=1-.20*smooth(.128,.211,u)*(1-smooth(1.27,1.433,y));
    }else{
      const amount=smooth(m.hem[2]-.073,m.hem[1]+.007,y);
      const f=smooth(0,.133,abs(p.z));
      set(B.hips,z>0?B.front:B.back,amount*(.14+.86*f));
      skirt=id===1||id===4||id===6||id===7;
      tint=1-.62*smooth(m.hem[2]-.106,m.hem[2]-.066,y);
      ao=.99-.045*amount;
    }
    n.normalize();
    if(n.lengthSq()<.8)n.set(0,1,0);
    p.toArray(pos,i*3);n.toArray(norm,i*3);
    // One bit distinguishes the skirt swatch from the tunic; seven
    // bits blend the original colour back in at a belt or rolled sleeve.
    pair[4*i+3]=(skirt?128:0)+round(127*sat(tint));
    occlusion[i]=round(255*sat(ao)*light[i]);
  }
  return {pos,norm,idx,uv,rgb,pair,occlusion,contact:contacts(pos,pair)};
}
module.exports={landmarks,rig};
