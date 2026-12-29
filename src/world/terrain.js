// SPDX-License-Identifier: MPL-2.0

'use strict';
async function createTerrain(container,initial,launch){
  const host=container.parentElement;
  const world=HanWorld.load(launch);
  let ctx;
  try{
    if(window.THREE)ctx=await HanStage.create(container,initial,world,launch);
  }catch(err){
    console.warn('已切换至兼容舆图',err);
    container.querySelector('canvas.gl')?.remove();
  }
  // Even the 2D view needs the real road and elevation surveys. Propagate
  // a missing map so the cover can offer a retry, rather than hanging.
  await world;
  if(!ctx)return null;
  const {view,geo,uniforms}=ctx;
  const {clamp,mix}=HanWorld;
  let running=false,ready=false,motion=null,lastFrame=0,lastTick=0,raf,active=true,selection=initial.selected;
  let layer='terrain',zoomOrigin=null,cruise=null;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  const moves=new Set();
  const chart=HanAtlas.install(ctx,container,host,glide);
  ctx.columns=HanColumns.install(ctx);
  function labels(){if(ready&&active)chart.labels()}
  function project(){
    ctx.compose();labels();
  }
  function sync(game=ctx.game,mode=layer){
    if(!active)return;
    layer=mode;selection=game.selected;
    uniforms.political.value=+(mode==='political');
    ctx.setGame(game);
    chart.sync();
    if(ready)container.classList.toggle('is3d',active);
    project();request();
  }
  function glide(pose,duration=500,ship=null){
    zoomOrigin=null;
    cruise=ship?{port:ship,yaw:pose.yaw}:null;
    pose={...pose};
    if(!running||reduced.matches||!duration){Object.assign(view,pose);motion=null;project();request();return}
    if('yaw' in pose)pose.yaw+=Math.round((view.yaw-pose.yaw)/(Math.PI*2))*Math.PI*2;
    const distance=Math.hypot((pose.x??view.x)-view.x,(pose.z??view.z)-view.z);
    const span=pose.width??view.width;
    const arch=distance*1.21>Math.max(span,view.width)*1.35?Math.min(Math.max(span,view.width,1.64*distance),3610):0;
    motion={from:{...view},to:pose,time:performance.now(),duration,arch};request();
  }
  function go(id,kind='city',duration=790){
    const t=geo.towns[id];if(!t)return;
    const next=HanSurvey.pose(ctx,id,kind);
    const d=Math.hypot(view.x-next.x,view.z-next.z);
    glide(next,d>12&&duration?duration*1.34:duration);
  }
  function reset(all=true){
    if(!all)return go(selection);
    const t=geo.towns[selection];
    if(t.x<330){
      const area=({大秦:'中东',安息:'中东',天竺:'印度',犍陀罗:'印度'})[t.region]||t.region;
      const r=HanSurvey.regions.find(p=>p.name===area);
      if(r){
        const {width,yaw,elevation}=r;
        return glide({x:t.x,z:t.z,width,yaw,elevation},860);
      }
    }
    const before={...view};ctx.reset(selection,true);const after={...view};Object.assign(view,before);ctx.compose();
    glide(after,860);
  }
  function rotate(dx,dy){
    if(!active)return;
    if(dy)zoomOrigin=null;
    view.yaw+=dx;view.elevation-=dy;motion=null;project();request();
  }
  function pan(dx,dy){
    if(cruise){
      cruise=null;
      container.dispatchEvent(new Event('detachship'));
    }
    if(ctx.game.follow&&!ctx.scenic)container.dispatchEvent(new Event('detachcolumn'));
    const p=ctx.delta(dx,dy);view.x-=p.x;view.z-=p.z;motion=null;project();request();
  }
  function zoom(factor,x=ctx.size().w*.5,y=ctx.size().h*.5){
    const width=ctx.zoomWidth(view.width*factor);
    motion=null;
    if(width===view.width)return;
    const {w,h}=ctx.size();
    if(y<h*.24&&ctx.pitch<.36){x=w*.5;y=h*.5}
    const a=ctx.mirror.anchor?.(x,y)??ctx.unproject(x,y);
    // Bookmarks and the camera tools can set a pose directly.
    if(!zoomOrigin||zoomOrigin.lastWidth!==view.width||zoomOrigin.lastAngle!==view.elevation){
      zoomOrigin={width:Math.max(.8,view.width),elevation:view.elevation};
    }
    view.width=width;
    // Keep a low camera level while inspecting the water. A single
    // trackpad tick used to lift the horizon by several degrees. Ease
    // into the map pitch from the last chosen angle. Reversing a zoom
    // then restores that angle instead of adding tilt on every gesture.
    const rise=.21*Math.log(Math.max(1,view.width/zoomOrigin.width));
    const limit=Math.min(1.03,.22+Math.log1p(view.width)*.123);
    view.elevation=Math.max(zoomOrigin.elevation,Math.min(limit,zoomOrigin.elevation+rise));
    ctx.compose();
    zoomOrigin.lastWidth=view.width;zoomOrigin.lastAngle=view.elevation;
    if(!a.sky&&!cruise){
      // Moving the focus can change the ground clearance or tilt near a
      // steep bank. Correct only a remaining water offset, before drawing.
      const water=a.y!==undefined;
      let previous=Infinity;
      for(let i=0;i<(water?7:1);i++){
        const b=ctx.unproject(x,y,false,a.y,water&&i===0?view.elevation:ctx.pitch);
        const dx=a.x-b.x,dz=a.z-b.z,error=Math.hypot(dx,dz);
        if(b.sky||error<view.width/w*.04||error>=previous)break;
        view.x+=dx;view.z+=dz;ctx.compose();
        previous=Math.min(error,view.width*.04);
      }
    }
    labels();request();
  }
  let dirty=true;
  function request(){dirty=true;if(!raf&&active&&ready&&running)raf=requestAnimationFrame(frame)}
  function frame(now){
    raf=0;if(document.hidden||!ready||!active)return;
    const dt=Math.min(75,now-lastTick);lastTick=now;
    const time=reduced.matches?0:now*.001;
    const dialog=document.querySelector('dialog[open]');
    if(cruise&&ctx.scenic&&(!dialog||motion||dirty||now-lastFrame>=250)){
      // Follow the position and the change in heading, preserving any
      // rotation the player applies. Panning releases the boat.
      const p=HanHarbors.course(cruise.port,time);
      const shift=p.yaw-cruise.yaw;
      const target=motion?.to||view;
      target.x=p.x;target.z=p.z;target.yaw+=Math.atan2(Math.sin(shift),Math.cos(shift));
      cruise.yaw=p.yaw;
      if(!motion){ctx.compose();dirty=true}
    }
    if(motion){
      const t=clamp((now-motion.time)/motion.duration,0,1),u=t*t*(3-2*t);
      const {from,to,arch}=motion;
      const interp=(a,b,t)=>Math.exp(mix(Math.log(a),Math.log(b),t));
      let kxy=u;
      if(arch){
        const a=clamp((t-.31)/.38,0,1);kxy=a*a*(3-2*a);
        const leg=clamp(Math.min(t,1-t)*2.35,0,1),f=leg*leg*(3-2*leg);
        view.width=interp(t<.5?from.width:(to.width??from.width),arch,f);
        view.elevation=mix(t<.5?from.elevation:(to.elevation??from.elevation),1.019,f);
      }
      for(const k in to){
        if(arch&&(k==='width'||k==='elevation'))continue;
        view[k]=k==='width'?interp(from[k],to[k],u):mix(from[k],to[k],k==='x'||k==='z'?kxy:u);
      }
      if(t===1)motion=null;
      project();dirty=true;
    }
    ctx.columns.frame(now,reduced.matches);
    if(ctx.game.follow&&!ctx.scenic&&!motion){
      const army=ctx.game.routes.find(m=>m.mid===ctx.game.follow);
      if(army){
        const p=HanColumns.position(geo,ctx.game,army);
        if(p.x!==view.x||p.z!==view.z){
          view.x=p.x;view.z=p.z;ctx.compose();dirty=true;
          if(view.width>1)labels();
        }
      }
    }
    if(moves.size){
      const step=dt*.00056*ctx.size().w;
      pan((+moves.has('a')-moves.has('d'))*step,(+moves.has('w')-moves.has('s'))*step);
    }
    // A close street needs a fresh pose on every frame, even in an
    // inland city with no water pass. Keep reduced motion and distant
    // views on their existing schedules.
    const closeWater=view.width<12&&(uniforms.mirrorAmount.value>0||
      ctx.water.boatCount||ctx.landscape.coastDistance(view.x,view.z)<.12);
    const closeStreet=ctx.scenic&&view.width<.072&&ctx.cities.houseCount>0;
    const distant=ctx.weather.transitioning?76:140;
    const delay=dialog?250:view.width>=280?distant:closeWater||closeStreet?0:ctx.scenic?48:15;
    if(dirty||now-lastFrame>=delay){
      ctx.columns.update();ctx.render(time);dirty=false;lastFrame=now;
    }
    if(!raf&&((!reduced.matches&&(view.width<280||ctx.weather.transitioning))||motion||moves.size))raf=requestAnimationFrame(frame);
  }
  function resize(){
    if(!active)return;
    if(ctx.resize()){chart.panels();project();request()}
  }
  new ResizeObserver(resize).observe(container);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)request()});
  window.addEventListener('blur',()=>moves.clear());
  document.addEventListener('keydown',e=>{
    if(!running||!active||document.getElementById('game').inert||e.ctrlKey||e.metaKey||e.altKey||document.querySelector('dialog[open]'))return;
    if('wasd'.includes(e.key.toLowerCase())&&e.key.length===1){moves.add(e.key.toLowerCase());request()}
  });
  document.addEventListener('keyup',e=>moves.delete(e.key.toLowerCase()));
  reduced.addEventListener?.('change',request);
  function unavailable(err){
    HanAudio.street(null);
    console.warn('切换至兼容舆图',err);ready=false;active=false;container.classList.remove('is3d');
    motion=null;cruise=null;moves.clear();
    cancelAnimationFrame(raf);raf=0;
    container.dispatchEvent(new CustomEvent('mapfallback'));
    host.dispatchEvent(new Event('mapready'));
  }
  function light(season,day){
    ctx.lighting.set(season,day);
    uniforms.political.value=0;
    project();request();
  }
  function capture(){
    // Read the current draw buffer synchronously, before WebGL releases it.
    ctx.render(uniforms.clock.value);
    return new Promise((resolve,reject)=>ctx.canvas.toBlob(blob=>{
      if(blob)resolve(blob);else reject(new Error('当前设备无法导出画面'));
    },'image/png'));
  }
  let contextLost=false;
  function restore(){
    if(contextLost)return;
    active=true;ready=true;
    ctx.renderer.shadowMap.needsUpdate=true;
    container.classList.add('is3d');
    container.dispatchEvent(new CustomEvent('maprestored'));
  }
  ctx.canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();contextLost=true;unavailable('图形设备重置');
  });
  ctx.canvas.addEventListener('webglcontextrestored',()=>{contextLost=false;restore()});
  function prepare(){
    if(!active)return;
    ready=true;container.classList.add('is3d');resize();sync();
  }
  async function firstFrame(){
    try{
      if(active)await ctx.firstFrame();
      if(active)host.dispatchEvent(new Event('mapready'));
    }catch(error){if(active)unavailable(error)}
    running=true;request();
  }
  return {ctx,prepare,firstFrame,request,rotate,zoom,pan,go,glide,reset,resize,sync,labels,light,capture,update:()=>sync(),
    get projected(){return ready&&active},get active(){return active},
    get cruising(){return !!cruise},
    get moving(){return !!motion||!!moves.size}
  };
}

