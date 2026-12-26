// SPDX-License-Identifier: MPL-2.0
/* Site-specific architecture, in the local coordinate system of a town.
 * Individual storeys, stairs and ornaments are interpretive. */
(function(root){
  'use strict';
  const {tone}=HanArt;
  const {mix}=HanWorld;
  const clay=0xa7916d,stone=0x998c79,limestone=0xb9a991,cedar=0x773c25,red=0x813022,dark=0x41291b;
  const pi=Math.PI;

  function gallery(b,x,y,z,width,length,style,art,cap=true){
    const n=Math.max(1,Math.ceil(length/7.42)),gap=length/n;
    b.box(x,y,z,width,.47,length,dark,3);
    for(const k of [-1,1]){
      const u=x+k*(width*.5-.356);
      for(let i=0;i<=n;i++){
        const v=z+(i-n*.5)*gap;
        b.box(u,y+.4,v,.26,4.42,.27,red,3);
        b.box(u,y+.46,v,.43,.34,.441,stone,1);
        b.box(u,y+4.08,v,.59,.32,.57,cedar,3);
        b.box(u,y+4.39,v,.94,.271,.884,style.trim);
        if(i%3===1)art.lantern(b,u+k*.299,y+3.34,v,.318);
      }
      for(const step of [.84,1.52,4.63])b.box(u,y+step,z,.235,.19,length,cedar,3);
      for(let i=0;i<n*4;i++)b.box(u,y+.4,z+(i-n*2)*gap*.25,.119,1.19,.119,cedar,3);
      if(cap)b.quad([x,y+6.98,z-length*.5],[x,y+6.98,z+length*.5],[u+1.46*k,y+4.77,z+length*.5],[u+1.46*k,y+4.77,z-length*.5],style.tile,2);
    }
    if(cap)b.box(x,y+6.91,z,.41,.33,length+.22,style.trim);
  }
  function edging(b,x,y,z,w,d,open,stonework=false){
    const col=stonework?limestone:cedar;
    for(const side of [-1,1])for(const axis of [0,1]){
      const half=(axis?d:w)*.5,end=side*(axis?w:d)*.5;
      const gap=axis&&side===1?open:axis?0:open*.37;
      const n=Math.max(1,Math.floor((half-gap)/3.36));
      for(const sign of [-1,1]){
        const xx=sign*(half+gap)*.5;
        for(const level of [.543,1.41]){
          b.box(x+(axis?end:xx),y+level,z+(axis?xx:end),axis?.178:half-gap,.165,axis?half-gap:.184,col,stonework?1:3);
        }
        for(let i=0;i<=n;i++){
          const pos=sign*mix(gap,half,i/n);
          b.box(x+(axis?end:pos),y,z+(axis?pos:end),.263,1.76,.263,col,stonework?1:3);
          if(i%3===0)b.post(x+(axis?end:pos),y+1.73,z+(axis?pos:end),.237,.26,styleGold,5,.106);
        }
      }
    }
  }
  const styleGold=0xaa8953;
  function bird(b,y){
    const col=0x827048;
    b.post(0,y,0,.51,1.18,cedar,8,.359);
    b.post(0,y+1.17,0,.6,.45,col,8,.44);
    b.post(0,y+1.5,.43,.28,.73,0x80794f,7,.179);
    b.post(0,y+2.1,.46,.303,.44,0xb09552,7,.183);
    b.beam([0,y+2.31,.44],[0,y+2.33,1.29],.163,col,0,.021);
    for(const sign of [-1,1]){
      for(let i=0;i<6;i++){
        const z=.089-i*.153;
        b.beam([0,y+1.43,z],[sign*(2.46-i*.119),y+2.96-i*.17,z-i*.118],.114,i%2?0x9b8855:0xb2a274,0,.061);
      }
      b.beam([0,y+1.36,0],[sign*.42,y+2.13,-2.11],.168,col,0,.101);
    }
  }
  // The three terraces back onto the western wall. They have different
  // dimensions, stepped rammed-earth foundations and flank stairs to the east.
  function terraces(b,a,style,rand,plant,art,flags){
    const {x,z,d}=a,{surface,staircase,lantern,hall,pavilion,roof}=art;
    const platforms=[
      {h:14.31,w:78.52,l:99.6,roof:30.4},
      {h:21.66,w:96.15,l:115.6,roof:43.37},
      {h:13.83,w:71,l:120,roof:33.22}
    ];
    const centre=x-15.2,step=d*.302;
    for(let j=0;j<3;j++){
      const {h,w,l,roof:span}=platforms[j],v=z+(j-1)*step;
      b.place(centre,0,v);
      const tiers=j===1?4:3;
      const levels=[.0,.32,.65,.86,1],top=h+.87;
      const tw=w*.774,td=l*.798;
      b.box(0,-.21,0,w+2,.87,l+1.84,stone,1);
      for(let k=0;k<tiers;k++){
        const rise=k===tiers-1?h:h*levels[k+1],at=h*levels[k];
        const sx=mix(w,tw,k/tiers),sz=mix(l,td,k/tiers);
        b.box(0,at+.32,0,sx,rise-at+.19,sz,tone(clay,.853+rand()*.099),9,.962);
        b.box(0,rise+.21,0,sx*.972,.56,sz*.97,stone,1);
        if(k===0)edging(b,0,rise+.691,0,sx*.948,sz*.947,9.54,true);
      }
      b.box(0,h+.52,0,tw+1.17,.361,td+1.17,limestone,6);
      edging(b,0,top,0,tw-.68,td-.68,7.87);
      const H=j===1?10.54:7.91,depth=j===1?21.39:17.18;
      b.box(0,top,0,span+9,1.75,depth+10,limestone,1);
      b.box(0,top+1.75,0,span+7,.48,depth+8,0xbfad91,1);
      hall(b,0,top+2.21,0,span,H,depth,style,2);
      for(const s of [-1,1]){
        for(let i=0;i<=8;i++){
          const u=(i/8-.5)*(span+4.77);
          b.post(u,top+2.17,(depth/2+2.3)*s,.307,H,red,7,.279,3);
          b.box(u,top+H+1.57,(depth/2+2.3)*s,1.3,.43,1.32,style.trim,3);
          if(i%2)lantern(b,u,top+H+.52,(depth/2+2.97)*s,.317);
        }
        b.box(0,top+H+1.72,(depth/2+2.3)*s,span+6.11,.48,.47,cedar,3);
        for(const sign of [-1,1]){
          const u=(tw/2-7.28)*s,c=sign*(td/2-9.142);
          b.box(u,top,c,9.7,1.11,8.96,stone,1);
          pavilion(b,u,top+1.1,c,8.95,7.21,4.93,style,1);
        }
        gallery(b,s*(tw*.5-5.73),top,td*.231,4.13,td*.26,style,art);
        gallery(b,s*(tw*.5-5.73),top,-td*.231,4.13,td*.26,style,art);
        const px=s*(tw*.5-2.12);
        b.post(px,top,td*.317,.097,10.52,dark,7,.078,3);
        flags(b,px,top+10.31,td*.317,3.64,2.8);
      }
      const base=top+H+2.21;
      roof(b,0,base,0,span+9.95,depth+9.91,7.21,style.tile,2,style.trim);
      const w2=.736*span;
      pavilion(b,0,base+3.87,0,w2,depth*.787,6.53,style,2,j===1);
      if(j===1)bird(b,base+3.87+6.53+6.53*.8+w2*.335);
      b.place(centre,0,v,pi*.5);
      staircase(b,0,top,span*.5+8.477,9.22,2.25,4.477,11);
      const run=h*1.56;
      staircase(b,0,.204,tw*.5+run,12.51,top-.204,run,Math.ceil(h*3.6));
      surface(b,0,tw*.5+run+5.9,16,15,.283,0x8d795c,6);
      b.place(centre,0,v);
      for(const s of [-1,1])for(let k=0;k<15;k++){
        const cx=centre+w*.5+3.54+rand()*18,cz=v+s*(12.3+rand()*(l*.46-11));
        plant(cx,cz,2.52+rand()*11.91);
      }
    }
    for(let j=0;j<2;j++){
      const front=platforms[j],back=platforms[j+1];
      const distance=step-(front.l+back.l)*.383;
      const u=z+(j-1)*step+front.l*.383+distance/2;
      b.place(centre,0,u);
      gallery(b,0,15.87,0,6.23,distance+1.8,style,art);
      for(let i=1;i<distance/9.2;i++){
        const dz=-distance*.5+i*9.2;
        for(const s of [-1,1]){
          b.box(s*2.37,-.091,dz,1.47,2.13,1.47,stone,1,.82);
          b.post(s*2.37,1.83,dz,.439,14.13,red,8,.381,3);
        }
        b.box(0,14.91,dz,6.573,.91,.83,cedar,3);
      }
      for(let i=0;i<24;i++)plant(centre+(rand()-.5)*55,u+(rand()-.5)*distance*.715,3.92+rand()*11.5);
    }
  }


  function corridor(b,t,p,style,rand,plant,art){
    for(const {x,z,d,w} of p.links||[]){
      b.place(x,0,z);
      gallery(b,0,8.3,0,w,d,style,art);
      const n=Math.ceil(d/8.3);
      for(let i=0;i<=n;i++){
        const v=d*(i/n-.5);
        for(const s of [-1,1]){
          for(const q of [.164,.446]){
            const u=q*s*w;
            b.box(u,-.4,v,1.31,1.66,1.36,stone,1,.84);
            b.post(u,1.26,v,.434,6.9,cedar,8,.381,3);
            b.box(u,7.37,v,1.254,.45,1.23,style.trim);
            b.box(u,7.74,v,1.87,.62,1.77,dark,3);
          }
          b.box(s*w*.172,8.67,v,.17,1.18,.172,red,3);
          if(i%2===1)plant(x+s*(w*.5+6.12+rand()*3.3),z+v,5.36+rand()*8.4);
        }
        b.box(0,7.93,v,w+.363,.397,1.06,cedar,3);
        if(!i||i===n||i===Math.floor(n*.5)){
          b.box(0,8.04,v,w+4.22,.786,16.77,stone,1);
          art.pavilion(b,0,8.826,v,w+2.69,11.91,6.82,style,1,true);
        }
      }
      for(const s of [-1,1]){
        b.box(s*w*.172,9.52,0,.22,.191,d,cedar,3);
        b.box(s*w*.172,12.37,0,.28,.42,d,cedar,3);
      }
    }
  }
  // The reservoir is stepped at its northwest corner. Its long, straight
  // embankments, rather than the position of the island hall, are based on
  // the recorded lengths. Buildings use the same local units as the walls.
  function cangchi(b,o,style,rand,plant,art){
    const {x,z,rim}=o,{pavilion,staircase,lantern}=art;
    const water=0x4c7573;
    b.place(x,0,z);
    b.box(0,.283,43.5,1060,.113,373,water,11);
    b.box(-467,.282,-186.5,126,.114,87,water,11);
    for(let j=0;j<rim.length;j++){
      const [x0,z0]=rim[j],[x1,z1]=rim[(j+1)%rim.length];
      const span=Math.hypot(x1-x0,z1-z0);
      const heading=-Math.atan2(z1-z0,x1-x0);
      b.place(x+.5*(x0+x1),0,z+.5*(z0+z1),heading);
      b.box(0,.24,-1.31,span+1.09,.974,2.94,stone,1);
      b.box(0,1.214,-1.31,span+1.19,.127,3.39,limestone,1);
      b.box(0,.241,-6.4,span,1.06,7.12,0xab987b,6);
      b.box(0,.25,-10.6,span,.56,1.47,0x878359,9);
      for(let n=11;n<span-6;n+=8.3+rand()*6.3){
        if(Math.abs(n-span/2)<11)continue;
        const [px,,pz]=b.transform(n-span/2,0,-14-rand()*6);
        plant(px,pz,7+rand()*12);
        if(rand()<.56)plant(px+2,pz+1,2.2+rand()*3);
      }
      for(let u=-span/2+6;u<span/2-6;u+=29){
        b.box(u,1.312,-1.86,.206,3.37,.221,cedar,3);
        b.box(u,4.62,-1.86,.19,.203,1.28,dark,3);
        lantern(b,u,4.07,-1.32,.381);
      }
      if(span<201)continue;
      for(const k of span>500?[-.31,.29]:[0]){
        b.box(k*span,.39,10.02,7.07,.82,20.45,cedar,3);
        for(let i=0;i<5;i++)for(const s of [-1,1])
          b.post(k*span+s*3.53,.326,i*4.87,.219,1.48,dark,7,.195,3);
        pavilion(b,k*span,1.208,15.9,7.11,5.97,4.1,style,1);
      }
    }
    // A terraced island, with an open covered walkway leading to the hall.
    b.place(x,0,z);
    for(let i=0;i<4;i++){
      const w=141-i*11,d=106-i*9;
      b.box(0,.307+i*1.31,0,w,1.31,d,tone(clay,1-.04*i),9,.969);
      b.box(0,1.48+i*1.31,0,w*.98,.29,d*.98,limestone,1);
    }
    b.box(0,5.7,0,97,.136,70,limestone,6);
    edging(b,0,5.819,0,102,74,6.1,true);
    for(const sign of [-1,1]){
      gallery(b,sign*42,5.813,0,5.2,51.3,style,art);
      for(const dir of [-1,1]){
        pavilion(b,sign*42,5.79,dir*27.6,12.4,10.3,6.12,style,1);
        b.box(sign*30.5,5.74,dir*27,10,.54,13,0x788355,10);
        for(let i=0;i<6;i++)plant(x+sign*(26.4+rand()*8),z+dir*(22.8+rand()*9),13+rand()*9);
      }
    }
    b.box(0,5.81,-4,59,4.7,34,clay,9,.956);
    b.box(0,10.49,-4,58,.58,33,limestone,1);
    staircase(b,0,5.817,23.74,11.3,5.25,11.5,19);
    pavilion(b,0,11.07,-4,46,23,10.21,style,2,true);
    b.box(0,1.04,66.4,14,.66,31.5,cedar,3);
    staircase(b,0,1.69,56.4,10.49,4.131,18.8,19);
    for(const s of [-1,1]){
      for(let i=0;i<=10;i++)b.post(6.9*s,.26,51+3.03*i,.216,2.34,cedar,7,.203,3);
      b.box(6.9*s,2.34,66.21,.181,.176,30.7,dark,3);
    }
  }
  function pools(b,p,style,rand,plant,art){
    for(const o of p.ponds){
      if(o.built){cangchi(b,o,style,rand,plant,art);continue}
      const {x,z,rx,rz,rim}=o,n=rim.length;
      b.place(x,0,z);
      const bank=rim.map(([u,v])=>{
        const k=1/Math.hypot(u,v),a=u*k,c=v*k;
        if(Math.abs(a)>.17||c<0){
          for(let i=0;i<2;i++){
            const offset=3+rand()*10;
            plant(x+u+a*offset,z+v+c*offset,4+rand()*12);
          }
          if(rand()<.7)b.box(u,.33,v,1.18+rand()*3.36,.54+rand()*.92,1.46+rand()*2,0x776e59,1,.66);
        }
        return {pt:[u,.39,v],beach:[u+a*2.6,.63,v+c*2.6]};
      });
      for(let j=0;j<n;j++){
        const q=bank[j],r=bank[(j+1)%n];
        b.triWater([0,.39,0],r.pt,q.pt,0x526f62,rx,rz);
        b.quad(r.pt,r.beach,q.beach,q.pt,0x89805a,10);
      }
      // A short covered landing, a garden pavilion, or an orchard islet.
      if(o.id===1||rx>152&&rz>134){
        b.post(0,.36,0,Math.min(rx,rz)*.22,1.61,0x96846c,11,Math.min(rx,rz)*.19,9);
        b.post(0,1.94,0,Math.min(rx,rz)*.19,.21,0x737c45,11,Math.min(rx,rz)*.18,10);
        for(let j=0;j<52;j++){
          const theta=rand()*pi*2,r=Math.min(rx,rz)*.17*Math.sqrt(rand());
          plant(x+r*Math.cos(theta),z+r*Math.sin(theta),6+rand()*12);
        }
        b.box(0,.36,rz*.852,5.13,.97,rz*.535,cedar,3);
        art.pavilion(b,0,1.32,rz*.601,10.4,7.42,5.11,style,1);
      }else{
        b.box(0,.37,0,16.32,1.33,15.8,0x8c7e61,9);
        art.pavilion(b,0,1.7,0,12.47,10.2,5.7,style,1);
        const span=rz*1.065-6;
        b.box(0,1.44,6+span*.5,3.17,.24,span,cedar,3);
        for(let k=8;k<rz*1.065;k+=3.28)for(const dir of [-1,1]){
          b.box(dir*1.41,.36,k,.24,2.29,.24,cedar,3);
          b.box(dir*1.41,2.5,k,.19,.165,3.34,cedar,3);
        }
      }
    }
  }
  root.HanHeritage={terraces,corridor,pools};

})(window,THREE);
