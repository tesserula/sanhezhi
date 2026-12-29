// SPDX-License-Identifier: MPL-2.0
// Positions are evaluated from the simulation clock (also for a paused
// photograph). No frame-to-frame push accumulates at the edge of a street.
(function(root){
  'use strict';
  const {floor,min,max,abs,sin,cos,PI}=Math;
  function ease(x){x=max(0,min(1,x));return x*x*(3-2*x)}
  function stroll(o,time,rain){
    const speed=abs(o.speed),len=max(.001,o.length);
    const trip=o.phase*2+time*speed/len,segment=floor(trip),u=trip-segment;
    let a=o.angle;
    o.level=o.floor;
    o.who.look.grade=0;
    o.activity=1;
    if(o.stall!=null){
      // Keep a seller behind the counter, facing a shopper in the aisle.
      // An occasional shift of weight is animated by the pose, not by
      // translating planted feet or marching in place.
      a=o.stall;
      o.px=o.x;o.pz=o.z;o.activity=0;
    }else if(o.path){
      const t=o.speed<0?1-u:u,index=t*(o.path.length-1);
      const i=min(floor(index),o.path.length-2),f=index-i;
      const p=o.path[i],q=o.path[i+1];
      o.px=p.x+(q.x-p.x)*f+o.lane;
      o.pz=p.z+(q.z-p.z)*f;
      o.level=p.y+(q.y-p.y)*f+.011;
      const run=Math.max(.01,Math.hypot(q.x-p.x,q.z-p.z));
      o.who.look.grade=(q.y-p.y)/run*(o.speed<0?-1:1);
      a=Math.atan2(q.x-p.x,q.z-p.z)+(o.speed<0?PI:0);
    }else{
      // Brake smoothly into the turn. Both the position and heading are
      // continuous through the endpoint, including for the return journey.
      const ramp=min(.224,.46*speed/len),t=min(u,1-u);
      const easeIn=t<ramp?.5*(ramp+t*t/ramp):t;
      const back=segment&1;
      const r=(back?-1:1)*(u>.5?.5-easeIn:easeIn-.5)*len;
      o.px=o.x+sin(a)*r;o.pz=o.z+cos(a)*r;
      if(back)a+=PI;
      if(t<ramp){
        const turn=ease(.5+.5*t/ramp);
        a+=PI*(u>.5?1-turn:turn-1);
        o.activity=.1+.9*t/ramp;
      }
    }
    o.yaw=a;o.vx=sin(a)*speed*o.activity;o.vz=cos(a)*speed*o.activity;
    o.cycle=time*speed/(o.who.height*o.who.stride)+o.phase*17;
    o.cover=len>8&&!o.who.look.porter&&!o.who.look.bundle&&!o.who.look.yoke&&!o.path&&rain>.105+o.phase*1.22;
    o.who.look.tipX=o.who.look.tipZ=0;
    o.radius=o.who.look.market?.421:o.who.look.porter||o.who.look.bundle?.397:.34;
    o.dx=o.dz=0;
  }
  // Two approaching paths start to separate before bodies overlap. Work
  // perpendicular to relative velocity, so head-on walkers can pass without
  // reversing direction. Stationary traders keep their side of a counter.
  function predict(a,b,gap){
    const dx=a.px-b.px,dz=a.pz-b.pz;
    const vx=a.vx-b.vx,vz=a.vz-b.vz,v2=vx*vx+vz*vz;
    if(v2<.014)return;
    const inv=1/Math.sqrt(v2),along=(dx*vx+dz*vz)*inv;
    if(abs(along)>gap+1.23)return;
    const side=(dx*vz-dz*vx)*inv;
    if(abs(side)>gap+.67)return;
    // Opposite bearings along the same road can differ by sin(π) times
    // the remaining distance. Keep the passing side stable across zero.
    const sign=side<-.00001?-1:1;
    const adjusted=side+((a.dx-b.dx)*vz-(a.dz-b.dz)*vx)*inv;
    const remaining=gap-sign*adjusted;
    if(remaining<=0)return;
    const weight=1-ease(max(0,abs(along)-gap*.43)/(gap*.57+1.23));
    const shift=-sign*remaining*inv*weight*.69*(1-ease((abs(side)-gap)/.67));
    const split=a.stall!=null?0:b.stall!=null?1:.5;
    a.dx-=vz*shift*split;a.dz+=vx*shift*split;
    b.dx+=vz*shift*(1-split);b.dz-=vx*shift*(1-split);
  }
  function separate(a,b,gap){
    const dx=a.px-b.px,dz=a.pz-b.pz,d2=dx*dx+dz*dz;
    if(d2>=gap*gap)return;
    const d=Math.sqrt(d2),push=gap-d;
    const split=a.stall!=null?0:b.stall!=null?1:.5;
    const x=d>1e-5?dx*push/d:push,z=d>1e-5?dz*push/d:0;
    a.px+=x*split;a.pz+=z*split;
    b.px-=x*(1-split);b.pz-=z*(1-split);
  }
  function tilt(o,x,z){
    o.who.look.tipX+=x*cos(o.yaw)-z*sin(o.yaw);
    o.who.look.tipZ+=x*sin(o.yaw)+z*cos(o.yaw);
  }
  function lanes(){
    const cells=new Map(),first=[],other=[],gaps=[];
    return list=>{
      let count=0;
      cells.clear();
      for(const o of list){
        const m=floor(o.px/3),n=floor(o.pz/3),cell=m*65536+n,start=count;
        for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++){
          for(let p=cells.get(cell+u*65536+v);p;p=p.next){
            if(o.stall!=null&&p.stall!=null||o.level!=null&&p.level!=null&&abs(o.level-p.level)>1.5)continue;
            const x=o.px-p.px,z=o.pz-p.pz;
            if(x*x+z*z>8.41)continue;
            const gap=o.radius+p.radius;
            // Crossing a cell boundary must not change the order of
            // corrections for an otherwise identical set of neighbours.
            let at=count++;
            while(at>start&&other[at-1].who.id>p.who.id){
              other[at]=other[at-1];gaps[at]=gaps[at-1];at--;
            }
            first[count-1]=o;other[at]=p;gaps[at]=gap;
          }
        }
        o.next=cells.get(cell);cells.set(cell,o);
      }
      // In a group of three or more, two equal corrections can cancel
      // out. Re-evaluate the available side space before moving forward.
      for(let round=0;round<4;round++){
        for(let i=0;i<count;i++)predict(first[i],other[i],gaps[i]+.073);
      }
      for(const o of list){
        const scale=.86/Math.max(.86,Math.hypot(o.dx,o.dz));
        o.px+=o.dx*scale;o.pz+=o.dz*scale;
      }
      for(let round=0;round<3;round++){
        for(let i=0;i<count;i++)separate(first[i],other[i],gaps[i]);
      }
      // Tilt the canopies, never the path, when umbrellas pass. This also
      // prevents a change of weather from teleporting a whole intersection.
      for(let i=0;i<count;i++){
        const a=first[i],b=other[i];
        if(!a.cover||!b.cover)continue;
        const x=a.px-b.px,z=a.pz-b.pz,d=Math.hypot(x,z);
        if(d>=1.53)continue;
        const k=.30*ease((1.53-d)*1.17)/Math.max(.15,d);
        tilt(a,x*k,z*k);tilt(b,-x*k,-z*k);
      }
    };
  }
  const api={stroll,lanes};
  if(typeof module!=='undefined')module.exports=api;
  else root.HanFootpaths=api;
})(globalThis);
