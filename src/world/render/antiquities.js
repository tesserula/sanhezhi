// SPDX-License-Identifier: MPL-2.0
/* Streamed historic landscape. Site groups are in metres, relative to
 * the local DEM. Only the small work yards receive a level pad. */
(function(root,T){
  'use strict';
  const {random,noise,smooth,mix}=HanWorld;
  const {tone,Batch}=HanArt;
  const earth=0xac845a,wood=0x704226;
  function groundAt(geo,a){
    const center=geo.elevation(a.x,a.z);
    return (x,z)=>1.18*(geo.elevation(a.x+x*.001,a.z+z*.001)-center);
  }

  // Tapered loess walls. Each cross section follows the ground independently.
  // Alternating courses of gravel and brush continue through a broken edge.
  function rampart(b,h,x0,z0,x1,z1,height,base,top,rand,detail,reeds=false){
    const length=Math.hypot(x1-x0,z1-z0),n=Math.ceil(length/(detail?1.25:5));
    const ux=(z0-z1)/length,uz=(x1-x0)/length;
    let prev;
    for(let i=0;i<=n;i++){
      const t=i/n,d=t*length,x=mix(x0,x1,t),z=mix(z0,z1,t);
      const rise=height*(.86+.14*noise(d*.13,x*.23)+.045*rand())*mix(.07,1,smooth(0,Math.min(length*.39,7),Math.min(d,length-d)));
      const move=rand()*.15;
      const row=[[-base*.5,-.82],[-top*.5+move,rise],[top*.5+move,rise],[base*.5,-.82]]
        .map(([k,v])=>[x+ux*k,h(x,z)+v,z+uz*k]);
      if(prev){
        for(let j=0;j<3;j++){
          const tint=tone(j===1?0xbe986a:earth,.88+.18*rand());
          b.quad(prev[j],prev[j+1],row[j+1],row[j],tint,9);
        }
        if(detail&&reeds)for(const [a,c] of [[0,1],[3,2]]){
          const edge=(r,v)=>r[a].map((u,k)=>mix(u,r[c][k],v)+(k===1?0:(a===3?.039:-.039)*(k===0?ux:uz)));
          for(let f=.33;f<1;f+=.135){
            const p=edge(prev,f),q=edge(row,f);
            b.quad(p,q,edge(row,f+.019),edge(prev,f+.019),tone(0x654126,.8+rand()*.4),3);
            if(rand()<.17)b.beam(q,[q[0]+ux*.34,q[1]+.09,q[2]+uz*.34],.027,wood,3);
          }
        }
      }
      if(detail&&rand()<.55){
        const k=(rand()-.5)*base*1.83,u=x+ux*k,v=z+uz*k;
        b.post(u,h(u,v)-.07,v,.22+rand()*.35,.16+rand()*.42,0x99785a,5,.165,9);
      }
      prev=row;
    }
  }
  const wallReach=a=>a.name==='仓亭燧'?200:a.name==='马圈湾'?139:55+a.j%4*21;
  function beacon(ctx,group,a,detail){
    const b=new Batch(),rand=random(570+a.j),ground=groundAt(ctx.geo,a);
    const co=Math.cos(a.angle),si=Math.sin(a.angle);
    const h=(x,z)=>ground(x*co+z*si,z*co-x*si);
    group.rotation.y=a.angle;
    const ma=a.name==='马圈湾',store=a.name==='仓亭燧';
    const width=ma?8.35:8+rand()*2,depth=ma?7.6:width*.87,height=ma?2.9:4.6+rand()*3.2;
    // Eroded platform and the surviving adobe lifts around the cap.
    b.box(0,-.8,0,width,height+.68,depth,earth,9,.79);
    const rows=detail?5:1;
    for(let i=0;i<rows;i++){
      const w=width*(.79-i*.055),d=depth*(.79-i*.055);
      const off=ma?.17*i:0;
      b.box(off,height-.15+i*.137,0,w,.155,d,i%3?0xae8653:0x84603f,9,.972);
    }
    if(detail){
      const steps=Math.floor(height/.205);
      for(let j=0;j<steps;j++){
        const x=width*.57-j*.265;
        b.box(x,-.32,depth*.5,.276,.51+j*.205,1.27,0x9a7044,9);
      }
      for(let j=0;j<86;j++){
        const r=rand()*.4+.06,x=(rand()-.5)*16,z=(rand()-.5)*14;
        b.box(x,h(x,z)-.13,z,r*1.6,r+.12,r,tone(earth,.67+rand()*.51),9,.67);
      }
    }
    if(ma){
      for(const s of [-1,1]){
        rampart(b,h,7*s,3,7*s,18,1.84,1.45,.66,rand,detail);
        rampart(b,h,7*s,18,1.45*s,18,1.39,1.3,.63,rand,detail);
        rampart(b,h,6*s,40,6*s,49,.9,1.04,.48,rand,detail);
        rampart(b,h,6*s,49,s,49,.95,1.04,.48,rand,detail);
      }
      rampart(b,h,-6,40,6,40,1,1.04,.48,rand,detail);
    }
    const reach=wallReach(a);
    const z=ma?-8.3:-13;
    rampart(b,h,-reach,z,-20,z,2.65,3,1,rand,detail,true);
    rampart(b,h,-23,z,reach*.46,z,3.25,3,1,rand,detail,true);
    rampart(b,h,reach*.46+5,z,reach,z,2.14,3,1,rand,detail,true);
    if(store)for(let i=-reach;i<reach;i+=2){
      const p=(x,z)=>[x,h(x,z)+.086,z];
      b.quad(p(i,z-2),p(i+2,z-2),p(i+2,z-8.5),p(i,z-8.5),0xbea279,10);
    }
    b.mesh(group,ctx.mat,detail);
  }

  function depot(ctx,group,a,detail){
    const b=new Batch(),rand=random(5029);
    b.box(0,-.56,0,134,.89,19,0x8b7155,9,.997);
    // Three bays share a single bearing wall. Cut through both walls for
    // the vents, including the inner reveals visible in raking light.
    function course(z,x,y,w,h){
      b.box(x,y,z,w,h,1.35,0xae8757,9);
    }
    function vent(x,y,z){
      const p=(dx,dy,d)=>[x+dx,y+dy,z+d];
      for(const s of [-1,1]){
        const k=s*.675,l=p(-.46,0,k),r=p(.46,0,k),u=p(0,.72,k);
        b.tri(l,p(-.46,.72,k),u,earth,9);
        b.tri(u,p(.46,.72,k),r,earth,9);
        b.quad(p(.46*s,0,-k),p(.46*s,0,k),u,p(0,.72,-k),0x694f38,9);
      }
      b.quad(p(-.46,0,.675),p(.46,0,.675),p(.46,0,-.675),p(-.46,0,-.675),0x886748,9);
    }
    for(const x of [-65.27,-22,22,65.27])b.box(x,.3,0,1.46,6.4,16.98,earth,9);
    for(const x of [-44,0,44]){
      for(const z of [-7.825,7.825]){
        for(const side of [-1,1]){
          const start=z>0?1.66:0;
          const center=x+side*(22+start)*.5;
          if(!detail)course(z,center,.3,22-start,6.4);
          else{
            for(const [y,tall] of [[.3,1.31],[2.33,2.44],[5.49,1.21]])course(z,center,y,22-start,tall);
            for(const y of [1.61,4.77]){
              const cell=(22-start)/6;
              for(let i=0;i<6;i++){
                const dx=start+cell*(i+.5);
                course(z,x+side*(dx-cell*.25-.23),y,cell*.5-.46,.72);
                course(z,x+side*(dx+cell*.25+.23),y,cell*.5-.46,.72);
                vent(x+side*dx,y,z);
              }
            }
          }
          if(z>0)b.box(x+side*1.63,.31,8.49,.27,4.06,.34,wood,3);
        }
        if(z>0){
          course(z,x,4.27,3.32,2.43);
          b.box(x,3.98,z,3.88,.34,1.66,wood,3);
          b.box(x,.31,7.12,3.38,3.68,.24,0x392519,3);
          for(let j=0;j<3;j++)b.box(x,0,10.23-j*.4,3.8,.11*(j+1),.47,0x86755d,9);
        }
      }
      b.box(x,6.7,0,44, .28,17.76,0x95764a,10);
      if(detail)for(let i=-20;i<=20;i+=2){
        b.box(x+i,6.5,0,.18,.23,18.32,wood,3);
        b.box(x+i,6.98,0,.26,.094,17.73,0xa88653,10);
      }
    }
    for(const s of [-1,1]){
      b.box(75*s,-1,0,1.86,4.15,153,earth,9,.971);
      b.box(s*39,-1,76,73,4.18,1.8,earth,9,.98);
    }
    b.box(0,-1,-76,151.7,4.17,1.82,earth,9,.974);
    if(detail){
      for(let i=0;i<5;i++)HanQuarter.cart(b,i*25-52,17+rand()*6,rand()*.79,rand,.03);
      // Timber handlers' shelters leave the three loading bays open.
      for(const x of [-56,51]){
        b.place(x,0,31,x>0?-.149:.19);
        for(const sign of [-1,1])for(const u of [-7,-3.5,0,3.5,7]){
          b.box(u,0,sign*3.1,.196,3.32,.196,wood,3);
          b.beam([u,3.27,sign*3.35],[u,4.43,0],.109,wood,3);
        }
        for(const sign of [-1,1]){
          b.quad([-7.4,3.32,sign*3.54],[7.4,3.32,sign*3.54],[7.4,4.56,0],[-7.4,4.56,0],0xb59059,13);
          b.box(0,3.21,sign*3.1,14.71,.175,.22,wood,3);
        }
        for(let i=0;i<24;i++){
          const u=(i%6-2.5)*1.83,z=Math.floor(i/6)*1.27-1.91;
          b.post(u,0,z,.64,1.45+rand()*.31,0xb58e54,9,.619,13);
        }
      }
      b.place(0,0,0);
      for(const c of [-33,23,47])for(let i=0;i<22;i++){
        const x=c+i%7*1.33,z=13+Math.floor(i/7)%3*1.07;
        b.post(x,.03,z,.54,.82+rand()*.26,tone(0xb39564,.81+rand()*.29),8,.52,4);
      }
    }
    b.mesh(group,ctx.mat,detail);
    if(!detail)return;
    const walk=HanTraffic.crowd(ctx,{id:203},{gates:[],streets:[],districts:[],stalls:[]},group,[
      {x:-1.04,z:26,angle:0,length:29,floor:0},{x:11,z:16,angle:Math.PI/2,length:15,floor:0},
      {x:-24,z:17,angle:Math.PI/2,length:11,floor:0},{x:1,z:53,angle:0,length:46,floor:0},
      {x:31,z:23,angle:Math.PI/2,length:29,floor:0}
    ]);
    return t=>walk(t,0,0,.163);
  }

  function cemetery(ctx,group,a,detail){
    const b=new Batch(),h=groundAt(ctx.geo,a),rand=random(518+a.i);
    const season=ctx.lighting.season;
    const color=season==='秋'?0x8d803e:season==='冬'?0x8c7d5b:season==='夏'?0x5a692d:0x797b40;
    const trees=[];
    // Build one continuous skin per mound. Corners share a vertex, with
    // weathering running down the slope rather than across the contour.
    function mound([x,z,w,d,high,topX,topZ]){
      const summit=h(x,z)+high,n=detail&&high>20?68:14,steps=detail&&high>20?24:7;
      let prior;
      for(let j=0;j<=steps;j++){
        const t=j/steps,ring=[];
        for(let side=0;side<4;side++)for(let i=0;i<n;i++){
          const u=i/n*2-1,dx=[u,1,-u,-1][side],dz=[1,-u,-1,u][side];
          const fall=noise((side*n+i)*3/n,t*1.2);
          const gutter=noise((side*n+i)*46/n,t*2.9);
          const wear=(1-t)*(.089*Math.abs(u)**6+.042*Math.exp(-t*8));
          const spread=.5+(fall*.026+gutter*.012)*(1-t)-wear*.29;
          const X=x+dx*mix(w,topX,t)*spread,Z=z+dz*mix(d,topZ,t)*spread;
          const y=mix(h(X,Z)-1.3,summit,t)+Math.sin(t*Math.PI)*(fall*1.54+.87*gutter+1.13);
          if(detail&&high>20&&t>.08&&t<.85&&fall+gutter>.26&&rand()<.054){
            trees.push({x:X,z:Z,y:y-.42,h:1.47+rand()*2.21,understory:true});
          }
          ring.push([X,y,Z]);
        }
        for(let i=0;i<ring.length;i++){
          const k=(i+1)%ring.length,p=ring[i],q=ring[k];
          const patch=noise(p[0]*.035,p[2]*.035)+noise(p[0]*.12,p[2]*.12)*.36;
          const hue=HanArt.gradient(color,0x9e754d,smooth(-.25,.82,patch)*.86);
          if(prior)b.quad(prior[i],prior[k],q,p,tone(hue,.9+rand()*.13),10);
          if(j===steps)b.tri(p,q,[x,summit,z],color,10);
        }
        prior=ring;
      }
    }
    for(const hill of a.hills)mound(hill);
    const pair=a.hills.length===2,center=pair?125:0;
    const half=pair?450:a.name==='阳陵'?205:210;
    for(const side of [-1,1]){
      for(const axis of [-1,1]){
        const span=pair?500:half;
        const endX=center+half*side,endZ=span*axis;
        rampart(b,h,endX,axis*17,endX,endZ,2.84,5,2.3,rand,false);
        rampart(b,h,center+14*side,endZ,endX,endZ,2.48,5,2.3,rand,false);
        b.box(endX,h(endX,axis*14)-1,axis*14,14,6,12,0x9c7950,9,.75);
      }
    }
    if(pair){
      for(let j=0;j<8;j++)mound([639+j%4*73,Math.floor(j/4)*141-92,32+rand()*12,33,7+rand()*5,8,6]);
    }
    if(detail){
      for(let j=0;j<36;j++){
        const cx=center+(rand()-.5)*(pair?640:365),cz=(rand()-.5)*359;
        for(let i=0;i<14;i++){
          const x=cx+(rand()+rand()-1)*37,z=cz+(rand()+rand()-1)*39;
          if(Math.abs(z)<16||Math.abs(x-center)<14||
            a.hills.some(([u,v,w,d])=>Math.abs(x-u)<w*.52&&Math.abs(z-v)<d*.52))continue;
          trees.push({x,z,y:h(x,z)-.33,h:3.1+rand()*8.36,pine:rand()<.71});
        }
      }
      ctx.foliage.plant(group,trees,9127);
    }
    b.mesh(group,ctx.mat,detail);
  }

  function install(ctx){
    const {view,geo}=ctx;
    const {all,sites,chain}=HanAntiquities.create(HanDujiang.locate(geo));
    const weir=HanDujiang.install(ctx),cache=new Map();
    const objects=all.filter(a=>a.id!=='water');
    const pads=objects.filter(a=>a.pad);
    const name=a=>HanAntiquities.describe(a,ctx.game.year).name;
    const nearest=(x,z,r=0)=>all.find(a=>Math.hypot(a.x-x,a.z-z)<a.radius+r);
    function update(t){
      weir.update(t);
      if(view.width>45&&!cache.size)return;
      for(const a of objects){
        const d=Math.hypot(view.x-a.x,view.z-a.z);
        const mound=a.id==='mound',farm=a.id==='farm';
        const range=mound?24:8;
        let entry=cache.get(a);
        if(view.width>range||d>view.width*2+(mound?.9:.28)){
          if(entry){
            HanCities.clearGroup(entry.group);cache.delete(a);
            ctx.renderer.shadowMap.needsUpdate=true;
          }
          continue;
        }
        const limit=mound?2:.49;
        const detail=view.width<limit*(entry?.detail?1.3:1)&&d<limit*2;
        const key=[detail,(farm||mound)&&ctx.lighting.season,farm&&ctx.game.year<196,
          geo.station?.id,geo.panel?.id].join('/');
        if(entry?.key!==key){
          if(entry)HanCities.clearGroup(entry.group);
          const group=new T.Group();
          group.name=name(a);group.scale.setScalar(.001);
          const tick=a.id==='relay'?HanRelay.build(ctx,group,detail):
            farm?HanTuntian.build(ctx,group,detail,ctx.game.year>=196):
            ({beacon,depot,mound:cemetery})[a.id](ctx,group,a,detail);
          ctx.scene.add(group);
          entry={group,key,detail,tick};cache.set(a,entry);ctx.renderer.shadowMap.needsUpdate=true;
        }
        entry.group.position.set(a.x,geo.surface(a.x,a.z),a.z);
        entry.group.scale.y=.001*geo.exaggeration/1.18;
        entry.tick?.(t);
      }
    }
    function paint(g,x,z,r){
      if(r>21)return;
      for(const a of objects){
        if(Math.max(Math.abs(x-a.x),Math.abs(z-a.z))>r+1.4)continue;
        g.save();g.translate(a.x,a.z);g.scale(.001,.001);
        g.fillStyle='#0000ff';
        if(a.id==='beacon'){
          g.rotate(-a.angle);
          g.fillRect(-10,-18,20,a.name==='马圈湾'?69:28);
          const span=wallReach(a);
          g.fillRect(-span,-23,span*2,18);
        }else if(a.id==='mound'){
          for(const [u,v,w,d] of a.hills)g.fillRect(u-w*.54,v-d*.54,w*1.08,d*1.08);
          const start=a.hills.length===2?345:a.hills[0][2]*.5;
          g.fillStyle='#00ff00';g.fillRect(start,-6,a.name==='阳陵'?1030:310,12);
        }else{
          const s=a.id==='relay'?34:a.id==='farm'?87:77;
          g.fillRect(-s,-s,2*s,2*s+(a.id==='relay'?25:0));
          g.fillStyle='#00ff00';
          if(a.id==='relay'){
            g.beginPath();g.moveTo(-1310,-140);g.bezierCurveTo(-416,-70,-236,-45,-65,-45);
            g.lineTo(136,-45);g.bezierCurveTo(474,-45,774,-142,1300,-293);
            g.lineWidth=5.6;g.strokeStyle='#00ff00';g.stroke();
          }else if(a.id==='depot'){
            // Turn east before the rammed-earth barrier by Cangting.
            g.beginPath();g.moveTo(0,76);g.bezierCurveTo(-1,197,114,177,185,248);
            g.bezierCurveTo(212,275,275,291,345,292);g.lineWidth=5.7;g.strokeStyle='#00ff00';g.stroke();
          }else{
            g.beginPath();g.moveTo(0,s-1);g.quadraticCurveTo(0,213,112,312);
            g.lineWidth=4;g.strokeStyle='#00ff00';g.stroke();
          }
        }
        g.restore();
      }
    }
    function pad(x,z,width){
      if(width<12)return pads.find(a=>Math.abs(x-a.x)<13&&Math.abs(z-a.z)<13);
    }
    // Keep the low orbit above the additional fill on the burial mounds.
    // The profile here matches the base and crown of each tapered mesh.
    function clearance(x,z,width){
      if(width>1.4)return;
      const yard=pad(x,z,width);
      if(yard&&Math.hypot(x-yard.x,z-yard.z)<1){
        const level=geo.surface(yard.x,yard.z);
        return (u,v,alt)=>mix(level,alt,smooth(yard.pad,yard.pad+33,1000*Math.max(Math.abs(u-yard.x),Math.abs(v-yard.z))));
      }
      // Only a near orbit could put the camera inside a mound. At larger
      // spans a mound in the foreground should not force a bird's-eye view.
      if(width>.39)return;
      const site=objects.find(a=>a.hills&&Math.abs(a.x-x)<1.6&&Math.abs(a.z-z)<1.6);
      if(!site)return;
      return (u,v,alt,focus)=>{
        const dx=1000*(u-site.x),dz=1000*(v-site.z);
        for(const [x,z,w,d,rise,tx,tz] of site.hills){
          const f=Math.min((w-2*Math.abs(dx-x))/(w-tx),(d-2*Math.abs(dz-z))/(d-tz),1);
          if(f<=0)continue;
          const peak=geo.surface(site.x+x*.001,site.z+z*.001)+rise*.001;
          const y=mix(alt,peak,f);
          return Math.max(alt,focus?mix(y,alt,smooth(.16,.48,width)):y+.003);
        }
        return alt;
      };
    }
    return {update,paint,nearest,sites,chain,all,name,pad,clearance,routes:HanAntiquities.routes(geo)};
  }
  root.HanHistoricScene={install};
})(window,THREE);
