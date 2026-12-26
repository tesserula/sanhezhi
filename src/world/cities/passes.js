// SPDX-License-Identifier: MPL-2.0
/* Passes and the gallery road are scenery along the routes, not separate
 * city possessions. Position and elevation use the same projected survey
 * grid as a moving camera. All construction dimensions below are metres. */
(function(root,T){
  'use strict';
  const {random,mix,smooth}=HanWorld;
  const {Batch,tone}=HanArt;
  const pi=Math.PI,cedar=0x694025,dark=0x493021,brick=0x7b6e59;
  // [rank, opening block width, reaches on either side, wall thickness,
  // setback to the secondary courts, stone base, roof and earth palette]
  const sites={
    剑门:[3,23,123,107,7.8,0,true,0],
    虎牢关:[4,29,213,268,10.73,58,false,1],
    秦函谷关:[2,24,142,186,11.31,0,false,1],
    潼关:[4,32,289,384,12.85,78,true,1],
    阳平关:[3,26,192,287,9.4,48,false,0],
    汉函谷关:[4,29,278,334,21.9,94,false,1],
    武关:[2,23,214,141,8.82,0,true,3]
  };


  // Build one continuous, irregular rock surface. The lower and upper
  // edges return into the DEM instead of leaving the end of a mesh visible.
  function face(b,rand,path,side,ground,trees){
    let previous=null;
    const profile=[
      [-.72,1.07],[-.42,.81],[-.22,.43],[-.13,.187],[-.081,.132],[-.02,.026],
      [.02,0],[.15,-.09],[.169,-.173],[.18,-.171],[.30,-.186],[.445,-.149],
      [.49,-.286],[.511,-.34],[.65,-.372],[.85,-.448],[.913,-.52],
      [1,-.686],[.97,-.803],[.68,-1.07],[.18,-1.74],[-.37,-1.95]
    ];
    const f=HanWorld.noise;
    for(const {x,z,base,reach,span,rise} of path){
      const row=[],skew=f(z*.063,side*23.2),joint=Math.abs(f(z*.161,side*72.4));
      for(let j=0;j<profile.length;j++){
        const [v,u]=profile[j],d=span*Math.abs(v);
        const cut=(skew*.074+joint*.071)*span;
        const crack=f((z+v*7.4)*.073,v*5.2)*d*.221+rand()*d*.052;
        const jog=(rand()-.5)*Math.min(1.92,d*.223);
        const forward=u*span+cut*Math.min(1,Math.abs(v)*3.1)+crack;
        const xx=x+side*forward,zz=z+jog;
        const h=v<0?base+v*reach:base+v*rise;
        let y=h+rand()*.24+d*.081*skew+f(z*.042-v,j*.462)*d*.13;
        if(j===0||j===profile.length-1)y=Math.min(y,ground(xx,zz)-3);
        if(j>17)y=Math.min(y,mix(h,ground(xx,zz)-3,smooth(17,21,j)));
        const point=[xx,y,zz];
        row.push(point);
        if(j&&previous){
          const a=row[j-1],m=previous[j],q=previous[j-1];
          const lum=.88+.08*skew+.17*rand()+.083*Math.sin(j*4.2);
          const tint=tone(j<5||j===9||j===13?0x7b7c78:0x999792,lum);
          if(j>17&&j<20)b.quad(a,q,m,point,tone(0x5c6743,.81+rand()*.24),10);
          else if(rand()<.5){
            b.tri(a,q,point,tint,15);b.tri(point,q,m,tone(tint,.92+rand()*.147),15);
          }else{
            b.tri(a,q,m,tint,15);b.tri(m,point,a,tone(tint,.92+rand()*.166),15);
          }
        }
        if((j===17||j===18||j===12||j===8&&rand()<.23)&&rand()<.52&&y>ground(xx,zz)-1.7){
          const h=1.6+Math.pow(rand(),2.29)*(j>=17?12.7:5.83);
          trees.push({x:xx,z:zz,y:y-h*.167,h,pine:rand()<.73});
        }
      }
      previous=row;
    }
  }
  function cleft(b,o,ground,trees,rand,sections){
    const blade=o.name==='剑门',n=233;
    for(const sign of [-1,1]){
      const path=[];
      const phase=rand()*19;
      for(let q=-n;q<=n;q++){
        const z=q*1.247;
        const lift=HanWorld.noise(z*.024,phase)*17.3+HanWorld.noise(z*.119,phase+3)*5.73;
        const x=sign*((blade?48:66)+Math.max(z*.68,-z*.29)+.46*lift+7.1*Math.sin(z*.038+phase));
        const y=ground(x,z),rise=(blade?65:32)+6.47*Math.sin(z*.046)+lift;
        const weight=(1-smooth(.31,1,Math.abs(q/n)))*(blade?1:.82);
        path.push({x,z,base:y-2,reach:23,span:(blade?24:18)*weight+7,rise:Math.max(1,rise)*weight});
      }
      face(b,rand,path,-sign,ground,trees);
      sections.push({path,side:-sign});
    }
  }
  function buildGate(ctx,o,group,sections){
    const {geo}=ctx,{gatehouse,pavilion,styles,lantern,roof}=HanCities;
    const [rank,size,west,east,thick,inner,stone,palette]=sites[o.name];
    const style=styles[palette],color=style.wall,rand=random(39751+o.i*5141);
    const town=geo.nearest(o.x,o.z),seat={id:town.id,rank,name:o.name};
    const b=new Batch(),trees=[],flags=[],streets=[],h=6.35+rank*1.14;
    const co=Math.cos(o.heading),si=Math.sin(o.heading),base=geo.elevation(o.x,o.z);
    const ground=(x,z)=>1.18*(geo.elevation(o.x+.001*(x*co+z*si),o.z+.001*(z*co-x*si))-base);
    const tall=(x,z,height,pine=false)=>{
      trees.push({x,z,y:ground(x,z)-.62,h:height,pine});
    };
    function flag(b,x,y,z,w,h){
      const [u,r,v]=b.transform(x,y,z);
      flags.push({x:u,y:r,z:v,w,h,id:town.id,angle:Math.atan2(b.b,b.a)});
    }
    const set=()=>b.place(0,0,0);
    gatehouse(b,style,size,h,rank,false,rand,flag);
    // The camera may approach from either end of the road.
    const entrances=[{x:0,z:0,angle:0,name:o.name},{x:0,z:0,angle:pi,name:o.name}];
    HanCourts.inscriptions(group,b,seat,{gates:entrances,districts:[]});
    set();
    const low=stone?0x726556:0x806e57;
    function watch(x,z,level,w,yaw,large=false){
      const H=large?7.76:5.37;
      b.place(x,level,z,yaw);
      b.box(0,-6,0,w+1.47,H+6,w+1.47,low,stone?1:9,.853);
      b.box(0,H-.42,0,w,.49,w,brick,1);
      b.box(0,H+.07,0,w+.34,.41,w+.34,0xab9e87,1);
      pavilion(b,0,H+.48,0,w*.798,w*.607,large?5.3:4.17,style,1);
      for(const s of [-1,1]){
        b.box(s*w*.448,H+1.43,0,.141,.194,w,cedar,3);
        for(let i=-2;i<=2;i++)b.post(s*w*.448,H+.3,i*w*.214,.114,1.36,dark,5,.11,3);
      }
    }
    // Step the ramparts up the terrain in short lengths. The footing
    // follows the lowest corner and the crest follows the highest.
    function wall(x,z,X,Z,depth,level){
      const length=Math.hypot(X-x,Z-z),yaw=-Math.atan2(Z-z,X-x);
      const count=Math.ceil(length/5.16),step=length/count;
      const sn=Math.sin(yaw)*depth*.49,cs=Math.cos(yaw)*depth*.49;
      for(let i=0;i<count;i++){
        const u=mix(x,X,(i+.5)/count),v=mix(z,Z,(i+.5)/count);
        const g=ground(u,v),a=ground(u+sn,v+cs),c=ground(u-sn,v-cs);
        const floor=Math.min(g,a,c)-4.91;
        const top=Math.max(g,a,c)+level+.32*Math.sin(u*.298)+.22*Math.cos(u*.183);
        b.place(u,0,v,yaw);
        b.box(0,floor,0,step+.18,top-floor,depth,tone(color,.978+rand()*.043),stone?1:9);
        b.box(0,floor,0,step+.4,Math.max(1,g-floor+1.87),depth+1.41,low,1);
        b.box(0,top-.36,0,step+.23,.399,depth+.3,brick,1);
        for(const sign of [-1,1]){
          const edge=sign*(depth*.5-.37);
          b.box(0,top,edge,step+.21,.831,.794,color,9);
          b.box(0,top+.83,edge,step+.19,.15,.91,low,1);
          if(sign>0||rank>3)for(let j=0;j<2;j++){
            b.box(step*(j-.5)*.5,top+.89,edge,step*.321,.82,.76,tone(color,.93),9);
            b.box(step*(j-.5)*.5,top+1.71,edge,step*.336,.132,.91,brick,1);
          }
        }
      }
    }
    for(const s of [-1,1]){
      const length=s<0?west:east;
      const points=[[s*(size*.5-.41),0],[s*39,0]];
      for(let x=78;x<length+32;x+=27+rand()*29){
        const last=points.at(-1);
        const offset=Math.sin(x*.036+s*4)*13+rand()*8-4;
        points.push([s*Math.min(x,length),mix(last[1],offset,.693)]);
        if(x>=length)break;
      }
      for(let j=1;j<points.length;j++){
        const [u,v]=points[j-1],[x,z]=points[j];
        wall(u,v,x,z,thick,j===1?h*.878:h*.688);
        if(j===points.length-1||j===2&&rank>2||j===4){
          watch(x,z,ground(x,z),Math.min(18,thick+4.47),-Math.atan2(z-v,Math.abs(x-u))*s,rank>3);
        }
      }
      if(inner){
        const x=s*(inner*.807+16);
        wall(x,0,x,-inner,6.74,4.77);
        wall(x,-inner,s*6,-inner,6.74,4.77);
        watch(x,-inner,ground(x,-inner),11.67,0);
        streets.push({x:s*8.1,z:-inner*.5,yaw:0,length:inner-16,width:4.95});
        // A narrow passage separates the lodging courts from the grain stores.
        const yardRandom=random(o.i*913+421+s),end=Math.abs(x)-9.82;
        for(let j=0;j<Math.floor((inner-11)/16);j++){
          const u=s*(end-1.2*yardRandom()),v=-15.5-j*15.94;
          b.place(u,ground(u,v),v,-s*pi/2);
          b.box(0,-3.41,0,13.61,3.85,9.69,brick,1,.94);
          pavilion(b,0,.44,0,12.2,8.3,4.37+yardRandom()*.57,style,1);
          tall(u-s*9.26,v+4.19,7.7+yardRandom()*7,yardRandom()<.26);
        }
        if(inner>=58){
          for(let k=0;k<(inner-44)/11.2;k++){
            if(50+k*11>inner-6)break;
            for(let j=0;j<(end>60?3:2);j++){
              const u=s*(19.3+12.71*j),v=-50-k*11;
              b.place(u,ground(u,v),v,yardRandom()*.38);
              b.post(0,-3.12,0,4.29,3.43,brick,12,3.99,1);
              HanQuarter.store(b,0,0,6.79,4.24+yardRandom(),yardRandom()>.5?0x927045:0x856542);
            }
          }
        }
      }
      // Roadside courtyards and staging sheds.
      for(const k of [-1,1]){
        const w=k===1?17.4:19.4,z=k*25.1,x=s*(k===1?24.7:26.8);
        const y=ground(x,z);
        b.place(x,y,z,-s*pi/2);
        b.box(0,-1.71,0,w+3.7,2.34,13.24,brick,1,.94);
        if(k<0){
          pavilion(b,0,.63,0,w,9.33,5.71,style,1);
          b.box(0,.36,7,w+1,.33,3,0x8b7660,1);
        }else{
          for(let j=-2;j<=2;j++)for(const v of [-3.66,3.66])
            b.post(w*j*.221,.52,v,.198,4.08,cedar,7,.176,3);
          roof(b,0,4.54,0,w+3,11.33,3.16,style.tile,1,style.trim);
          b.box(0,.59,-3.66,w*.85,3.96,.32,0x8c7354,3);
          for(let j=-2;j<=2;j++)b.post(w*j*.189,.63,-1.66,.917,1.54+rand()*.86,0x92774d,7,.85,4);
        }
        for(const dx of [-.381*w,.381*w]){
          b.box(dx,.61,5.33,.212,3.394,.217,cedar,3);
          b.box(dx,3.91,5.41,.196,.18,1.53,dark,3);
          lantern(b,dx,3.28,6.036,.32);
        }
        for(let j=0;j<12;j++){
          const u=s*(35.36+rand()*9.7),v=k*(13.1+rand()*26.77);
          if(inner&&k<0&&Math.abs(u)>inner*.81+8)continue;
          tall(u,v,4.84+rand()*13.4,rand()<.464);
        }
      }
      if(rank>=3&&o.name!=='汉函谷关'){
        b.place(s*13.6,ground(s*13.6,35),35);
        b.box(0,-1,0,4.48,5.61,4.48,stone?brick:color,stone?1:9,.71);
        b.box(0,4.61,0,4.04,.32,4.04,dark,3);
        pavilion(b,0,4.93,0,3.4,3.55,2.42,style,1);
      }
    }
    if(o.name==='汉函谷关'){
      for(const s of [-1,1]){
        const x=s*13.6,z=46;
        b.place(x,ground(x,z),z);
        b.box(0,-4,0,7.21,14.9,6.32,color,9,.69);
        b.box(0,10.9,0,6.39,.89,5.41,brick,1);
        pavilion(b,0,11.74,0,5.14,4.208,3.71,style,1);
      }
    }
    set();
    HanQuarter.cart(b,9.37,20,-.147,rand);
    HanQuarter.cart(b,-11.123,-23.2,.114,rand);
    set();
    if(rank>2)HanQuarter.well(b,-13.02,15.36,style,roof);
    if(o.name==='剑门'||o.name==='武关')cleft(b,o,ground,trees,rand,sections);
    b.mesh(group,ctx.mat);
    ctx.foliage.plant(group,trees,o.i+4522);
    streets.push({x:0,z:52,yaw:0,length:55,width:9.2});
    for(const s of [-1,1])streets.push({x:s*13,z:21,yaw:0,length:22,width:3});
    const plan={spans:[],ponds:[],canals:[],streets,stalls:[],districts:[],gates:[entrances[0]],ground:(x,z)=>ground(x,z)+.09};
    return HanTraffic.urban(ctx,seat,plan,group,flags,[]);
  }


  // Sample a curve on the west bank of the Bao. Each trestle is fixed
  // into the cliff and its deck is joined to its neighbours in 3D.
  function plankRoad(ctx,o,group,sections){
    const {geo}=ctx,{lantern,roof,styles}=HanCities;
    const b=new Batch(),rand=random(527),p=geo.river(o.x,o.z),base=geo.elevation(o.x,o.z);
    const ground=(x,z)=>(geo.elevation(o.x+x*.001,o.z+z*.001)-base)*1.18;
    const points=[],trees=[];
    const stride=4.2;
    for(let j=-111;j<=111;j++){
      const d=j*stride,q=p.line.sample(p.s+d*.001);
      const z=(q.z-o.z)*1000,y=(542-base)*1.18+22.6-d*.013+1.14*Math.cos(d*.022);
      const bank=(q.x-o.x)*1000;
      const x=bank-55.2-Math.sin(d*.031)*4.73+2.63*Math.sin(d*.061);
      points.push({x,z,y,bank});
    }
    for(let k=0;k<5;k++)for(let i=1;i<points.length-1;i++){
      const p=points[i];
      p.x=(points[i-1].x+p.x*2+points[i+1].x)*.25;
    }
    for(let i=0;i<points.length;i++){
      const q=points[i],r=points[i+1];
      const {x,z,y}=q;
      const w=2.05;
      if(r){
        const A=[x-w,y,z],B=[x+w,y,z],C=[r.x+w,r.y,r.z],D=[r.x-w,r.y,r.z];
        const low=v=>[v[0],v[1]-.29,v[2]];
        b.quad(A,D,C,B,tone(0x926943,.85+rand()*.26),3);
        b.quad(B,C,low(C),low(B),dark,3);
        b.quad(low(B),low(C),low(D),low(A),cedar,3);
        for(let j=1;j<13;j++){
          const u=j/13,along=mix(z,r.z,u),h=mix(y,r.y,u),dx=mix(x,r.x,u);
          b.box(dx,h+.004,along,4.103,.014,.027,dark,3);
        }
        for(const level of [.51,1.18])
          b.beam([x+w-.14,y+level,z],[r.x+w-.14,r.y+level,r.z],.127,cedar,3);
        for(const u of [-1.76,-.56,1.37]){
          b.beam([x+u,y-.48,z],[r.x+u,r.y-.48,r.z],.39,dark,3);
        }
      }
      b.post(x+w-.14,y-.74,z,.136,2.18,cedar,7,.128,3);
      b.box(x+.94,y-.89,z,3.18,.29,.36,dark,3);
      b.box(x-3.91,y-1.09,z,13.41,.48,.46,cedar,3);
      b.beam([x-8.4,y-11.2,z],[x+1.71,y-.88,z],.39,0x66442c,3);
      b.beam([x-3.8,y-7.9,z],[x+.36,y-.88,z],.331,dark,3);
      if(i%2===0)b.box(x+1.31,y-16,z,.44,15.4,.43,cedar,3);
      if(i%8===0){
        b.post(x+1.83,y+.84,z,.121,2.21,cedar,7,.104,3);
        b.box(x+2.25,y+2.96,z,1.32,.166,.19,dark,3);
        lantern(b,x+2.65,y+2.44,z,.29);
      }

      if(i%62===15){
        // Timber rest houses on wider shelves, open toward the river.
        const xx=x-5.56;
        b.place(xx,y,z,pi/2);
        b.box(0,-6.74,0,14.17,6.86,10.93,brick,1,.93);
        for(const side of [-1,1])for(const u of [-5.93,-1.96,1.96,5.93]){
          b.post(u,0,side*4.17,.174,4.04,cedar,7,.153,3);
        }
        roof(b,0,4.04,0,15.51,11.28,4.16,styles[0].tile,1,styles[0].trim);
        b.place(0,0,0);
      }
    }
    const trace=[];
    for(let i=1;i<points.length;i++){
      const a=points[i-1],p=points[i];
      for(let j=0;j<3;j++){
        const r=j/3,x=mix(a.x,p.x,r),base=mix(a.y,p.y,r),z=mix(a.z,p.z,r);
        const peak=35+16.13*Math.cos(z*.031)+HanWorld.noise(z*.043,2.37)*22.37;
        const w=1-smooth(327,456,Math.abs(z));
        trace.push({x:x-4.1-rand()*.92,z,base,reach:43,span:15+w*5,rise:peak*w+9});
      }
    }
    face(b,rand,trace,1,ground,trees);
    sections.push({path:trace,side:1,deck:true});
    b.mesh(group,ctx.mat);ctx.foliage.plant(group,trees,17805);
    return HanTraffic.crowd(ctx,o,{boardwalk:points,spans:[],gates:[],districts:[],streets:[],stalls:[]},group);
  }
  function install(ctx){
    const posts=ctx.geo.vistas.filter(a=>a.heading!=null),cache=new Map();
    function ensure(o){
      if(cache.has(o))return cache.get(o);
      const group=new T.Group(),sections=[];
      group.name=o.name;
      group.rotation.y=o.name==='褒斜道'?0:o.heading;
      group.position.set(o.x,ctx.geo.surface(o.x,o.z),o.z);
      group.scale.setScalar(.001);
      const tick=(o.name==='褒斜道'?plankRoad:buildGate)(ctx,o,group,sections);
      ctx.scene.add(group);ctx.renderer.shadowMap.needsUpdate=true;
      const entry={group,tick,sections};
      cache.set(o,entry);
      return entry;
    }
    // A projection through the survey grid alone would let the orbit camera
    // slip behind the near bank. Reuse the section cuts from the rock mesh.
    function clearance(x,z,width){
      if(width>1.6)return;
      const o=posts.find(p=>Math.abs(p.x-x)<width+1&&Math.abs(p.z-z)<width+1);
      if(!o||!['武关','剑门','褒斜道'].includes(o.name))return;
      const {group,sections}=ensure(o);
      const si=Math.sin(group.rotation.y),co=Math.cos(group.rotation.y);
      const center=ctx.geo.surface(o.x,o.z);
      return (u,v,alt,focus=false)=>{
        const a=1000*((u-o.x)*co-(v-o.z)*si),d=1000*((v-o.z)*co+(u-o.x)*si);
        for(const {path,side,deck} of sections){
          if(d<path[0].z||d>path.at(-1).z)continue;
          let lo=0,hi=path.length-1;
          while(hi-lo>1){
            const m=(lo+hi)>>1;
            if(path[m].z<d)lo=m;else hi=m;
          }
          const p=path[lo],q=path[hi],t=(d-p.z)/(q.z-p.z);
          const x=mix(p.x,q.x,t),y=mix(p.base,q.base,t),span=mix(p.span,q.span,t);
          const into=(x-a)*side/span;
          if(deck){
            const reach=1.-smooth(5,48,Math.abs(x+4.55-a));
            alt=mix(alt,Math.max(alt,center+.001*y),reach);
          }
          const gain=smooth(focus?.044:-.06,.44,into)*(1-smooth(.87,1.94,into));
          if(gain>0)alt=mix(alt,Math.max(alt,center+.001*(y+mix(p.rise,q.rise,t)*1.17+3)),gain);
        }
        return alt;
      };
    }
    function update(time){
      const {x,z,width}=ctx.view;
      for(const o of posts){
        const gap=Math.hypot(o.x-x,o.z-z);
        let entry=cache.get(o);
        if(width>8||gap>width*1.82+.61){
          if(entry&&entry.group.visible){
            entry.group.visible=false;ctx.renderer.shadowMap.needsUpdate=true;
          }
          if(entry&&(gap>17||width>36)){HanCities.clearGroup(entry.group);cache.delete(o)}
          continue;
        }
        if(!entry)entry=ensure(o);
        const {group,tick}=entry;
        if(!group.visible)ctx.renderer.shadowMap.needsUpdate=true;
        group.visible=true;group.position.y=ctx.geo.surface(o.x,o.z);
        group.scale.y=.001*ctx.geo.exaggeration/1.18;
        const angle=group.rotation.y;
        tick?.(time,(x-o.x)*Math.cos(angle)-(z-o.z)*Math.sin(angle),
          (x-o.x)*Math.sin(angle)+(z-o.z)*Math.cos(angle),width);
      }
    }
    return {posts,update,cache,clearance};
  }
  root.HanPasses={install};

})(window,THREE);
