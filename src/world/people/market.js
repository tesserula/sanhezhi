// SPDX-License-Identifier: MPL-2.0
// A buyer and a seller share a counter, a clock, and a single instance of
// each object that changes hands. Distances on the counter are in metres.
(function(root){
  'use strict';
  const {action,ease,beat,face,say,nod}=typeof module==='undefined'?root.HanStreet:require('./street.js');
  const {sin,cos,PI,min,max,hypot,floor}=Math;
  const mix=(a,b,t)=>a+(b-a)*t;
  const corner={x:-8.32,z:7.06,angle:PI*.5};
  const hasCorner=a=>min(a.w,a.d)>=32;
  // Coordinates in the booth's frame. The counter meshes, both customers
  // and the eye-level view share the same handover line.
  const counterTop={x:.175,z:.811,reach:.67};
  const handover={payment:3.85,lift:5.29,parcel:6.43,restock:9.157,stow:11.94};
  // These two regional plans have a pair of facing rows instead of a
  // crossroads. Only the canopy scales with the district. The counter,
  // handover and the people below it stay at human scale.
  function rows(area,plan){
    if(!plan.builders)return null;
    const {w,d}=area;
    const scale=plan.western?min(1.23,w/75,d/73):min(1.38,w/54,d/48);
    const pitch=(plan.western?8.74:8.71)*scale;
    const depth=plan.western?9.87-1.12:6.74-1.35;
    // Turn before the perimeter houses, not inside the next storehouse.
    const length=min(w*.83,(plan.western?62:38)*scale);
    return {pitch,length,floor:plan.western?.271:.283,x:-pitch,z:-depth*scale,angle:0};
  }
  const counterView={x:corner.x+counterTop.z,z:corner.z-counterTop.x,angle:corner.angle};
  const stock=[
    {item:'jug',dye:10},{item:'silk',dye:3},{item:'bag',dye:1},
    {item:'jug',dye:6},{item:'bag',dye:8},{item:'bag',dye:7}
  ];

  // Leave sideways along the wares, round the end of the queue, approach
  // from the street. Sample by arc length so gait is tied to distance.
  function arc(path,x,y,u,v,w,h,r,s){
    for(let i=path.length?1:0;i<=64;i++){
      const t=i/64,k=1-t,a=k*k*k,b=3*k*k*t,c=3*k*t*t,d=t*t*t;
      const px=a*x+b*u+c*w+d*r,pz=a*y+b*v+c*h+d*s;
      const dx=k*k*(u-x)+2*k*t*(w-u)+t*t*(r-w);
      const dz=k*k*(v-y)+2*k*t*(h-v)+t*t*(s-h);
      const prev=path.at(-1);
      const length=prev?prev.length+hypot(px-prev.x,pz-prev.z):0;
      path.push({x:px,z:pz,yaw:Math.atan2(dx,dz),length});
    }
  }
  const loop=[],queue=[],stepUp=[];
  for(const path of [loop,queue])arc(path,0,0,1.43,.13,1.53,2.61,.59,2.61);
  arc(loop,.59,2.61,-.26,2.61,0,1.09,0,0);
  arc(queue,.59,2.61,-.52,2.61,-1.364,2.26,-1.364,.376);
  // Finish perpendicular to the counter so the last step flows straight
  // into the stationary pose, even after a slow walk with short strides.
  arc(stepUp,-1.364,.376,-.976,.621,0,.589,0,0);
  const service=9.36,ramp=.64;
  const aisle=queue.at(-1).length,approach=stepUp.at(-1).length;
  function open(counter){
    const {sell,buy,next}=counter;
    const ware=stock[counter.goods];
    if(!counter.small)for(const o of next?[buy,next]:[buy]){
      o.trajectory=browse;
      o.who.look.ware=ware;
    }
    sell.who.look.ware=ware;
    counter.tempo=.91+.19*sell.phase;
    counter.rest=service/counter.tempo;
    counter.period=counter.rest+(next?3.66:loop.at(-1).length/buy.speed+ramp);
    counter.offset=counter.corner?.37:counter.period*sell.phase;
  }
  function browse(o,time){
    const c=o.counter,turn=floor((time+c.offset)/c.period);
    const customer=c.next&&(turn&1)?c.next:c.buy;
    // Avoidance also evaluates this route on a copy of the buyer.
    const queued=!!c.next&&o.task==='buy'&&o.who.id!==customer.who.id;
    const lap=turn-(queued?1:0);
    const age=time+c.offset-lap*c.period;
    o.tradeTime=age<c.rest?age*c.tempo:service+age-c.rest;
    o.bargain=((lap+(c.corner?0:floor(c.sell.phase*4)))&3)===3;
    if(o.task==='sell')o.customer=customer;
    if(o.task!=='buy'||c.small)return;

    // At a busy counter the two customers alternate. The outgoing one
    // walks round to inspect the next bin as the other steps up to pay.
    const round=c.next?2*c.period:c.period;
    const remain=o.remain=round-age;
    const entry=c.next&&remain<approach/o.speed+ramp+.55;
    const path=entry?stepUp:c.next?queue:loop;
    const length=path.at(-1).length,duration=length/o.speed+ramp;
    const u=entry?duration-remain:age-c.rest,v=duration-u;
    const f=min(1,max(0,min(u,v)/ramp));
    const part=ramp*f*f*f*(1-f*.5);
    const run=o.speed*(u<ramp?part:v<ramp?length/o.speed-part:u-ramp*.5);
    const a=o.stall-PI;
    let lo=0,hi=path.length-1;
    while(hi>lo+1){
      const i=(hi+lo)>>1;
      if(path[i].length>run)hi=i;else lo=i;
    }
    const p=path[lo],q=path[hi],k=(run-p.length)/(q.length-p.length);
    const x=mix(p.x,q.x,k),z=mix(p.z,q.z,k);
    o.px=o.x+x*cos(a)+z*sin(a);o.pz=o.z+z*cos(a)-x*sin(a);
    const pivot=beat(u,-.51,.51,0,.63);
    const yaw=p.yaw+k*Math.atan2(sin(q.yaw-p.yaw),cos(q.yaw-p.yaw));
    const turnIn=ease((u+.52)/.922);
    o.yaw=o.stall+Math.atan2(sin(yaw-PI),cos(yaw-PI))*turnIn;
    const speed=ease(f);
    o.activity=max(speed,.46*pivot);
    o.vx=sin(o.yaw)*o.speed*speed;o.vz=cos(o.yaw)*o.speed*speed;
    const distance=c.next?floor(lap/2)*(aisle+approach)+(entry?aisle:0):lap*length;
    o.cycle=(distance+run)/(o.who.height*o.who.stride)+o.phase*17+.47*(lap+(entry?1:0)+turnIn);
  }
  function palm(hand,weight,x,y,z){
    hand.weight=weight;hand.x=x;hand.y=y;hand.z=z;
  }
  // Both palms approach the same item from opposite ends. Set its transform
  // in the current owner's body frame; the world pose survives the handoff
  // even when their scales, poses and facing directions differ.
  function item(o,a,key,x,y,z,scale=1){
    const p=a[key]=o[key]??={};
    p.x=x;p.y=y;p.z=z;p.stowed=0;
    p.width=scale/o.who.width;p.height=scale/o.who.height;
    p.sign=o.task==='sell'?1:-1;
  }
  function payment(o,a,t,seller){
    if(t<2.38||t>5.14)return;
    const {width:w,height:h}=o.who;
    const s=seller?-1:1,hand=seller?a.left:a.right;
    const r=seller?beat(t,3.048,.67,.296,.76):beat(t,2.886,.832,.235,.648);
    const x=mix(s*.25,s*.287/w,r),y=mix(1.093/h,1.196/h,r)+.108*r*(1-r)*4;
    const z=mix(.236,.605/h,r);
    palm(hand,seller?beat(t,2.98,.501,1.283,.344):beat(t,2.38,.489,1.183,.578),x,y,z);
    const held=seller?t>=handover.payment:t<handover.payment;
    const scale=beat(t,2.865,.211,1.456,.225);
    // Close the receiving fingers before the passing hand lets go.
    hand.curl=seller?beat(t,3.596,.217,.79,.23):beat(t,2.646,.216,.999,.236);
    if(held&&scale>0)item(o,a,'cash',x,y,z+.065/h,scale);
    a.lean+=.15*r;
  }
  function parcel(o,a,t,seller){
    const {width:w,height:h}=o.who;
    if(seller){
      // Take a tied parcel from the central tray, present it, let go,
      // then draw fresh stock up from the shelf behind the counter.
      const lift=ease((t-handover.lift)/.95),restock=ease((t-8.09)/(handover.restock-8.09));
      const hold=beat(t,4.76,.53,1.28,.677);
      const stock=beat(t,7.38,.69,1.14,.664);
      const r=lift*(1-ease((t-6.57)/.683));
      const x=mix(-.111,-.169,r)/w;
      const y=(1.049+.172*r+.043*sin(r*PI))/h;
      const z=mix(.475,.604,r)/h;
      if(hold>0){
        // Pick up where the withdrawing payment hand actually is. Both
        // gestures have weight here, changing targets outright snaps the wrist.
        const hand=a.left,f=hand.weight*(1-hold),weight=hold+f;
        const dz=z-.066/h*(1-r);
        if(f>0)palm(hand,weight,mix(x,hand.x,f/weight),mix(y,hand.y,f/weight),mix(dz,hand.z,f/weight));
        else palm(hand,hold,x,y,dz);
      }
      if(stock>0)palm(a.left,stock,mix(-.255,-.111,restock)/w,(1.049+.144*sin(restock*PI))/h,mix(.29,.409,restock)/h);
      if(t<handover.parcel)item(o,a,'goods',x,y,z+.066*r/h);
      if(t>8.09)item(o,a,'goods',mix(-.255,-.111,restock)/w,(1.049+.144*sin(restock*PI))/h,
        mix(.356,.475,restock)/h,ease((t-8.09)/.42));
      a.left.curl=max(a.left.curl,beat(t,5.057,.223,1.169,.207),beat(t,7.926,.212,1.028,.197));
      a.lean+=.198*hold+.121*stock;
    }else if(t>5.61){
      const receive=beat(t,5.61,.716,.318,.87),inspect=beat(t,6.43,.972,.638,.869);
      const stow=beat(t,10.86,1.09,.296,.712);
      const weight=beat(t,5.61,.69,6.65,.701);
      const lift=beat(t,10.09,1,1.54,.925);
      if(lift>0)palm(a.left,lift,-.173,1.237,.416+.257*(1-lift));
      const x=mix(mix(.285,.169/w,receive),-.013,stow);
      const carry=mix(1.149/h,1.193,ease((t-9.59)/.89));
      const y=mix(mix(carry+.166*inspect+.074*lift,1.221/h,receive),1.022,stow)
        +.12*sin(PI*stow);
      const z=mix(mix(.292+.079*inspect,.604/h,receive),.414,stow);
      palm(a.right,weight,x,y,z);
      a.right.curl=beat(t,6.232,.196,5.581,.252);
      if(t>=handover.parcel){
        // Release the sling into the moving basket. The purchase stays
        // there until it has settled under the lining on the next visit.
        item(o,a,'goods',x,y,z+.066*receive/h,ease(o.remain/.87));
        a.goods.stowed=ease((t-handover.stow)/.33);
      }
      a.lean+=.174*receive+.085*stow;
    }
  }
  function counterPose(o,a,t,seller){
    const hand=seller?a.left:a.right,s=seller?-1:1;
    const active=seller?1:1-ease((t-9.47)/.75)+ease((1.48-o.remain)/.94);
    const offer=a.gesture;
    a.gesture=0;
    if(!active)return;
    const {height:h}=o.who;
    const x=s*(.301-.095*offer),y=(1.109+.188*offer)/h,z=(.295+.18*offer)/h;
    const w=hand.weight;
    if(w&&w<1)palm(hand,w,mix(x,hand.x,w),mix(y,hand.y,w),mix(z,hand.z,w));
    if(!w)palm(hand,active,x,y,z);
    else hand.weight=max(w,active);
  }
  function trade(o){
    const c=o.counter,{sell,shop}=c,t=o.tradeTime;
    const seller=o===sell,waiting=o===shop;
    const a=action(o);
    if(seller&&c.next&&t>=service){
      // Catch the next customer's eye while the last one packs up.
      const next=o.customer===c.buy?c.next:c.buy;
      face(o,next,a,ease((t-service)/.82));
    }else{
      let watching=seller?beat(t,0,.42,7.86,.94):beat(t,0,.521,7.71,.99);
      if(waiting)watching=1;
      if(c.next){
        watching=1-ease((t-8.28)/.94);
        if(!seller)watching+=ease((3.31-o.remain)/.74);
      }
      face(o,seller?o.customer:sell,a,watching);
    }
    a.side=seller?-1:1;
    if(waiting){
      a.pitch+=.37*beat(t,1.04,1.7,2.3,1.1);
      say(a,t-10.13,1.73,.54);
      return;
    }
    if(seller){
      say(a,t-.02,1.38);
      nod(a,t-2.17,.68);
      say(a,t-5.1,1.17,.36);
      nod(a,t-8.17);
      if(shop&&t>9.53)face(o,shop,a,beat(t,9.53,.69,2.33,.76));
      if(c.next)say(a,t-10.01,1.46,.8);
      else if(!c.small)say(a,t-11.94,1.64,.78);
    }else{
      nod(a,t-.82);
      say(a,t-1.24,1.25,.87);
      nod(a,t-7.77);
      if(!c.small&&!o.bargain)a.pitch+=.397*beat(t,10.42,.77,1.09,.68);
      if(c.next&&t>14){
        const examining=beat(o.remain,3.56,1.13,3.05,.98);
        a.pitch+=.372*examining;
        a.yaw-=.364*examining;
        nod(a,2.56-o.remain,.79);
        say(a,1.42-o.remain,.89,.36);
      }
    }
    a.pitch+=.3*beat(t,.048,.521,.349,.61);
    a.lean+=.063*beat(t,7.72,.43,.07,.6);
    // Some customers compare prices and move on. The parcel stays on
    // display throughout that round, even if the player skips the reply.
    if(o.bargain||c.small){
      if(seller){
        if(!c.small)item(o,a,'goods',-.111/o.who.width,1.049/o.who.height,.475/o.who.height);
        say(a,t-2.74,1.628);
      }else{
        a.pitch+=.41*beat(t,2.32,.57,1.09,.622);
        a.yaw+=.207*sin((t-4.36)*10)*beat(t,4.36,.28,.536,.43);
        say(a,t-6.27,1.39,.73);
      }
    }else{
      a.tradeTime=t;
      a.pitch+=.351*beat(t,2.43,.699,4.18,.537);
      payment(o,a,t,seller);parcel(o,a,t,seller);
    }
    if(!c.small){
      counterPose(o,a,t,seller);
    }
  }
  const api={corner,counterTop,counterView,handover,rows,hasCorner,open,browse,trade};
  if(typeof module!=='undefined')module.exports=api;
  else root.HanMarket=api;
})(globalThis);
