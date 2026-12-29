// SPDX-License-Identifier: MPL-2.0

/* Camera in Lambert coordinates. A smooth change of focal length joins a
 * low-altitude perspective with a near-orthographic province map. */
(function(root,T){
  'use strict';
  const {clamp,mix,smooth}=HanWorld;
  const ptr=new T.Vector3();
  async function create(container,game,world,launch){
    const canvas=document.createElement('canvas');
    canvas.className='gl';canvas.setAttribute('aria-hidden','true');
    const context=canvas.getContext('webgl2',{antialias:true,powerPreference:'high-performance',alpha:false});
    if(!context)throw new Error('此设备未启用 WebGL 2');
    const renderer=new T.WebGLRenderer({canvas,context,antialias:true,powerPreference:'high-performance',alpha:false});
    container.prepend(canvas);
    const textures=new AbortController();
    const {tex,ready}=HanArt.assets(renderer,launch,textures.signal);
    const population=HanTownsfolk.load(T,launch,textures.signal);
    try{
      const [ctx]=await Promise.all([
        Promise.all([world,population]).then(([,models])=>
          !textures.signal.aborted&&build(container,game,renderer,tex,launch,models)),ready
      ]);
      return ctx;
    }catch(error){
      textures.abort();
      renderer.dispose();canvas.remove();
      throw error;
    }
  }
  async function build(container,game,renderer,tex,launch,models){
    const canvas=renderer.domElement,context=renderer.getContext();
    launch.put('world',.3);
    await launch.yieldTask();
    const scene=new T.Scene(),cam=new T.PerspectiveCamera(30,1,.01,5200);
    scene.background=new T.Color(0x8fa7af);
    scene.fog=new T.Fog(0xc4c9bb,1700,2300);
    const sky=new T.HemisphereLight(0xdbe6fb,0x908986,1.32);
    const sun=new T.DirectionalLight(0xfff0d8,3.32);
    scene.add(sky,sun,sun.target);
    renderer.shadowMap.enabled=true;renderer.shadowMap.autoUpdate=false;
    renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.needsUpdate=true;
    const shadow=sun.shadow;sun.castShadow=true;
    const shadowSize=Math.min(renderer.capabilities.maxTextureSize,matchMedia('(pointer: coarse)').matches?1024:2048);
    shadow.mapSize.set(shadowSize,shadowSize);
     const uniforms={clock:{value:0},winter:{value:0},summer:{value:0},autumn:{value:0},political:{value:0},lamps:{value:0},night:{value:0}};
     const geo=HanWorld.create(),view={x:140,z:435,width:3,yaw:.36,elevation:.456};
     const ctx={scene,cam,renderer,canvas,container,tex,models,mat:null,uniforms,geo,view,game,sky,sun};
     const street=ctx.streetSound=HanStreetSound.create(ctx,HanAudio);
     const weather=ctx.weather=HanWeatherRender.install(ctx);
     const water=ctx.water=HanWater.install(ctx);
     ctx.mat=HanArt.crafts(tex,uniforms);
    launch.put('world',.4);
    await launch.yieldTask();
    const [landscape]=await Promise.all([HanLandscape.install(ctx,launch),water.warm?.()]);
    ctx.landscape=landscape;
    await launch.yieldTask();
    const mirror=ctx.mirror=root.HanReflections?.create(ctx)||{invalidate(){},refresh(){},dispose(){}};
    const lighting=ctx.lighting=HanLighting.create(ctx,mirror);
    let w=0,h=0,aspect=1,scale=1,projectionDirty=true;
    let rightX,rightZ,downX,downZ,sine,cosine,depth,aimY=.25;
    function resize(force=false){
      const x=container.clientWidth,y=container.clientHeight;
      if(!x||!y||(!force&&x===w&&y===h))return false;
      // At maximum zoom-out, keep the same long-side span across rotation.
      const atLimit=w>0&&view.width===zoomWidth(Infinity);
      if(h&&ctx.scenic&&harborFocus()){
        const span=view.width/HanHarbors.frameScale(aspect,h);
        if(span<.32)view.width=span*HanHarbors.frameScale(x/y,y);
      }
      w=x;h=y;aspect=w/h;
      if(atLimit)view.width=zoomWidth(Infinity);
      renderer.setPixelRatio(Math.min(devicePixelRatio||1,ctx.scenic?1.9:1.24,Math.sqrt(4700000/(w*h))));
      renderer.setSize(w,h,false);projectionDirty=true;mirror.invalidate(true);
      return true;
    }
    function harborFocus(){
      if(!ctx.scenic)return 0;
      const p=ctx.ports?.nearby(view.x,view.z);
      return p?1-smooth(.179,.24,Math.hypot(p.x-view.x,p.z-view.z)):0;
    }
    function historicFocus(){
      if(!ctx.scenic||view.width>.26)return 0;
      const a=ctx.history?.nearest(view.x,view.z,.08);
      return a?.study?1-smooth(a.radius,a.radius+.08,Math.hypot(view.x-a.x,view.z-a.z)):0;
    }
    function cityFocus(){
      if(!ctx.scenic||view.width>.26)return 0;
      const t=geo.nearest(view.x,view.z);
      return 1-smooth(.0,.096,geo.townDistance(t,view.x,view.z));
    }
    function closeFocus(){return Math.max(harborFocus(),.87*historicFocus(),cityFocus())}
    function bounds(){return HanFraming.constrain(view,aspect,geo.outer,ctx.game.follow,closeFocus())}
    function zoomWidth(width){
      const {min,max}=HanFraming.limits(view,aspect,ctx.game.follow,closeFocus());
      return clamp(width,min,max);
    }
    function compose(){
      resize();
      const {open,tangent}=bounds();
      const {x,z,width,yaw,elevation}=view;
      geo.configure(x,z,width);
      scale=w/width;
      const sy=Math.sin(yaw),cy=Math.cos(yaw);
      const half=width*.5,hh=half/aspect;
      depth=hh/tangent;
      cam.fov=Math.atan(tangent)*360/Math.PI;
      cam.aspect=aspect;
      cam.near=Math.max(.0005,depth*.038,depth-(150+hh*4.8));
      cam.far=depth+Math.max(24,width*14,hh*12);
      ctx.distance=depth;
      const sample=geo.surface;
      const bank=ctx.passes?.clearance(x,z,width)||ctx.history?.clearance(x,z,width);
      const street=cityFocus()*(1-harborFocus())*(1-smooth(.014,.034,width));
      const closeLift=Math.max(.0045*historicFocus(),.00512*cityFocus()*(1-harborFocus())+.00111*street);
      const extra=.0068*(1-smooth(1.6,9,width))-closeLift*(1-smooth(.045,.09,width));
      const floor=sample(x,z);
      aimY=(bank?bank(x,z,floor,true):floor)+extra;
      if(width<.136&&ctx.scenic){
        const p=ctx.ports?.nearby(x,z);
        if(p)aimY=mix(aimY,ctx.ports.aim(p,x,z),harborFocus()*(1-smooth(.067,.136,width)));
      }
      let pitch=elevation;
      if(elevation<.95){
        const stop=Math.min(depth*.98,width*1.55);
        for(let d=width*.055;d<stop;d+=width*.026){
          if(d<depth*.55&&width<1.0&&!bank)continue;
          const u=x+sy*d,v=z+cy*d,h=sample(u,v);
          const py=bank?bank(u,v,h):h;
          const slope=Math.atan2(py-aimY+width*.009,d);
          pitch=Math.max(pitch,bank&&py>h+.001?
            Math.min(1.473,slope):Math.min(1.32,slope*smooth(.04,.26,d/width)));
        }
        pitch=Math.max(pitch,smooth(50,500,width)*.31);
      }
      sine=Math.sin(pitch);cosine=Math.cos(pitch);ctx.pitch=pitch;
      rightX=cy;rightZ=-sy;downX=sy*sine;downZ=cy*sine;
      cam.position.set(x+sy*cosine*depth,aimY+sine*depth,z+cy*cosine*depth);
      cam.lookAt(x,aimY,z);cam.updateProjectionMatrix();cam.updateMatrixWorld();
      const horizon=Math.max(width*.58,hh*1.24,.0198*street);
      const cityAir=(1-smooth(1,22,width));
      scene.fog.near=depth+horizon*.016;
      // Keep the continental camera clear enough to read the entire coast,
      // but introduce a long humid falloff behind the far ridges.
      scene.fog.far=depth+horizon*(2.75+open*1.54+cityAir*3.55+smooth(900,3300,width)*.72);
      if(lighting.light===1)scene.fog.far=depth+horizon*(2.16+open*.96+cityAir*1.55);
      if(bank)scene.fog.far+=.91*(1-smooth(.32,1.4,width))*(lighting.light===1?.7:1);
      weather.setRange(scene.fog.near,scene.fog.far);
      landscape.compose();
      projectionDirty=false;
    }
    function project(x,y,z){
      const front=((x-view.x)*downX+(z-view.z)*downZ)/sine;
      const distance=depth-front*cosine-(y-aimY)*sine;
      const k=scale*depth/Math.max(.00001,distance);
      return {x:w*.5+((x-view.x)*rightX+(z-view.z)*rightZ)*k,
              y:h*.5+(front*sine-(y-aimY)*cosine)*k,scale:k,distance};
    }
    function delta(dx,dy){
      const t=dy/(sine*sine);
      return {x:(dx*rightX+t*downX)/scale,z:(dx*rightZ+t*downZ)/scale};
    }
    function unproject(x,y,ground=false,plane=aimY,pitch=ctx.pitch){
      // Invert project() in camera-local coordinates. A zoom may need
      // the requested pitch before looking up clearance at its new focus.
      if(!ground){
        const sy=Math.sin(pitch),cy=Math.cos(pitch);
        const down=(y-h*.5)/(scale*depth),slope=sy+cy*down;
        if(slope<.017)return {x:view.x,z:view.z,y:aimY,sky:true};
        const distance=(depth*sy+aimY-plane)/slope;
        const side=(x-w*.5)*distance/(scale*depth),front=depth*cy-distance*(cy-sy*down);
        return {x:view.x+rightX*side-rightZ*front,z:view.z+rightZ*side+rightX*front};
      }
      const p=cam.position;
      ptr.set(x*2/w-1,1-y*2/h,-1).unproject(cam);
      if(ptr.y>=p.y-cam.near*.017)return {x:view.x,z:view.z,y:aimY,sky:true};
      const ray=ptr.sub(p).normalize();
      let lo=Math.max(cam.near,depth-view.width*2.35),hi=lo;
      const reach=depth+view.width*8.3;
      for(let i=0;i<360&&hi<reach;i++){
        const dx=p.x+ray.x*hi,dz=p.z+ray.z*hi,dy=p.y+ray.y*hi;
        if(dy<=geo.surface(dx,dz))break;
        lo=hi;hi+=view.width*(i<126?.016:.041);
      }
      if(hi>=reach)return {x:view.x,z:view.z,y:aimY,sky:true};
      for(let i=0;i<14;i++){
        const d=(lo+hi)*.5;
        if(p.y+ray.y*d>geo.surface(p.x+ray.x*d,p.z+ray.z*d))lo=d;else hi=d;
      }
      return {x:p.x+ray.x*hi,z:p.z+ray.z*hi,y:p.y+ray.y*hi};
    }
    function reset(id,wide=false,offset=true){
      resize();
      const t=geo.towns[id],size=Math.max(t.w,t.d);
      const twin=t.kind==='chengdu',toward=twin?.134:.05;
      Object.assign(view,{yaw:t.angle+(twin?.61:.711),elevation:twin?.446:.508,
        width:Math.max(1.28,size*(twin?1.45:1.59),aspect*t.d*1.197),
        x:t.x+toward*t.si,z:t.z+toward*t.co});
      if(wide){
        const full=Math.min(Math.max(3360,aspect*1340),HanFraming.MAX_SPAN*Math.min(1,aspect));
        Object.assign(view,{x:1896,z:1831,yaw:0,elevation:Math.asin(clamp(full/(aspect*3325),.39,.992)),width:full});
      }
      compose();
      if(!wide&&offset){
        const move=delta(w*.018,-h*.022);
        view.x+=move.x;view.z+=move.z;compose();
      }
    }
    function setGame(s){
      ctx.game=s;
      if(!ctx.scenic)lighting.cycle(s.season,s.hour??8,s.speed);
      ctx.standards?.sync();
      landscape.regions.draw(s.cities);
      mirror.invalidate(true);
    }
    let finish;
    canvas.addEventListener('webglcontextlost',()=>{
      // Retire the old WebGL handles before the restored renderer starts
      // streaming groups out of the scene. The CPU data remains in place
      // for the first draw, including the live boat instance buffers.
      const resources=new Set();
      scene.traverse(node=>{
        if(node.isInstancedMesh)node.dispose();
        if(node.geometry)resources.add(node.geometry);
        if(node.userData.contact?.tex)resources.add(node.userData.contact.tex);
        if(node.userData.privateMaterial)resources.add(node.material);
      });
      for(const resource of resources)resource.dispose();
      finish?.dispose();finish=null;mirror.dispose();mirror.invalidate(true);shadow.dispose();
    });
    function updateScene(t){
      if(projectionDirty)compose();
      uniforms.clock.value=t;
      lighting.update();
      weather.update();
      water.begin();
      water.update(t);
      ctx.columns?.afloat(t);
      landscape.update();
    }
    function useFinish(){return root.HanFinish?.visible(ctx)}
    function fitScene(){
      water.finish();
      lighting.fit();
      if(useFinish())finish??=root.HanFinish?.create(ctx);
    }
    function drawScene(){
      if(finish&&useFinish())finish.render();else {renderer.render(scene,cam);ctx.lastScene=null}
    }
    function* objects(t){
      ctx.parcelTraffic?.(t);
      street.begin(t);
      ctx.ports.update(t);
      yield* ctx.cities.update(t);
      ctx.history.update(t);ctx.passes.update(t);
      street.finish();
      ctx.atmosphere.update(t);ctx.grass.tick();
    }
    function render(t=0){
      if(context.isContextLost())return;
      updateScene(t);
      const work=objects(t);
      while(!work.next().done){/* finish the current frame */}
      fitScene();mirror.refresh(t);drawScene();
    }
    async function firstFrame(){
      updateScene(0);
      launch.put('settlements',.2);
      await launch.yieldTask();
      await launch.batches(objects(0),p=>launch.put('settlements',.2+.8*p));
      launch.put('settlements');
      await launch.yieldTask();
      fitScene();
      await mirror.refresh(0,true);
      launch.put('lighting',.25);
      await launch.yieldTask();
      mirror.refresh(0);
      launch.put('lighting',.5);
      await launch.yieldTask();
      if(finish)await finish.warm();
      else await renderer.compileAsync(scene,cam);
      launch.put('lighting',.75);
      await launch.yieldTask();
      drawScene();
      launch.put('lighting');
      // GPU commands can still be queued when render() returns. Poll a
      // fence on successive frames without blocking input or the progress UI.
      const fence=context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE,0);
      if(!fence)throw Error('无法准备舆图画面');
      context.flush();
      try{
        let status;
        do{
          await launch.nextFrame();
          status=context.clientWaitSync(fence,0,0);
        }while(status===context.TIMEOUT_EXPIRED);
        if(status===context.WAIT_FAILED)throw Error('舆图画面准备失败');
      }finally{context.deleteSync(fence)}
    }
    Object.assign(ctx,{resize,compose,bounds,zoomWidth,reset,render,firstFrame,project,delta,unproject,setGame,
      size:()=>({w,h,aspect,scale}),stats:()=>({...(ctx.lastScene||renderer.info.render),...renderer.info.memory})});
    reset(game.selected);setGame(game);
    launch.put('world',.9);
    await launch.yieldTask();
    ctx.ships=HanShips.install(ctx);
    ctx.ports=HanHarbors.install(ctx);
    ctx.cities=HanCities.install(ctx);ctx.atmosphere=HanAtmosphere.install(ctx);ctx.grass=HanGrasses.install(ctx);
    ctx.passes=HanPasses.install(ctx);
    ctx.history=HanHistoricScene.install(ctx);
    launch.put('world');
    return ctx;
  }
  root.HanStage={create};
})(window,THREE);

