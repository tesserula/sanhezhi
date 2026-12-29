// SPDX-License-Identifier: MPL-2.0
// Installed before the deferred scripts. Each parallel job owns a portion
// of the meter. Only completed work can move its target, including on a
// warm cache, with compressed responses and in the single-file build.
(function(root){
  'use strict';
  const cover=document.getElementById('loading'),game=document.getElementById('game');
  const bar=cover.querySelector('[role=progressbar]'),label=cover.querySelector('p');
  const fill=cover.querySelector('.launch-fill'),tip=cover.querySelector('.launch-tip');
  const number=cover.querySelector('output'),retry=cover.querySelector('button');
  const volume=cover.querySelector('.launch-volume');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const weights={scripts:6,terrain:10,detail:15,eurasia:5,slope:12,biome:4,materials:5,people:5,
    world:10,textures:8,settlements:8,worker:4,lighting:5,frame:3};
  const jobs={};
  const nextFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  // A normal task lets rendering and network callbacks run between batches.
  const yieldTask=()=>new Promise(resolve=>setTimeout(resolve,0));
  // Use the same geometry and raster iterators as a normal frame. Only
  // startup has a paint budget, so in-game updates remain synchronous.
  async function batches(work,onProgress){
    let start=performance.now();
    while(true){
      const step=work.next();
      if(step.done)return step.value;
      if(performance.now()-start>=8){
        onProgress(step.value);
        await yieldTask();
        start=performance.now();
      }
    }
  }
  let goal=0,value=0,shown=-1,raf,last=0,stopped=false,failed=false,place='';
  let hud,received=0;
  let latest=performance.now(),message='';
  document.body.classList.add('launching');
  const restart=()=>location.reload();
  retry.onclick=restart;
  // The hero WebP can be progressively decoded on a slow connection.
  // Reveal the complete painting in one fade, leaving the meter readable.
  const hero=document.querySelector('link[rel="preload"][as="image"]');
  if(hero){
    const image=new Image();
    image.src=hero.href;
    image.decode().then(()=>cover.classList.add('painted'),()=>{});
  }else cover.classList.add('painted');

  function status(){
    if(!retry.hidden)return '资源载入较慢，可继续等待';
    if(jobs.scripts!==1)return '正在载入游戏';
    if(jobs.terrain!==1||jobs.detail!==1||jobs.eurasia!==1)return '正在载入天下舆图';
    if(jobs.slope!==1||jobs.biome!==1||jobs.materials!==1)return '正在载入山川草木';
    if(jobs.people!==1)return '正在载入市井人物';
    if(jobs.world!==1)return '正在绘制山河疆域';
    if(jobs.textures!==1)return '正在绘制山川草木';
    if(jobs.worker!==1)return '正在调阅城邑军情';
    if(jobs.settlements!==1)return '正在铺设'+place+'街巷';
    if(jobs.lighting!==1)return '正在渲染天光水色';
    return shown===100?'准备就绪':'正在进入游戏';
  }
  function showVolume(now){
    const waiting=jobs.terrain!==1||jobs.detail!==1||jobs.eurasia!==1||jobs.slope!==1||jobs.biome!==1||jobs.materials!==1||jobs.people!==1;
    const size=waiting&&received&&now>1700?(received/1e6).toFixed(1)+' MB':'';
    if(size!==volume.textContent)volume.textContent=size;
  }
  function paint(now){
    raf=0;
    const dt=Math.min(64,Math.max(0,now-last));
    last=now;
    // A short, bounded catch-up, never a timer toward a fictitious 99%.
    value=reduced.matches?goal:Math.min(goal,value+(goal-value)*(1-Math.exp(-dt/65))+dt*.006);
    const n=Math.floor(value);
    if(shown!==n){
      shown=n;
      bar.setAttribute('aria-valuenow',n);
      number.textContent=n+'%';
    }
    if(!stopped){
      showVolume(now);
      const text=status();
      if(message!==text)label.textContent=message=text;
    }
    if(value<goal)raf=requestAnimationFrame(paint);
  }
  function move(target){
    goal=Math.max(goal,target);
    // CSS interpolates the bar even while a graphics driver is busy. The
    // counter follows the same target, and stops updating when caught up.
    fill.style.transform=tip.style.transform='translate3d('+(goal-100).toFixed(3)+'%,0,0)';
    if(!raf){
      last=performance.now();
      raf=requestAnimationFrame(paint);
    }
  }
  function put(key,part=1){
    if(stopped)return;
    const old=jobs[key]||0;
    latest=performance.now();
    retry.hidden=true;
    if(old>=part||jobs.frame===1)return;
    jobs[key]=Math.min(part,1);
    // Only the first complete game frame can release the final portion.
    const target=goal+weights[key]*(jobs[key]-old);
    move(key==='frame'?100:Math.min(100-weights.frame,target));
  }
  // A quiet connection must not look like a crashed game. Let the player
  // keep waiting for the original transfer or restart without losing a save.
  const quietTime=9000;
  function slow(){
    if(!retry.hidden||!cover.isConnected)return;
    retry.hidden=false;volume.textContent='';
    label.textContent=message=status();
  }
  const watchdog=setInterval(()=>{
    if(!retry.hidden)return;
    const now=performance.now();
    if(now-latest>quietTime)slow();
    else if(!raf)showVolume(now);
  },1000);
  let count=0,total=0;
  function scriptLoaded(e){
    if(e.target instanceof HTMLScriptElement&&e.target.defer){
      total||=document.querySelectorAll('script[defer]').length;
      put('scripts',++count/total);
    }
  }
  function scriptError(e){
    if(e.target instanceof HTMLScriptElement)fail('游戏脚本载入失败');
  }
  function stop(){
    stopped=true;
    clearInterval(watchdog);
    cancelAnimationFrame(raf);raf=0;
    window.removeEventListener('load',scriptLoaded,true);
    window.removeEventListener('error',scriptError,true);
  }
  function fail(text){
    if(stopped)return;
    stop();failed=true;volume.textContent='';
    retry.hidden=false;
    label.textContent=text;
  }
  window.addEventListener('load',scriptLoaded,true);
  window.addEventListener('error',scriptError,true);

  // Count the response only once, on its way to the inflater or decoder.
  // Without a usable length, the file weights approximate the MiB on disk.
  // Even then only the end of the stream can complete a transfer.
  async function stream(path,key,encoded,signal){
    if(encoded){
      // Keep the offline edition off the network too. Decode aligned chunks
      // instead of materialising a second full-size binary string.
      let pos=0,start=performance.now();
      return new ReadableStream({
        async pull(controller){
          signal?.throwIfAborted?.();
          if(performance.now()-start>8){
            await yieldTask();
            start=performance.now();
          }
          const end=Math.min(encoded.length,pos+1048576),part=encoded.slice(pos,end);
          if(Uint8Array.fromBase64)controller.enqueue(Uint8Array.fromBase64(part));
          else{
            const str=atob(part),chunk=new Uint8Array(str.length);
            for(let i=0;i<str.length;i++)chunk[i]=str.charCodeAt(i);
            controller.enqueue(chunk);
          }
          pos=end;
          if(key)put(key,pos/encoded.length);
          if(pos===encoded.length)controller.close();
        }
      });
    }
    const res=await fetch(path,{signal});
    if(!res.ok||!res.body)throw Error(path+' '+res.status);
    const length=!res.headers.get('Content-Encoding')&&Number(res.headers.get('Content-Length'));
    const estimate=length||(weights[key]??1)*1048576;
    let bytes=0;
    return res.body.pipeThrough(new TransformStream({
      transform(chunk,controller){
        bytes+=chunk.byteLength;received+=chunk.byteLength;
        if(key)put(key,Math.min(.99,bytes/estimate));
        else latest=performance.now();
        controller.enqueue(chunk);
      },
      flush(){if(key)put(key)}
    }));
  }
  function start(name){
    place=name;
    put('scripts');
    // Start HUD sheets alongside the map instead of discovering them
    // when the Worker returns the saved city. Offline CSS embeds them.
    const assets=root.HanAssets?[]:['lords','facilities','icons','seasons'];
    const images=assets.map(key=>{
      const image=new Image();
      image.src='assets/'+key+'.webp';
      return image.decode();
    });
    hud=Promise.allSettled([...images,document.fonts?.ready]);
  }
  // A drill or a save in combat owns the remainder of this same meter.
  // Retain the current point on retry and let the field handle its own errors.
  let fieldTimeout;
  function battle(place){
    stop();
    cover.classList.add('battle-loading');
    retry.onclick=restart;
    bar.setAttribute('aria-label','战场准备进度');
    const start=Math.max(weights.scripts,goal);
    function progress(n,text){
      clearTimeout(fieldTimeout);
      if(n<100)fieldTimeout=setTimeout(slow,quietTime);
      retry.hidden=true;
      volume.textContent=place;
      label.textContent=text;
      move(n===100?100:start+(100-start)*n/100);
    }
    async function enter(reveal){
      while(shown<100)await nextFrame();
      await nextFrame();
      // The field becomes interactive in a single frame. Capture the old
      // painting for the dissolve without covering its controls afterwards.
      const travel=fill.getAnimations().find(a=>a.transitionProperty==='transform');
      if(travel)await travel.finished.catch(()=>{});
      const show=()=>{
        document.body.classList.remove('launching');
        reveal();
      };
      if(reduced.matches||!document.startViewTransition){
        show();
        if(!reduced.matches)document.getElementById('battlefield')?.animate(
          [{filter:'brightness(.5)'},{filter:'brightness(1)'}],{duration:450});
        return;
      }
      const html=document.documentElement;
      html.classList.add('opening-field');
      try{await document.startViewTransition(show).finished}
      finally{html.classList.remove('opening-field')}
    }
    return {progress,enter};
  }
  async function finish(){
    await hud;
    if(stopped)return;
    clearInterval(watchdog);
    put('frame');
    while(!stopped&&shown<100)await nextFrame();
    if(stopped)return;
    await nextFrame();
    if(!reduced.matches){
      cover.classList.add('leaving');
      // Only wait for the cover itself. The sparks loop indefinitely.
      const reveal=cover.getAnimations().find(a=>a.animationName==='launch-reveal');
      if(reveal)await reveal.finished.catch(()=>{});
    }
    if(!failed){
      stop();cover.remove();
      game.inert=false;
      document.body.classList.remove('launching');
    }
  }
  root.HanLaunch={start,put,stream,nextFrame,yieldTask,batches,fail,finish,battle,
    get failed(){return failed}
  };
})(window);
