// SPDX-License-Identifier: MPL-2.0
/* River works. All lengths in the construction routines are metres.
 * Landing points are computed from road / river intersections. */
(function(root,T){
  'use strict';
  const {Batch,tone}=HanArt;
  const {random,noise,clamp,mix}=HanWorld;
  const timber=0x725039,beam=0x523b2a,baseStone=0x918475;

  function crossing(ctx,o,index){
    const rand=random(6311*index+182),group=new T.Group(),b=new Batch(),geo=ctx.geo;
    const baseline=geo.surface(o.x,o.z);
    group.position.set(o.x,baseline,o.z);group.scale.setScalar(.001);group.name=o.ferry?'津渡':'梁桥';
    const span=o.span*1000,ux=Math.sin(o.angle),uz=Math.cos(o.angle);
    const high=d=>1000*geo.surface(o.x+ux*d*.001,o.z+uz*d*.001)-1000*baseline;
    const plank=(z,y,d,w)=>{
      b.box(0,y-.37,z,w,.39,d,tone(0x977353,.87+rand()*.23),3);
      for(const k of [-1,1]){
        const u=(w*.5-.28)*k;
        b.box(u,y-.68,z,.36,.43,d+.082,beam,3);
        b.box(u,y+.99,z,.16,.17,d+.117,timber,3);
        b.box(u,y+.47,z,.12,.14,d+.117,0x775539,3);
        for(const h of [-1,0,1])b.post(u,y-.23,z+h*d*.33,.145,1.52,beam,6,.11,3);
      }
    };
    if(!o.ferry){
      const half=span*.5+9.5,n=Math.ceil(half*2/7.1),step=half*2/n,w=span>70?8.53:6.77;
      b.place(0,0,0,o.angle);
      for(let i=0;i<n;i++){
        const z=-half+step*(i+.5),rel=1-Math.pow(z/half,2.);
        const h=.39+high(z)+rel*3.16;
        plank(z,h,step+.085,w);
        b.box(0,h-.73,z,w+.53,.51,.62,beam,3);
        for(const sign of [-1,1]){
          const x=sign*w*.39;
          b.post(x,-4.94+high(z),z,.394,4.93+h-high(z),timber,8,.312,3);
          b.beam([x,h-.74,z],[x*.47,h-2.67,z],.16,beam,3);
          if(i%3===0)b.box(sign*(w/2-.27),h+1.11,z,.36,.33,.36,0xb48650);
        }
      }
      for(const side of [-1,1]){
        const end=side*(half+2.6);
        b.box(0,high(end)-.46,end,w+.32,.95,5.32,baseStone,1);
        for(const c of [-1,1]){
          b.post(c*(w*.5-.2),high(end),end,.39,1.76,0x746d5a,7,.29,1);
          b.box(c*(w*.5-.2),high(end)+1.68,end,.75,.26,.72,0xa08b71,1);
        }
      }
    }else{
      for(const side of [-1,1]){
        const p=HanPorts.ferry(geo,o,side);
        // Channels can meet midstream. A neighbouring harbour already
        // provides access, and a fork has no bank to build on.
        if(!p||ctx.ports.nearby(p.x,p.z,.11))continue;
        const h=(geo.surface(p.x,p.z)-baseline)*1000;
        b.place((p.x-o.x)*1000,h,(p.z-o.z)*1000,p.yaw);
        b.box(0,.25,8.64,7.21,.61,28.22,0x886443,3);
        b.box(0,.24,22,26.71,.64,6.63,0xa57e59,3);
        for(const j of [-1,1]){
          for(let i=0;i<6;i++)b.post(j*3.17,-4,i*4.11-1,.29,5.44,timber,7,.22);
          for(let i=0;i<4;i++)b.post(j*(3+i*3.17),-4,23.46,.27,5.27,beam,7,.21);
        }
        b.box(-14.4,.36,-16.6,18.4,4.6,8.3,0xc3a588,4);
        HanCities.roof(b,-14.4,4.94,-16.6,21,10.48,3.43,0x454542,1);
        for(let k=0;k<8;k++)b.box(-18+k*1.6,.07,-12.32,1.2,2.45,.18,0x553d27,3);
        const type=side>0?'grain':'sampan';
        const ship=ctx.ships.mesh(type,true);
        const pos=HanPorts.point(p,0,29);
        ship.rotation.y=p.yaw+Math.PI*.5;
        ship.position.set((pos.x-o.x)*1000,h-2.11,(pos.z-o.z)*1000);
        ship.userData.berth=[pos.x,pos.z];
        const shape=HanShips.types[type];
        for(const s of [-1,1]){
          const pin=HanShips.bollard(type,s);
          const u=s*(shape.length*.5+2);
          b.post(u,.84,24.92,.138,.74,timber,7,.103,3);
          b.beam([u,1.29,24.92],[pin.z,pin.y-2.1,29-pin.x],.043,0xab8255);
        }
        for(const s of [-1,1])for(const z of [4.28,10.11])
          b.post(s*2.82,.86,z,.132,3.17,timber,7,.121,3);
        HanCities.roof(b,0,3.94,7.22,7.61,7.37,1.96,0x5d5044,1);
        if(side>0)HanCities.lantern(b,-2.23,3.26,10.36,.257);
        group.add(ship);
      }
    }
    b.mesh(group,ctx.mat);ctx.scene.add(group);
    return group;
  }

  // Outcrops are cached by survey cell. A cell is generated only along the
  // coast, using the same signed distance as the beach, so islands remain
  // stable when the camera turns or the terrain LOD changes.
  function rockyShore(ctx){
    const {geo,scene,view,landscape}=ctx,blocks=new Map(),dummy=new T.Object3D();
    const D=landscape.coastDistance,cells=geo.raw.coast,stride=geo.W+1;
    let stone,material;
    function prepare(){
      stone=new T.IcosahedronGeometry(1,1);
      const a=stone.attributes.position;
      for(let i=0;i<a.count;i++){
        const x=a.getX(i),y=a.getY(i),z=a.getZ(i),r=1+.28*noise(x*3.7+y,z*3.6-y);
        a.setXYZ(i,x*r+.146*y,Math.min(y*r,.69+x*.13),z*r);
      }
      stone.computeVertexNormals();
      material=new T.MeshLambertMaterial();
      material.onBeforeCompile=s=>{
        s.uniforms.reef={value:ctx.tex.rock_06};
        s.vertexShader='varying vec3 reefPos;\n'+s.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          reefPos=(instanceMatrix*vec4(position,1.)).xyz;
        `);
        s.fragmentShader='varying vec3 reefPos; uniform sampler2D reef;\n'+s.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          vec2 uv=reefPos.xz*.24+reefPos.y*vec2(.132,.225);
          vec3 strata=texture2D(reef,uv).rgb;
          float dry=smoothstep(.14,.95,reefPos.y+.67*(strata.g-.17));
          diffuseColor.rgb*=mix(vec3(.38,.46,.37),vec3(1.),dry)*(.53+strata*2.73);
        `);
      };
    }
    function build(ix,iz){
      const rand=random(ix*7273+iz*120431),span=25,stones=[],hits=[];
      const ports=ctx.ports.sites.filter(p=>p.sea&&Math.abs(p.x-ix-.5)<.633&&Math.abs(p.z-iz-.5)<.633);
      const sample=(x,z)=>D(ix+x*.001,iz+z*.001)*1000;
      // Grid crossings are refined against the irregular contour. A broad
      // terrace supports sand, steep promontories shed larger rock falls.
      function edge(x,z,dx,dz){
        let a=sample(x,z),b=sample(x+dx,z+dz);
        if((a>0)===(b>0))return;
        for(let i=0;i<6;i++){
          dx*=.5;dz*=.5;
          if((sample(x+dx,z+dz)>0)===(a>0)){x+=dx;z+=dz}
        }
        const X=ix+x*.001,Z=iz+z*.001;
        const steep=clamp(geo.elevation(X,Z)/44,0,1);
        const ridge=noise(X*7.51,Z*7.51)*.53+noise(X*1.07,Z*1.07)*.71;
        if(rand()>.20+ridge*.43+steep*.49)return;
        const tilt=rand()*1.7+ridge*1.4;
        const main=(1.47+rand()*2.65)*(.54+steep*1.24+Math.max(0,ridge));
        const stretch=1+rand()*2.7;
        const coastOffset=(rand()-.65)*23;
        const count=16+Math.floor(rand()*34);
        for(let j=0;j<count;j++){
          const h=(rand()+rand()-1)*main*stretch*2.5;
          const v=(rand()+rand()-1)*main*2.2+coastOffset;
          const u=x+h*Math.cos(tilt)+v*Math.sin(tilt);
          const w=z-h*Math.sin(tilt)+v*Math.cos(tilt);
          const r=main*(j===0?1:.061+Math.pow(rand(),4)*.83);
          const d=sample(u,w);
          if(d>26||d < -24&&r<1.06)continue;
          const y=geo.elevation(ix+u*.001,iz+w*.001)*1.18;
          const beach=mix(y,Math.min(y,Math.max(0,d*.039)),HanWorld.smooth(-55,0,-d))*
            (1-HanWorld.smooth(-155,-4,-d));
          dummy.position.set(u,beach-r*(.08+rand()*.17),w);
          dummy.rotation.set(rand()*.83-.41,tilt+rand()*.71,rand()*.73-.365);
          dummy.scale.set(r*(1.12+.63*rand()),r*(.55+rand()*.57),r*.86);
          dummy.updateMatrix();
          const k=.59+rand()*.73;
          if(ports.some(p=>HanPorts.occupies(p,ix+u*.001,iz+w*.001,r*1.5)))continue;
          stones.push([dummy.matrix.clone(),new T.Color(.233*k,.209*k,.175*k)]);
          if(d<.3&&r>main*.67&&r>1.3)hits.push([ix+u*.001,iz+w*.001,tilt,r*.0013]);
        }
      }
      for(let x=0;x<1000;x+=span)for(let z=0;z<1000;z+=span){
        edge(x,z,span,0);edge(x,z,0,span);
      }
      if(!stones.length)return {hits};
      if(!stone)prepare();
      const mesh=new T.InstancedMesh(stone,material,stones.length);
      mesh.name='潮间礁岩';mesh.position.set(ix,0,iz);mesh.scale.setScalar(.001);
      mesh.castShadow=mesh.receiveShadow=true;
      for(const [i,[m,c]] of stones.entries()){mesh.setMatrixAt(i,m);mesh.setColorAt(i,c)}
      scene.add(mesh);ctx.renderer.shadowMap.needsUpdate=true;
      return {mesh,hits};
    }
    function shoreCell(x,z){
      if(x<0||z<0||x>=geo.W||z>=geo.H)return false;
      const k=x+z*stride,sea=cells[k]>1;
      return sea!==(cells[k+1]>1)||sea!==(cells[k+stride]>1)||sea!==(cells[k+stride+1]>1);
    }
    let stamp=0;
    return ()=>{
      const {x,z,width}=view,reach=.45+Math.min(3.1,1.48*width);
      stamp++;
      const contacts=[];
      if(width<6.3)for(let j=Math.floor(z-reach);j<=z+reach;j++)for(let i=Math.floor(x-reach);i<=x+reach;i++){
        if(!shoreCell(i,j))continue;
        const key=i+j*stride;
        if(!blocks.has(key))blocks.set(key,build(i,j));
        const entry=blocks.get(key);entry.stamp=stamp;
        if(!entry.mesh)continue;
        entry.mesh.visible=true;
        entry.mesh.scale.y=.001*(1-HanWorld.smooth(3.5,6.3,width));
        for(const [u,v,theta,r] of entry.hits){
          const d2=(x-u)**2+(z-v)**2;
          if(d2<(width+.04)**2)contacts.push({d2,u,v,theta,r});
        }
      }
      contacts.sort((a,b)=>a.d2-b.d2);
      for(const {u,v,theta,r} of contacts)ctx.water.hit(u,v,theta,r,.78,r*2.1,u*9.);
      for(const [id,entry] of blocks){
        if(entry.stamp===stamp)continue;
        if(entry.mesh)entry.mesh.visible=false;
        if(blocks.size>36||stamp-entry.stamp>120){
          if(entry.mesh){scene.remove(entry.mesh);entry.mesh.dispose()}
          blocks.delete(id);
        }
      }
    };
  }


  // Beds of common reed follow the water side of the refined lowland
  // shoreline. Each half-kilometre tile shares the same clump mesh.
  function reedBeds(ctx){
    const {scene,landscape,view}=ctx;
    const beds=new Map(),holder=new T.Object3D();
    let shape,material,source,stamp=0;
    function prepare(){
      const rand=random(7314),p=[],rgb=[];
      function vertex(x,y,z,tint){p.push(x,y,z);rgb.push(...tint)}
      for(let i=0;i<15;i++){
        const a=i*2.39996,c=Math.cos(a),s=Math.sin(a),t=rand()*.7;
        const x=c*t,z=s*t,w=.049+.073*rand();
        const h=.51+1.36*rand(),bend=.12+rand()*.54;
        vertex(x+s*w,-.49,z-c*w,[.048,.057,.017]);
        vertex(x-s*w,-.49,z+c*w,[.092,.102,.034]);
        vertex(x+c*bend,h,z+s*bend,[.39,.404,.102]);
        if(i%3)continue;
        // Taller seed heads rise above the leaning leaves.
        const u=x+.12,v=z+.07,y=1.65+.64*rand();
        vertex(x-.054,-.18,z,[.108,.107,.039]);
        vertex(x+.054,-.18,z+.027,[.164,.131,.064]);
        vertex(u,y,v,[.37,.317,.132]);
        vertex(u-.038,y-.29,v-.022,[.39,.28,.115]);
        vertex(u+.04,y-.29,v+.022,[.53,.39,.167]);
        vertex(u+.062,y+.135,v+.025,[.88,.733,.439]);
      }
      shape=new T.BufferGeometry();
      shape.setAttribute('position',new T.Float32BufferAttribute(p,3));
      shape.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
      shape.computeVertexNormals();
      material=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true});
      material.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,ctx.uniforms);
        shader.vertexShader='uniform float clock,summer,winter,autumn;\n'+shader.vertexShader
          .replace('#include <begin_vertex>',`
          #include <begin_vertex>
          vec2 p=instanceMatrix[3].xz;
          float bend=.095*sin(dot(p,vec2(.134,.083))-1.71*clock)+.055*cos(p.x*.49-.92*clock);
          transformed.xz+=vec2(bend,bend*.46)*max(0.,position.y);
          vColor.xyz*=vec3(1.-.23*summer,1.,1.)+autumn*vec3(.48,-.16,.08)+winter*vec3(.26,-.04,.57);
        `);
      };
    }
    function build(id,edge){
      const i=id%8192,j=Math.floor(id/8192),rand=random(id*3779+1733);
      const stems=[];
      for(let k=0;k<edge.length;k+=4){
        const x=edge[k],z=edge[k+1],dx=edge[k+2]-x,dz=edge[k+3]-z;
        const len=Math.hypot(dx,dz);
        const wet=.38+.52*noise(x*6.73,z*6.73)+.32*noise(x*21,z*21);
        if(wet<.09||len<.001)continue;
        const deep=Math.min(1,wet)*8.7;
        for(let r=0;r<len*(1350+wet*4400);r++){
          const t=rand(),d=.81+deep*rand()*(rand()<.09?1.82:1.);
          const u=x+t*dx+d*.001*dz/len,v=z+t*dz-d*.001*dx/len;
          const exposure=.62+noise(u*133,v*133)*.61;
          if(rand()>exposure+.17)continue;
          const h=(.48+.58*rand())*(.61+.47*exposure+.13*wet);
          holder.position.set((u-i*.5)*1000,-.116,(v-j*.5)*1000);
          holder.rotation.set(0,rand()*6.28,0);
          holder.scale.set(1.14+rand(),h,1.24+rand());
          holder.updateMatrix();stems.push(holder.matrix.clone());
        }
      }
      if(!stems.length)return {};
      if(!shape)prepare();
      const mesh=new T.InstancedMesh(shape,material,stems.length);
      for(let k=0;k<stems.length;k++)mesh.setMatrixAt(k,stems[k]);
      mesh.position.set(i*.5,0,j*.5);mesh.scale.setScalar(.001);
      mesh.name='湖滨芦苇';mesh.receiveShadow=true;scene.add(mesh);
      return {mesh};
    }
    return ()=>{
      const {x,z,width}=view,active=landscape.basins.active;
      const form=active?.form;
      if(source!==form){
        for(const {mesh} of beds.values())if(mesh){scene.remove(mesh);mesh.dispose()}
        beds.clear();source=form;
      }
      stamp++;
      if(form?.cells&&width<2.48){
        const reach=Math.min(1.7,.126+width*1.35);
        for(let j=Math.floor((z-reach)*2);j<=(z+reach)*2;j++)for(let i=Math.floor((x-reach)*2);i<=(x+reach)*2;i++){
          const id=i+j*8192,edge=form.cells.get(id);
          if(!edge)continue;
          if(!beds.has(id))beds.set(id,build(id,edge));
          const bed=beds.get(id);bed.stamp=stamp;
          const {mesh}=bed;
          if(!mesh)continue;
          mesh.visible=true;
          mesh.position.y=(active.level-1.88)*ctx.geo.exaggeration*.001;
          mesh.scale.y=.001*(1-HanWorld.smooth(1.,2.48,width));
        }
      }
      for(const [id,bed] of beds){
        if(bed.stamp===stamp)continue;
        if(bed.mesh)bed.mesh.visible=false;
        if(beds.size>32||stamp-bed.stamp>100){
          if(bed.mesh){scene.remove(bed.mesh);bed.mesh.dispose()}
          beds.delete(id);
        }
      }
    };
  }


  const lakeCell=.79;
  function fishingCourse(i,j){
    const k=i+8192*j,r=random(k*3959+1891);
    const x=lakeCell*(i+.26+.48*r()),z=lakeCell*(j+.26+.48*r());
    if(r()<.28)return null;
    return {x,z,phase:r()*Math.PI*2,rx:.117+r()*.079,rz:.073+r()*.053,
      rate:(.008+r()*.004)*(r()>.5?1:-1),sail:+(r()<.56),scale:.84+.38*r()};
  }
  function vesselAt(o,time){
    const a=o.phase+o.rate*time,co=Math.cos(a),si=Math.sin(a);
    return {x:o.x+co*o.rx,z:o.z+si*o.rz,du:-si*o.rate*o.rx,dv:co*o.rate*o.rz};
  }
  // Frame a fishing boat where it actually is on entry, then release the
  // camera for free navigation. The simulation clock never gets rewound.
  function fishingFocus(x,z,time){
    const route=fishingCourse(Math.floor(x/lakeCell),Math.floor(z/lakeCell));
    return route?vesselAt(route,time):{x,z};
  }
  // Sparse fishing routes on open lowland lakes. Each circuit has a fixed
  // centre and period, so revisiting a tile does not restart a boat.
  function lakeTraffic(ctx){
    const {geo,landscape,scene,view}=ctx;
    const holder=new T.Object3D(),types=['fisher','trader','sampan','strait'];
    const fleet=types.map(type=>{
      const mesh=new T.InstancedMesh(ctx.ships.geometry(type,false),ctx.ships.mat,49);
      mesh.userData.type=type;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.frustumCulled=false;mesh.receiveShadow=true;
      mesh.name='湖上渔舟';mesh.count=0;mesh.visible=false;
      ctx.mirror.vessel?.(mesh);
      scene.add(mesh);
      return mesh;
    });
    let cache,form;
    function route(i,j){
      const k=i+8192*j;
      if(cache.has(k))return cache.get(k);
      const info=fishingCourse(i,j);
      if(!info){cache.set(k,null);return}
      const {x,z}=info;
      // Reserve room for the turn, bow, tidal flats and a rough shore.
      for(let h=0;h<9;h++){
        const a=h*Math.PI/4,d=h===8?0:.372;
        const u=x+Math.cos(a)*d,v=z+Math.sin(a)*d;
        if(!form.lake.inside(u,v)||geo.base(u,v)>form.level+16){
          cache.set(k,null);return;
        }
      }
      cache.set(k,info);
      return info;
    }
    return time=>{
      const {x,z,width}=view,basin=landscape.basins.active;
      for(const mesh of fleet){mesh.visible=false;mesh.count=0}
      if(!basin?.form.cells||basin.gap>Math.min(.45,width*.39)||width>5.4)return;
      if(form!==basin.form){form=basin.form;cache=new Map()}
      // Three composes the parent model-view matrix in double precision.
      // A float32 instance at 2844 km would jump 24 cm at a time. Keep
      // only the same small offsets as the wake in the instance buffer.
      const level=(basin.level-1.88)*geo.exaggeration*.001;
      for(const mesh of fleet){
        mesh.position.set(x,level,z);
        mesh.geometry=ctx.ships.geometry(mesh.userData.type,width<.58);
      }
      const cx=Math.floor(x/lakeCell),cz=Math.floor(z/lakeCell);
      const reach=Math.min(2.29,Math.max(.51,width*1.87));
      for(let j=cz-3;j<=cz+3;j++)for(let i=cx-3;i<=cx+3;i++){
        const o=route(i,j);
        if(!o)continue;
        const {x:u,z:v,du,dv}=vesselAt(o,time);
        if(Math.abs(u-x)>reach||Math.abs(v-z)>reach||geo.elevation(u,v)>basin.level+22)continue;
        const yaw=Math.atan2(du,dv),velocity=Math.hypot(du,dv)*1000;
        holder.position.set(u-x,.00019+.000042*Math.sin(time*1.86+o.phase),v-z);
        holder.rotation.set(.018*Math.cos(time*1.37+o.phase),yaw,.029*Math.sin(time*1.18+o.phase),'YXZ');
        holder.scale.setScalar(o.scale*.001);holder.updateMatrix();
        const mesh=fleet[o.sail+(o.phase<1.75?2:0)];
        mesh.setMatrixAt(mesh.count++,holder.matrix);
        ctx.water.boat(u,v,yaw,velocity*.49,HanShips.types[mesh.userData.type].length*.0005*o.scale,o.phase,.85);
      }
      for(const mesh of fleet)if(mesh.count){mesh.instanceMatrix.needsUpdate=true;mesh.visible=true}
    };
  }


  function install(ctx){
    const {scene,geo,view}=ctx;
    const cache=new Map(),shore=rockyShore(ctx),reeds=reedBeds(ctx);
    const fishing=lakeTraffic(ctx);
    const flotilla=new T.Group();scene.add(flotilla);
    const ships=[];
    let last='';
    function shipping(time){
      const {x,z,width}=view;
      flotilla.visible=width<10.9;
      if(!flotilla.visible)return;
      const near=geo.river(x,z,2.01);
      if(!near){flotilla.visible=false;return}
      const line=near.line,landings=ctx.ports.rivers.get(line.id);
      // Scroll each lane by whole route cells. The old 127-second time
      // wrap moved every ship, and its wake, by up to a quarter kilometre.
      const speed=.00152,shift=Math.floor(4*speed*time);
      const key=line.id+'-'+Math.round(near.s*1.72)+'-'+shift;
      if(last!==key){
        last=key;
        for(const ship of ships)flotilla.remove(ship);
        ships.length=0;
        for(const lane of [-1,1])for(let i=Math.floor(near.s*4)-13;i<=Math.ceil(near.s*4)+13;i++){
          const source=i-lane*shift;
          const rand=random(source*7937+line.id*1039);
          if(rand()<.36)continue;
          const n=rand()>.64?3:1;
          const side=rand()<.5?-1:1,offset=side*(.16+.15*rand());
          if(side!==lane)continue;
          const s=source/4+rand()*.15-side*(.07+rand()*.053);
          for(let j=0;j<n;j++){
            const types=j?['sampan','grain','fisher','skiff']:line.width>.39?
              ['trader','grain','patrol','trader','tower','grain']:['trader','fisher','grain','sampan'];
            const type=types[Math.abs(source*13+line.id*3+j)%types.length];
            const ship=ctx.ships.mesh(type);
            Object.assign(ship.userData,{s:s+j*.048,offset:offset+(rand()-.5)*.047,speed:side*speed});
            ship.scale.setScalar(j?.00095:.00105);
            flotilla.add(ship);ships.push(ship);
          }
        }
      }
      for(const ship of ships){
        const {s,offset,speed}=ship.userData,v=line.sample(s+speed*time);
        const lead=Math.max(.017,v.width*.18);
        const a=line.sample(v.s-lead),b=line.sample(v.s+lead);
        const angle=Math.atan2(b.x-a.x,b.z-a.z);
        const lane=HanPorts.channel(landings,v.s,v.width,offset);
        const px=v.x+Math.cos(angle)*lane*v.width,pz=v.z-Math.sin(angle)*lane*v.width;
        const close=Math.hypot(px-x,pz-z)<Math.max(1.3,width*1.67);
        ship.visible=close&&v.s>.043&&v.s<line.total-.043;
        if(!ship.visible)continue;
        for(const w of geo.crossings)if(w.riverId===line.id&&!w.ferry&&Math.abs(w.at-v.s)<.023){ship.visible=false;break}
        if(!ship.visible)continue;
        // Face the tangent of the detour, not the centreline, while
        // leaving room for traffic entering or passing a wharf.
        const turn=landings?HanPorts.channel(landings,v.s+.012,v.width,offset)-
          HanPorts.channel(landings,v.s-.012,v.width,offset):0;
        const heading=angle+Math.atan2(turn*v.width,.024)+(speed<0?Math.PI:0);
        const {type}=ship.userData;
        ship.geometry=ctx.ships.geometry(type,width<.8&&Math.hypot(px-x,pz-z)<width*2.03+.04);
        ship.rotation.y=heading;ship.rotation.z=.029*Math.sin(time*.97+s*1.33);
        ship.position.set(px,geo.surface(px,pz)-geo.exaggeration*.00188+.00024+.000082*Math.sin(time*1.41+s*24),pz);
        ctx.water?.boat(px,pz,heading,Math.min(1,Math.abs(speed)*520),
          HanShips.types[type].length*.5*ship.scale.x,s*1.7,ship.scale.x>.001?.98:.76);
      }
    }
    function update(time){
      const {x,z,width}=view;
      const visible=new Set();
      if(width<16)for(let i=0;i<geo.crossings.length;i++){
        const o=geo.crossings[i];
        if(Math.hypot(o.x-x,o.z-z)>width*1.86+.7*o.span)continue;
        if(!cache.has(i)){
          cache.set(i,crossing(ctx,o,i));ctx.renderer.shadowMap.needsUpdate=true;
        }
        const g=cache.get(i);
        g.position.y=geo.surface(o.x,o.z);g.visible=true;visible.add(i);
        if(o.ferry)for(const ship of g.children){
          const {berth,type}=ship.userData;
          if(!berth)continue;
          const [x,z]=berth;
          ship.geometry=ctx.ships.geometry(type,width<.64,true);
          ship.position.y=(geo.surface(x,z)-g.position.y)*1000-1.88*geo.exaggeration+.08+.04*Math.sin(time*1.36+i);
          ctx.water.boat(x,z,ship.rotation.y,0,HanShips.types[type].length*.0005,i,.6);
        }
      }
      for(const [id,g] of cache)if(!visible.has(id)){
        g.visible=false;
        if(cache.size>16){HanCities.clearGroup(g);cache.delete(id)}
      }
      shipping(time);fishing(time);shore();reeds();
    }
    return {update};
  }
  root.HanBanks={install,fishingFocus};

})(window,THREE);
