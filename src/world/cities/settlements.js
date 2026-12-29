// SPDX-License-Identifier: MPL-2.0
/* Stream rural buildings and vegetation in kilometre cells. World-space
 * seeds preserve villages and orchards when the player changes province. */
(function(root,T){
  'use strict';
  const {random,noise,clamp,smooth,mix}=HanWorld;
  const {Batch,tone}=HanArt;
  const cell=1.18;
  const key=(i,j)=>j*65536+i;
  function occupied(plots,x,z,r=.013){
    if(!plots?.size)return false;
    const i=Math.floor(x*45),j=Math.floor(z*45),n=Math.ceil(r*45);
    for(let a=i-n;a<=i+n;a++)for(let k=j-n;k<=j+n;k++){
      const list=plots.get(key(a,k));
      if(list)for(const [u,v] of list)if((x-u)**2+(z-v)**2<r*r)return true;
    }
    return false;
  }

  // Take evenly spaced lots along each approach, leaving gaps for tracks,
  // flood-prone ground, bridgeheads and neighbouring gates. Keep this part
  // of the settlement at the same LOD as the wall across the street.
  function suburbs(geo,t,plan,b,tree,home,market,land){
    const plots=new Map(),rand=random(927*t.id+15419),rank=t.rank;
    const uv=(x,z)=>[(x-t.x)*t.co-(z-t.z)*t.si,(z-t.z)*t.co+(x-t.x)*t.si];
    const entrances=plan.gates.map(g=>({gx:g.x*.001,gz:g.z*.001,side:g.side}));
    const neighboring=geo.towns.filter(q=>q!==t&&Math.hypot(q.x-t.x,q.z-t.z)<7.4);
    const bridges=geo.crossings.filter(q=>Math.hypot(q.x-t.x,q.z-t.z)<6.8);
    plan.suburb=plots;
    plan.stalls=[];
    plan.approaches=[];
    function allot(x,z,yaw,shop,wing){
      if(occupied(plots,x,z,.0172)||geo.road(x,z,.0125)||geo.shore(x,z)<.023)return;
      const margin=geo.townDistance(t,x,z);
      if(margin<.056+plan.moat*.001||neighboring.some(c=>geo.townDistance(c,x,z)<.171))return;
      if(bridges.some(q=>Math.abs(Math.hypot(x-q.x,z-q.z)-q.span*.5)<.032))return;
      const [u,v]=uv(x,z);
      if(land?.contains(u*1000,v*1000,27))return;
      if(entrances.some(o=>Math.abs(u-o.gx)<.108&&Math.abs(v-o.gz)<.108))return;
      const level=geo.elevation(x,z),y=(level-t.elev)*1.18;
      if(Math.abs(y)>9||Math.hypot(geo.elevation(x+.022,z)-geo.elevation(x-.022,z),
          geo.elevation(x,z+.022)-geo.elevation(x,z-.022))>1.42)return;
      if(land){
        // Remember both standing and suppressed houses. Demolition can
        // restore an approach just as construction can clear one.
        const masked=!!land.clearance?.near(u*1000,v*1000,11);
        plan.approaches.push([u*1000,v*1000,masked]);
        if(masked)return;
      }
      const cell=key(Math.floor(x*45),Math.floor(z*45));
      if(!plots.has(cell))plots.set(cell,[]);
      plots.get(cell).push([x,z]);
      const a=1000*u,c=1000*v,angle=yaw-t.angle+(rand()-.5)*.123;
      b.place(a,y,c,angle);
      const [fx,,fz]=b.transform(0,0,-3.21);
      const w=9.86+rand()*4.76,d=5.12+rand()*1.94;
      const type=shop?rand()<.32?7:2:rand()<.21?4:rand()<.42?3:
        t.z>1630&&rand()<.55?6:rand()<.6?0:1;
      const deck=.29+rand()*.357;
      b.box(0,-1.69,0,w+2.03,1.917,d+9.3,tone(0x988362,.86+rand()*.28),10);
      b.box(0,-.49,-3.21,w+.56,.49+deck,d+.6,0x90816a,9);
      home(fx,fz,w,d,4.03+rand()*1.4,type,angle,deck);
      // Keep the street frontage open, place shade and service buildings
      // behind. A few traders spill out under cloth awnings.
      const side=rand()<.5?-1:1;
      if(wing){
        const [bx,,bz]=b.transform(side*(w*.34),0,3.61);
        home(bx,bz,5.28,3.71,3.68,3,angle+Math.PI/2,.24);
        b.box(-side*w*.5,.15,1,.34,1.28,11,0x998265,9);
      }else if(shop&&rand()<.37){
        market(b,side*2.57,2.67,4.03,rand);
        const [sx,,sz]=b.transform(side*2.57,0,2.67);
        plan.stalls.push({x:sx,z:sz,y,angle});
      }else{
        b.box(0,.19,-7,w+.8,1.47,.43,tone(0x998467,.82+rand()*.366),9);
        if(rand()<.5){
          b.post(side*4.82,.24,2.43,.591,1.18,0xa38b5d,8,.54,4);
          b.post(side*4.79,.24,3.75,.43,.87,0x956541,7,.53,9);
        }
      }
      const count=rand()<.18?0:1+Math.floor(rand()*3);
      for(let j=0;j<count;j++){
        const [tx,,tz]=b.transform(-side*(w*.446+rand()*.74),0,(j===0?2.9:-6.37)+rand()*2.82);
        tree(tx,tz,4.49+rand()*7.73,y-.13);
      }
    }
    for(const path of geo.tracks){
      if(path.a!==t.id&&path.b!==t.id)continue;
      const back=path.b===t.id,reach=Math.min(.382*path.total,(.06+rank*.117)*(.68+rand()*.71));
      // Rows run in the direction of travel. Stop a row at each open
      // field, and restart the next row with a different parcel rhythm.
      for(const side of [-1,1]){
        const n=Math.floor(rank*.66+.75+rand()*1.38);
        for(let row=0;row<n;row++){
          const start=.087+rand()*.043,limit=reach*(1-row*.141);
          const distance=.0186+row*.0204+rand()*.0034;
          let nextGap=start+.053+rand()*.133;
          for(let at=start;at<limit;at+=.0172+rand()*.0033){
            if(at>nextGap){
              at+=rand()*.046+.013;nextGap=at+.033+rand()*.105;
            }
            if(rand()<.054+.069*row+.231*(at/limit)**2)continue;
            const q=path.sample(back?path.total-at:at);
            const yaw=q.angle+(back?Math.PI:0),off=side*(distance+rand()*.0026);
            const x=q.x+Math.cos(yaw)*off,z=q.z-Math.sin(yaw)*off;
            const shop=row===0&&rand()<.81-.4*(at/limit);
            allot(x,z,yaw-side*Math.PI/2,shop,!shop&&rand()<.44);
          }
        }
      }
    }
    // Very large seats also have local roads between the outer gates.
    if(rank>=3)for(const gate of plan.gates){
      const angle=gate.angle+t.angle,normal=Math.sin(angle),co=Math.cos(angle);
      const gx=t.x+.001*(gate.x*t.co+gate.z*t.si),gz=t.z+.001*(gate.z*t.co-gate.x*t.si);
      const reach=rank*(.021+rand()*.035),setback=.074+plan.moat*.001+rand()*.019;
      for(const side of [-1,1])for(let q=.108;q<reach;q+=.0179+rand()*.0061){
        if(rand()<.24)continue;
        const d=setback+rand()*.0056;
        allot(gx+normal*d+co*q*side,gz+co*d-normal*q*side,angle+Math.PI,rand()<.22,rand()<.37);
      }
    }
  }
  function install(ctx,catalog){
    const {geo,scene,view}=ctx;
    const stored=new Map(),water=HanBanks.install(ctx);
    function block(cx,cz){
      const group=new T.Group(),seed=1231+cx*462715+cz*17171;
      const rand=random(seed),treeRand=random(seed^0x2eded),x0=(cx+.5)*cell,z0=(cz+.5)*cell;
      const towns=geo.towns.filter(t=>Math.abs(t.x-x0)<t.w+2.6&&Math.abs(t.z-z0)<t.d+2.6);
      const relics=ctx.history.all.filter(o=>o.id!=='water'&&Math.hypot(o.x-x0,o.z-z0)<1.7);
      const gates=geo.vistas.filter(o=>o.heading!=null&&Math.hypot(o.x-x0,o.z-z0)<1.59);
      const ports=ctx.ports.sites.filter(p=>Math.abs(p.x-x0)<cell&&Math.abs(p.z-z0)<cell);
      const nearTown=towns.length>0,center=geo.elevation(x0,z0);
      const arid=smooth(.23,.91,ctx.landscape.aridity(x0,z0));
      const brush=random(seed^0x978f5);
      // Preserve the survey's random sequence for homesteads when changing
      // undergrowth, climate or spacing within a grove.
      const dry=(1-smooth(630,960,z0))*(1-smooth(1100,1930,x0));
      function reserved(x,z){
        for(const o of relics){
          const dx=x-o.x,dz=z-o.z;
          if(o.id==='beacon'){
            const c=Math.cos(o.angle),s=Math.sin(o.angle);
            if(Math.abs(dx*c-dz*s)<.21&&Math.abs(dz*c+dx*s)<.024)return true;
          }
          if(o.hills){
            if(o.hills.some(([u,v,w,d])=>Math.abs(dx*1000-u)<w*.54+8&&Math.abs(dz*1000-v)<d*.54+8))return true;
          }else if(Math.max(Math.abs(dx),Math.abs(dz))<(o.pad?o.pad*.001+.016:o.radius))return true;
        }
        return false;
      }
      const nearest=(x,z)=>{
        if(reserved(x,z))return -1;
        let margin=999;
        for(const p of ports)if(HanPorts.occupies(p,x,z,11))return -1;
        for(const o of gates){
          const u=x-o.x,v=z-o.z,c=Math.cos(o.heading),s=Math.sin(o.heading);
          const du=Math.abs(u*c-v*s),dv=Math.abs(u*s+v*c);
          if(o.name==='褒斜道'?(du<.028&&dv<.323):(du<.055&&dv<.059||du<.257&&dv<.026))return -1;
        }
        for(const t of towns){
          const moat=ctx.cities?.plans[t.id].moat||0;
          margin=Math.min(margin,geo.townDistance(t,x,z)-(moat?(moat+23)*.001:0));
        }
        return margin;
      };
      const xlocal=x=>(x-x0)*1000,zlocal=z=>(z-z0)*1000;
      const high=(x,z)=>(geo.elevation(x,z)-center)*1.18;
      group.position.set(x0,center*.00118,z0);group.scale.setScalar(.001);group.name='村野';
      const trees=[],homes=[],batch=new Batch();
      function planned(x,z,pad=4){
        const land=ctx.game.liveLand;
        if(!land)return false;
        const t=geo.towns[land.cityId],u=x-t.x,v=z-t.z;
        const a=1000*(u*t.co-v*t.si),b=1000*(v*t.co+u*t.si);
        return land.contains(a,b,20)||land.clearance?.near(a,b,pad);
      }
      const plant=(x,z,h,pine=false,y=high(x,z))=>{
        if(reserved(x,z)||planned(x,z)||ctx.landscape.coastDistance(x,z)<.162)return;
        if(towns.some(t=>occupied(ctx.cities?.plans[t.id]?.suburb,x,z,.0089)))return;
        if(h>4){
          for(const t of towns){
            const dx=x-t.x,dz=z-t.z;
            const u=Math.abs(dx*t.co-dz*t.si),v=Math.abs(dx*t.si+dz*t.co);
            if((u<.036&&Math.abs(v-t.d*.5)<.094)||(v<.036&&Math.abs(u-t.w*.5)<.094))return;
          }
        }
        const understory=h<3.58;
        trees.push({x:xlocal(x),z:zlocal(z),h:h*(1-.23*arid),pine,y:y-(understory?.11:.28),
          light:.68+treeRand()*.53,understory,arid});
      };
      const within=(x,z)=>Math.abs(x-x0)<.5*cell&&Math.abs(z-z0)<.5*cell;
      const grade=(x,z)=>Math.hypot(geo.elevation(x+.09,z)-geo.elevation(x-.09,z),geo.elevation(x,z+.09)-geo.elevation(x,z-.09))/180;
      // Shelter belts and native woodland. Treat stepped terraces and low
      // lying meadows differently from steep or high altitude ground.
      const patches=nearTown?110:83;
      for(let i=0;i<patches;i++){
        const x=x0+cell*(rand()-.5),z=z0+cell*(rand()-.5);
        const elev=geo.elevation(x,z);
        if(elev<1||elev>3700||nearest(x,z)<-.03)continue;
        const slope=grade(x,z);
        if(slope>.45)continue;
        const water=geo.shore(x,z),near=geo.road(x,z,.061);
        if(water<0)continue;
        const density=noise(x*3.58,z*3.61)*.67+noise(x*1.3,z*1.67)*.39+noise(x*11,z*10)*.19;
        const forest=smooth(.014,.227,slope);
        const probability=clamp(.355+density*.46+.58*forest+(water<.16?.24:near?.11:0)-.55*dry,.018,.965);
        if(rand()>probability)continue;
        const count=Math.round((nearTown?9:16)+rand()*(22+forest*41));
        const radius=.032+rand()*.068,base=7.1+rand()*8.21;
        const evergreen=rand()<.12+smooth(550,1650,elev)*.53+forest*.27;
        for(let k=0;k<count;k++){
          const dx=radius*(rand()+rand()-1),dz=radius*(rand()+rand()-1);
          const x1=x+dx,z1=z+dz;
          if(nearest(x1,z1)<.011||geo.road(x1,z1,.010)||geo.shore(x1,z1)<.004)continue;
          const height=base*(.48+rand()*.75),pine=evergreen!==(rand()<.11);
          if(brush()<.87*arid*(water>.054?1:.53))continue;
          plant(x1,z1,height,pine);
          if(brush()>.41+.27*forest)continue;
          const angle=brush()*Math.PI*2,d=.003+brush()*.004;
          const u=x1+d*Math.sin(angle),v=z1+d*Math.cos(angle);
          if(within(u,v)&&nearest(u,v)>.011&&!geo.road(u,v,.007)&&geo.shore(u,v)>.003)
            plant(u,v,1.31+brush()*3.72,pine&&brush()<.26);
        }
      }
      // Houses sit off the main road. Small side buildings around each
      // court give each settlement a different footprint.
      const n=nearTown?14:5;
      for(let i=0;i<n;i++){
        let x=x0+(rand()-.5)*cell,z=z0+(rand()-.5)*cell;
        const track=geo.road(x,z,.4);
        const yaw=track?track.angle:rand()*.7-.35;
        if(track&&rand()<.7){
          const sep=(rand()<.5?-1:1)*(.038+rand()*.076);
          x=track.x+Math.cos(yaw)*sep;z=track.z-Math.sin(yaw)*sep;
        }else if(rand()<.62)continue;
        if(geo.shore(x,z)<.036||nearest(x,z)<.041||grade(x,z)>.053)continue;
        // In the dry corridor, concentrate farms at the oasis and along
        // watercourses, leaving the post road and beacon fields open.
        if(!nearTown&&arid>.61&&geo.shore(x,z)>.21)continue;
        if(relics.some(a=>['relay','beacon','depot'].includes(a.id)&&Math.hypot(a.x-x,a.z-z)<.71))continue;
        const packed=nearTown&&nearest(x,z)<.7;
        const count=packed?3+Math.floor(rand()*6):1+Math.floor(rand()*4);
        for(let j=0;j<count;j++){
          const dx=((j%3)-1)*.029+rand()*.005,dz=(Math.floor(j/3)-.8)*.032+rand()*.006;
          const u=x+dx*Math.cos(yaw)+dz*Math.sin(yaw),v=z+dz*Math.cos(yaw)-dx*Math.sin(yaw);
          if(ctx.landscape.coastDistance(u,v)<.195||planned(u,v,16)||geo.shore(u,v)<.016||nearest(u,v)<.02||geo.road(u,v,.019))continue;
          if(towns.some(t=>occupied(ctx.cities?.plans[t.id]?.suburb,u,v,.021)))continue;
          const sx=xlocal(u),sz=zlocal(v),y=high(u,v);
          homes.push({x:sx,y:y-.42,z:sz,w:11+rand()*6,d:6+rand()*2,h:3.62+rand()*2,type:rand()<.5?3:1,angle:yaw,light:.74+rand()*.44});
          if(rand()<.6)homes.push({x:sx+Math.cos(yaw)*7+Math.sin(yaw)*7,y:y-.52,z:sz-Math.sin(yaw)*7+Math.cos(yaw)*7,w:8,d:4,h:3.57,type:3,angle:yaw+Math.PI*.5,light:.83});
          batch.place(sx,y,sz,yaw);
          batch.box(0,-1.48,1,18.31,1.6,13.61,tone(0x928065,.91+rand()*.23),10);
          if(rand()<.39)batch.box(0,.02,-5.84,19.45,1.34,.47,0xa7926e,9);
          for(let j=0;j<3;j++)plant(u+(rand()-.5)*.023,v-.007-rand()*.006,6.44+rand()*6.35);
        }
      }
      function closeSegments(line,extra,operation){
        if(!line.contains(x0,z0,1.3+extra))return;
        for(let k=1;k<line.pts.length;k++){
          const a=line.pts[k-1],b=line.pts[k],d=b.s-a.s;
          if(!d)continue;
          const u=clamp(((x0-a.x)*(b.x-a.x)+(z0-a.z)*(b.z-a.z))/(d*d),0,1);
          if((mix(a.x,b.x,u)-x0)**2+(mix(a.z,b.z,u)-z0)**2>(.84+extra)**2)continue;
          const dx=(b.x-a.x)/d,dz=(b.z-a.z)/d;
          const limit=1.0+extra;
          operation(a,dx,dz,Math.max(0,u*d-limit),Math.min(d,u*d+limit),b,d);
        }
      }
      // Long windbreaks alternate with open pasture. The two sides are
      // seeded independently and a verge can end halfway along a segment.
      for(const l of geo.tracks)closeSegments(l,.043,(a,dx,dz,lo,hi)=>{
        for(let j=lo;j<hi;j+=.009+rand()*.013)for(const side of [-1,1]){
          const u=a.x+j*dx,v=a.z+j*dz;
          const cover=noise(u*9.3+4*side,v*8.4)+noise(u*28,v*34+side)*.41;
          const density=(nearTown?.66:.42)+.64*cover-arid*.4;
          if(rand()>clamp(density,.025,.95))continue;
          const off=(.0086+rand()*.006+Math.max(0,cover)*.008)*side;
          const x=u+dz*off,z=v-dx*off;
          if(!within(x,z)||nearest(x,z)<.027||geo.shore(x,z)<.008||geo.road(x,z,.0075))continue;
          const tall=rand()>.18+arid*.4;
          plant(x,z,tall?6.1+rand()*8.9:1.16+rand()*2.13,tall&&rand()<.075);
          const count=Math.floor((1.23+Math.max(0,cover)*2.08)*(1-arid*.58)+brush());
          for(let k=0;k<count;k++){
            const step=(brush()-.5)*.022,reach=(brush()-.21)*.019*side;
            const sx=x+dx*step+dz*reach,sz=z+dz*step-dx*reach;
            if(!within(sx,sz)||nearest(sx,sz)<.023||geo.road(sx,sz,.0068)||geo.shore(sx,sz)<.004)continue;
            plant(sx,sz,brush()>.84?4.5+brush()*5.41:1.24+brush()*2.27);
          }
        }
      });

      // Leave a broken shelter belt on the land side of lowland lakes.
      // Use its own seed so adding a lake cannot change the farm layout.
      if(center<760)for(const l of geo.lakes){
        if(l.w>x0+.79||l.e<x0-.79||l.n>z0+.79||l.s<z0-.79)continue;
        for(let j=1;j<l.pts.length;j++){
          const [u,v]=l.pts[j-1],dx=l.pts[j][0]-u,dz=l.pts[j][1]-v;
          const len=Math.hypot(dx,dz);
          if(!len)continue;
          const mid=clamp(((x0-u)*dx+(z0-v)*dz)/len,0,len);
          const co=dx/len,si=dz/len;
          if((x0-u-mid*co)**2+(z0-v-mid*si)**2>1.11)continue;
          const r=random(seed+j*61391);
          for(let p=Math.max(0,mid-1);p<Math.min(len,mid+1);p+=.032+.054*r()){
            const depth=.046+.029*r(),px=u+co*p-si*depth,pz=v+si*p+co*depth;
            if(r()>.54+.72*noise(px*8.1,pz*8.1))continue;
            const amount=5+17*r();
            for(let k=0;k<amount;k++){
              const x=px+.051*(r()+r()-1),z=pz+.051*(r()+r()-1);
              if(!within(x,z)||nearest(x,z)<.042||geo.road(x,z,.014)||geo.shore(x,z)<.008)continue;
              plant(x,z,k<3?5.7+7.2*r():1.33+r()*4.2);
            }
          }
        }
      }


      // Along the water edge, bands of reeds, willow, exposed gravel and
      // an intermittent line of taller trees break up the floodplain.
      for(const l of geo.rivers)closeSegments(l,.5*l.width+.05,(a,dx,dz,lo,hi,b,span)=>{
        for(let j=lo;j<hi;j+=.0027+rand()*.0049)for(const side of [-1,1]){
          const arc=a.s+j,wide=.5*mix(a.width,b.width,j/span);
          const reach=Math.max(0,.011+noise(arc*4.8,l.id)*.026+rand()*.021);
          if(reach===0&&rand()<.72)continue;
          const offset=wide+.003+rand()*reach;
          const x=a.x+j*dx+dz*offset*side,z=a.z+j*dz-dx*offset*side;
          if(!within(x,z)||nearest(x,z)<.011||geo.road(x,z,.009)||geo.shore(x,z)<.0005)continue;
          const size=rand()<.29?1.5+rand()*3:5.7+rand()*9.56;
          plant(x,z,size,rand()<.08);
          const rx=a.x+j*dx+dz*(wide+.002)*side,rz=a.z+j*dz-dx*(wide+.002)*side;
          if(rand()<.34){
            batch.place(xlocal(rx),high(rx,rz)-.48,zlocal(rz),Math.atan2(dx,dz)+rand()*.4);
            batch.box(0,-.89,0,1.7+rand()*2,1.04+rand()*1.22,1.55+rand()*3.6,tone(0x827663,.84+rand()*.38),1,.46);
          }else if(rand()<.67){
            for(let i=0;i<3;i++)plant(rx+(rand()-.5)*.004,rz+(rand()-.5)*.006,1.21+rand()*1.89);
          }
        }
      });
      const near=new T.Group(),far=new T.Group();
      if(batch.xyz.length)batch.mesh(group,ctx.mat);
      if(nearTown&&homes.length&&catalog.low.length>HanEastern.pit){
        const town=towns.find(t=>ctx.cities.plans[t.id].builders);
        if(town){
          const p=ctx.cities.plans[town.id];
          if(!p.western||catalog.low.length>HanWestern.last)for(const h of homes)h.type=p.builders.household(town,rand);
        }
      }
      HanCities.houses(group,catalog.low,ctx.mat,homes);
      ctx.foliage.plant(far,trees,seed+2,{far:true});
      let updateGroves;
      group.add(far,near);scene.add(group);
      function set(quality,ratio){
        if(quality){
          if(!near.children.length)updateGroves=ctx.foliage.plant(near,trees,seed+2,{rural:true});
          updateGroves?.(view.x-x0,view.z-z0);
        }
        near.visible=quality;far.visible=!quality;group.visible=true;
        group.position.y=center*ratio*.001;group.scale.y=.001*ratio/1.18;
      }
      return {group,set,frame:0};
    }
    let frame=0,lastHash='',footprint;
    const signatures=new Map();
    function refreshFootprint(land){
      signatures.clear();
      if(!land)return;
      // Candidate homes can be set back from a track in a neighbouring
      // block, so invalidate the source cell as well as the visible one.
      const t=geo.towns[land.cityId];
      const origin={x:t.x*1000+land.origin.x*t.co+land.origin.z*t.si,
        z:t.z*1000+land.origin.z*t.co-land.origin.x*t.si};
      const starter={p:origin,q:origin,r:700,signature:'town'+land.cityId};
      for(const {p,q,r,signature} of [starter,...land.clearance?.bounds||[]]){
        const a=r+600,d=1000*cell;
        for(let i=Math.floor((Math.min(p.x,q.x)-a)/d);i<=Math.floor((Math.max(p.x,q.x)+a)/d);i++)
          for(let j=Math.floor((Math.min(p.z,q.z)-a)/d);j<=Math.floor((Math.max(p.z,q.z)+a)/d);j++){
            const k=i+j*4096;
            signatures.set(k,(signatures.get(k)||'')+'|'+signature);
          }
      }
    }
    function* update(time){
      water.update(time);
      const land=ctx.game.liveLand;
      if(footprint!==land?.clearance){footprint=land?.clearance;refreshFootprint(land)}
      const {x,z,width,yaw}=view;
      frame++;
      let updateShadows=false;
      const hash=geo.panel?.id??'atlas';
      if(lastHash!==hash){
        for(const entry of stored.values())HanCities.clearGroup(entry.group);
        stored.clear();lastHash=hash;
      }
      if(width<12.5){
        const radius=Math.min(3.39,.87+width*.888),advance=clamp(width*.171,0,.74);
        const a=x-advance*Math.sin(yaw),b=z-advance*Math.cos(yaw);
        const k=width<1.81;
        const first=Math.floor((b-radius)/cell),last=Math.floor((b+radius)/cell);
        for(let j=first;j<=last;j++){
          for(let i=Math.floor((a-radius)/cell);i<=Math.floor((a+radius)/cell);i++){
            const d=Math.hypot((i+.5)*cell-a,(j+.5)*cell-b);
            if(d>radius+.47)continue;
            const key=i+j*4096;
            let entry=stored.get(key);
            const signature=signatures.get(key);
            if(!entry||entry.signature!==signature){
              if(entry)HanCities.clearGroup(entry.group);
              entry=block(i,j);entry.signature=signature;
              stored.set(key,entry);updateShadows=true;
              yield .7+.3*(j-first)/(last-first+1);
            }
            entry.frame=frame;
            if(!entry.group.visible)updateShadows=true;
            entry.set(k&&d<1.37,geo.exaggeration);
            const fade=(1-smooth(radius*.51,radius+.49,d))*(1-smooth(6.3,12.5,width));
            for(const obj of entry.group.children)if(obj.isGroup)obj.position.y=-13*(1-fade);
          }
        }
      }
      for(const [key,entry] of stored){
        if(entry.frame===frame)continue;
        entry.group.visible=false;
        if(stored.size>53||frame-entry.frame>106){
          HanCities.clearGroup(entry.group);stored.delete(key);
        }
      }
      if(updateShadows)ctx.renderer.shadowMap.needsUpdate=true;
    }
    return {update,water};
  }
  root.HanSettlements={install,suburbs};
})(window,THREE);

