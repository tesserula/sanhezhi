// SPDX-License-Identifier: MPL-2.0
// The website and the single-file build use this same list of recordings.
(function(root){
  'use strict';
  const tracks={city:'锦城春晓',realm:'山河入望',scenic:'烟水行舟',battle:'铁骑破阵',
    market:'市井争春',street:'巷陌闲行'};
  // Level, minimum interval in real seconds and slight pitch variation.
  // These limits apply to the whole army, regardless of simulation speed.
  const cues={
    piece:[.66,.085,.055],build:[.78,.45,.045],drums:[.76,1.2,.02],gong:[.83,2,0],
    volley:[.86,.86,.07],hooves:[.66,2.84,.045],steel:[.36,.19,.13]
  };
  // One mono reel of 720 ms slots. Level, cooldown, detune, first slot, count.
  const reel='market-fx',slot=.72;
  // The duel cues share one preloaded file. Start and duration in
  // seconds, followed by the number of consecutive takes if varied.
  const duelReel='duel-fx';
  const passes={
    thrust:[.47,.42,.086,0,.48],sweep:[.54,.42,.065,.48,.72],
    cheer:[.29,3,.038,1.2,1.44],whinny:[.22,5,.047,2.64,2.24],
    glance:[.41,.23,.073,4.88,.36],haft:[.51,.44,.059,5.24,.88],
    cleave:[.62,.27,.052,6.12,.84],bridle:[.24,.93,.062,6.96,.88],
    clop:[.35,.117,.075,7.84,.4,3],
    bellow:[.48,.98,.047,9.04,.8],grunt:[.34,.83,.063,9.84,.56]
  };
  const samples={
    coins:[.91,.49,.047,0,3],cloth:[.74,.42,.079,3,2],pot:[.82,.39,.064,5,2],
    basket:[.75,.37,.052,7,2],earth:[.46,.13,.093,9,4],boards:[.54,.13,.084,13,3]
  };
  const beds=['crowd','vendors','awning','quay'];
  const files=Object.fromEntries([...Object.keys(tracks),...Object.keys(cues),...beds,reel,duelReel]
    .map(k=>[k,'assets/audio/'+k+'.mp3']));
  if(typeof module!=='undefined'){module.exports={files};return}

  const doc=root.document,clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
  function read(key){
    try{return localStorage.getItem('shanhe.'+key)}catch{return null}
  }
  function remember(key,value){
    try{localStorage.setItem('shanhe.'+key,String(value))}catch{}
  }
  function volume(key,original){
    const value=read(key);
    return value!==null&&Number.isFinite(+value)?clamp(+value,0,100):original;
  }
  const level={music:44,effects:65};
  for(const key of Object.keys(level))level[key]=volume(key,level[key]);
  let muted=read('sound')==='0',ctx,decoder,music,effects,master;
  let area=null,field=null,track=null,playing=null,transition=0,changeTimer=0;
  let district=null,reelRequested=false,evictTimer=0;
  const layers=new Map();
  const buffers=new Map(),loading=new Map(),recent=new Map(),voices=new Set();
  const offsets=new Map();
  function adjust(param,value,seconds){
    const now=ctx.currentTime;
    param.cancelScheduledValues(now);
    param.setTargetAtTime(value,now,seconds);
  }
  function mix(){
    if(!ctx)return;
    const dim=(field==='paused'||field==='result') ? .44 : field==='deployment' ? .68 : 1;
    adjust(music.gain,level.music*.009*dim,.09);
    adjust(effects.gain,level.effects*.01,.025);
    adjust(master.gain,muted?0:.87,.015);
  }

  // Decode ahead of the first click without starting an audible context.
  // A missing recording must not prevent either scene from opening.
  async function decode(name){
    const embedded=root.HanAssets?.['audio/'+name];
    let bytes;
    if(embedded){
      bytes=Uint8Array.from(atob(embedded.slice(embedded.indexOf(',')+1)),c=>c.charCodeAt(0)).buffer;
    }else{
      const control=new AbortController(),timer=setTimeout(()=>control.abort(),8000);
      try{
        const reply=await fetch(files[name],{signal:control.signal});
        if(!reply.ok)throw Error('HTTP '+reply.status);
        bytes=await reply.arrayBuffer();
      }finally{clearTimeout(timer)}
    }
    const Offline=root.OfflineAudioContext||root.webkitOfflineAudioContext;
    decoder??=Offline?new Offline(2,1,32000):ctx;
    if(!decoder)return;
    const buffer=await decoder.decodeAudioData(bytes);
    buffers.set(name,buffer);
    return buffer;
  }
  function load(name){
    if(buffers.has(name))return Promise.resolve(buffers.get(name));
    if(!loading.has(name))loading.set(name,decode(name).catch(error=>{
      console.warn('音频暂不可用',files[name],error);
    }).finally(()=>loading.delete(name)));
    return loading.get(name);
  }
  function warmEffects(){
    if(muted||!level.effects)return [];
    return (field?['piece','drums','gong','volley','hooves','steel',duelReel]:['piece','build','drums']).map(load);
  }
  function prepareBattle(){
    const work=warmEffects();
    if(!muted&&level.music)work.push(load('battle'));
    return Promise.all(work);
  }

  // A close-up of a foreign town still belongs to the realm UI. Use
  // camera proximity there too, but never underneath a battle.
  function neighborhood(){
    return !field&&area&&district?.scenic===(area==='scenic')?district:null;
  }
  async function startLayer(name,layer){
    const buffer=await load(name);
    if(!buffer||layers.get(name)!==layer)return;
    const source=ctx.createBufferSource(),gain=ctx.createGain();
    const stereo=name==='vendors'&&ctx.createStereoPanner?ctx.createStereoPanner():null;
    source.buffer=buffer;source.loop=true;
    source.connect(gain);
    if(stereo){
      gain.connect(stereo).connect(effects);
      stereo.pan.value=layer.pan;
    }else gain.connect(effects);
    source.onended=()=>{source.disconnect();gain.disconnect();stereo?.disconnect()};
    gain.gain.value=0;
    adjust(gain.gain,layer.level,.24);
    source.start(0,Math.random()*buffer.duration);
    Object.assign(layer,{source,gain,stereo});
  }
  function ambience(){
    if(!ctx)return;
    const scene=!muted&&level.effects&&neighborhood();
    // Keep a short return visit warm. Give the decoded stereo beds back
    // after leaving town instead of retaining them for a whole campaign.
    if(scene&&evictTimer){clearTimeout(evictTimer);evictTimer=0}
    if(!scene&&layers.size&&!evictTimer){
      evictTimer=setTimeout(()=>{
        for(const key of beds)buffers.delete(key);
        buffers.delete(reel);
        evictTimer=0;
      },20000);
    }
    for(const name of beds){
      const level=scene?.[name]||0,layer=layers.get(name);
      if(level<.008){
        if(!layer)continue;
        layers.delete(name);
        if(layer.source){
          adjust(layer.gain.gain,0,.125);
          layer.source.stop(ctx.currentTime+.7);
        }
        continue;
      }
      const pan=name==='vendors'?clamp(scene.pan,-.48,.48):0;
      if(!layer){
        const fresh={level,pan};
        layers.set(name,fresh);
        startLayer(name,fresh);
        continue;
      }
      if(Math.abs(layer.level-level)>.012){
        layer.level=level;
        if(layer.gain)adjust(layer.gain.gain,level,.19);
      }
      if(Math.abs(layer.pan-pan)>.045){
        layer.pan=pan;
        if(layer.stereo)adjust(layer.stereo.pan,pan,.22);
      }
    }
    if(!scene)reelRequested=false;
    else if(!reelRequested&&scene.nearby){reelRequested=true;load(reel)}
  }
  function street(scene){
    const before=neighborhood()?.theme||null;
    district=scene;
    const next=neighborhood()?.theme||null;
    if(before!==next)select(playing?(next?230:680):0);
    else if(!field)ambience();
  }

  // Loop boundaries were crossfaded in the source recordings. Fade only
  // when switching scenes, preserving the previous position on return.
  function fadeOut(seconds){
    if(!playing)return;
    const {source,gain,start,name}=playing,now=ctx.currentTime;
    playing=null;
    offsets.set(name,(now-start)%source.buffer.duration);
    if(gain.gain.cancelAndHoldAtTime)gain.gain.cancelAndHoldAtTime(now);
    else{
      const value=gain.gain.value;
      gain.gain.cancelScheduledValues(now);gain.gain.setValueAtTime(value,now);
    }
    gain.gain.linearRampToValueAtTime(0,now+seconds);
    source.stop(now+seconds);
  }
  async function startMusic(id){
    if(!ctx||muted||!level.music||!track||doc.hidden||playing?.name===track)return;
    let name=track,buffer=await load(name);
    if(!buffer&&id===transition&&(name==='market'||name==='street')){
      name=track=area;
      paint();
      buffer=await load(name);
    }
    if(id!==transition||doc.hidden||muted||!level.music||playing?.name===name)return;
    if(!buffer){fadeOut(.4);return}
    // Keep the last pair warm, without pinning all six
    // decoded stereo recordings in memory on a phone.
    for(const key of Object.keys(tracks)){
      if(key!==name&&key!==playing?.name)buffers.delete(key);
    }
    const source=ctx.createBufferSource(),gain=ctx.createGain(),now=ctx.currentTime;
    const offset=offsets.get(name)||0;
    source.buffer=buffer;source.loop=true;
    source.connect(gain).connect(music);
    source.onended=()=>{source.disconnect();gain.disconnect()};
    fadeOut(1.25);
    gain.gain.setValueAtTime(0,now);
    gain.gain.linearRampToValueAtTime(1,now+1.25);
    source.start(now,offset);
    playing={source,gain,name,start:now-offset};
  }
  function select(delay=0){
    const id=++transition;
    clearTimeout(changeTimer);
    track=field?(field==='loading'?null:'battle'):(neighborhood()?.theme||area);
    ambience();
    paint();
    if(!track||muted||!level.music){fadeOut(.25);return}
    // A quick scroll through the town threshold should not restart a song.
    changeTimer=setTimeout(()=>startMusic(id),delay);
  }
  function campaign(name){
    if(area===name)return;
    area=name;
    if(!field){
      select(playing?320:0);
      warmEffects();
    }
  }
  function stopFieldSounds(){
    for(const v of voices)if(v.spatial)v.source.stop();
  }
  function battle(phase){
    if(field===phase)return;
    field=phase;
    if(field!=='active')stopFieldSounds();
    mix();select();
  }
  function unlock(){
    if(doc.hidden||muted)return;
    try{
      if(!ctx){
        const Audio=root.AudioContext||root.webkitAudioContext;
        if(!Audio)return;
        ctx=new Audio();
        master=ctx.createGain();music=ctx.createGain();effects=ctx.createGain();
        music.connect(master);effects.connect(master);master.connect(ctx.destination);
        master.gain.value=music.gain.value=effects.gain.value=0;
        mix();select();
      }
      if(ctx.state==='suspended'||ctx.state==='interrupted')ctx.resume().catch(()=>{});
    }catch(error){console.warn('声音设备不可用',error)}
  }
  function play(name,levelAtSource=1,pan=0){
    const cut=passes[name],sample=samples[name];
    const spatial=!!cut||name==='volley'||name==='hooves'||name==='steel';
    const muster=field==='deployment'&&(name==='whinny'||name==='cheer');
    if(!ctx||doc.hidden||muted||!level.effects||(spatial&&!muster&&field!=='active')||(sample&&!neighborhood()))return;
    const now=ctx.currentTime,buffer=buffers.get(cut?duelReel:sample?reel:name);
    const key=name==='earth'||name==='boards'?'step':name;
    if(!buffer||voices.size>=10||now<(recent.get(key)||0))return;
    const [amount,interval,variation]=cut||sample||cues[name];
    recent.set(key,now+interval);
    const source=ctx.createBufferSource(),gain=ctx.createGain();
    source.buffer=buffer;
    source.playbackRate.value=1+variation*(2*Math.random()-1);
    gain.gain.value=amount*clamp(levelAtSource,0,1);
    const stereo=pan&&ctx.createStereoPanner?ctx.createStereoPanner():null;
    source.connect(gain);
    if(stereo){
      stereo.pan.value=clamp(pan,-.86,.86);
      gain.connect(stereo).connect(effects);
    }else gain.connect(effects);
    const voice={source,spatial};
    voices.add(voice);
    source.onended=()=>{
      source.disconnect();gain.disconnect();stereo?.disconnect();voices.delete(voice);
    };
    if(cut)source.start(now,cut[3]+(cut[5]?Math.floor(Math.random()*cut[5])*cut[4]:0),cut[4]);
    else if(sample)source.start(now,(sample[3]+Math.floor(Math.random()*sample[4]))*slot,slot);
    else source.start();
  }

  function visibility(){
    if(!ctx)return;
    if(doc.hidden)ctx.suspend().catch(()=>{});
    else{unlock();select()}
  }
  for(const type of ['pointerdown','pointerup','keydown','click'])doc.addEventListener(type,unlock,true);
  doc.addEventListener('visibilitychange',visibility);
  root.addEventListener('pagehide',()=>ctx?.suspend().catch(()=>{}));
  root.addEventListener('pageshow',()=>{if(ctx)visibility()});
  // Campaign, sightseeing and battle all share the same two sliders.
  function controls(){
    const slider=(key,label)=>'<label><span>'+label+'</span><input type="range" min="0" max="100" step="1" data-volume="'+key+'" aria-label="'+label+'音量" value="'+level[key]+'"><output>'+level[key]+'%</output></label>';
    return '<section class="sound-panel" aria-label="声音设置"><div><strong>乐声</strong><span data-track></span>'+
      '<button type="button" data-mute aria-pressed="'+muted+'"><svg class="ico" aria-hidden="true"><use href="#sound"/></svg><span></span></button></div>'+
      slider('music','配乐')+slider('effects','音效')+'</section>';
  }
  function paint(){
    for(const box of doc.querySelectorAll('.sound-panel')){
      box.querySelector('[data-track]').textContent=tracks[track]?'《'+tracks[track]+'》':'';
      const mute=box.querySelector('[data-mute]');
      mute.setAttribute('aria-pressed',String(muted));
      mute.querySelector('span').textContent=muted?'恢复声音':'全部静音';
      for(const input of box.querySelectorAll('[data-volume]')){
        const value=level[input.dataset.volume];
        input.value=value;input.nextElementSibling.textContent=value+'%';
        input.style.setProperty('--amount',value+'%');
      }
    }
    doc.querySelector('[data-battle-command=audio]')?.classList.toggle('muted',muted);
    doc.querySelector('#sight .view-sound')?.classList.toggle('muted',muted);
  }
  doc.addEventListener('click',e=>{
    if(!e.target.closest('[data-mute]'))return;
    muted=!muted;remember('sound',+!muted);
    if(!muted){unlock();warmEffects()}
    mix();select();
    if(!muted)play('piece');
  },true);
  doc.addEventListener('input',e=>{
    const key=e.target.dataset?.volume;
    if(!Object.hasOwn(level,key))return;
    const previous=level[key];
    level[key]=+e.target.value;remember(key,level[key]);
    mix();
    if(key==='music'&&(!previous||!level[key]))select();
    else paint();
    if(key==='effects'&&(!previous||!level[key])){
      ambience();
      if(level[key])warmEffects();
    }
  });
  doc.addEventListener('change',e=>{if(e.target.dataset?.volume==='effects')play('piece')});
  root.HanAudio={campaign,street,battle,prepareBattle,play,controls,paint};
})(globalThis);
