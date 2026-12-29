// SPDX-License-Identifier: MPL-2.0
// Shared encounters on the street. Evaluate both sides at the same world
// time, including after a camera cut, a pause or a return to another town.
(function(root){
  'use strict';
  const paths=typeof module==='undefined'?root.HanFootpaths:require('./paths.js');
  const {sin,cos,PI,min,max,floor,abs}=Math;
  function ease(t){t=min(1,max(0,t));return t*t*(3-2*t)}
  function beat(t,start,rise,hold,fall){
    const u=t-start;
    return ease(u/rise)*(1-ease((u-rise-hold)/fall));
  }
  // Only live encounters need extra pose channels. A single scratch record
  // per participant can be shared by all the clips and all frames.
  function action(o){
    const a=o.action??={left:{},right:{}};
    a.left.weight=a.right.weight=a.left.curl=a.right.curl=0;
    a.focus=a.yaw=a.pitch=a.lean=a.tilt=a.speak=a.gesture=a.greet=0;
    a.side=1;a.goods=a.cash=a.tradeTime=null;
    o.who.look.social=a;
    return a;
  }
  function face(o,p,a,weight){
    const x=p.px-o.px,z=p.pz-o.pz;
    const angle=Math.atan2(x*cos(o.yaw)-z*sin(o.yaw),x*sin(o.yaw)+z*cos(o.yaw));
    a.focus=weight;
    a.yaw=max(-1.03,min(1.03,angle))*weight;
    const height=(o.level??0)-(p.level??0)+(o.who.height-p.who.height)*1.57;
    a.pitch=max(-.23,min(.23,height/max(1,Math.hypot(x,z))))*weight;
  }
  // Let the listener move on the trailing syllable rather than mirroring
  // the speaker. Leave little gaps between phrases, even in a long reply.
  function say(a,t,duration,emphasis=1){
    const u=t/duration;
    const talking=beat(u,0,.13,.69,.18);
    a.speak+=talking*(.6+.4*sin(21*t+.8*sin(13*t)));
    a.gesture+=emphasis*(beat(u,-.044,.267,.08,.475)+.47*beat(u,.478,.164,.041,.33));
    a.pitch+=.051*talking*sin(t*7.7)-.054*beat(u,.1,.164,.162,.238);
    a.tilt+=.056*emphasis*beat(u,.024,.32,.29,.36);
  }
  function nod(a,t,weight=1){
    a.pitch+=weight*(.21*beat(t,0,.236,.038,.327)-.036*beat(t,.521,.19,.02,.23));
  }
  function greet(o,a,t,reply){
    const {look}=o.who;
    const bow=beat(t,-.053,.36,.061,.427),senior=look.elder;
    nod(a,t+.02,reply?.76:1);
    a.lean+=bow*(senior?.036:reply?.053:.092);
    // A hand holding a basket, pole, pack strap or umbrella stays put.
    if(look.porter||look.handle||look.bundle||o.cover&&look.market)return;
    a.side=o.cover||look.yoke?-1:1;
    a.greet=beat(t,-.21,.412,.155,.487)*(senior?.53:reply?.67:1);
  }
  // When stopping to greet an elder the joined hands rise clear of the
  // robe first, then come together in front of the chest for the bow.
  function salute(o,a,t){
    const k=beat(t,-.56,.51,.419,.55);
    if(!k)return;
    a.greet=0;
    a.lean+=.129*beat(t,-.074,.357,.048,.49);
    const x=.018+.297*(1-k),y=1.258+.038*sin(t*4);
    const z=.434+.102*sin(k*PI);
    const l=a.left,r=a.right;
    l.weight=r.weight=k;
    l.x=-x;l.y=y-.006;l.z=z-.03;
    r.x=x;r.y=y+.007;r.z=z+.029;
    l.curl=ease((k-.398)/.436);
  }

  // Stagger the encounters around a crossing. Adjust the time spent
  // talking to the walkers' natural pace, so even a pair of elders can
  // reach their meeting place without accelerating. The survey can pick
  // a spot before a city has streamed in, without retaining its crowd.
  function corners(area,town,row){
    if(min(area.w,area.d)<32)return [];
    const seed=town*13.71+area.id*.367;
    const period=23.86+.53*sin(seed);
    const start=1.97+1.36*cos(seed*2.31);
    const spots=[
      {x:5.82,z:5.69,angle:PI*.75,length:10.7,offset:start,period},
      {x:5.38,z:-4.64,angle:.768,length:10.2,reverse:true,
        offset:start-period*.25+.45*sin(seed*.81),period},
      {x:-6.31,z:-6.04,angle:PI*.75,length:10.56,reverse:true,
        offset:start+period*.5+.53*cos(seed*.514),period},
      {x:-5.91,z:12.64,angle:1.793,length:8.91,reverse:true,
        offset:start+period*.25+.43*sin(seed*1.82),period}
    ];
    if(row)for(const [i,p] of spots.entries()){
      // Keep the camera in a gap between awnings, the walkers outside
      // the stalls, and the opposite row open for the buyers' loops.
      p.x=(i<2?.5:1.5)*row.pitch;
      p.z=i%2?-3.22:3.22;
      p.reverse=p.z<0;
      p.angle=PI*.5;
      p.length=min(9.21,row.pitch-1.41);
    }
    return spots;
  }
  function view(area,town,time,row){
    let best,score=Infinity;
    for(const spot of corners(area,town,row)){
      const age=(time+spot.offset+spot.period+1.28)%spot.period-1.28;
      if(abs(age)<score){best=spot;score=abs(age)}
    }
    return best;
  }
  function pair(a,b,{offset,period}){
    const speed=min(a.speed,b.speed,1.26);
    const stop=(a.length*.5-.661)/speed+.36,delay=stop+offset;
    const duration=period-a.length/speed-.72;
    // Protect the middle of the conversation only while the friends
    // stand together. Let cross traffic pass through as they move away.
    a.space={px:a.x,pz:a.z,level:a.floor,vx:0,vz:0,radius:1.204,
      who:{id:-a.who.id-1},fixed:true};
    for(const o of [a,b]){
      o.peer=o===a?b:a;
      o.lead=o===a;
      o.delay=delay;o.duration=duration;o.pace=speed;o.stop=stop;o.period=period;
      o.reserved=true;
      o.group=a.space;
      o.trajectory=visit;
    }
  }
  function visit(o,time){
    const {pace,length,delay,duration,who,stop,period}=o;
    // Integrate the ease-in/out velocities so the step clock also stops.
    // The pause is inserted into each leg, just before its midpoint.
    const n=floor((time+delay)/period);
    const t=time+delay-n*period;
    const u=t-stop;
    let run=t,speed=1;
    if(u>-.72&&u<0){
      speed=ease(-u/.72);
      run=stop-.36+u*(-u/.72)**2*(1+u/1.44);
    }else if(u>=0&&u<duration){
      run=stop-.36;speed=0;
    }else if(u>=duration){
      const v=u-duration;
      run=v<.72?stop-.36+v*(v/.72)**2*(1-v/1.44):t-duration-.72;
      speed=ease(v/.72);
    }
    paths.patrol(o,n+run*pace/length,pace,length);
    const dx=cos(o.angle)*.444,dz=-sin(o.angle)*.444;
    o.px+=dx;o.pz+=dz;
    o.activity*=speed;
    o.vx=sin(o.yaw)*pace*o.activity;o.vz=cos(o.yaw)*pace*o.activity;
    o.cycle=(n*length+run*pace)/(who.height*who.stride)+o.phase*17;
    o.yaw-=(n&1?-1:1)*.39*beat(u,-.735,.83,duration-.218,.73);
    o.visitTime=u;
    o.first=o.lead!==!!(n&1);
    o.point=(n+floor(delay))%3===0;
    if(o.space)o.space.solid=beat(u,-1.91,1.426,duration+.89,1.453);
  }
  function talk(o){
    const t=o.visitTime,d=o.duration;
    if(t< -1.7||t>d+.48)return;
    const a=action(o),first=o.first;
    face(o,o.peer,a,beat(t,-1.66,.78,d+.8,.55));
    const look=o.who.look;
    if(!o.cover&&!look.market&&!look.elder&&(o.peer.who.look.elder||o.who.seed%3<1))
      salute(o,a,t+(first?.26:-.14));
    else greet(o,a,t+(first?1.04:.51),!first);
    const u=(t-.35)*7.25/(d-1.17),emphasis=o.emphasis??1;
    if(first){
      say(a,u,2.24,emphasis);
      nod(a,u-3.41,.77);
      say(a,u-5.31,1.56,.63*emphasis);
    }else{
      nod(a,u-1.52,.83);
      say(a,u-2.49,2.52,.92*emphasis);
      nod(a,u-6.02,.58);
    }
    // A passer asks the way. Follow the speaker's hand a little later,
    // looking to the same side of the street from opposite bearings.
    if(o.point){
      const guide=first?o.peer:o;
      if(!guide.cover){
        const look=beat(u,first?3.414:2.98,.573,.751,.603);
        a.yaw+=(first?-.917:.812)*look;
        a.pitch-=.062*look;
        if(!first&&look>0){
          const hand=a.right;
          hand.weight=look;hand.x=.682;hand.y=1.352;hand.z=.338;
        }
      }
    }
    nod(a,t-d+(first?.53:.93),.81);
    a.lean+=.068*beat(t,d-(first?.64:1),.32,.06,.417);
  }

  // Reserve a single exchange per walker for a short window.
  // Predict from the underlying paths, before avoidance bends either route.
  // A spatial hash keeps the search local even at a crowded city gate.
  function greetings(citizens){
    const walkers=citizens.filter(o=>!o.reserved&&o.stall==null&&o.length>8);
    const cells=new Map(),alongside=[];
    let last;
    return time=>{
      const slot=floor(time/3.8);
      if(slot===last)return;
      last=slot;cells.clear();alongside.length=0;
      const middle=slot*3.8+2.37;
      for(const o of walkers){
        o.neighbour=null;o.beside=0;
        if((o.who.id+slot)%3===0)continue;
        paths.stroll(o,middle,0);
        if(o.activity<.99||o.who.look.bend||o.turning||
            o.path&&min(abs(o.pz-o.path[0].z),abs(o.pz-o.path.at(-1).z))<3.7)continue;
        const key=floor(o.px/4)*65536+floor(o.pz/4);
        let best,at,cost=Infinity,companion,side;
        for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
          for(let p=cells.get(key+i*65536+j);p;p=p.near){
            if(p.neighbour||abs((o.level??0)-(p.level??0))>.39)continue;
            const x=o.px-p.px,z=o.pz-p.pz,vx=o.vx-p.vx,vz=o.vz-p.vz;
            const v2=vx*vx+vz*vz;
            if(o.vx*p.vx+o.vz*p.vz>-.15){
              // Walking abreast, with neither person about to overtake
              // the other. Do not confuse single file with companionship.
              if(v2>.067||o.who.kind===p.who.kind)continue;
              const across=z*sin(o.yaw)-x*cos(o.yaw);
              if(abs(across)<.89||abs(across)>1.53||abs(x*sin(o.yaw)+z*cos(o.yaw))>.47)continue;
              if(!companion||abs(across)<abs(side)){companion=p;side=across}
              continue;
            }
            const dt=-(x*vx+z*vz)/v2;
            if(abs(dt)>.824)continue;
            const d=(x+vx*dt)**2+(z+vz*dt)**2;
            if(d<.32||d>4.41||d>=cost)continue;
            cost=d;best=p;at=middle+dt;
          }
        }
        if(best){
          o.neighbour=best;best.neighbour=o;
          o.meet=best.meet=at;
          o.reply=o.who.look.elder===best.who.look.elder?
            o.who.seed<best.who.seed:!!o.who.look.elder;
          best.reply=!o.reply;
        }else{
          if(companion){o.company=companion;o.side=side;alongside.push(o)}
          o.near=cells.get(key);cells.set(key,o);
        }
      }
      // Give the brief opportunity to greet an oncoming passer priority.
      for(const o of alongside){
        const p=o.company;
        if(o.neighbour||p.neighbour)continue;
        o.neighbour=p;p.neighbour=o;
        o.beside=o.side>0?1:-1;p.beside=-o.beside;
        o.meet=p.meet=slot*3.8;
        o.reply=!!((slot+o.who.id)&1);p.reply=!o.reply;
      }
    };
  }
  function passing(o,time){
    const t=time-o.meet;
    if(o.beside){
      const p=o.neighbour,a=action(o);
      const near=ease((2.09-Math.hypot(o.px-p.px,o.pz-p.pz))/.53);
      const look=beat(t,o.reply?.39:.06,.447,o.reply?1.91:2.49,.654);
      // Brief, alternating glances while still watching the road. Keep
      // hold of the basket or umbrella and talk with the other hand.
      a.focus=near*look;
      a.yaw=o.beside*a.focus*(.69+.144*cos(3.1*t+(o.reply?1.48:0)));
      a.side=o.cover||o.who.look.yoke?-1:o.who.look.market?1:o.beside;
      say(a,t-(o.reply?1.66:.274),o.reply?1.26:1.184,.56);
      nod(a,t-(o.reply?1.04:2.491),.64);
      a.speak*=near;a.gesture*=near;
      return;
    }
    if(t< -1.52||t>.542)return;
    const a=action(o),p=o.neighbour;
    face(o,p,a,beat(t+(o.reply?-.183:0),-1.51,.511,.958,.397));
    greet(o,a,t+(o.reply?.543:1.074),o.reply);
  }
  const api={ease,beat,action,face,say,nod,corners,view,pair,visit,talk,greetings,passing};
  if(typeof module!=='undefined')module.exports=api;
  else root.HanStreet=api;
})(globalThis);
