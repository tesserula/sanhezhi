
'use strict';
function createTerrain(container,initial){
  if(!window.THREE)return null;
  const host=container.parentElement;
  let ctx;
  try{
    ctx=HanStage.create(container,initial);
  }catch(err){
    console.warn('已切换至兼容舆图',err);
    ctx?.ready?.catch(()=>{});
    ctx?.renderer?.dispose();
    container.querySelector('canvas.gl')?.remove();return null;
  }
  const {view,geo,uniforms}=ctx;
  const {clamp,mix}=HanWorld;
  let ready=false,stopped=false,motion=null,lastFrame=0,lastTick=0,raf,active=true,selection=initial.selected;
  let layer='terrain',journey=null;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  const moves=new Set();
  const chart=HanAtlas.install(ctx,container,host,glide);
  function labels(){if(ready&&active&&!journey)chart.labels()}
  function project(){
    ctx.compose();labels();
    if(container.hasAttribute('data-survey'))container.dispatchEvent(new Event('surveyend'));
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
  function glide(pose,duration=500){
    if(layer==='flat'&&pose.elevation<1.46&&!document.body.classList.contains('scenic')){
      layer='terrain';container.dispatchEvent(new Event('oblique'));
    }
    pose={...pose};
    if('yaw' in pose)pose.yaw+=Math.round((view.yaw-pose.yaw)/(Math.PI*2))*Math.PI*2;
    if(reduced.matches||!duration){Object.assign(view,pose);motion=null;project();request();return}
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
  function focus(id,inspect=false,opts={}){
    if(opts.keep)glide({x:geo.towns[id].x,z:geo.towns[id].z},opts.instant?0:490);
    else go(id,inspect?'gate':'city',opts.instant?0:790);
  }
  function reset(all=true){
    if(!all)return go(selection);
    const before={...view};ctx.reset(selection,true);const after={...view};Object.assign(view,before);ctx.compose();
    glide(after,860);
  }
  function rotate(dx,dy){
    if(stopped||!active)return;
    view.yaw+=dx;view.elevation-=dy;motion=null;project();request();
    if(layer==='flat'&&view.elevation<1.46&&!document.body.classList.contains('scenic')){
      layer='terrain';container.dispatchEvent(new Event('oblique'));
    }
  }
  function pan(dx,dy){
    if(stopped)return;
    const p=ctx.delta(dx,dy);view.x-=p.x;view.z-=p.z;motion=null;project();request();
  }
  function zoom(factor,x=ctx.size().w*.5,y=ctx.size().h*.5){
    if(stopped)return;
    const {w,h}=ctx.size();
    if(y<h*.24&&ctx.pitch<.36){x=w*.5;y=h*.5}
    const a=ctx.unproject(x,y);
    motion=null;view.width*=factor;
    if(layer!=='flat'&&factor>1)view.elevation=Math.max(view.elevation,Math.min(1.03,.22+Math.log(1+view.width)*.123));
    ctx.compose();
    const b=ctx.unproject(x,y);view.x+=a.x-b.x;view.z+=a.z-b.z;
    project();request();
  }
  let dirty=true;
  function play(report,progress,done){
    if(journey||!ready||!active||document.hidden||reduced.matches)return false;
    const action=HanMarch.begin(ctx,report);
    if(!action)return false;
    journey={action,done,progress,start:null};
    motion=null;moves.clear();stopped=true;
    request();return true;
  }
  function skip(){
    if(!journey)return;
    const {action,done}=journey;
    journey=null;action.close();stopped=false;done();request();
  }
  function request(){dirty=true;if(!raf&&active&&ready)raf=requestAnimationFrame(frame)}
  function frame(now){
    raf=0;if(document.hidden||!ready||!active)return;
    const dt=Math.min(75,now-lastTick);lastTick=now;
    if(journey){
      const {action,progress}=journey;
      journey.start??=now;
      const t=(now-journey.start)/action.duration;
      if(t>=1||reduced.matches)skip();else progress(action.update(t));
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
    if(moves.size&&!stopped){
      const step=dt*.00056*ctx.size().w;
      pan((+moves.has('a')-moves.has('d'))*step,(+moves.has('w')-moves.has('s'))*step);
    }
    const delay=stopped?16:host.closest('body')?.querySelector('dialog[open]')?250:view.width>730?140:48;
    if(dirty||now-lastFrame>=delay){
      const t=reduced.matches&&!stopped?0:now*.001;

      ctx.render(t);dirty=false;lastFrame=now;
    }
    if(!raf&&((!reduced.matches&&view.width<280)||motion||moves.size||stopped))raf=requestAnimationFrame(frame);
  }
  function resize(){
    if(!active)return;
    if(ctx.resize()){chart.panels();project();request()}
  }
  new ResizeObserver(resize).observe(container);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)skip();else request()});
  window.addEventListener('blur',()=>moves.clear());
  document.addEventListener('keydown',e=>{
    if(!active||stopped||e.ctrlKey||e.metaKey||e.altKey||document.querySelector('dialog[open]'))return;
    if('wasd'.includes(e.key.toLowerCase())&&e.key.length===1){moves.add(e.key.toLowerCase());request()}
  });
  document.addEventListener('keyup',e=>moves.delete(e.key.toLowerCase()));
  reduced.addEventListener?.('change',request);
  function unavailable(err){
    console.warn('切换至兼容舆图',err);ready=false;active=false;container.classList.remove('is3d');
    motion=null;moves.clear();
    cancelAnimationFrame(raf);raf=0;
    skip();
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
  let assetsReady=false,contextLost=false;
  function restore(){
    if(!assetsReady||contextLost)return;
    active=true;ready=true;
    ctx.renderer.shadowMap.needsUpdate=true;
    container.classList.add('is3d');
    container.dispatchEvent(new CustomEvent('maprestored'));
  }
  ctx.canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();contextLost=true;unavailable('图形设备重置');
  });
  ctx.canvas.addEventListener('webglcontextrestored',()=>{contextLost=false;restore()});
  ctx.ready.then(()=>{
    assetsReady=true;
    if(!active)return restore();
    ready=true;container.classList.add('is3d');resize();sync();
    ctx.render(0);host.dispatchEvent(new Event('mapready'));
  }).catch(unavailable);
  return {ctx,rotate,zoom,pan,go,focus,glide,reset,resize,sync,play,skip,light,capture,update:()=>sync(),
    set(mode){
      if(mode==='flat')glide({yaw:0,elevation:1.565});
      if(mode==='political'&&view.width<46)go(ctx.game.selected,'region');
      if(mode==='terrain'&&view.elevation>1.32)glide({yaw:.71,elevation:.647});
      sync(ctx.game,mode);
    },
    get projected(){return ready&&active},get active(){return active},get busy(){return stopped},
    get moving(){return !!motion||!!moves.size},
    get canPlay(){return ready&&active&&!reduced.matches}
  };
}

