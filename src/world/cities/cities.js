// SPDX-License-Identifier: MPL-2.0

/* Architecture dimensions are local to a building. Positive Z faces out
 * from a gate. Roof courses, eaves and ridges follow the same curved profile. */
(function(root,T){
  'use strict';
  const {Batch,tone,gradient}=HanArt;
  const {random,mix,clamp}=HanWorld;
  const pi=Math.PI, red=0x842f22, lacquer=0x72291a, dark=0x332219,
    pillar=0x873326,wood=0x714326,ivory=0xe7d2aa,ochre=0x946540,gold=0xbd9764,slate=0x485869;
  const styles=[
    {tile:0x394349,trim:0xa58658,wall:0xaf986f,plaster:0xead5ae},
    {tile:0x414c59,trim:0x8c7656,wall:0xb59872,plaster:0xdcb785},
    {tile:0x35494a,trim:0xa59270,wall:0xa99779,plaster:0xded6be},
    {tile:0x41505a,trim:0xad8653,wall:0x9b9685,plaster:0xd7c5ab}
  ];
  // Levels 0–2 range from a small tiled dwelling to the main audience hall.
  function roof(b,x,y,z,w,d,h,color,detail=1,trim=ochre){
    const half=w/2,dep=d/2,ridge=Math.max(.09,half-dep*(detail?.86:.53));
    const n=detail===2?8:detail?4:2,levels=detail===2?4:detail?3:1;
    const up=detail?h*.18:h*.038,thick=clamp(h*.17,.1,.28);
    const edge=(front,s,v,t)=>{
      const width=mix(half,ridge,t),depth=dep*(1-t);
      const e=Math.abs(v),curve=.17*e*e+.83*e**5;
      const ht=y+h*(.46*t+.54*t*t)+up*(front?curve:1)*((1-t)**2+.12*t);
      return [x+width*(front?v:s),ht,z+depth*(front?s:v)];
    };
    for(const front of [true,false])for(const side of [-1,1]){
      const width=front?w:d;
      for(let i=0;i<n;i++){
        const u=i/n*2-1,v=(i+1)/n*2-1;
        for(let j=0;j<levels;j++){
          const l=j/levels,r=(j+1)/levels;
          const A=edge(front,side,u,l),B=edge(front,side,v,l),C=edge(front,side,v,r),D=edge(front,side,u,r);
           // Windward courses bleach unevenly while the sheltered slope keeps
           // a little more soot and moisture. The broad colour shift is kept
           // below the texture scale so the roof still reads as one repaired
           // surface from a distance.
           const exposed=front?side===1:side===-1;
           const tint=tone(color,(exposed?.93:.875)+(.07-.05*exposed)*(1-l));
           b.quad(A,B,C,D,tint,2,width/n,h*1.7/levels,width*i/n,null,h*1.7*l);
           if(j===0&&detail){
             const bottom=p=>[p[0],p[1]-thick,p[2]];
             b.quad(bottom(A),bottom(B),B,A,tone(detail===2?trim:0x44382a,.91),0);
             b.quad(bottom(B),bottom(A),[x,y-.28,z],[x,y-.28,z],dark);
           }
        }
      }
    }
    const radius=clamp(h*.054,.068,.19);
    const ridgeCol=detail?trim:tone(color,1.38);
    const ht=y+h+up*.12;
    b.box(x,ht-radius*.56,z,2*ridge+radius*3,radius*1.6,radius*2.15,ridgeCol);
    if(!detail)return;
    for(const side of [-1,1]){
      for(const flank of [-1,1]){
        for(let j=0;j<levels;j++){
          const A=edge(true,side,flank,j/levels),B=edge(true,side,flank,(j+1)/levels);
          A[1]+=.04;B[1]+=.04;
          b.beam(A,B,radius*.62,detail===2?trim:0xa59166);
        }
        const corner=edge(true,side,flank,0);
        if(detail===2)b.beam(corner,[corner[0]+flank*.28,corner[1]+.48,corner[2]+side*.28],radius*.78,trim,0,.04);
      }
      const tip=[x+side*ridge,ht,z];
      b.beam(tip,[tip[0]+side*radius*2.3,ht+radius*3.8,z],radius*1.23,trim,0,.06);
      if(detail===2)b.post(tip[0]-side*.25,ht,z,.16,.56,0x705129,6,0);
    }
  }
  function hall(b,x,y,z,w,h,d,style,detail=1){
    b.box(x,y,z,w,h,d,0x502820,3);
    const rail=Math.min(.23,h*.12);
    b.box(x,y+.1,z,w+.46,rail,d+.34,style.trim);
    b.box(x,y+h*.77,z,w+.34,h*.10,d+.34,red);
    b.box(x,y+h*.82,z,w+.74,.16,d+.68,style.trim);
    b.box(x,y+h*.93,z,w+1,.23,d+.85,0x452719);
    for(const front of [true,false]){
      const span=front?w:d,count=Math.max(2,Math.ceil(span/(detail===2?3.85:4.6)));
      const j=span/count;
      for(const side of [-1,1]){
        const place=(u,v,along,high,deep,clr,mat=0)=>{
          const offset=side*((front?d:w)/2+.035);
          b.box(front?x+u:x+offset,y+v,front?z+offset:z+u,front?along:deep,high,front?deep:along,clr,mat);
        };
        const window=(u,v,along,high,col)=>{
          const pt=(a,dh)=>front?[x+u+a,y+v+dh,z+side*(d/2+.08)]:[x+side*(w/2+.08),y+v+dh,z+u+a];
          b.quad(pt(-along/2,0),pt(along/2,0),pt(along/2,high),pt(-along/2,high),col,5);
          b.ground?.light(...b.transform(...pt(0,high*.5)),4.9,.38);
        };
        for(let i=0;i<=count;i++){
          const dx=-span*.5+j*i;
          place(dx,0,.23,h,.31,pillar);
          if(detail===2){
            place(dx,.16,.32,.17,.35,style.trim);
            place(dx,h*.74,.49,.21,.49,style.trim);
            place(dx,h*.85,.82,.25,.74,lacquer);
          }
          if(i<count)window(dx+j*.5,h*.21,j-.33,h*.52,front?0x916947:0x886749);
        }
        if(detail)place(0,h*.65,span,.08,.17,0x946c49);
      }
    }
    if(detail===2&&w>9&&h>3.85)HanCourts.threshold(b,x,y,z+d*.5+.076,w,h,style.trim);
  }
  function pavilion(b,x,y,z,w,d,h,style,detail=1,upper=false){
    hall(b,x,y,z,w,h,d,style,detail);
    roof(b,x,y+h,z,w*1.27,d*1.38,Math.max(1.32,w*.236),style.tile,detail,style.trim);
    if(upper){
      const y2=y+h+w*.12;
      hall(b,x,y2,z,w*.68,h*.8,d*.7,style,1);
      roof(b,x,y2+h*.8,z,w*.95,d*1.08,w*.215,style.tile,2,style.trim);
    }
  }
  function dwelling(b,x,y,z,w,d,h,palette,style=styles[3]){
    b.box(x,y,z,w,h,d,style.plaster,4);
    b.box(x,y,z,w+.12,.32,d+.14,0x897966,1);
    b.box(x,y+h-.19,z,w+.17,.2,d+.19,dark);
    const door=Math.min(1.93,h*.81);
    b.box(x,y+.1,z+d/2,.28*w,door,.15,0x492d1d,3);
    b.box(x,y+.07,z+d/2+.17,.36*w,.13,.41,0x927c5f);
    for(const v of [-1,1]){
      b.box(x+w*.34*v,y+door*.47,z+d/2,.16*w,door*.45,.15,0x855332,5);
      for(const sign of [-1,1])b.box(x+w*.49*v,y,z+sign*d/2,.115,h,.115,0x523322);
      b.box(x+w*.5*v,y+h*.4,z,.13,h*.31,d*.29,0x64462e,5);
      if(h>2.93)b.box(x+v*w*.21,y+h*.71,z+d/2,.27*w,h*.16,.15,0x9f7644,5);
    }
    if(h>2.93){
      b.box(x,y+h*.59,z,w+.38,.13,d+.34,wood);
      b.box(x,y+h*.6,z+d/2,w+.32,.16,.86,palette,2);
    }
    roof(b,x,y+h,z,w+.73,d+.84,Math.min(w*.24,1.35),palette,0);
  }
  function lantern(b,x,y,z,r=.21){
    // Store the suspension point in town metres before the batch changes
    // orientation. The contact atlas bakes the light, never the hour.
    b.ground?.light(...b.transform(x,y,z),5.5+r*8,.74+r*.46);
    b.post(x,y+r,z,.023,r*1.57,0x372015,4);
    b.post(x,y-r*.99,z,r*.57,r*.51,0x8f1f13,8,r,8);
    b.post(x,y-r*.5,z,r,r,0xc83a1b,8,r,8);
    b.post(x,y+r*.5,z,r,r*.46,0x932313,8,r*.65,8);
    b.post(x,y-r*1.12,z,r*.65,r*.18,gold,8);
    b.post(x,y+r*.92,z,r*.68,r*.14,0x4c301c,8);
    b.post(x,y-r*1.75,z,.038,r*.78,ochre,4);
  }
  function market(b,x,z,w,rand){
    const cloth=[0x873a25,0xa5783b,0x6f8076,0x604534,0xc1af83][Math.floor(rand()*5)];
    b.box(x,.14,z,w*.85,.58,.81,0x785338,3);
    for(const s of [-1,1])b.box(x+s*w*.45,.12,z,.093,1.92,.093,0x61452e);
    for(let i=0;i<4;i++){
      const u=x-w*.5+i*w*.25;
      b.quad([u,2.02,z-.73],[u+w*.25,2.02,z-.73],[u+w*.25,1.72,z+.76],[u,1.72,z+.76],tone(cloth,i%2?.86:1),4);
      b.box(u+w*.125,1.54,z+.76,w*.25,.2,.049,cloth);
      b.post(u+w*.125,.72,z,.24,.17,rand()<.5?ochre:0x9a4c25,6,.21);
    }
  }
  // Que towers on the approach to the northern audience halls.
  function que(b,x,z,style,rise){
    b.box(x,.12,z,1.73,rise*.66,1.66,style.wall,1,.81);
    b.box(x,rise*.64,z,1.66,.32,1.57,0x794124);
    b.box(x,rise*.68,z,1.94,.19,1.86,style.trim);
    b.box(x,rise*.72,z,1.41,rise*.31,1.35,lacquer);
    for(const sign of [-1,1])b.box(x+sign*.6,rise*.71,z+.64,.16,rise*.31,.16,red);
    roof(b,x,rise,z,2.68,2.48,1.14,style.tile,1,style.trim);
  }
  function staircase(b,x,y,z,w,height,length,n,rails=true){
    for(let i=0;i<n;i++){
      b.box(x,y,z-length*i/n,w,height*(i+1)/n,length/n+.027,i%2===0?0xcabda7:0xe2d7bd,1);
    }
    if(rails)for(const s of [-1,1]){
      const c=x+s*w*.48;
      b.beam([c,y+.28,z+.2],[c,y+height+.23,z-length],.25,ivory);
      for(let j=0;j<=3;j++)b.box(c,y+height*j/3,z-length*j/3,.42,.91,.42,ivory);
      b.beam([c,y+.84,z],[c,y+height+.84,z-length],.1,0xbbae96);
    }
  }

  const WARM=0x987859;
  function surround(b,span,y,thick,col,kind=9){
    const r=thick*.5,t=thick*.32;
    // The core is tapered and rammed in horizontal lifts. The foot and
    // walkway are separate from the parapet, with no square pedestal.
    for(const s of [-1,1]){
      b.quad([-span*.5,-.43,s*r],[span*.5,-.43,s*r],[span*.5,y,s*t],[-span*.5,y,s*t],tone(col,.69),kind,span,y,0,col);
      b.quad([-span*.5,-.18,s*(r+.05)],[span*.5,-.18,s*(r+.05)],[span*.5,.79,s*(r-.05)],[-span*.5,.79,s*(r-.05)],0x6c6657,1,span,.97);
    }
    // A projecting stone foot breaks the long earthen face at ground level.
    // It is intentionally shallow: the shader supplies the irregular dust
    // line, while this course gives rain splash and contact shadow something
    // physical to catch on.
    b.box(0,-.24,0,span+.18,.34,t*2+.28,tone(col,.70),1,.98);
    b.box(0,y-.14,0,span,.26,t*2+.18,tone(col,.91),1);
    b.box(0,y,t-.23,span,.96,.59,col,9);
    b.box(0,y,-t+.18,span,.61,.43,tone(col,.91),9);
    const n=Math.max(1,Math.floor(span/3.8));
    for(let i=0;i<n;i++){
      b.box(span*((i+.5)/n-.5),y+.90,t-.25,span/n*.66,.80,.64,tone(col,.95),9,.97);
    }
  }
  function gatehouse(b,style,wide,h,rank,three,rand,pennant){
    const col=style.wall,doors=three?3:1,opening=three?6:Math.min(wide*.51,6.33);
    const pier=(wide-doors*opening)/(doors+1);
    for(let i=0;i<=doors;i++){
      const x=-wide*.5+pier*.5+i*(opening+pier);
      b.box(x,-.23,0,pier,h+.41,14.6,col,9,.97);
      b.box(x,-.24,0,pier+.42,.36,15.02,tone(col,.69),1,.98);
      b.box(x,-.05,0,pier+.23,1.29,14.81,0x756c5b,1);
      if(i===doors)continue;
      const dx=x+(opening+pier)*.5,dy=Math.min(h*.71,6.62);
      b.box(dx,dy,0,opening+.65,h-dy+.14,14.8,col,9);
      b.box(dx,dy-.43,0,opening+.52,.51,15.15,0x482b1e,3);
      for(const side of [-1,1]){
        b.box(dx+side*opening*.47,0,6.9,.36,dy,.81,0x4c261a,3);
        b.box(dx+side*opening*.47,0,-6.9,.36,dy,.81,0x4c261a,3);
        if(i===Math.floor(doors*.5)){
          b.box(dx+side*opening*.431,.05,5.02,.23,dy-.51,opening*.48,0x663322,3);
        }else{
          b.box(dx+side*opening*.24,0,4.09,opening*.489,dy-.32,.34,0x632b1f,3);
          for(let j=0;j<7;j++)for(let k=0;k<3;k++){
            b.box(dx+side*(.32+k*opening*.15),.66+j*.68,4.29,.134,.148,.118,0xb59958);
          }
        }
      }
      b.box(dx,.02,0,opening,.118,18,0x8b7964,6);
      if(rank>1)HanCourts.passage(b,dx,opening,dy,i===Math.floor(doors*.5),style,lantern);
    }
    b.box(0,h+.03,0,wide+1,.66,15.7,tone(col,.78),1);
    b.box(0,h+.68,0,wide+1.25,.37,15.99,0x544332,3);
    const length=wide*.78,height=rank>3?6.6:5.5;
    hall(b,0,h+1,0,length,height,9.35,style,2);
    roof(b,0,h+height+1,0,length+5.55,14.23,4.21,style.tile,2,style.trim);
    if(rank>=3){
      hall(b,0,h+height+3.35,0,length*.76,4.15,6.81,style,1);
      roof(b,0,h+height+7.5,0,length*.83+3.84,10.46,3.72,style.tile,2,style.trim);
    }
    for(const side of [-1,1]){
      for(let i=0;i<=6;i++){
        b.post((i/6-.5)*length,h+1,side*6.29,.21,height,red,7);
        const u=(i/6-.5)*length;
        b.post(u,h+.94,side*6.29,.376,.428,0x9c8a74,8,.277,1);
        HanCourts.brackets(b,u,h+height+1,side*6.29,side,style.trim);
        if(i%2){
          b.box(u,h+height-.061,side*6.629,.132,.149,.76,0x745438,3);
          b.post(u,h+height-1.169,side*6.906,.025,1.166,0x43321f,4);
          lantern(b,u,h+height-1.51,side*6.906,.337);
        }
      }
      b.box(0,h+height+.62,side*6.78,length+1.69,.33,.346,0x633224,3);
      b.box(0,h+height+.47,side*6.62,length+.98,.163,.263,0xb49863,3);
      b.box(0,h+1.6,side*7.11,wide,.18,.18,0x674330);
      b.box(0,h+1.259,side*7.11,wide,.118,.132,0x633526,3);
      for(let i=0;i<wide;i+=2.73)b.post(-wide*.5+i,h+.79,side*7.11,.103,1.17,0x6d4a37,5);
    }
    for(const sign of [-1,1]){
      const px=sign*(wide/2-1.27),py=h+.92;
      b.post(px,py,5.8,.165,10.26,0x4e3523,7,.095,3);
      pennant(b,px,py+10.05,5.8,4.15,2.93);
    }
    if(rank>3){
      for(const sign of [-1,1]){
        const x=sign*(wide*.5+3.3);
        b.box(x,0,14.5,4.94,6.4,4.25,tone(style.wall,.93),9,.78);
        b.box(x,6.36,14.5,4.21,.62,3.91,0x6f5846,3);
        b.box(x,6.9,14.5,3.99,3.15,3.41,0x734132,3);
        roof(b,x,10.02,14.5,6.8,5.1,2.46,style.tile,1,style.trim);
      }
    }
  }
  function walls(b,plan,t,style,rand,pennant){
    const w=plan.w,d=plan.d,rank=t.rank,H=6.35+rank*1.14;
    const landing=gate=>t.kind==='changan'||(gate.main&&rank===5&&['luoyang','ye','chengdu','xu'].includes(t.kind));
    const width=g=>landing(g)?32:g.main&&rank>2?19.6:14.3;
    const wallColor=style.wall;
    function section(a,c,h,inner=false,gap1=0,gap2=0){
      const dx=c[0]-a[0],dz=c[1]-a[1],len=Math.hypot(dx,dz);
      if(len<=gap1+gap2+.23)return;
      const angle=-Math.atan2(dz,dx),size=len-gap1-gap2;
       const u=(gap1+size*.5)/len;
       b.place(a[0]+dx*u,0,a[1]+dz*u,angle);
       surround(b,size+(gap1||gap2?.09:2.95),h,inner?6.42:13.15,wallColor);
       if(inner)return;
       const count=Math.floor(size/(rank>=4?184:159));
       for(let k=0;k<count;k++){
         const x=size*((k+.5)/count-.5);
         b.box(x,-.23,5.93,10.74,.37,8.49,tone(wallColor,.70),1,.98);
         b.box(x,-.13,5.93,10.56,h+.6,8.25,tone(wallColor,.965),9,.77);
         b.box(x,h+.24,5.93,8.95,.68,6.92,tone(wallColor,.68),1);
         if(k%2===0){
           b.box(x,h+.57,5.35,5.99,3.34,4.91,tone(wallColor,.67),3);
           for(const j of [-1,0,1])b.box(x+2*j,h+1.78,7.86,1.01,.95,.12,0x302820);
           roof(b,x,h+3.79,5.35,8.68,7.45,2.94,style.tile,1,style.trim);
        }
      }
    }
    const gap=v=>{
      const found=plan.gates.find(g=>g.x===v[0]&&g.z===v[1]);
      return found?width(found)*.5-.48:0;
    };
    for(const {a,b:end,side} of plan.walls){
      const cuts=[];
      for(const c of plan.canals){
        const k=1-c.axis;
        if(side%2===c.axis||(a[k]>c.at)===(end[k]>c.at))continue;
        const f=(c.at-a[k])/(end[k]-a[k]);
        cuts.push({at:[mix(a[0],end[0],f),mix(a[1],end[1],f)],f,r:c.width*.5+1.5});
      }
      let prev=a,before=gap(a);
      for(const cut of cuts.sort((u,v)=>u.f-v.f)){
        section(prev,cut.at,H,false,before,cut.r);prev=cut.at;before=cut.r;
      }
      section(prev,end,H,false,before,gap(end));
    }
    for(const gate of plan.gates){
      const {x,z,angle}=gate;
      b.place(x,0,z,angle);
      gatehouse(b,style,width(gate),H,gate.main||landing(gate)?rank:Math.min(2,rank),landing(gate),rand,pennant);
    }
     for(let side=0;side<4;side++){
       const [x,z]=plan.walls.find(v=>v.side===side).a;
       b.place(x,0,z,side*pi*.5);
       b.box(0,-.33,0,16.22,.43,16.22,tone(style.wall,.70),1,.86);
       b.box(0,-.31,0,16,H+1.19,16,style.wall,9,.89);
       b.box(0,H+.71,0,14.84,.62,14.84,tone(style.wall,.70),1);
       pavilion(b,0,H+1.33,0,8.87,7.89,4.46,style,1,rank>3);
    }
    if(plan.divider!==null){
      const x=plan.divider;
      let prev=-d*.487;
      for(const z of [-d*.24,0,d*.279]){
        section([x,prev],[x,z-6],H*.68,true);prev=z+6;
        b.place(x,0,z,pi*.5);gatehouse(b,style,13,H*.68,1,false,rand,pennant);
      }
      section([x,prev],[x,d*.49],H*.68,true);
    }
    if(plan.cross!==null){
      const z=plan.cross;
      let prev=-w*.5;
      for(const x of [-w*.277,0,w*.267]){
        section([prev,z],[x-7,z],H*.66,true);prev=x+7;
        b.place(x,0,z,0);gatehouse(b,style,15,H*.66,2,false,rand,pennant);
      }
      section([prev,z],[w*.5,z],H*.66,true);
    }
  }


  function surface(b,x,z,w,d,y,col,mat=10){
    // Only the open market has two lanes crossing at the centre. Give
    // its ground signed metre coordinates measured from that junction.
    b.quad([x-w/2,y,z+d/2],[x+w/2,y,z+d/2],[x+w/2,y,z-d/2],[x-w/2,y,z-d/2],
      col,mat,w,d,mat===18?-w/2:0,null,mat===18?-d/2:0);
  }
  function lowWall(b,x,z,w,d,h,col,top=0x514a43){
    b.box(x,.075,z,w+.18,.27,d+.18,tone(col,.72),1,.98);
    b.box(x,.1,z,w,h,d,col,9);
    b.box(x,h+.11,z,w+.36,.24,d+.36,tone(top,.88),2);
  }

  function palaceGardens(b,a,style,rand,plant,home){
    const {x,z,w,d}=a;
    b.place(x,0,z);
    // Rear courts, orchards, offices and long covered corridors. The main
    // audience court is always free of civilian buildings.
    const cols=Math.max(3,Math.floor(w/45)),rows=Math.max(3,Math.floor(d/50));
    for(const sign of [-1,1]){
      const interval=Math.min(w*.236,95);
      const dep=Math.min(271,d*.72);
      const at=sign*interval;
      for(let j=0;j<3;j++){
        const z0=-d*.065+dep*(j-1)/3;
        if(a.ponds.some(o=>o.blocked(at,z0,5,dep*.151)))continue;
        const raised=d>=240&&w>=300;
        home(x+at,z+z0,dep*.301,6.45,5.18,5,sign*Math.PI*.5,raised?1.03:.24);
        if(d<240||w<300)continue;
        b.box(at,.30,z0,8.64,.73,dep*.314,0xbba783,1);
        for(let k=-4;k<=4;k++){
          b.post(at-sign*3.29,.67,z0+k*dep*.033,.19,5.28,0x6b3226,5,.17);
        }
      }
      if(w>279){
        for(const offset of [-.399,.309]){
          const y0=offset*Math.min(d,430);
          for(const j of [-1,1])home(x+sign*interval*.74,z+y0+j*11,interval*.37,10,5.1,5);
        }
      }
      const ra=Math.min(60,w*.169),rb=Math.min(117,d*.225);
      if(d>228&&w>284){
        for(let k=0;k<3;k++){
          const cx=sign*(ra*.64+22),cz=rb*(k*.47+.35);
          surface(b,cx,cz,ra*.81,rb*.385,.327,tone(0x747447,.84+rand()*.36),10);
          for(let i=0;i<6;i++)plant(x+cx+(rand()-.5)*ra*.65,z+cz+(rand()-.5)*rb*.29,3+rand()*6);
        }
      }
    }
    if(w<287||d<246)return;
    // Long compounds at Chang'an and Luoyang need a chain of courts. Keep
    // the individual light wells and the six flanking halls in metres,
    // even where the surrounding palace precinct spans over a kilometre.
    const courts=Math.max(0,Math.floor((d-455)/179)),hallAxes=[];
    for(let i=0;i<courts;i++){
      const cz=(i+.5)*(d-411)/courts-d*.5;
      if(Math.abs(cz+d*.111)<91||Math.abs(cz+d*.349)<54||Math.abs(cz)<178||
        a.ponds.some(o=>o.blocked(0,cz,114,78)))continue;
      hallAxes.push(cz);
      for(const s of [-1,1]){
        lowWall(b,s*92,cz,1.5,118,3.73,style.wall);
        lowWall(b,s*52,cz+59,80,1.5,3.73,style.wall);
        for(const along of [-1,1]){
          home(x+s*74,z+cz+along*26,47,9.73,5.36,5,s*pi*.5);
          for(let m=0;m<6;m++)plant(x+s*(43+rand()*18),z+cz+along*(10+rand()*34),5.4+rand()*8.9);
        }
      }
      b.box(0,.25,cz-19,68,2.93,38,0xaa9270,9,.95);
      pavilion(b,0,3.18,cz-19,53.21,22.43,8.63,style,1);
      staircase(b,0,.31,cz+6,9,2.87,6.3,9);
      pavilion(b,0,.36,cz+59,20.54,9.67,5.5,style,1);
    }
    const ponds=a.ponds;
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
      const u=(i+.5)/cols-.5,v=(j+.5)/rows-.5;
      const dx=w*u,dz=d*v;
      if(Math.abs(dx)<Math.min(w*.244+15,115)&&Math.abs(dz)<Math.min(.456*d,194))continue;
      if(Math.abs(dx)<25||Math.abs(dz)<14)continue;
      if(Math.abs(dx)<116&&(Math.abs(dz+d*.111)<62||Math.abs(dz+d*.349)<39))continue;
      if(Math.abs(Math.abs(dx)-.339*w)<34&&Math.min(Math.abs(dz),Math.abs(Math.abs(dz)-d*.221))<.5*Math.min(35,d*.137)+23)continue;
      if(ponds.some(o=>o.blocked(dx,dz,w/cols*.5+12,d/rows*.5+12)))continue;
      if(Math.abs(dx)<113&&hallAxes.some(cz=>Math.abs(dz-cz)<79))continue;
      const orchard=rand()<.25;
      const rw=(.81+rand()*.11)*w/cols,rd=(.76+rand()*.2)*d/rows;
      const hue=orchard?0x777650:rand()<.5?0x92876a:0xa99271;
      surface(b,dx,dz,rw,rd,.305,tone(hue,.81+rand()*.29),10);
      if(orchard){
        for(let k=0;k<13;k++)plant(x+dx+(rand()-.5)*rw,z+dz+(rand()-.5)*rd,5.4+rand()*10.5);
      }else{
        const main=rand()<.36;
        if(main){
          b.box(dx,.32,dz,rw*.82,1.62,rd*.53,0x987d5f,9);
          home(x+dx,z+dz,rw*.70,rd*.45,7.5+rand()*4.5,5,0,1.94);
        }else{
          home(x+dx,z+dz-rd*.289,rw*.68,rd*.246,5+rand()*3,5);
          for(const h of [-1,1])home(x+dx+h*rw*.357,z+dz+rd*.114,rd*.477,rw*.19,5.06,rand()<.5?1:5,h*pi*.5);
        }
        for(let k=0;k<4;k++)plant(x+dx+(rand()-.5)*rw,z+dz+rd*(.258+.2*rand()),4+rand()*6.7);
      }
    }
  }

  function precinct(b,area,t,style,rand,plant,home,flags){
    const {x,z,w,d,kind}=area;
    b.place(x,0,z,0);
    const royal=kind==='palace',publicHall=royal||kind==='office'||kind==='estate',terrace=kind==='terraces';
    if(terrace)return HanHeritage.terraces(b,area,style,rand,plant,{pavilion,hall,staircase,lantern,roof,surface},flags);
    const size=Math.min(w,d),enclosure=royal?6.6:publicHall?4.3:2.4;
    const dy=kind==='market'?0x957e61:royal?0x90866f:0x9e8b6e;
    surface(b,0,0,w,d,.273,dy,kind==='market'?18:10);
    const opening=Math.min(17,w*.13);
    for(const sign of [-1,1]){
      lowWall(b,sign*(w/2-.54),0,1.35,d,enclosure,style.plaster);
      lowWall(b,sign*(w+opening)*.25,d*.5,(w-opening)*.5,1.33,enclosure,style.plaster);
    }
    lowWall(b,0,-d*.5,w,1.29,enclosure,style.plaster);
    if(w>62){
      if(publicHall){
        b.place(x,0,z+d*.5);gatehouse(b,style,opening+3,enclosure,2,false,rand,flags);
      }else roof(b,0,enclosure+1,d*.5,opening+4,5,2.4,style.tile,1,style.trim);
    }
    if(HanQuarter.kinds.includes(kind)){
      HanQuarter.draw(b,area,t,style,rand,plant,home,{roof,pavilion,surface,market,lantern});
      return;
    }
    if(publicHall){
      const big=royal&&size>146;
      const core=clamp(w*.42,big?54:12,big?92:43),length=Math.min(d*.27,core*.61),rise=big?6.45:2.6;
      const hh=big?10.4:6.45,middle=-d*.111;
      const depth=Math.min(length*.92,big?39:23),width=Math.min(core,depth*2.12);
      b.place(x,0,z,0);
      surface(b,0,middle+d*.246,width*.37,d*.472,.301,0x9e9384,6);
      b.box(0,.26,middle,width+16,rise,depth+14,0x9d876d,9,.966);
      b.box(0,rise+.15,middle,width+15,.67,depth+13,0xb6a383,1);
      b.box(0,rise+.82,middle,width+10,.68,depth+9,0xbfb29b,1);
      for(const sign of [-1,0,1]){
        staircase(b,sign*width*.36,.31,middle+depth/2+6+rise*1.59,Math.min(width*.222,sign?5.2:10),rise+1.19,rise*1.62,Math.ceil(rise*3));
      }
      const top=rise+1.5;
      hall(b,0,top,middle,width*.9,hh,depth*.87,style,big?2:1);
      const colCount=Math.max(6,Math.floor(width/4.37));
      for(const s of [-1,1]){
        for(let i=0;i<=colCount;i++){
          const u=width*(i/colCount-.5),front=middle+s*(depth*.5+1.23);
          b.post(u,top,front,.44,hh,red,8,.36,3);
          b.post(u,top,front,.76,.43,style.plaster,8);
          b.box(u,top+hh-1.86,front,1.22,.58,1.35,0x552d21,3);
          b.box(u,top+hh-1.28,front,2.29,.55,2.05,style.trim,3);
          if(i%2===1)lantern(b,u,top+hh-2.6,front+.67,.52);
        }
        b.box(0,top+hh-.73,middle+s*(depth*.5+1.2),width+3,.66,1.22,red,3);
        for(let i=0;i<8;i++)b.post(width*.5*s,top,middle+depth*(i/7-.5),.41,hh,red,7,.37,3);
      }
      const roofH=depth*.38;
      roof(b,0,top+hh,middle,width+10,depth+10,roofH,style.tile,2,style.trim);
      if(big){
        hall(b,0,top+hh+roofH*.42,middle,width*.64,hh*.61,depth*.58,style,1);
        roof(b,0,top+hh+roofH*.42+hh*.61,middle,width*.8,depth*.8,roofH*.91,style.tile,2,style.trim);
        for(const s of [-1,1]){
          for(let i=0;i<6;i++){
            const u=width*(i/5-.5)*1.05;
            b.post(u,rise+.77,middle+s*(depth/2+5),.24,1.93,ivory,6);
          }
          b.box(0,rise+2.11,middle+s*(depth/2+5),width+8,.19,.25,ivory);
        }
      }
      if(size>136){
        for(const s of [-1,1]){
          for(let i=-1;i<=1;i++){
            const l=Math.min(35,d*.137);
            if(area.ponds.some(o=>o.blocked(s*w*.339,i*d*.221,14,l*.5+6)))continue;
            b.place(x+s*w*.339,0,z+i*d*.221,-s*pi/2);
            b.box(0,.22,0,l+4,1.78,15,style.wall,9);
            pavilion(b,0,2,0,l,10,5.67,style,1);
          }
          b.place(x,0,z,0);
          for(let k=0;k<9;k++){
            plant(x+s*w*(.224+rand()*.04),z+d*(-.36+k*.089),6.5+rand()*7);
            plant(x+s*w*(.433+rand()*.037),z+d*(-.41+k*.102),9+rand()*6.5);
          }
          const span=Math.min(w*.115,39);
          pavilion(b,s*span*.79,1,-d*.349,span,11.46,6,style,1);
          b.box(s*span*.79,.26,-d*.349,span+6,1.11,16,style.wall,9);
          for(let j=0;j<2;j++)que(b,s*(opening*.66+j*2.71),d*.373,style,j?8.3:11.9);
        }
      }
      if(royal||w>188)palaceGardens(b,area,style,rand,plant,home);
      HanCourts.apron(b,area,t,style,rand,plant,{surface,pavilion,lantern},{width,depth,middle,big,rise});

    }else if(kind==='market'){
      HanQuarter.fair(b,area,t,{lantern,roof,style},plant);
      const rows=Math.max(1,Math.min(52,Math.floor(d/16))),cols=Math.max(1,Math.min(87,Math.floor((w-10)/15)));
      for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
        const dx=((j+.5)/cols-.5)*(w-11),dz=((i+.5)/rows-.5)*(d-9);
        if(Math.abs(dx)<(Math.abs(dz)<85?17.8:9)||Math.abs(dz)<(Math.abs(dx)<85?16.5:7))continue;
        if(rand()<.08){
          for(let k=0;k<3;k++)plant(x+dx+rand()*7-3,z+dz+rand()*7-3,5+rand()*6);
        }else if((Math.abs(dx)<32||Math.abs(dz)<28)&&rand()<.33){
          b.place(x+dx,.22,z+dz,0);
          market(b,0,0,4.25,rand);market(b,4.62,.25,4,rand);
          if(rand()<.22)plant(x+dx-6,z+dz,6+rand()*5);
        }else{
          home(x+dx+rand()*1.34,z+dz+rand()*2,10.25+rand(),7.5,3.74+rand()*2,rand()>.5?2:3,dx>0?0:Math.PI);
          if(rand()<.34)plant(x+dx-4.72,z+dz+5,5+rand()*6.7);
        }
      }
    }else{
      const rows=Math.max(2,Math.min(45,Math.floor(d/23))),cols=Math.max(2,Math.min(46,Math.floor(w/26)));
      let round=0;
      for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
        const u=(j+.5)/cols-.5,v=(i+.5)/rows-.5;
        if(Math.abs(u)*w>12){
          if(round<35&&Math.abs(i-rows/2)<4&&rand()<.39){
            b.place(x,0,z);
            HanQuarter.store(b,u*(w-9),v*(d-11),Math.min(12.6,w/cols*.679,d/rows*.6),5.3+rand()*2.33,tone(0x957c49,.81+rand()*.37));
            round++;
          }else home(x+u*(w-9),z+v*(d-11),Math.min(19,w/cols*.74),Math.min(13,d/rows*.71),6.32,4);
          if(rand()<.33)plant(x+u*(w-9)-w/cols*.43,z+v*(d-11)-d/rows*.39,4.67+rand()*5);
        }
      }
    }
  }


  // Blocks follow the axes of the gates. Inside a block, each courtyard
  // has independent dimensions, eave heights, side wings and planting.
  function wards(b,p,t,style,rand,plant,home,smoke,land){
    const {w,d,inside,gates,districts}=p;
    // Keep the original street cuts and the actually accepted courtyards.
    // The city overlay must not invent a second grid over gates or palaces.
    if(land)p.wards=[];
    function boundary(x,z,w,d,h,col){
      if(!land)return lowWall(b,x,z,w,d,h,col);
      const vertical=d>w,along=vertical?z:x,at=vertical?x:z;
      const length=vertical?d:w;
      let start=along-length/2;
      const end=along+length/2;
      const openings=[];
      for(const o of land.vacant){
        if(!!(o.side%2)!==vertical)continue;
        const u=vertical?o.z:o.x,v=vertical?o.x:o.z;
        const offset=(at-v)*(o.side<2?1:-1);
        if(offset>o.w/2-.5&&offset<o.front&&u>start&&u<end)openings.push(u);
      }
      const section=(a,f)=>{
        if(f-a<=.02)return;
        if(vertical)lowWall(b,x,(a+f)/2,w,f-a,h,col);
        else lowWall(b,(a+f)/2,z,f-a,d,h,col);
      };
      for(const u of openings.sort((a,b)=>a-b)){section(start,u-2.45);start=u+2.45}
      section(start,end);
    }
    b.place(0,0,0);
    for(const e of p.walls)b.tri([0,.151,0],[e.a[0],.151,e.a[1]],[e.b[0],.151,e.b[1]],0x98886e,10);
    const lanes=(axis,size)=>{
      const slots=new Set(gates.filter(v=>v.side%2===axis).map(v=>axis?v.z:v.x));
      if(!axis&&p.divider!==null)slots.add(p.divider);
      if(axis&&p.cross!==null)slots.add(p.cross);
      for(const c of p.canals)if(c.axis!==axis)slots.add(c.at);
      const outer=size*.5-13;
      const bases=[-outer,...Array.from(slots).sort((a,b)=>a-b),outer];
      const result=[];
      const target=Math.max(83+rand()*58,size/19);
      for(let pos=1;pos<bases.length;pos++){
        const a=bases[pos-1],c=bases[pos],count=Math.max(1,Math.round((c-a)/target));
        const cut=p.canals.find(o=>o.axis!==axis&&o.at===a);
        for(let k=0;k<count;k++)result.push({at:a+(k?((k+(rand()-.5)*.39)/count)*(c-a):0),gap:k?2.8+rand()*3.8:cut?cut.width*.5+8:Math.abs(a)<2?11.3:6.35});
      }
      result.push({at:outer,gap:4});
      return result;
    };
    const columns=lanes(0,w),rows=lanes(1,d);
    const cap=Math.max(.85,Math.pow(Math.sqrt(w*d)/1860,.51)),stride=Math.min(1.34,cap*.46+.46);
    const insideMargin=(x,z,r)=>inside(x-r,z-r)&&inside(x-r,z+r)&&inside(x+r,z-r)&&inside(x+r,z+r);
    const parcels=[...districts,...p.links];
    const clear=(x,z,r)=>parcels.every(s=>Math.abs(x-s.x)>s.w*.5+r||Math.abs(z-s.z)>s.d*.5+r);
    const south=t.lat<33.15,dry=t.kind==='frontier'||t.region==='凉州';
    const soil=south?0x90826a:dry?0xa58662:0x998468;
    const orchard=south?0x76784a:dry?0x88784f:0x797346;
    const plants=south?.84:dry?.35:.61;
    const lanePRNG=random(9735*t.id+9829);
    // Clip central roads to the walls and to the exterior of each
    // administrative compound. Residents use the same open stretches.
    const streets=p.streets=[];
    for(const axis of [0,1]){
      const set=axis?rows:columns,outer=(axis?w:d)*.5-13;
      for(const {at,gap} of set){
        if(gap<5.7||gap>13||(!axis&&p.divider===at)||(axis&&p.cross===at))continue;
        const lane=gap>8?10.35:7.17;
        const occupied=districts.filter(a=>Math.abs((axis?a.z:a.x)-at)<(axis?a.d:a.w)*.5+lane*.6)
          .map(a=>{const c=axis?a.x:a.z,r=(axis?a.w:a.d)*.5;return [c-r-4,c+r+4]});
        occupied.sort((a,b)=>a[0]-b[0]);occupied.push([outer,outer]);
        const through=pos=>axis?inside(pos,at):inside(at,pos);
        let start=-outer;
        while(start<outer&&!through(start))start+=1.4;
        for(const [a,end] of occupied){
          let stop=a;
          while(stop>start&&!through(stop))stop-=1.4;
          const length=stop-start;
          if(length>7){
            const middle=.5*(stop+start);
            const x=axis?middle:at,z=axis?at:middle,yaw=axis?pi*.5:0;
            streets.push({x,z,yaw,length,width:lane});
            b.place(x,0,z,yaw);
            const y=axis?.211:.215,r=lane*.5,l=length*.5;
            b.quad([-r,y,l],[r,y,l],[r,y,-l],[-r,y,-l],tone(soil,1.22),14,1,length);
            if(lane>9)for(const sign of [-1,1]){
              for(let j=-l+11;j<l-9;j+=7.53+lanePRNG()*11.6){
                const [a,,c]=b.transform(sign*(7.4+lanePRNG()*1.71),0,j);
                if(!insideMargin(a,c,13)||!clear(a,c,4)||p.canals.some(o=>Math.abs(o.at-(o.axis?a:c))<o.width*.5+3))continue;
                if(Math.abs(a)<6||Math.abs(c)<6)continue;
                if(lanePRNG()<.849)plant(a,c,5.7+lanePRNG()*8.26);
                if(lanePRNG()<.19)plant(a+1.15,c-1.37,1.36+lanePRNG()*2.57);
              }
            }
          }
          start=Math.max(start,end);
        }
      }
    }
    b.place(0,0,0);
    for(let row=1;row<rows.length;row++){
      // Gate avenues continue straight while minor lanes jog or end at a wall.
      const adjusted=columns.map((o,i)=>{
        if(!i||i===columns.length-1||o.gap>=6.3||o.at===p.divider)return o;
        const radius=Math.min(o.at-columns[i-1].at,columns[i+1].at-o.at);
        return {...o,at:o.at+(rand()-.5)*radius*.647};
      });
      for(let col=1;col<adjusted.length;col++){
        const a=adjusted[col-1],u=adjusted[col],v=rows[row-1],f=rows[row];
        const left=a.at+a.gap,right=u.at-u.gap,front=v.at+v.gap,back=f.at-f.gap;
        const dx=right-left,dz=back-front,cx=left+dx/2,cz=front+dz/2;
        if(dx<14||dz<14||!inside(cx,cz))continue;
        const shape=[left,right].every(x=>[front,back].every(z=>insideMargin(x,z,9)&&clear(x,z,3)))&&clear(cx,cz,11);
        const yard=rand()<(south?.21:.135),dense=rand()<.437&&!yard;
        const block=land?{x:cx,z:cz,w:dx,d:dz,yard,courts:0,shops:0,sections:[]}:null;
        const affluent=rand()<.22&&!yard;
        const color=tone(affluent?style.plaster:dry?0xc29d72:south?0xc6bb99:0xb8a27e,.79+rand()*.29);
        if(shape&&!p.builders){
          surface(b,cx,cz,dx,dz,.204,tone(yard?orchard:soil,.78+rand()*.32),10);
          const height=affluent?2.85:1.71+rand()*.72;
          for(const s of [-1,1]){
            boundary(cx+dx*s*.494,cz,.81,dz,height,color);
            boundary(cx+s*(dx+4)*.25,back,(dx-4)*.5,.8,height,color);
          }
          boundary(cx,front,dx,.86,height,color);
          roof(b,cx,height+.84,back,6.16,3.47,1.33,style.tile,0);
          for(const s of [-1,1])b.box(cx+s*2.08,.196,back,.43,height+.68,.5,wood,3);
        }
        const m=Math.max(1,Math.round(dx/((dense?23.24:26.1+rand()*7.75)*cap)));
        const n=Math.max(1,Math.round(dz/((dense?24.1:27.8+rand()*7.1)*cap)));
        const px=dx/m,pz=dz/n;
        const r=Math.min(1.21*stride,px/26,pz/27);
        if(r<.49)continue;
        const family=rand();
        const choice=affluent?(south?6:1):family<.23?3:south&&family<.68?6:family<.81?0:1;
        for(let j=0;j<n;j++)for(let i=0;i<m;i++){
          const x=left+(i+.5)*px+(rand()-.5)*Math.min(.157*px,2.22);
          const z=front+(j+.5)*pz+(rand()-.5)*Math.min(.172*pz,2.81);
          const radius=r*11.3;
          if(!insideMargin(x,z,radius+9)||!clear(x,z,radius+.57))continue;
          const treeGarden=rand()<(yard?.64:.043);
          if(block){
            if(!shape)block.sections.push({x,z,w:radius*2,d:radius*2});
            if(!treeGarden)block.courts++;
          }
          if(clear(x,z,Math.max(px,pz)*.5)&&insideMargin(x,z,Math.max(px,pz)*.5+7)){
            const sx=Math.min(px-1.3,28*r)*.473,sz=Math.min(pz-1.53,29*r)*.468;
            const dye=treeGarden?orchard:rand()<plants*.74?0x8e8661:soil,h=.223;
            b.quad([x-sx,h,z+sz],[x+sx,h,z+sz],[x+sx,h,z-sz],[x-sx,h,z-sz],tone(dye,.81+rand()*.37),12,1,1);
          }
          if(treeGarden){
            const k0=3+Math.ceil(rand()*6);
            for(let k=0;k<k0;k++)plant(x+(rand()-.5)*radius*1.67,z+(rand()-.5)*radius*1.5,4+rand()*11.36);
            if(rand()<.41)home(x,z-r*6,12.14*r,5.15*r,3.7*r,p.western?HanWestern.first:p.eastern?HanEastern.pit:3);
            continue;
          }
          if(p.builders){
            p.builders.village(t,x,z,r,rand,home,plant,smoke);
            continue;
          }
          const size=(14.33+rand()*4.21)*r,height=(3.31+rand()*2.02)*Math.min(1.24,.51+.49*r);
          const loft=rand()<(affluent?.5:south?.147:.079);
          const type=loft?(south?8:7):rand()<.74?choice:rand()<.41?3:rand()<.5?0:1;
          const frontType=rand()<.31&&!yard?2:choice;
          const tilt=(rand()-.5)*(shape?.046:.23);
          home(x,z-r*7.3,size,(6.5+rand()*1.4)*r,height,type,tilt);
          const closed=rand()<(dense?.786:affluent?.893:.528);
          if(block&&closed&&frontType===2)block.shops++;
          if(closed)home(x,z+r*8.54,size*.848,5.48*r,height*.824,frontType,pi+tilt);
          for(const sign of [-1,1]){
            if(rand()<(dense?.77:affluent?.914:.604)){
              home(x+sign*r*8.66,z+r*1.31,(8.2+rand()*1.47)*r,4.39*r,height*.812,choice,-sign*pi*.5+tilt);
            }else{
              if(rand()<.5)lowWall(b,x+sign*r*10.39,z+r*.68,.397,12.3*r,1.35+rand()*.81,color);
              plant(x+sign*r*7.56,z+r*2.91,5.4+rand()*9.43);
              if(rand()<plants)plant(x+sign*r*9.97,z+r*5.03,1.61+rand()*2.94);
            }
          }
          if(rand()<plants)plant(x+(rand()-.5)*8.83*r,z+1.4*r,4.9+rand()*8.71);
          if(!closed&&rand()<plants)plant(x+(rand()-.5)*11.3*r,z+8.4*r,1.93+rand()*6.5);
          if(rand()<.025)smoke.push([x,height+2.9,z-r*7.3]);
        }
        if(block&&(shape||block.sections.length)){
          if(shape)block.sections.push({x:cx,z:cz,w:dx,d:dz});
          p.wards.push(block);
        }
      }
    }
  }

  // A WebGL-less player still uses the very same subdivision and PRNG.
  function styleFor(t){return styles[t.kind==='frontier'?3:t.z>1630?2:t.z<1400?1:0]}
  function streetPlan(t,land){
    const p=HanPlans.plan(t),noop=()=>{};
    const pen={place:Batch.prototype.place,transform:Batch.prototype.transform,tri:noop,quad:noop,box:noop};
    p.homes=[];p.trees=[];
    const house=(x,z,w,d,h,type,angle=0)=>p.homes.push({x,z,w,d,h,type,angle});
    const tree=(x,z,h)=>{
      if(!land.vacant.some(o=>Math.abs(x-o.x)<o.w/2+1&&Math.abs(z-o.z)<o.d/2+1))p.trees.push({x,z,h});
    };
    wards(pen,p,t,styleFor(t),random(1759*t.id+973),tree,house,[],land);
    return p;
  }

  // Private houses, wine shops, raised stores and arcades share 14 × 7 m
  // footprints. Instance scales are set by the parcel rather than the city.
  const palette=[
    [0xc2ae88,0x57554c], [0xbfa885,0x3e4545], [0xa08c72,0x625c50],
    [0xa48257,0x998257], [0x976e47,0x837450], [0xd6c39c,0x434d4d],
    [0xdddbc5,0x343b3d], [0x98724d,0x493e35], [0xc8b18b,0x525754]
  ];
  function tenement(kind,detailed){
    const b=new Batch(),[wall,tile]=palette[kind];
    const straw=kind===3,store=kind===4,shop=kind===2,civic=kind===5;
    const loft=kind===7||kind===8,white=kind===6,porch=civic||shop||loft;
    const beam=civic?0x843127:straw?0x785332:white?0x3f3229:0x513121;
    const h=loft?6.93:store?5.16:straw?3.96:4.68;
    const height=loft?2.17:straw?3.77:store?3.15:kind===1?2.32:2.74;
    const e=porch?5:4.42,span=porch?7.94:7.86;
    const ridge=white?7.9:kind===0||shop?7.62:kind===1?4.75:store?4.59:6.49;
    b.box(0,-.19,0,14,h+.19,7,wall,store||kind===7?3:4);
    const mat=straw?13:2;
    if(detailed){
      b.box(0,.023,0,14.34,store?1.32:.65,7.32,0x827664,1,1.017);
      for(const sign of [-1,1]){
        const plane=sign*3.53,y0=store?1.27:.15;
        for(let i=-2;i<=2;i++){
          if(i!==0){
            b.box(i*3.44,.125,plane,.21,h,.28,beam,3);
            const w=shop?2.51:store?1.12:1.74;
            const y=store?3.31:loft?1.04:1.31;
            b.box(i*2.82,y,plane,w+.21,1.57,.151,beam,3);
            b.box(i*2.82,y+.095,plane+sign*.1,w,1.38,.08,0x8f623e,5);
          }
        }
        b.box(0,h-.54,sign*3.62,14.78,.32,.44,beam,3);
        b.box(0,y0,sign*3.62,2.24,2.84,.13,0x3e291b,3);
        b.box(0,y0,sign*3.76,.065,2.69,.11,0x28180e);
        for(const x of [-1.21,1.21])b.box(x,y0,sign*3.67,.19,3.06,.27,beam,3);
        b.box(0,y0+2.84,sign*3.67,2.9,.21,.44,beam,3);
        b.box(0,.14,sign*3.91,2.94,.24,1.04,0x928571,1);
        if(store)for(let i=0;i<5;i++)b.box(0,.14+i*.232,sign*(5.55-i*.39),2.23,.31,.45,wood,3);
        if(loft){
          b.box(0,3.11,sign*3.95,14.47,.41,1.55,beam,3);
          for(let i=-2;i<=2;i++){
            b.box(i*2.82,4.23,plane,2.16,1.64,.142,0xc3884c,5);
            b.box(i*2.82,3.45,sign*4.56,.12,1.26,.13,beam,3);
          }
          b.box(0,4.52,sign*4.56,14.57,.16,.16,beam,3);
          b.box(0,3.83,sign*4.56,14.57,.09,.09,beam,3);
          b.box(0,3.39,sign*4.57,14.96,.18,.54,tile,2);
        }
        b.box(sign*6.94,.1,0,.28,h,7.17,wall,store?3:4);
        if(!store){
          b.box(sign*7.13,h*.387,0,.12,1.31,1.58,beam,3);
          b.box(sign*7.201,h*.387+.12,0,.078,1.09,1.35,0x815632,5);
        }
        if(porch){
          for(const k of [-1,-.41,.41,1]){
            b.box(k*6.83,.1,sign*4.49,.218,h,.203,beam,3);
            b.box(k*6.83,.1,sign*4.49,.38,.48,.36,0x847563,1);
          }
          b.box(0,h-.67,sign*4.49,14.79,.29,.249,beam,3);
        }
      }
      if(shop){
        for(const s of [-1,1]){
          b.box(s*4.28,.23,4.56,4.26,.83,1.29,wood,3);
          for(const k of [-1,0,1])b.post(s*4.28+k*1.11,1.03,4.59,.34,k?.62:.84,k?0x8d512d:0xb7996c,7,.23,9);
          b.box(s*6.87,.1,6.474,.124,3.21,.134,dark,3);
        }
        b.quad([-7.08,3.28,6.63],[7.08,3.28,6.63],[7.08,3.86,3.53],[-7.08,3.86,3.53],0x8b5431,4);
        b.quad([-7.08,2.94,6.63],[7.08,2.94,6.63],[7.08,3.28,6.63],[-7.08,3.28,6.63],0x8b5431,4);
      }
      if(civic||loft||shop){
        for(const s of [-1,1])lantern(b,s*2.79,h-.98,4.78,.22);
      }
      if(!loft&&!store&&kind!==1){
        b.post(4.81,.19,4.16,.407,.73,0x8a4b31,9,.354,9);
        b.post(5.84,.19,4.31,.37,.83,0x8c603a,10,.48,3);
      }
    }else{
      b.quad([-1,.04,3.56],[1,.04,3.56],[1,2.97,3.56],[-1,2.97,3.56],0x402c1e,3);
      if(loft)b.box(0,3.11,0,14.49,.41,8.68,beam,3);
    }
    // A weathered plaster bargeboard on a gable. Corner roofs have
    // four sloping planes and the thatch hangs lower at its outer edge.
    const peak=h+height,step=detailed&&!straw?3:1;
    for(const s of [-1,1]){
      const side=(i,q)=>{
        const u=i/step;
        return [q*mix(span,ridge,u),h+height*(u*.65+u*u*.35),e*s*(1-u)];
      };
      for(let i=0;i<step;i++){
        b.quad(side(i,-1),side(i,1),side(i+1,1),side(i+1,-1),tile,mat,span*2,height*1.82/step,0,null,height*1.82*i/step);
        if(white||kind===0||shop){
          const a=side(i,s),c=side(i+1,s);
          b.tri([s*7,h-.05,0],a,c,wall,4);
          const l=side(i,-s),r=side(i+1,-s);
          b.tri([-s*7,h-.05,0],r,l,wall,4);
          if(detailed){
            b.beam(a,c,.109,beam,3);
            b.beam(l,r,.109,beam,3);
          }
        }
      }
      if(!white&&kind!==0&&!shop)b.tri([s*span,h,-e],[s*span,h,e],[s*ridge,peak,0],tone(tile,.82),mat);
      if(detailed){
        b.box(0,h-.22,s*e,span*2,.27,.26,straw?0x7c633d:dark,straw?13:3);
        b.quad([-span,h-.24,s*e],[span,h-.24,s*e],[span,h-.24,0],[-span,h-.24,0],dark,3);
        if(!straw)for(const k of [-1,1]){
          b.box(s*ridge,peak+.1,k*.09,.29,.33,.23,tile,2);
        }
      }
    }
    if(detailed)b.box(0,peak-.105,0,2*ridge+.57,.31,.46,straw?0x826342:kind===1?0x91846b:0x686457,mat);
    return b.geometry();
  }
  function houses(parent,kit,mat,homes){
    const helper=new T.Object3D(),buckets=Array.from({length:kit.length},()=>[]);
    const color=new T.Color();
    homes.forEach(h=>buckets[h.type].push(h));
    for(let kind=0;kind<buckets.length;kind++){
      const batch=buckets[kind];if(!batch.length)continue;
      const mesh=new T.InstancedMesh(kit[kind],mat,batch.length);
      mesh.castShadow=true;mesh.receiveShadow=true;mesh.userData.shared=true;
      batch.forEach((h,i)=>{
        helper.position.set(h.x,h.y??.23,h.z);helper.rotation.y=h.angle;
        helper.scale.set(h.w/14,h.h/4.68,h.d/7);helper.updateMatrix();
        mesh.setMatrixAt(i,helper.matrix);
        color.setRGB(h.light,h.light*.99,h.light*.93);
        mesh.setColorAt(i,color);
      });
      mesh.computeBoundingSphere();parent.add(mesh);
    }
  }


  // Sub-pixel lanterns need a visible halo when the camera pulls away.
  // One depth-tested draw per settlement, using the same clock as the window glass.
  function lanterns(parent,ctx,homes){
    const points=[];
    for(const h of homes){
      if(h.type===4||h.light<.88)continue;
      const d=h.d*.69,w=h.w*.196*(h.x>0?1:-1);
      const cos=Math.cos(h.angle),sin=Math.sin(h.angle);
      points.push(h.x+w*cos+d*sin,(h.y??.23)+h.h*.53,h.z+d*cos-w*sin);
    }
    if(!points.length)return;
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
    const material=new T.ShaderMaterial({
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      uniforms:{lamps:ctx.uniforms.lamps,clock:ctx.uniforms.clock,visibility:{value:new T.Vector2()}},
      vertexShader:`
        uniform float lamps,clock;
        uniform vec2 visibility;
        varying float power;
        void main(){
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
          float r=gl_Position.w;
          float phase=dot(position.xz,vec2(1.7,.3));
          power=lamps*(.77+.06*sin(clock*2.1+phase))*(1.-smoothstep(3.,14.,r))*smoothstep(.17,.42,r);
          power*=1.-smoothstep(visibility.x,visibility.y,r);
          gl_PointSize=clamp(18./max(.04,r),4.,30.);
        }`,
      fragmentShader:`
        varying float power;
        void main(){
          vec2 p=gl_PointCoord*2.-1.;
          float r=dot(p,p);
          float a=exp(-r*6.)*.48+exp(-r*45.)*.89;
          gl_FragColor=vec4(1.,.59,.19,power*a);
        }`
    });
    const sparks=new T.Points(geometry,material);
    sparks.onBeforeRender=()=>{
      const {near,far}=ctx.scene.fog;
      material.uniforms.visibility.value.set(near,far);
    };
    sparks.name='檐下灯火';sparks.userData.privateMaterial=true;
    parent.add(sparks);
    return sparks;
  }
  function clearGroup(parent){
    parent.removeFromParent();
    parent.userData.contact?.tex.dispose();
    parent.traverse(m=>{
      if(m.geometry&&!m.userData.shared)m.geometry.dispose();
      if(m.isInstancedMesh)m.dispose();
      if(m.userData.privateMaterial)m.material.dispose();
    });
  }
  function regional(t,p,ctx,style,rand,kit){
    const group=new T.Group(),b=new Batch(),homes=[];
    if(p.builders)p.builders.rampart(b,p,t,null,rand,true);
    else for(const {a,b:end} of p.walls){
      const angle=-Math.atan2(end[1]-a[1],end[0]-a[0]);
      const size=Math.hypot(end[1]-a[1],end[0]-a[0]);
      b.place((end[0]+a[0])/2,0,(end[1]+a[1])/2,angle);
      b.box(0,-3,0,size+2,16,13.1,style.wall,9,.91);
    }
    b.place(0,0,0);
    for(const e of p.walls)b.tri([0,.15,0],[e.a[0],.15,e.a[1]],[e.b[0],.15,e.b[1]],0x967e60,10);
    if(!p.builders)for(const area of p.districts){
      const w=Math.min(92,area.w*.61),d=Math.min(w*.53,area.d*.47);
      b.box(area.x,0,area.z,w,14,d,style.plaster,9);
      roof(b,area.x,14,area.z,w+12,d+11,Math.min(d*.5,16),style.tile,0);
    }
    const xCount=Math.ceil(Math.min(t.w*13,26)),zCount=Math.ceil(Math.min(t.d*18,37));
    for(let j=0;j<zCount;j++)for(let i=0;i<xCount;i++){
      const x=(i+.48-xCount*.5)*p.w*.9/xCount,z=(j+.48-zCount*.5)*p.d*.88/zCount;
      if(!p.inside(x,z)||rand()<.14)continue;
      homes.push({x,z,w:p.w/xCount*.56,d:p.d/zCount*.42,angle:0,h:6.3+rand()*5.1,type:p.builders?p.builders.household(t,rand):Math.floor(rand()*3),light:.65+.76*rand()});
    }
    b.mesh(group,ctx.mat);houses(group,kit,ctx.mat,homes);
    return group;
  }
  // A single-channel map of the footprints below the canopy. The mip
  // chain gathers nearby occluders at two radii independently of pitch.
  // The three channels share a single projection and mip chain. Red is
  // occlusion, green is spill from low lamps, blue is from upper galleries.
  // Reuse two small falloff profiles across all towns and building edits.
  const falloff=[];
  function pool(upper){
    if(falloff[upper])return falloff[upper];
    const stamp=document.createElement('canvas');
    stamp.width=stamp.height=64;
    const brush=stamp.getContext('2d'),fade=brush.createRadialGradient(32,32,0,32,32,32);
    for(const [r,k] of [[0,1],[.125,.9],[.25,.66],[.5,.24],[.75,.065],[1,0]]){
      fade.addColorStop(r,upper?'rgba(0,0,255,'+k+')':'rgba(0,255,0,'+k+')');
    }
    brush.fillStyle=fade;brush.fillRect(0,0,64,64);
    return falloff[upper]=stamp;
  }
  function contactMap(plan,land){
    const m=277,ex=land?(land.turn%2?land.height:land.width)*land.step/2+18:0;
    const ez=land?(land.turn%2?land.width:land.height)*land.step/2+18:0;
    const w=Math.max(plan.w+2*m,land?2*(Math.abs(land.origin.x)+ex):0);
    const south=Math.max(plan.d*.5+m,land?land.origin.z+ez:0);
    const north=Math.max(plan.d*.5+m,land?-land.origin.z+ez:0);
    const d=north+south,centerZ=(south-north)*.5;
    const scale=Math.min(2048/Math.max(w,d),1.38);
    const canvas=document.createElement('canvas');
    canvas.width=Math.round(w*scale);canvas.height=Math.round(d*scale);
    const g=canvas.getContext('2d',{alpha:false});
    g.fillStyle='#f00';
    const ox=canvas.width*.5,oz=canvas.height*.5-centerZ*scale;
    // Composite after the occluders so posts do not erase their own pool.
    const lamps=[];
    function light(x,y,z,r,power){lamps.push([x,y,z,r,power])}
    function illuminate(homes){
      g.save();g.setTransform(scale,0,0,scale,ox,oz);g.globalCompositeOperation='lighter';
      for(const [x,y,z,r,power] of lamps){
        if(y>17)continue;
        g.globalAlpha=power;
        g.drawImage(pool(+(y>6)),x-r,z-r,2*r,2*r);
      }
      lamps.length=0;
      // Match the door axes, intensity and shutters in the instanced mesh.
      // These elongated pools stop just past the walks on either side.
      for(const h of homes){
        if(h.type>=palette.length||h.light<.807)continue;
        const c=Math.cos(h.angle),s=Math.sin(h.angle);
        g.setTransform(scale*c,-scale*s,scale*s,scale*c,ox+h.x*scale,oz+h.z*scale);
        g.globalAlpha=(h.type===4?.15:.39)*h.light;
        for(const side of [-1,1])g.drawImage(pool(0),-h.w*.71,side*(h.d*.5+.35)-5,h.w*1.42,10);
      }
      g.restore();
    }
    function rect(x,z,w,d,c,s,a){
      g.setTransform(scale*c,-scale*s,scale*s,scale*c,ox+x*scale,oz+z*scale);
      g.globalAlpha=a;
      g.fillRect(-w*.5-.39,-d*.5-.39,w+.78,d+.78);
    }
    function mark(homes,trees){
      for(const o of homes)rect(o.x,o.z,o.w*1.045,o.d*1.087,Math.cos(o.angle),Math.sin(o.angle),.965);
      g.setTransform(scale,0,0,scale,ox,oz);
      g.globalAlpha=.467;
      for(const o of trees){
        g.beginPath();g.arc(o.x,o.z,o.h*(o.pine?.187:.327),0,pi*2);g.fill();
      }
    }
    function bake(homes,trees){
      mark(homes,trees);
      illuminate(homes);
      const tex=new T.CanvasTexture(canvas);
      tex.flipY=false;
      const result={tex,w,d,centerZ,lod:Math.max(.125,Math.log2(scale*3.01))};
      if(land){
        // Save the original city once. Do not redraw its thousands of roofs
        // or retain the footprints of a demolished courtyard after an edit.
        const base=document.createElement('canvas');
        base.width=canvas.width;base.height=canvas.height;
        base.getContext('2d').drawImage(canvas,0,0);
        let previous;
        result.refresh=parcels=>{
          if(!parcels||previous===parcels)return;
          previous=parcels;
          g.resetTransform();g.globalAlpha=1;g.drawImage(base,0,0);
          mark(parcels.homes,parcels.trees);
          for(const r of parcels.feet)rect(...r);
          illuminate(parcels.homes);
          tex.needsUpdate=true;
        };
      }
      return result;
    }
    return {rect,bake,light};
  }
  // Keep each seeded build in one iterator so yielding during launch never
  // changes the random sequence, the roads, or the order of building parts.
  function* city(t,p,ctx,style,rand,catalog){
    const group=new T.Group(),b=new Batch(),trees=[],flags=[],smoke=[],homes=[];
    ctx.water?.registerCity(t,p);
    const land=t.id===ctx.game.liveLand?.cityId?ctx.game.liveLand:null;
    b.ground=contactMap(p,land);
    const rng=random(419*t.id+322);
    function tree(x,z,h,y=.16){trees.push({x,y,z,h,pine:rng()<.14})}
    function plant(x,z,h){
      if(!p.ponds.some(o=>o.blocked(x-o.x+o.ox,z-o.z+o.oz,1,1)))tree(x,z,h);
    }
    function home(x,z,w,d,h,type,angle=0,y=.23){
      if(p.builders&&type<HanEastern.pit)type=p.builders.household(t,rng);
      homes.push({x,y,z,w,d,h,type,angle,light:.70+rng()*.53});
    }
    function flag(b,x,y,z,w,h){
      const [u,r,v]=b.transform(x,y,z);
      flags.push({x:u,y:r,z:v,w,h,id:t.id,angle:Math.atan2(b.b,b.a)});
    }
    wards(b,p,t,style,rand,plant,home,smoke,land);
    yield .15;
    if(p.builders){
      p.builders.precincts(b,p,t,plant,home,smoke,flag,rand);
      p.builders.rampart(b,p,t,flag,rand);
    }else{
      for(const a of p.districts)precinct(b,a,t,style,rand,plant,home,flag);
      HanHeritage.pools(b,p,style,random(t.id*444+87),tree,{pavilion,lantern,staircase});
      HanHeritage.corridor(b,t,p,style,rand,plant,{pavilion,lantern});
      walls(b,p,t,style,rand,flag);
    }
    yield .3;
    HanCanals.build(b,p,t,style,plant,home,{lantern,pavilion,market,roof});
    yield .4;
    HanSettlements.suburbs(ctx.geo,t,p,b,tree,home,market,land);
    if(land){
      // Keep the lots and their short entrances clear without altering the
      // random sequence (or moving any existing building in the old city).
      for(let i=trees.length-1;i>=0;i--){
        const tree=trees[i];
        if(land.vacant.some(o=>{
          const dx=tree.x-o.x,dz=tree.z-o.z;
          const u=o.side%2?dz:dx,v=(o.side%2?dx:dz)*(o.side<2?1:-1);
          return Math.max(Math.abs(dx),Math.abs(dz))<o.w/2+1.1||Math.abs(u)<3&&v>0&&v<o.front;
        }))trees.splice(i,1);
      }
    }
    yield .5;
    if(!p.builders)HanCourts.inscriptions(group,b,t,p);
    group.userData.contact=b.ground.bake(homes,trees);
    b.mesh(group,ctx.mat);
    yield .6;
    const groves=ctx.foliage.plant(group,trees,337+t.id);
    const outer=new T.Group(),inner=new T.Group();
    houses(outer,catalog.low,ctx.mat,homes);
    const lights=lanterns(group,ctx,homes);
    group.add(outer,inner);
    const extras=root.HanTraffic?.urban?.(ctx,t,p,group,flags,smoke,b.footpaths);
    let qx=Infinity,qz=Infinity;
    group.userData.tick=(time,x,z,span)=>{
      groves?.(x,z);
      if(lights)lights.visible=ctx.uniforms.lamps.value>.04&&span<9;
      const detailed=span<.82;
      if(detailed&&(Math.abs(qx-x)>.176||Math.abs(qz-z)>.176)){
        qx=x;qz=z;
        while(inner.children.length)clearGroup(inner.children[0]);
        const local=[],distant=[];
        for(const item of homes){
          (Math.max(Math.abs(item.x-x*1000),Math.abs(item.z-z*1000))<Math.min(376,span*670+143)?local:distant).push(item);
        }
        houses(inner,catalog.low,ctx.mat,distant);houses(inner,catalog.high,ctx.mat,local);
      }
      if(outer.visible===detailed)ctx.renderer.shadowMap.needsUpdate=true;
      outer.visible=!detailed;inner.visible=detailed;
      extras?.(time,x,z,span);
    };
    group.userData.houseCount=homes.length;
    return group;
  }


  function install(ctx){
    const {scene,view,geo}=ctx;
    const catalog={low:[],high:[]},cache=new Map(),plans=geo.towns.map(t=>HanPlans.plan(t));
    for(let i=0;i<palette.length;i++){
      catalog.low.push(tenement(i,false));catalog.high.push(tenement(i,true));
    }
    ctx.foliage=HanForests.install(ctx);
    const exterior=root.HanSettlements?.install?.(ctx,catalog);
    let frame=0,currentCount=0;
    function* update(time){
      frame++;
      const {width,x,z}=view;
      let recast=false;
      let best=Infinity;
      const {contact,contactCenter,contactScale}=ctx.uniforms;
      contactScale.value.w=0;
      contact.value=null;
      currentCount=0;
      if(width<167)for(const t of geo.towns){
        const dx=x-t.x,dz=z-t.z;
        const d=geo.townDistance(t,x,z);
        if(d>width*(ctx.pitch<.35?2.7:1.39)+.89)continue;
        const full=width<Math.max(10,Math.max(t.w,t.d)*3.8)&&d<width*1.33+.89;
        const key=(full?'town':'seat')+t.id;
        let node=cache.get(key);
        const active=full&&ctx.game.liveLand?.cityId===t.id;
        const clearance=active&&ctx.game.liveLand.clearance;
        // Most edits only affect streamed terrain. Keep the baked walls,
        // towers and wards until an actual roadside house changes.
        if(node&&(node.active!==active||active&&node.clearance!==clearance&&
            node.plan.approaches.some(([u,v,masked])=>!!clearance?.near(u,v,11)!==masked))){
          clearGroup(node.group);cache.delete(key);node=null;
        }
        if(!node){
          const p=plans[t.id],style=styleFor(t);
          if(p.builders){
            const end=p.western?HanWestern.last:HanEastern.cottage;
            for(let kind=catalog.low.length;kind<=end;kind++)for(const detailed of [false,true]){
              const b=new Batch(),builder=kind<HanWestern.first?HanEastern:HanWestern;
              builder.dwelling(b,kind,detailed);
              catalog[detailed?'high':'low'].push(b.geometry());
            }
          }
          const rand=random(1759*t.id+973);
          const group=full?yield* city(t,p,ctx,style,rand,catalog):regional(t,p,ctx,style,rand,catalog.low);
          group.name=t.name;group.rotation.y=t.angle;
          group.scale.setScalar(.001);group.position.set(t.x,0,t.z);
          scene.add(group);recast=true;
          node={full,group,plan:p,last:0,active};
          cache.set(key,node);
        }
        node.clearance=clearance;
        const group=node.group;
        if(!group.visible)recast=true;
        group.visible=true;node.last=frame;
        group.position.y=geo.surface(t.x,t.z);
        if(full&&d<best){
          const ao=group.userData.contact;
          ao.refresh?.(ctx.parcelShadows);
          contactCenter.value.set(t.x+.001*t.si*ao.centerZ,t.z+.001*t.co*ao.centerZ,t.co,t.si);
          contactScale.value.set(1000/ao.w,1000/ao.d,group.position.y,ao.lod);
          contact.value=ao.tex;best=d;
        }
        group.userData.tick?.(time,dx*t.co-dz*t.si,dz*t.co+dx*t.si,width);
        currentCount+=group.userData.houseCount||0;
      }
      const unseen=[[],[]];
      for(const [k,v] of cache){
        if(v.last===frame)continue;
        if(v.group.visible)recast=true;
        v.group.visible=false;unseen[+v.full].push([v.last,k,v.group]);
      }
      for(const [i,list] of unseen.entries()){
        list.sort((a,b)=>b[0]-a[0]);
        for(const [,key,group] of list.slice(i?1:7)){
          if(i){
            const {plan}=cache.get(key);
            delete plan.suburb;delete plan.stalls;delete plan.approaches;delete plan.streets;delete plan.wards;
          }
          clearGroup(group);cache.delete(key);
        }
      }
      if(recast){ctx.renderer.shadowMap.needsUpdate=true;ctx.mirror.invalidate(true)}
      yield .7;
      if(exterior)yield* exterior.update(time);
    }
    return {update,plans,cache,catalog,get houseCount(){return currentCount}};
  }
  root.HanCities={install,houses,lanterns,clearGroup,tenement,roof,pavilion,market,dwelling,styles,gatehouse,lantern,staircase,streetPlan,styleFor};

})(window,THREE);
