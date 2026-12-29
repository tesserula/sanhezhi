// SPDX-License-Identifier: MPL-2.0
/* The campaign scenery shares the city's actual house meshes, tile,
 * plaster, loam, gravel, timber, tree and flag materials. Only the unique
 * fittings below need an extra geometry, cached once per WebGL context. */
function chengduRenderer(ctx,land){
  'use strict';
  const T=THREE,{Batch}=HanArt,{random}=HanWorld;
  const {roof,pavilion,market,lantern,houses,clearGroup}=HanCities;
  const {well,cart,store}=HanQuarter;
  const town=ctx.geo.towns[land.cityId],style=HanCities.styleFor(town),half=Math.PI*.5;
  const timber=0x714629,bark=0x563822,slate=0x514a43,stone=0x92826a;
  const cache=new Map();
  function fixture(name){
    if(cache.has(name))return cache.get(name);
    const b=new Batch(),rand=random(name==='stall2'?319:903);
    function wall(x,z,w,d,h){
      b.box(x,0,z,w,h,d,0xb4a383,9);
      b.box(x,h,z,w+.22,.19,d+.22,slate,2);
    }
    switch(name){
      case 'wall':{
        for(const a of [-1,1]){
          wall(a*22.43,0,.61,44.82,1.67);
          wall(a*12.47,22.43,20.56,.57,1.77);
          b.box(a*2.31,0,22.4,.36,2.73,.39,bark,3);
          lantern(b,a*1.98,2.09,23.08,.22);
        }
        wall(0,-22.43,45.4,.57,1.69);
        b.box(0,2.43,22.43,5.36,.27,.53,timber,3);
        roof(b,0,2.66,22.13,6.7,3.42,1.32,style.tile,1,style.trim);
        break;
      }
      case 'post':
        b.post(0,-.46,0,.126,4.71,timber,7,.105,3);
        b.post(0,-.22,0,.37,.64,stone,7,.28,1);
        b.box(0,3.92,0,2.34,.15,.16,bark,3);
        for(const s of [-1,1])lantern(b,s*.921,3.38,0,.316);
        break;
      case 'stall':case 'stall2':
        market(b,0,0,4.68,rand);
        for(let j=0;j<3;j++)b.post(1.81-j*.78,.05,-1.16,.32,.59+rand()*.4,0x8a4f32,7,.29,3);
        break;
      case 'store':store(b,0,0,10.63,5.82,0x977f4b);break;
      case 'cart':cart(b,0,0,0,rand);break;
      case 'handcart':cart(b,0,0,0,rand,0,HanGait.handles.cart);break;
      case 'wheels':HanQuarter.cartWheels(b);break;
      case 'well':well(b,0,0,style,roof);break;
      case 'hall':
        b.box(0,.04,0,23.77,1.28,13.42,0x9a8972,9,.95);
        b.box(0,1.31,0,23.32,.34,13.26,0xbda98b,1);
        pavilion(b,0,1.65,0,18.14,8.58,5.63,style,1);
        HanCities.staircase(b,0,0,9.4,5.69,1.62,2.95,7);
        for(const s of [-1,1]){
          for(let j=0;j<3;j++)b.post(s*(2.93+j*3.45),1.63,5.53,.21,5.72,0x833025,7,.19,3);
          lantern(b,s*3.7,6.32,5.78,.43);
        }
        break;
      case 'stockade':
        for(let j=0;j<4;j++){
          b.place(0,0,0,j*half);
          for(const sign of [-1,1]){
            const span=j?22.38:19.28;
            for(const y of [.37,1.92])b.box(sign*(22.38-span/2),y,22.03,span,.28,.32,bark,3);
            b.box(sign*(22.38-span/2),0,22.42,span,1.89,.34,0x835135,3);
            for(let k=0;k<span;k+=1.42){
              const x=sign*(22.26-k);
              b.box(x,0,22.52,.43,2.42,.42,timber,3);
              b.post(x,2.42,22.52,.29,.65,0xb18a5b,4,0,3);
            }
          }
        }
        b.place(0,0,0);
        for(const s of [-1,1])b.box(s*3.02,0,22.04,.53,4.79,.53,bark,3);
        b.box(0,4.19,22.04,8.5,.53,.64,0x7c3421,3);
        roof(b,0,4.61,22.04,9.33,4.11,1.81,style.tile,1);
        break;
      case 'tower':
        for(const x of [-2.6,2.6])for(const z of [-2.6,2.6]){
          b.post(x,0,z,.33,9.65,timber,7,.28,3);
          b.beam([x,1.01,z],[x,5.84,-z],.135,bark,3);
          b.beam([x,1.01,z],[-x,5.84,z],.135,bark,3);
        }
        b.box(0,5.97,0,6.73,.42,6.73,timber,3);
        for(const s of [-1,1]){
          b.box(s*2.83,6.34,0,.32,1.27,6.15,0x623920,3);
          b.box(0,6.34,s*2.83,6.15,1.27,.32,0x623920,3);
        }
        roof(b,0,9.67,0,8.43,8.43,2.97,style.tile,1);
        break;
      case 'canopy':pavilion(b,0,.06,0,11.39,6.43,4.83,style,1);break;
      case 'mast':
        b.post(0,0,-1.97,.213,15.21,0x54331f,7,.096,3);
        b.post(0,0,-1.97,.49,.53,stone,6,.47,1);
        break;
      case 'target':
        b.box(0,0,0,.16,2.21,.17,timber,3);
        b.box(0,1.12,0,1.44,1.44,.23,0xc9ac79,3);
        b.box(0,1.47,.134,.72,.72,.045,0x842f22);
        break;
      case 'hay':
        for(const s of [-1,1]){
          b.post(0,.051,s*1.62,1.32,1.73,0x987a3c,9,1.21,13);
          b.post(0,1.74,s*1.62,1.47,1.41,0xb59b59,9,.13,13);
        }
        break;
      case 'embankment':
        b.box(0,0,0,.94,.49,36,0x756953,1);
        for(let j=-8;j<=8;j++)b.post(-.19,0,j*2,.131,.75,timber,6,.14,3);
        break;
      case 'sluice':
        for(let i=-17;i<=17;i++)b.box(0,.43,i*1.13,3.75,.16,1.09,0x926a49,3);
        for(const s of [-1,1]){
          for(let i=-5;i<=5;i++)b.post(s*1.77,-.1,i*3.8,.113,1.68,bark,6,.093,3);
          b.box(s*1.77,1.39,0,.15,.17,38.3,timber,3);
          b.box(s*2.7,0,17.35,.4,4.09,.4,timber,3);
        }
        b.box(0,3.85,17.35,6.11,.43,.46,timber,3);
        roof(b,0,4.21,17.35,7.53,3.67,1.63,style.tile,1);
        break;
      case 'loft':{
        b.box(0,.04,0,21.5,1.45,12.4,0x968570,9,.94);
        b.box(0,1.48,0,20.8,.22,12,0xb9a58b,1);
        pavilion(b,0,1.71,0,16.4,8.28,5.28,style,2,true);
        HanCities.staircase(b,0,0,9.1,6.2,1.71,3.18,8);
        for(const s of [-1,1]){
          lantern(b,s*6.5,5.85,4.57,.45);
          b.box(s*7.21,1.71,5.73,5.56,.14,.16,0x94351e,3);
          for(let j=0;j<4;j++)b.box(s*(4.74+j*1.69),1.71,5.73,.16,1.06,.16,timber,3);
          b.box(s*7.21,2.6,5.73,5.56,.16,.16,0x94351e,3);
        }
        break;
      }
      case 'que':{
        b.box(0,.03,0,4.12,.73,4.07,stone,1,.92);
        b.box(0,.76,0,3.5,6.09,3.27,0x9c734e,9,.82);
        for(const y of [1.4,6.26,6.93])b.box(0,y,0,3.94,.32,3.93,bark,3);
        b.box(0,2.03,1.61,1.03,3.5,.23,0x6d2e1c,3);
        for(let j=0;j<4;j++)b.box(0,2.42+j*.79,1.75,.51,.24,.053,0xccab73);
        pavilion(b,0,7.21,0,4.2,3.8,2.08,style,1);
        break;
      }
      case 'portico':case 'stable':{
        const paddock=name==='stable';
        b.box(0,.031,0,17.49,.22,6.22,0x958463,10);
        for(const sign of [-1,1]){
          for(let j=-2;j<=2;j++){
            b.post(j*4,.21,sign*2.4,.181,3.95,paddock?bark:0x822e21,7,.14,3);
            b.box(j*4,3.8,sign*2.4,.75,.26,.64,timber,3);
          }
          b.box(0,4.03,sign*2.39,17.02,.23,.27,timber,3);
        }
        roof(b,0,4.27,0,18.71,7.69,2.63,paddock?0x80704d:style.tile,1,style.trim);
        if(paddock){
          b.box(0,.26,-2.51,16,2.69,.17,0x926945,3);
          for(let j=-2;j<=2;j++)b.box(j*4,.23,0,.18,1.51,4.8,timber,3);
          for(const y of [.81,1.33])b.box(0,y,2.46,16.38,.115,.13,bark,3);
          for(let j=-1;j<=2;j++)b.post(j*4-2,.24,-.72,.96,1.55,0xb79353,8,.83,13);
        }else for(const s of [-1,1])lantern(b,s*7.1,3.21,2.4,.31);
        break;
      }
      case 'silk':case 'herbs':case 'arms':{
        const silk=name==='silk',arms=name==='arms';
        const height=silk?3.4:arms?2.4:1.52;
        for(const s of [-1,1]){
          b.box(s*3.76,.052,0,.18,height,.22,bark,3);
          b.box(s*3.76,.05,0,.33,.17,2.6,bark,3);
          b.beam([s*3.76,.18,1.13],[s*3.76,1.33,0],.07,timber,3);
        }
        b.box(0,height,0,8.3,.15,.19,timber,3);
        if(silk){
          for(let j=0;j<4;j++){
            const x=j*1.82-2.73,cloth=[0xac4736,0xe1af61,0x458889,0xbb6265][j];
            b.box(x,.43,.1,1.67,3.12,.07,cloth,4);
            for(const y of [.57,.89,3.2])b.box(x,y,.1,1.68,.091,.1,0xeac487,4);
            b.beam([x-.5,1.99,.17],[x,2.48,.17],.044,0xeac487);
            b.beam([x,2.48,.17],[x+.5,1.99,.17],.044,0xeac487);
            b.beam([x+.5,1.99,.17],[x,1.5,.17],.044,0xeac487);
            b.beam([x,1.5,.17],[x-.5,1.99,.17],.044,0xeac487);
          }
        }else if(arms){
          b.box(0,.63,0,7.6,.18,.21,bark,3);
          for(let j=-4;j<=4;j++){
            b.post(j*.78,.09,.17,.061,3.82,0x8f3c23,6,.052,3);
            b.post(j*.78,3.89,.17,.16,.79,0x9b9e9b,4,0);
            b.post(j*.78,3.47,.17,.15,.36,0xab4724,5,.068);
          }
        }else{
          b.box(0,.94,0,7.88,.19,2.04,timber,3);
          for(let j=-2;j<=2;j++){
            b.post(j*1.45,1.13,0,.71,.15,0xb9945c,10,.74,4);
            b.post(j*1.45,1.29,0,.64,.16,j%2?0x708337:0xa95333,10,.52);
          }
        }
        break;
      }
      case 'mill':{
        for(const sign of [-1,1]){
          b.box(0,.1,sign*1.49,.52,3.53,.48,bark,3);
          for(let j=0;j<16;j++){
            const phi=j*Math.PI/8;
            const tip=(a,z)=>[3.48*Math.cos(a),3.89+3.48*Math.sin(a),z];
            const p=tip(phi,sign*1.12),q=tip(phi+Math.PI/8,sign*1.12);
            b.beam(p,q,.158,bark,3);
            if(j%2)b.beam([0,3.89,sign*1.12],p,.099,timber,3);
            if(sign>0)b.beam(p,tip(phi,-1.12),.253,0x9c7248,3);
          }
        }
        b.box(0,3.64,0,.47,.44,4.6,0x553d29,3);
        break;
      }
      case 'forge':{
        b.post(0,.075,0,3.11,.83,0x877460,11,3.07,1);
        b.post(0,.9,0,2.9,2.72,0x946044,11,2.67,9);
        b.post(0,3.62,0,2.7,2.93,0x834c36,11,1.03,9);
        b.post(0,6.42,0,1.12,1.32,0x513a2f,9,1.04,1);
        b.box(0,.52,2.61,1.63,1.67,.62,0x35201b,1);
        b.box(0,.52,3.53,1.49,.35,1.32,0xc24b21,8);
        for(const x of [-.48,.0,.56])b.post(x,.8,3.15,.32,.77+rand()*.51,0xfba34b,5,.04,8);
        break;
      }
      case 'horse':{
        const coat=0x965132,tail=0x39231b;
        b.beam([0,1.14,-.62],[0,1.2,.56],.33,coat,0,.32);
        b.beam([0,1.14,.38],[0,1.92,.81],.274,coat,0,.165);
        b.beam([0,1.91,.82],[0,1.72,1.28],.173,coat,0,.119);
        b.beam([0,1.75,1.14],[0,1.69,1.34],.125,0x4c3025,0,.106);
        b.beam([0,1.44,.2],[0,2.08,.73],.083,tail);
        b.beam([0,1.36,-.6],[.15,.41,-.94],.077,tail,0,.122);
        for(const x of [-.165,.165]){
          b.post(x*.72,2.025,.81,.055,.21,coat,5,.014);
          for(const z of [-.41,.46]){
            const kz=z+(z<0?-.18:.02)+x*.7;
            b.beam([x,1.16,z],[x,.55,kz],.126,coat,0,.061);
            b.beam([x,.55,kz],[x,.13,kz+.076],.066,coat,0,.049);
            b.box(x,.04,kz+.115,.167,.151,.19,tail);
          }
        }
        break;
      }
      case 'materials':
        for(let j=0;j<4;j++)for(let r=0;r<4-j;r++){
          b.box(0,.1+j*.86,-4.2+r*1.04+j*.52,12,.81,.91,j%2?bark:timber,3);
        }
        for(let j=0;j<3;j++)for(let r=0;r<4;r++){
          b.box((r-1.5)*2.86,.13+j*.69,2.47,2.75,.62,3.23,stone,1);
        }
        break;
      case 'works':
        for(const u of [-11,11])for(const v of [-9,9]){
          b.box(u,0,v,.49,7.56,.49,timber,3);
          b.beam([u,.46,v],[-u,6.43,v],.133,timber,3);
          b.box(u,6.25,0,.31,.46,20,bark,3);
        }
        for(const v of [-9,9])b.box(0,6.61,v,24,.43,.46,bark,3);
        for(let j=0;j<8;j++)b.box(-9,.19+(j%3)*.34,12+Math.floor(j/3)*.38,12,.32,.32,timber,3);
        for(let j=0;j<4;j++)b.box(10,.1+j*.42,13,4.12,.39,2.51,stone,1);
        break;
      default:throw new Error('未知营造构件 '+name);
    }
    const geometry=b.geometry();cache.set(name,geometry);return geometry;
  }
  let root,near,far,lights,traffic,carts,wheels,actors,poses,painted,residents,journeys;
  const lastCamera=new T.Matrix4(),lastLens=new T.Matrix4();
  let lastHeight;
  const helper=new T.Object3D(),light=new T.Color();
  function population(data){
    residents=[];
    let vehicles=0;
    for(let j=0;j<data.length;j+=land.poseSize){
      const id=data[j+6],cart=data[j+7];
      vehicles+=cart;
      const who=HanPeople.traveller(id,data[j+5],cart);
      const trip=data[j+8];
      // Fit an integral number of strides to the loop, so even the last
      // footfall joins continuously to the first.
      who.stride=trip/(who.height*Math.ceil(trip/(who.height*who.stride)));
      residents.push(who);
    }
    traffic=new T.Group();traffic.name='城郊行旅';
    actors=HanTraffic.walkers(ctx,traffic,residents.length);
    function moving(name,label){
      const mesh=new T.InstancedMesh(fixture(name),ctx.mat,Math.max(1,vehicles));
      mesh.name=label;mesh.userData.shared=true;mesh.receiveShadow=true;mesh.frustumCulled=false;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      ctx.mirror.moving?.(mesh);
      traffic.add(mesh);
      return mesh;
    }
    carts=moving('handcart','粮车');wheels=moving('wheels','车轮');
    root.add(traffic);
    journeys=HanFootpaths.journeys(land.poseSize);
    painted=null;walk(data);
    ctx.parcelTraffic=paint;
  }
  function walk(data){
    poses=data;
    journeys.push(data,performance.now()*.001);
  }
  function paint(time){
    if(!traffic.visible)return;
    const data=journeys.sample(ctx.game.speed?time:0);
    if(data===poses&&painted===data&&lastHeight===ctx.canvas.height&&lastCamera.equals(ctx.cam.matrixWorldInverse)
      &&lastLens.equals(ctx.cam.projectionMatrix))return;
    lastHeight=ctx.canvas.height;lastLens.copy(ctx.cam.projectionMatrix);
    lastCamera.copy(ctx.cam.matrixWorldInverse);
    painted=data;actors.begin(true);carts.count=wheels.count=0;
    for(let j=0;j<data.length;j+=land.poseSize){
      const x=data[j],z=data[j+1],y=data[j+2],a=data[j+3];
      const who=residents[j/land.poseSize],cart=data[j+7];
      const phase=data[j+4]/(who.height*who.stride)+who.seed;
      who.look.grade=data[j+9];
      actors.person(who,x,y,z,a,phase,ctx.uniforms.clock.value);
      if(cart){
        const {drawbar,axle}=HanQuarter;
        helper.position.set(x,y,z);
        helper.rotation.set(-Math.atan(who.look.grade),a,0,'YXZ');
        helper.scale.setScalar(1);helper.translateZ(-drawbar);helper.updateMatrix();
        carts.setMatrixAt(carts.count++,helper.matrix);
        // Match an integral number of spokes around the full round trip.
        const spoke=Math.PI/6,trip=data[j+8];
        helper.translateY(axle);
        helper.rotateX(Math.round(trip/(axle*spoke))*spoke*data[j+4]/trip);
        helper.updateMatrix();
        wheels.setMatrixAt(wheels.count++,helper.matrix);
      }
    }
    actors.finish();carts.instanceMatrix.needsUpdate=wheels.instanceMatrix.needsUpdate=true;
  }
  function replace(data){
    if(root)clearGroup(root);
    root=new T.Group();root.name=town.name+'营造';
    root.scale.setScalar(.001);root.rotation.y=town.angle;
    root.position.set(town.x,ctx.geo.surface(town.x,town.z),town.z);
    const geo=new T.BufferGeometry();
    for(const [key,array] of [['position',data.positions],['color',data.colors],['surface',data.surfaces],['normal',data.normals]])
      geo.setAttribute(key,new T.BufferAttribute(array,3));
    geo.setIndex(new T.BufferAttribute(data.indices,1));
    const pavement=new T.Mesh(geo,ctx.mat);
    pavement.name='街道与院地';pavement.receiveShadow=true;root.add(pavement);
    for(const [name,batch] of Object.entries(data.pieces)){
      const mesh=new T.InstancedMesh(fixture(name),ctx.mat,batch.length);
      mesh.name=name;mesh.userData.shared=true;mesh.castShadow=true;mesh.receiveShadow=true;
      batch.forEach(([x,y,z,angle,scale,v,height=scale],i)=>{
        helper.position.set(x,y,z);helper.rotation.set(0,angle,0);helper.scale.set(scale,height,scale);helper.updateMatrix();
        mesh.setMatrixAt(i,helper.matrix);mesh.setColorAt(i,light.setRGB(v,v,v));
      });
      mesh.computeBoundingSphere();root.add(mesh);
    }
    near=new T.Group();far=new T.Group();near.name='坊舍近景';far.name='坊舍远景';
    houses(far,ctx.cities.catalog.low,ctx.mat,data.homes);
    houses(near,ctx.cities.catalog.high,ctx.mat,data.homes);
    lights=HanCities.lanterns(root,ctx,data.homes);
    ctx.foliage.plant(root,data.trees,4197);
    if(data.flags.length){
      ctx.standards??=HanTraffic.standards(ctx);
      ctx.standards.make(data.flags,root);
    }
    root.add(far,near);population(data.agents);ctx.scene.add(root);
    const old=ctx.parcelMasks;
    const {masks,rotated}=data,routes=data.routes.flat();
    const changed=(a,b)=>a.length!==b.length||a.some((n,i)=>n!==b[i]);
    if(!old||old.town!==town||changed(old.masks,masks)||changed(old.rotated,rotated)||changed(old.routes,routes))
      ctx.parcelMasks={town,masks,rotated,routes};
    ctx.parcelShadows={homes:data.homes,trees:data.trees,feet:data.feet};
    ctx.renderer.shadowMap.needsUpdate=true;
    update();
  }
  function update(){
    if(!root)return;
    const {width,x,z}=ctx.view;
    // Keep the suburb and the actual city meshes at the same zoom cutoff,
    // including the wide overhead views of Chang'an and Luoyang.
    root.visible=width<Math.max(10,Math.max(town.w,town.d)*3.8);
    root.position.y=town.elev*ctx.geo.exaggeration*.001;
    root.scale.y=.001*ctx.geo.exaggeration/1.18;
    const detailed=width<.82;
    if(detailed!==near.visible)ctx.renderer.shadowMap.needsUpdate=true;
    if(lights)lights.visible=width<9;
    near.visible=detailed;far.visible=!detailed;
    const u=(x-town.x)*1000,v=(z-town.z)*1000;
    const a=u*town.co-v*town.si,b=v*town.co+u*town.si;
    const r=width*1730+50;
    traffic.visible=root.visible&&width<1.75&&(
      land.contains(a,b,r)||land.clearance?.bounds.some(({p,q})=>
        Math.min(p.x,q.x)<x*1000+r&&Math.max(p.x,q.x)>x*1000-r&&
        Math.min(p.z,q.z)<z*1000+r&&Math.max(p.z,q.z)>z*1000-r));
    return traffic.visible;
  }
  function dispose(){
    if(root)clearGroup(root);
    for(const geo of cache.values())geo.dispose();
    cache.clear();root=null;poses=null;
    ctx.parcelMasks=ctx.parcelShadows=ctx.parcelTraffic=null;
    ctx.renderer.shadowMap.needsUpdate=true;
  }
  return {replace,update,walk,dispose};
}
