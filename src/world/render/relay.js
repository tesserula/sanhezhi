// SPDX-License-Identifier: MPL-2.0
/* Han Xuanquan posthouse. Metres relative to the centre of the enclosure,
 * east +X, south +Z. The footprint combines Han occupation layers. Roofs,
 * heights, fittings, tethers and the turn off the post road are conjectural.
 * The beacon overlying the Han remains belongs to a later period. */
(function(root){
  'use strict';
  const {Batch,tone}=HanArt;
  const east=Math.PI/2,clay=0xc49967,mud=0xa48054,stone=0x93806a,
    plaster=0xdcb787,wood=0x774528,dark=0x4c3021,reed=0xb5874f;
  const sides=[-1,1];

  // Stone footings, mud brick and an irregular weathered crown. Paired
  // corners project beyond the wall only at the NE and SW ends.
  function enclosure(b,detail){
    const rand=HanWorld.random(2119);
    function wall(x,z,yaw,len){
      b.place(x,0,z,yaw);
      b.box(0,-.35,0,len,.81,1.52,stone,1);
      const n=detail?Math.ceil(len/1.14):1;
      let prior;
      for(let i=0;i<=n;i++){
        const u=len*(i/n-.5),h=4.62+.12*Math.sin(u*.88)+rand()*.11;
        const a=.53+rand()*.071;
        const row=[[u,.41,.748],[u,h-.12,a],[u,h,a-.11],[u,h+.02,-a+.11],[u,h-.11,-a],[u,.41,-.748]];
        if(prior){
          const color=tone(clay,.906+.115*rand());
          for(let j=0;j<5;j++)b.quad(prior[j],row[j],row[j+1],prior[j+1],color,9);
        }
        if(i===0||i===n)b.quad(row[0],row[1],row[4],row[5],clay,9);
        prior=row;
      }
    }
    wall(-24.25,0,-east,47);
    for(const s of sides){
      wall(0,s*24.25,0,50);
      wall(24.25,s*12.5,east,22);
      b.place(s*24.94,0,-s*24.94,s>0?0:Math.PI);
      b.box(0,-.4,0,6.19,1.01,6.19,stone,1,.964);
      b.box(0,.59,0,5.96,5.81,5.96,mud,9,.816);
      b.box(0,6.4,0,4.87,.17,4.87,clay,9);
      for(const side of sides){
        b.box(side*2.22,6.56,0,.433,.93,4.87,clay,9);
        b.box(side>0?0:.65,6.56,-side*2.22,side>0?4:2.7,.89,.43,clay,9);
        if(detail){
          const foot=-1.71+.217*side;
          b.beam([foot,0,4.74],[foot,7.31,1.92],.053,wood,3);
          for(let i=-2;i<=2;i++)b.box(i*.89,6.14,side*2.44,.145,.14,.463,dark,3);
        }
      }
      if(detail)for(let k=1;k<21;k++)b.box(-1.71,k*.337,4.74-k*.13,.532,.05,.093,wood,3);
    }
    // A single 3 m entry. The open leaves fold back into the court.
    b.place(24.25,0,0,east);
    b.box(0,3.48,0,3.41,1.18,1.23,clay,9);
    b.box(0,3.19,0,4.48,.31,1.76,dark,3);
    b.box(0,4.54,0,4.67,.22,2.27,mud,9);
    for(const s of sides){
      b.box(1.52*s,-.2,0,.28,3.51,1.98,wood,3);
      b.box(1.33*s,.14,-1.43,.14,2.99,1.39,wood,3);
      if(detail){
        b.box(s*1.94,-.19,1.21,.34,3.33,.34,dark,3);
        b.beam([s*1.94,2.46,1.19],[s*1.94,3.3,1.82],.086,dark,3);
        for(let i=0;i<3;i++)b.box(1.31*s,.46+i*1.14,-1.43,.21,.123,1.41,dark,3);
      }
    }
    if(detail)b.box(0,3.14,1.28,4.65,.21,1.22,wood,3);
  }

  // The west wing contains ten smaller lodgings. Wider bays face the
  // centre from the north and east. Flat mud roofs rest on exposed poles.
  function rooms(b,detail){
    const rand=HanWorld.random(18103);
    function wing(x,z,angle,n,bay,d,h){
      b.place(x,0,z,angle);
      const w=n*bay;
      b.box(0,-.21,0,w+.24,.46,d+.93,stone,1);
      b.box(0,.24,0,w,h-.24,d,plaster,4);
      b.box(0,h,0,w+.32,.24,d+.62,mud,9);
      const face=d/2;
      b.box(0,h-.16,face+.18,w+.28,.17,.22,dark,3);
      for(let i=0;i<n;i++){
        const u=bay*(i+.5-n/2),dx=u-bay*.18;
        b.box(dx,.23,face,1.22,2.17,.18,dark,3);
        if(!detail)continue;
        b.box(dx,.24,face+.09,1.05,2.02,.057,rand()<.35?0x271d16:wood,3);
        b.box(dx,2.29,face+.14,1.55,.15,.18,wood,3);
        b.box(dx,.031,face+.63,1.68,.121,.58,stone,1);
        b.box(u+bay*.19,1.41,face,.827,.65,.15,0x5a3e26,5);
        b.box(u+bay*.19,1.32,face+.05,1.04,.103,.23,wood,3);
        b.box(u-bay*.5,h+.24,0,.138,.12,d+.57,clay,9);
        for(let j=0;j<6;j++){
          b.box(u+bay*((j+.5)/6-.5),h-.15,face+.33,.105,.135,.33+rand()*.18,wood,3);
        }
      }
    }
    wing(-20.59,-1,east,10,3.56,5.79,3.12);
    wing(-.9,-20.38,0,7,4.56,6.11,3.49);
    wing(20.59,-10.73,-east,3,4.77,5.74,3.28);
    wing(20.83,9.22,-east,2,5.51,5.29,3.14);
    wing(1.31,20.92,Math.PI,5,4.7,5.03,2.95);
    wing(27.38,13.82,east,5,3.85,4.58,2.73);
    // Reed sunshades over the working part of the yard. Leave open
    // stretches between them for the carts and the foot passage.
    function shade(x,z,angle,width,h,color){
      b.place(x,0,z,angle);
      const u=width*.5;
      for(const s of sides){
        b.box(s*(u-.16),0,2.59,.135,2.33,.135,wood,3);
        b.beam([s*(u-.16),2.3,2.82],[s*(u-.16),h,-.13],.075,wood,3);
      }
      b.box(0,2.18,2.59,width,.124,.129,dark,3);
      for(let i=0;i<3;i++){
        const a=width*i/3-u,c=a+width/3;
        b.quad([a,2.36,2.82],[c,2.36,2.82],[c,h+.06,0],[a,h+.06,0],tone(color,1-i*.043),13);
        b.quad([a,2.28,2.82],[a,h,0],[c,h,0],[c,2.28,2.82],mud,13);
      }
    }
    shade(-3.41,-17.33,0,10.8,3.33,0x996b42);
    shade(-17.69,9.94,east,8.32,2.95,0xb69155);
    shade(29.65,13.73,east,7.97,2.62,0x95714b);
  }

  // Patchy trodden ground in the corrals and the ash deposits west of
  // the compound. Sink their irregular edges below the terrain.
  function yards(b){
    const rand=HanWorld.random(10073);
    function scuff(x,z,w,d,height,color){
      const ring=[],inner=[];
      for(let i=0;i<23;i++){
        const a=i*Math.PI*2/23,r=.8+.24*rand();
        const u=Math.sin(a)*w*r,v=Math.cos(a)*d*r;
        ring.push([u,-.009,v]);
        inner.push([u*.44,height*.68,v*.44]);
      }
      b.place(x,0,z);
      for(let i=0;i<ring.length;i++){
        const j=(i+1)%ring.length,tint=tone(color,.95+rand()*.09);
        b.quad(ring[i],ring[j],inner[j],inner[i],0xe3c7a0,10,0,0,0,tint);
        b.tri(inner[i],inner[j],[0,height,0],tint,10);
      }
    }
    scuff(-8,33.87,15,6.67,.05,0xae895f);
    scuff(12.3,34.88,6.28,7.85,.051,0xb3916d);
    scuff(-30.44,8.66,4.37,3.74,.68,0x8d755c);
    scuff(-32.41,-6.14,3.71,4.74,.44,0x988570);
    for(let i=0;i<65;i++){
      const r=.066+rand()**2*.231;
      b.place(-26-rand()*8.82,-.049,-13+rand()*27,rand()*3.14);
      b.box(0,0,0,r*1.5,r,r*1.21,tone(stone,.67+.58*rand()),1,.61);
    }
  }

  function supplies(b){
    const rand=HanWorld.random(7033);
    HanQuarter.cart(b,8.1,-7.7,1.27,rand,.047);
    HanQuarter.cart(b,7.1,-10.51,1.44,rand,.047);
    HanQuarter.cart(b,31.81,5.71,-2.84,rand,0);
    for(const [x,z,n,yaw] of [[-14.31,9.74,3,-.62],[-15.04,-5.51,7,.17],
      [11.29,-13.78,4,.3],[-16.21,30.82,6,-.17]]){
      b.place(x,z>24?0:.047,z,yaw);
      for(let i=0;i<n;i++){
        const u=(i%3)*.91+.07*rand(),v=Math.floor(i/3)*.91+.08*rand(),h=.41+rand()*.22;
        const tint=tone(0x965837,.69+rand()*.57);
        b.post(u,0,v,.196,h,tint,8,.391,4);
        b.post(u,h,v,.391,.179,tint,8,.183,4);
        b.post(u,h+.179,v,.201,.078,wood,8);
      }
    }
    // Sealed dispatches and a writing table in front of the offices.
    b.place(-3.55,.047,-14.8);
    for(const s of sides)b.box(1.51*s,0,0,.18,.79,1.13,dark,3);
    b.box(0,.76,0,3.85,.12,1.2,wood,3);
    for(let i=0;i<5;i++){
      const x=.715*i-1.44,z=.35*rand()-.171;
      b.box(x,.88,z,.384,.11,.55,0xd0aa73,3);
      b.box(x,.991,z,.046,.015,.552,0x7e3522);
    }
    // Tied fodder bundles under the eaves.
    for(const [x,z,n] of [[-19.87,31.36,6],[-14.62,15.09,4],[15.09,29.44,3]]){
      for(let i=0;i<n;i++){
        b.place(x+(i%3)*1.07,.04,z+Math.floor(i/3)*1.11,.17*rand());
        const h=1.25+rand()*.43;
        b.post(0,0,0,.49,h,reed,8,.417,13);
        b.post(0,h,0,.422,.282,0xcba65f,8,0,13);
        for(const j of [.24,.79])b.post(0,j*h,0,.504-j*.074,.05,wood,8);
      }
    }
    // A tying rail stands clear of the approach road beside the east wall.
    b.place(29.1,0,-11.32,east);
    for(const u of [-5,0,5])b.post(u,-.12,0,.135,1.48,dark,6,.104,3);
    b.box(0,1.21,0,10.55,.154,.183,wood,3);
    for(const u of [-4.3,1.3,1.7]){
      b.beam([u,1.38,0],[u-.24,.53,.14],.027,reed);
      b.beam([u-.24,.53,.14],[u+.26,.48,.14],.027,reed);
      b.beam([u+.26,.48,.14],[u+.13,1.38,0],.027,reed);
    }
  }

  // Cross sections follow the croup, barrel and withers. The legs taper
  // at knee and hock, with one hoof set back and the other bearing weight.
  function mount(b,x,z,yaw,coat,scale){
    b.place(x,0,z,yaw,scale);
    const mane=0x33251f;
    let last;
    for(const [v,y,w,h] of [[-.92,1.21,.01,.01],[-.76,1.19,.27,.29],[-.46,1.16,.32,.35],
      [.02,1.12,.34,.34],[.39,1.18,.3,.36],[.63,1.19,.24,.29],[.79,1.28,.01,.01]]){
      const ring=[];
      for(let i=0;i<9;i++){
        const a=i*Math.PI/4,p=[Math.sin(a)*w,y+Math.cos(a)*h,v];
        if(last&&i)b.quad(last[i-1],ring[i-1],p,last[i],coat);
        ring.push(p);
      }
      last=ring;
    }
    b.beam([.01,1.23,.51],[0,1.69,.92],.21,coat,0,.128);
    b.beam([0,1.5,.351],[0,1.81,.858],.059,mane,0,.044);
    b.beam([0,1.67,.93],[0,1.36,1.32],.135,coat,0,.085);
    b.beam([0,1.385,1.29],[0,1.317,1.38],.096,mane);
    b.beam([0,1.38,-.796],[.064,.32,-1.065],.067,mane,0,.115);
    for(const s of sides){
      b.post(s*.082,1.768,.889,.045,.145,coat,5,0);
      b.post(s*.121,1.632,1.037,.023,.038,mane,5);
      for(const front of sides){
        const knee=front>0?.59:-.704;
        const hoof=knee+.08*front*s;
        const dx=s*.173;
        b.beam([dx,1.188,front*.542],[dx,.571,knee],.135,coat,0,.059);
        b.beam([dx,.58,knee],[dx,.128,hoof],.055,coat,0,.039);
        b.post(dx,0,hoof+.03,.091,.155,mane,6,.06);
      }
    }
  }

  // South of the enclosure, the western stable occupies 28 x 14.5 m.
  // The adjoining eastern yard has a 6 m deep room and an open 11 m bay.
  function stables(b,detail){
    function rail(x,z,len,angle,n){
      b.place(x,0,z,angle);
      for(let i=0;i<=n;i++)b.box(len*(i/n-.5),-.1,0,.16,1.52,.16,wood,3);
      for(const h of [.55,1.08])b.box(0,h,0,len+.24,.13,.132,dark,3);
    }
    for(const [x,w] of [[-7.8,28],[12.39,11]]){
      b.place(x,0,25);
      const n=w===28?8:3;
      b.box(0,-.21,0,w,.268,6.42,0xaf8757,10);
      b.box(0,2.79,5.25,w+.09,.214,.236,dark,3);
      for(let i=0;i<=n;i++){
        const u=w*(i/n-.5);
        b.box(u,-.11,5.25,.19,2.97,.19,wood,3);
        if(detail){
          b.beam([u,3.81,0],[u,2.94,6.16],.098,wood,3);
          for(const s of sides)if(i+s>=0&&i+s<=n)
            b.beam([u,2.17,5.25],[u+.83*s,2.84,5.25],.06,wood,3);
        }
      }
      for(const s of sides)b.box(s*(w*.5-.146),-.23,2.69,.352,3.16,5.38,mud,9);
      const u=w*.5+.26;
      b.quad([-u,3.02,6.19],[u,3.02,6.19],[u,3.91,0],[-u,3.91,0],reed,13);
      if(detail)b.quad([-u,2.89,6.19],[-u,3.78,0],[u,3.78,0],[u,2.89,6.19],mud,13);
      b.box(0,2.87,6.11,w+.48,.165,.18,reed,13);
      const depth=w===28?14.5:17;
      rail(x-w*.5,25+depth/2,depth,east,5);
      rail(x-1.47,25+depth,w-2.94,0,n);
    }
    rail(17.89,33.5,17,east,6);
    if(!detail)return;
    for(const [x,z] of [[-8,34.64],[12.38,35.78]]){
      b.place(x,0,z);
      b.box(0,.22,0,6.81,.44,.72,wood,3,1.06);
      b.box(0,.664,0,6.66,.035,.54,0x817642,13);
      for(const u of [-2.84,0,2.84])b.box(u,0,0,.33,.31,.45,dark,3);
    }
    mount(b,-10.18,33.07,.13,0x955632,1);
    mount(b,-6.71,33.13,-.17,0x503225,.964);
    mount(b,-3.91,35.39,-1.94,0xb99576,.925);
    mount(b,11.13,34.25,.08,0x603524,1.037);
    mount(b,14.3,34.14,-.289,0xcbbea0,.96);
  }

  function approach(b){
    b.place(0,0,0);
    // Leave the main track 20 m north of the wall. Narrow through the
    // eastern jambs and let both ends of the wheel marks sink into dust.
    const path=[[-10,-3,.7],[-5,-.74,2.3],[4,0,2.8],[17,0,2.42],[23,0,1.41],[25,0,1.41],
      [29,0,2.17],[32,-.48,2.4],[34.4,-1.78,2.58],[36.26,-4.08,2.72],
      [37.08,-7.17,2.84],[37.25,-17,2.92],[36.63,-29,3],[36.14,-40,3.34],[36,-45,5]];
    let prior;
    for(let i=0;i<path.length;i++){
      const [x,z,r]=path[i],a=path[Math.max(i-1,0)],c=path[Math.min(i+1,path.length-1)];
      const theta=Math.atan2(c[1]-a[1],c[0]-a[0]),h=i===0||i===path.length-1?-.012:.092;
      const row=sides.map(s=>[x-s*r*Math.sin(theta),h,z+s*r*Math.cos(theta)]);
      if(prior)b.quad(prior[0],prior[1],row[1],row[0],i<6?0xaa855b:0xb19067,14,1,1);
      prior=row;
    }
  }

  function build(ctx,group,detail){
    const b=new Batch();
    enclosure(b,detail);
    rooms(b,detail);
    stables(b,detail);
    b.place(0,0,0);
    b.quad([-24,.047,24],[24,.047,24],[24,.047,-24],[-24,.047,-24],0xb6926b,10);
    approach(b);
    if(detail){yards(b);supplies(b)}
    // Front faces of the flat roofs and cart track would self-shadow
    // under a low sun. Limit this change to the posthouse's shadow pass.
    const material=detail?Object.assign(ctx.mat.clone(),{
      shadowSide:THREE.BackSide,onBeforeCompile:ctx.mat.onBeforeCompile
    }):ctx.mat;
    const mesh=b.mesh(group,material,detail);
    mesh.name='悬泉置 · 坞院与传厩';
    mesh.userData.privateMaterial=detail;
    if(!detail)return;
    const walk=HanTraffic.crowd(ctx,{id:107},{gates:[],streets:[],districts:[],stalls:[]},group,[
      {x:13,z:.24,angle:east,length:31,floor:.094},
      {x:-11.1,z:-1,angle:0,length:25,floor:.05},
      {x:1.12,z:32.84,angle:0,length:8.43,floor:.01}
    ]);
    return t=>walk(t,0,0,.11);
  }
  root.HanRelay={build};
})(window);
