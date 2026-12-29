// SPDX-License-Identifier: MPL-2.0
// Positions are evaluated from the simulation clock (also for a paused
// photograph). No frame-to-frame push accumulates at the edge of a street.
(function(root){
  'use strict';
  const {floor,min,max,abs,sin,cos,PI}=Math;
  function ease(x){x=max(0,min(1,x));return x*x*(3-2*x)}
  // One continuous hairpin on the street or pier. Integrate the sideways
  // and forward speeds through the turn, so the body follows the tangent
  // and keeps taking short steps instead of spinning over planted shoes.
  function patrol(o,trip,speed,len){
    const leg=floor(trip),u=trip-leg,back=leg&1,sign=back?-1:1;
    const end=u>.5?1:-1,d=min(u,1-u)*len;
    const ramp=min(len*.215,.82*speed),fade=min(len*.5-ramp,2.2);
    let along=d,across=0,forward=1,side=0;
    const look=o.who.look;
    look.bend=0;
    if(d<ramp){
      const a=PI*.5*d/ramp,c=cos(a),s=sin(a);
      // Side speed is .42 cos²(a), forward speed rises to full pace.
      across=.42*ramp*(a+s*c)/PI;
      along=ramp*(1-2/PI*c*(1-.58*c*c/3));
      side=.42*c*c;forward=s*(1-.58*c*c);
      look.bend=min(2.4,PI*.5*o.who.height*o.who.stride/ramp)*c*c;
    }else if(d<ramp+fade){
      const t=(d-ramp)/fade;
      across=.21*ramp*(1-ease(t));
      side=-.21*ramp*6*t*(1-t)/fade;
    }
    const travel=sign*end*(len*.5-along),offset=-sign*across;
    const x=sin(o.angle),z=cos(o.angle);
    o.px=o.x+x*travel+z*offset;o.pz=o.z+z*travel-x*offset;
    o.yaw=o.angle+(back?PI:0)+end*Math.atan2(side,forward);
    o.activity=min(1,Math.hypot(forward,side));
  }
  // In a long, narrow bazaar many overlapping hairpins make the last
  // few metres impassable. Leave the outside for faster walkers and use
  // two concentric rounded paths, with room to pass and turn at either end.
  function circuit(walkers){
    walkers.sort((a,b)=>a.speed-b.speed);
    const cut=Math.ceil(walkers.length/2);
    for(const [index,group] of [walkers.slice(0,cut),walkers.slice(cut)].entries()){
      const pace=group.reduce((sum,o)=>sum+o.speed,0)/max(1,group.length);
      const radius=index?1.49:.552;
      for(const [i,o] of group.entries()){
        const half=o.length-3.34+PI*radius;
        // Space out the starts, but keep a resident's own stride and
        // give them a little freedom to slow down or catch up.
        const start=(i+.59*o.phase)*2*half/group.length;
        const r=radius+.046*sin(o.who.seed);
        o.orbit={r,half,pace,start};
      }
    }
  }
  function roundEnd(o,time){
    const {r,half,pace,start}=o.orbit,{seed,stride,height,look}=o.who;
    const rhythm=time*.247+seed;
    const distance=pace*time+.59*sin(rhythm);
    const n=floor((distance+start)/half),sign=n&1?-1:1;
    const u=distance+start-n*half,len=half-PI*r;
    const turn=max(0,(u-len)/r);
    o.px=o.x+sign*(turn?len*.5+r*sin(turn):u-len*.5);
    const straight=min(u,len-u);
    // Small deviations along a straight, fading into the turn. Face
    // along the tangent, not the length of the entire aisle.
    const k=min(1,max(0,straight/3.4)),w=ease(k),wave=.34*u+seed*.81;
    const drift=.26*sin(wave)+.11*cos(seed);
    const slope=w*.26*.34*cos(wave)+drift*6*k*(1-k)*(u<len*.5?1:-1)/3.4;
    o.pz=o.z+sign*(r*cos(turn)+w*drift);
    o.yaw=(sign>0?.5:1.5)*PI+turn-Math.atan(slope);
    o.cycle=distance/(height*stride)+o.phase*17;
    look.bend=min(2.4,height*stride/r)*ease(.5-straight/.66);
    o.turning=straight<pace*2.4;
    return pace+.59*.247*cos(rhythm);
  }
  function stroll(o,time,rain){
    let speed=abs(o.speed);
    const len=max(.001,o.length);
    const trip=o.phase*2+time*speed/len,segment=floor(trip),u=trip-segment;
    o.level=o.floor;
    o.who.look.social=null;
    o.fixed=o.stall!=null||!!o.reserved;
    if(o.trajectory)o.time=time;
    o.who.look.grade=o.who.look.bend=o.who.look.steer=0;
    o.activity=1;
    if(o.stall!=null){
      // Keep a seller behind the counter, facing a shopper in the aisle.
      // An occasional shift of weight is animated by the pose, not by
      // translating planted feet or marching in place.
      o.yaw=o.stall;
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
      o.yaw=Math.atan2(q.x-p.x,q.z-p.z)+(o.speed<0?PI:0);
    }else if(o.orbit){
      speed=roundEnd(o,time);
    }else{
      patrol(o,trip,speed,len);
    }
    o.vx=sin(o.yaw)*speed*o.activity;o.vz=cos(o.yaw)*speed*o.activity;
    if(!o.orbit)o.cycle=time*speed/(o.who.height*o.who.stride)+o.phase*17;
    o.cover=len>8&&!o.who.look.porter&&!o.who.look.bundle&&!o.who.look.yoke&&!o.path&&rain>.105+o.phase*1.22;
    o.who.look.tipX=o.who.look.tipZ=0;
    o.radius=o.who.look.market?.421:o.who.look.porter||o.who.look.bundle?.397:.34;
    o.dx=o.dz=0;
  }
  // Two approaching paths start to separate before bodies overlap. Work
  // perpendicular to relative velocity, so head-on walkers can pass without
  // reversing direction. Stationary traders keep their side of a counter.
  // A neighbour braking to speak, or a customer turning away, can change
  // the sign of an instantaneous passing side several times during a step.
  // Instead use the tangent at closest approach. Sample only these few
  // curved routes, on a fixed clock grid shared by every approaching walker.
  const interval=.25,span=12;
  function crossing(a,b,line){
    const o=a.trajectory?a:b,p=o===a?b:a,slot=Math.round(o.time/interval);
    const f=o.forecast??={...o,who:{...o.who,look:{}},space:null,
      xs:new Float64Array(2*span+1),zs:new Float64Array(2*span+1)};
    const {xs,zs}=f;
    if(f.slot!==slot){
      f.slot=slot;
      for(let i=0;i<xs.length;i++){
        o.trajectory(f,(slot+i-span)*interval);
        xs[i]=f.px;zs[i]=f.pz;
      }
    }
    const edge=1-ease((Math.hypot(a.px-b.px,a.pz-b.pz)-2.09)/.794);
    let before=Infinity,previous=Infinity;
    line.fade=0;
    for(let i=0;i<xs.length;i++){
      const step=(slot+i-span)*interval-o.time;
      const x=xs[i]-p.px-step*p.vx,z=zs[i]-p.pz-step*p.vz,d=x*x+z*z;
      // A U-turn can yield two crossings. Keep each local minimum until
      // it fades out, even if a closer one just entered the horizon.
      if(i>1&&previous<=before&&previous<d){
        const k=i-1,dt=step-interval;
        const fade=edge*(1-ease((abs(dt)-1.04)/1.55))*(1-(o.group?.solid||0));
        if(fade>0){
          if(line.fade)line=line.next??={};
          const s=o===a?1:-1;
          line.vx=s*((xs[k+1]-xs[k-1])/(2*interval)-p.vx);
          line.vz=s*((zs[k+1]-zs[k-1])/(2*interval)-p.vz);
          line.x=s*(xs[k]-p.px-dt*p.vx)-dt*line.vx;
          line.z=s*(zs[k]-p.pz-dt*p.vz)-dt*line.vz;
          line.fade=fade;
        }
      }
      before=previous;previous=d;
    }
    if(line.next)line.next.fade=0;
  }
  function predict(a,b,gap,time,line){
    // Extrapolating two tangents across a common bend invents collisions
    // between the inner and outer tracks. They already have a headway;
    // only the local clearance pass is needed within the circuit.
    if(a.orbit&&b.orbit)return;
    if(line){
      if(!line.fade)return;
      if(line.next?.fade)predict(a,b,gap,time,line.next);
    }
    const dx=line?line.x:a.px-b.px,dz=line?line.z:a.pz-b.pz;
    const vx=line?line.vx:a.vx-b.vx,vz=line?line.vz:a.vz-b.vz,v2=vx*vx+vz*vz;
    if(v2<.014)return;
    const inv=1/Math.sqrt(v2),along=(dx*vx+dz*vz)*inv+time/inv;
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
    const fade=line?line.fade:gap>1?1-ease((dx*dx+dz*dz-4.41)/4):1;
    const shift=-sign*remaining*inv*weight*.69*(1-ease((abs(side)-gap)/.67))*fade;
    const split=a.fixed?0:b.fixed?1:.5;
    a.dx-=vz*shift*split;a.dz+=vx*shift*split;
    b.dx+=vz*shift*(1-split);b.dz-=vx*shift*(1-split);
  }
  function separate(a,b,gap){
    const dx=a.px-b.px,dz=a.pz-b.pz,d2=dx*dx+dz*dz;
    if(d2>=gap*gap)return;
    const d=Math.sqrt(d2),push=gap-d;
    const split=a.fixed?0:b.fixed?1:.5;
    const x=d>1e-5?dx*push/d:push,z=d>1e-5?dz*push/d:0;
    a.px+=x*split;a.pz+=z*split;
    b.px-=x*(1-split);b.pz-=z*(1-split);
  }
  function tilt(o,x,z){
    o.who.look.tipX+=x*cos(o.yaw)-z*sin(o.yaw);
    o.who.look.tipZ+=x*sin(o.yaw)+z*cos(o.yaw);
  }
  function lanes(){
    const cells=new Map(),first=[],other=[],gaps=[],lines=[];
    function offset(list,count,time){
      for(const o of list)o.dx=o.dz=0;
      // Equal corrections can cancel in groups of three or more.
      for(let round=0;round<4;round++){
        for(let i=0;i<count;i++)predict(first[i],other[i],gaps[i]+.073,time,lines[i]);
      }
      for(const o of list)if(o.dx||o.dz){
        const scale=o.limit/max(o.limit,Math.hypot(o.dx,o.dz));
        o.dx*=scale;o.dz*=scale;
      }
    }
    return list=>{
      let count=0;
      cells.clear();
      for(const o of list){
        o.limit=.86;
        const m=floor(o.px/3),n=floor(o.pz/3),cell=m*65536+n,start=count;
        for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++){
          for(let p=cells.get(cell+u*65536+v);p;p=p.next){
            if(o.fixed&&p.fixed||o.level!=null&&p.level!=null&&abs(o.level-p.level)>1.5)continue;
            const x=o.px-p.px,z=o.pz-p.pz;
            if(x*x+z*z>8.41)continue;
            const gap=(o.radius+p.radius)*(o.solid??1)*(p.solid??1);
            if(o.solid||p.solid){
              const walker=o.solid?p:o;
              const edge=1-ease((Math.hypot(x,z)-2.05)/.833);
              walker.limit=max(walker.limit,.86+edge*(gap-.774));
            }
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
      if(!count)return;
      for(let i=0;i<count;i++){
        const a=first[i],b=other[i];
        if(a.trajectory||b.trajectory)crossing(a,b,lines[i]??={});
        else lines[i]=null;
      }
      // Use the tangent over part of a step. Sampling both sides from the
      // same clock also works on a camera cut, a still photo or a replay.
      const dt=.17;
      offset(list,count,-dt);
      for(const o of list){o.sx=o.dx;o.sz=o.dz}
      offset(list,count,dt);
      for(const o of list)if(o.dx!==o.sx||o.dz!==o.sz){
        const x=o.dx-o.sx,z=o.dz-o.sz;
        const pace=(o.vx*o.vx+o.vz*o.vz)*2*dt;
        const steer=.86*Math.atan2(x*o.vz-z*o.vx,max(.58*pace,pace+x*o.vx+z*o.vz));
        o.who.look.steer=steer;
        o.yaw+=steer;
      }
      offset(list,count,0);
      for(const o of list){o.px+=o.dx;o.pz+=o.dz}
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
  // The campaign worker reports road travellers every 80 ms. Keep two
  // snapshots, then sample the segment once per display frame. Positions,
  // gait and wheel angle all use the same fraction of the same journey.
  function journeys(size){
    let from,to,frame,start,interval;
    function push(data,time){
      interval=time-start;
      from=to&&interval>0&&interval<.24&&to.length===data.length?to:null;
      to=data;start=time;
      if(from){
        if(frame?.length!==data.length)frame=new Float32Array(data.length);
        frame.set(data);
      }
    }
    function sample(time){
      // Skip the delay on pause, reduced motion or a return from a hidden tab.
      if(!from||!time||time>=start+interval){from=null;return to}
      const t=max(0,(time-start)/interval);
      for(let i=0;i<to.length;i+=size){
        if(from[i+6]!==to[i+6]||from[i+8]!==to[i+8])continue;
        for(let j=i;j<i+3;j++)frame[j]=from[j]+t*(to[j]-from[j]);
        const turn=to[i+3]-from[i+3];
        frame[i+3]=from[i+3]+t*Math.atan2(sin(turn),cos(turn));
        // At the origin the odometer wraps, but a foot or a wheel must
        // keep travelling forward for the last fraction of the trip.
        const metres=to[i+4]-from[i+4];
        frame[i+4]=from[i+4]+t*(metres<0?metres+to[i+8]:metres);
        frame[i+9]=from[i+9]+t*(to[i+9]-from[i+9]);
      }
      return frame;
    }
    return {push,sample};
  }
  const api={stroll,patrol,circuit,lanes,journeys};
  if(typeof module!=='undefined')module.exports=api;
  else root.HanFootpaths=api;
})(globalThis);
