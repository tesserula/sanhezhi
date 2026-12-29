// SPDX-License-Identifier: MPL-2.0
// A single listener for town streets and quays. Reuse the walkers that
// passed the camera test instead of scanning the scene a second time.
(function(root){
  'use strict';
  const {handover}=typeof module==='undefined'?root.HanMarket:require('./market.js');
  const {abs,min,max,floor,sqrt}=Math;
  const unit=x=>min(1,max(0,x));
  function fade(a,b,x){
    const t=unit((x-a)/(b-a));
    return 1-t*t*(3-2*t);
  }
  function create(ctx,audio){
    const previous=new WeakMap();
    const foot={},goods={};
    let frame=0,time,aim,width,marketWeight,water,people,nearby,speech,balance,theme=null,live=false;
    const listener={active:false,begin,market,quay,person,finish};
    function begin(t){
      frame++;
      time=t;
      width=ctx.view.width*1000;
      listener.active=width<440;
      aim=ctx.distance*1000;
      nearby=false;
      water=marketWeight=people=speech=balance=foot.gain=goods.gain=0;
    }
    function market(d,x,z,yaw){
      // In a narrow street view the camera can look through a small
      // market at a point beyond its far wall. Include the foreground.
      const dx=x-d.x,dz=z-d.z,u=Math.sin(yaw),v=Math.cos(yaw);
      const reach=min(80,aim*.8)*fade(54,88,width)*fade(.22,.52,ctx.pitch);
      const along=min(reach,max(0,-dx*u-dz*v));
      const edge=max(abs(dx+along*u)-d.w*.5,abs(dz+along*v)-d.d*.5);
      marketWeight=max(marketWeight,fade(0,18,edge));
    }
    function quay(distance){
      water=max(water,fade(50,150,distance));
    }
    function offer(event,key,gain,pan){
      if(gain<.08||gain<=event.gain)return;
      event.key=key;event.gain=gain;event.pan=pan;
    }
    function exchange(look,before,now,gain,pan){
      if(before==null||now==null||now<=before||now-before>.32)return;
      const h=handover,jug=look.ware.item==='jug';
      if(look.task==='sell'){
        if(before<h.payment&&now>=h.payment)offer(goods,'coins',gain,pan);
        if(!jug&&before<h.lift&&now>=h.lift)offer(goods,'cloth',.53*gain,pan);
        if(before<h.restock&&now>=h.restock)offer(goods,jug?'pot':'basket',.7*gain,pan);
      }else if(look.task==='buy'){
        if(before<h.parcel&&now>=h.parcel)offer(goods,jug?'pot':'cloth',.72*gain,pan);
        if(before<h.stow&&now>=h.stow)offer(goods,'basket',.57*gain,pan);
      }
    }
    function person(who,cycle,activity,x,y,z,boards){
      // Count the group at the point of interest even when a portrait
      // camera has backed up. Individual sounds use true eye distance.
      const lateral=x*x+y*y,range=lateral+z*z;
      const focus=min(range,lateral+(z-aim)*(z-aim));
      if(focus>=55*55)return;
      people+=1-focus/(55*55);
      if(range<24*24)nearby=true;
      if(range>=16*16||z<=0)return;
      const distance=sqrt(range),pan=x/max(1,distance)*1.56;
      const {look}=who,a=look.social;
      if(a?.speak){
        const voice=a.speak*fade(3,13,distance);
        speech+=voice;balance+=voice*pan;
      }
      let last=previous.get(who);
      if(!last){last={};previous.set(who,last)}
      // Only cross contacts on consecutive, forward-moving frames. Never
      // replay a queue of steps or purchases after a cut, pause or seek.
      if(last.frame===frame-1&&time>last.time&&time-last.time<.26){
        if(activity>.42&&abs(cycle-last.cycle)<.45&&floor(2*cycle)!==floor(2*last.cycle)){
          const gain=fade(1.6,12,distance)*activity*(look.elder?.73:look.yoke?1:.89);
          offer(foot,boards?'boards':'earth',gain,pan);
        }
        if(a?.tradeTime!=null)exchange(look,last.trade,a.tradeTime,fade(3.8,15,distance),pan);
      }
      last.frame=frame;last.time=time;last.cycle=cycle;last.trade=a?.tradeTime;
    }
    function finish(){
      listener.active=false;
      const inMarket=marketWeight>(theme==='market'?.26:.56);
      const busy=people>=(inMarket?.65:theme?2.2:3.8);
      const night=ctx.uniforms.night.value;
      if((!busy&&!water)||width>(live?405:340)){
        if(live)audio.street(null);
        theme=null;live=false;
        return;
      }
      live=true;
      theme=busy?(inMarket&&night<.55?'market':'street'):null;
      const air=ctx.uniforms.localAir.value,rain=unit(air.y-air.w);
      const near=fade(18,134,width);
      const distance=fade(75,450,width);
      const density=max(.48*marketWeight,unit(people/22));
      const life=busy?distance*(1-.47*night)*(1-.32*rain):0;
      const voices=unit(speech);
      audio.street({theme,nearby,scenic:!!ctx.scenic,
        crowd:(.26+.35*density)*(1-.18*near)*life,
        vendors:(.21+.27*marketWeight+.08*density+.095*voices)*near*life,
        pan:balance/max(1,speech),
        awning:rain*marketWeight*(.13+.31*near)*distance,
        quay:water*(.26+.32*near)*distance});
      if(foot.gain)audio.play(foot.key,foot.gain,foot.pan);
      if(goods.gain)audio.play(goods.key,goods.gain,goods.pan);
    }
    return listener;
  }
  if(typeof module!=='undefined')module.exports={create};
  else root.HanStreetSound={create};
})(globalThis);
