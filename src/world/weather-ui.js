// SPDX-License-Identifier: MPL-2.0
/* A city watch and the map plaques share the same forecast as the visual
 * field. UI preferences and observation presets never enter a save. */
(function(root){
  'use strict';
  const {step,time}=HanWeather;
  const cloud='<path d="M6 15a4 4 0 0 1-.4-8 5.7 5.7 0 0 1 10.9-.6A4.4 4.4 0 1 1 18.2 15Z" fill="#c7dcdf" stroke="#e8f2ec" stroke-width="1.2"/>';
  const flake='<path d="M12 2v20M3.34 7l17.32 10M3.34 17 20.66 7M9 4l3 3 3-3M9 20l3-3 3 3M4 10l3.6-1-.9-3.6M17.3 18.6l-.9-3.6 3.6-1M6.7 18.6l.9-3.6L4 14M20 10l-3.6-1 .9-3.6" stroke="#cdf3ff"/>';
  const art={
    clear:'<circle cx="12" cy="12" r="5.2" fill="#ffce67" stroke="#ffe5a2"/><path stroke="#ffda7a" d="M12 1v2m0 18v2M1 12h2m18 0h2M4.2 4.2l1.6 1.6m12.4 12.4 1.6 1.6M4.2 19.8l1.6-1.6M18.2 5.8l1.6-1.6"/>',
    moon:'<path d="M13 2a10 10 0 1 0 9 14A11 11 0 0 1 13 2Z" fill="#ffe6ad" stroke="none"/><path d="M19 4v5m-2.5-2.5h5" stroke="#ffe6ad"/>',
    cloud:'<circle cx="15" cy="8" r="6" fill="#ffce67" stroke="#ffe5a2"/><g transform="translate(0 7) scale(.89)">'+cloud+'</g>',
    nightCloud:'<path d="M15 1a7 7 0 1 0 7 9q-8 0-7-9Z" fill="#ffe6ad"/><g transform="translate(0 7) scale(.89)">'+cloud+'</g>',
    overcast:'<g transform="translate(0 4)">'+cloud+'</g><path d="M5 15q3 4 14 1.2" stroke="#8dabbc"/>',
    rain:cloud+'<path d="M10 18l-1 3m7-3-1 3" stroke="#82d0ff"/>',
    shower:cloud+'<path d="M7 17.5 5 22m8-4.5L11 22m8-4.5L17 22" stroke="#5cc3ff" stroke-width="2.6"/>',
    snow:flake,blizzard:flake+'<circle cx="12" cy="12" r="4.8" stroke="#cdf3ff" stroke-width="1.35"/>',
    fog:'<path d="M4 6h14M1 10h20M5 14h17M2 18h14" stroke="#d7dfd7"/>',
    dust:'<path stroke="#f4bc71" d="M3 8h11c6 0 4-7 0-4M1 12h18c4 0 4-5 1-5M5 16h9c5 0 4 7 0 5"/><path d="M4 4h.5M8 20h.5" stroke="#ffce86"/>'
  };
  const symbols=Object.entries(art).map(([k,svg])=>
    '<symbol id="wx-'+k+'" viewBox="0 0 24 24"><g stroke-width="1.9" fill="none" stroke-linecap="round" stroke-linejoin="round">'+svg+'</g></symbol>').join('');
  function pictogram(kind,hour){
    if(hour%24>=6&&hour%24<19)return kind;
    return kind==='clear'?'moon':kind==='cloud'?'nightCloud':kind;
  }
  const icon=(kind,hour)=>'<svg class="wx-sign" aria-hidden="true" viewBox="0 0 24 24"><use href="#wx-'+pictogram(kind,hour)+'"></use></svg>';
  const clock=hour=>String(hour%24).padStart(2,'0')+':00';
  const wind=w=>w.wind<2?w.direction:w.direction+' '+w.wind+' 公里/时';
  const report=(place,w)=>place.name+' · '+w.label+' '+w.degrees+'℃ · '+wind(w);

  // The no-WebGL atlas also carries a geographically aligned cloud layer.
  // Paint one coarse pixel per cell, scaled by the browser with the map.
  function paper(world,engine,geo){
    const {x,z,w,h}=HanAtlas.atlas;
    const canvas=document.createElement('canvas');
    canvas.className='wx-paper';canvas.setAttribute('aria-hidden','true');
    canvas.width=Math.ceil(w/step);canvas.height=Math.ceil(h/step);
    world.querySelector('#roads').before(canvas);
    const g=canvas.getContext('2d'),buf=g.createImageData(canvas.width,canvas.height);
    return hour=>{
      for(let j=0,k=0;j<canvas.height;j++)for(let i=0;i<canvas.width;i++,k+=4){
        const a=x+(i+.5)*w/canvas.width,b=z+(j+.5)*h/canvas.height;
        const v=engine.node(Math.round(a/step),Math.round(b/step),hour);
        const cold=v.temperature-geo.base(a,b)*.0058<.5;
        const rgb=v.haze>.3?[213,149,75]:v.wet>.18&&!cold?[89,149,197]:[226,236,243];
        const ripple=HanWorld.noise(a/82-hour*.23,b/88+hour*.06);
        buf.data.set(rgb,k);
        buf.data[k+3]=(v.cloud*.22+v.wet*.18+Math.abs(v.haze)*.47)*255*(.81+.52*ripple);
      }
      g.putImageData(buf,0,0);
    };
  }

  function install(atlas,world,marks,game){
    const places=Han.atlas.places;
    const panel=document.createElement('section');
    panel.id='weather';panel.setAttribute('aria-label','各地天气');
    panel.innerHTML=`
      <svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${symbols}</defs></svg>
      <button id="wx-watch" class="framed" aria-expanded="false" aria-controls="wx-panel"></button>
      <section id="wx-panel" class="framed" aria-label="当地天气预报" hidden>
        <div class="wx-reading"></div>
        <div class="wx-next"></div>
        <button id="wx-layer" type="button" aria-pressed="true">
          <span>天下云层与天气图标</span><i aria-hidden="true"></i>
        </button>
      </section>`;
    atlas.querySelector('#layers').after(panel);
    const watch=panel.querySelector('#wx-watch'),body=panel.querySelector('#wx-panel');
    const next=panel.querySelector('.wx-next'),reading=panel.querySelector('.wx-reading');
    const layer=panel.querySelector('#wx-layer');
    let hour,city,engine,renderer,fallback,visible=true;
    function open(show){
      watch.setAttribute('aria-expanded',String(show));
      body.hidden=!show;
      if(show)forecast();
    }
    function forecast(){
      const place=places[city],now=engine.town(place,hour);
      reading.innerHTML='<strong>'+place.name+' · '+clock(hour)+'</strong><span>'+wind(now)+'</span>';
      next.innerHTML=[3,6,12,24].map(delta=>{
        const v=engine.town(place,hour+delta);
        const label=(hour%24+delta>=24?'明日':'')+clock(hour+delta);
        return '<div title="'+wind(v)+'"><time>'+label+'</time>'+icon(v.kind,hour+delta)+
          '<span>'+v.label+'</span><b>'+v.degrees+'°</b></div>';
      }).join('');
    }
    function applyVisibility(){
      world.classList.toggle('wx-hidden',!visible);
      layer.setAttribute('aria-pressed',String(visible));
      if(renderer)renderer.mapVisible=visible;
    }
    function update(ctx,geo){
      const over=ctx?.weather;
      if(!engine||renderer!==over){
        renderer=over;
        engine=over?.engine||HanWeather.create(geo);
        world.querySelector('.wx-paper')?.remove();
        fallback=over?null:paper(world,engine,geo);
        hour=null;
        applyVisibility();
      }
      const t=time(game),tick=hour!==t;
      if(!tick&&city===game.selected)return false;
      city=game.selected;hour=t;
      const place=places[city],local=engine.town(place,hour);
      watch.dataset.kind=local.kind;
      watch.title=report(place,local)+' · 查看未来一天的天气';
      watch.setAttribute('aria-label',watch.title);
      watch.innerHTML=icon(local.kind,hour)+'<strong>'+place.name+'</strong><span>'+local.label+'</span><b>'+local.degrees+'°</b><i aria-hidden="true"></i>';
      if(!body.hidden)forecast();
      if(tick){
        if(!renderer)fallback(hour);
        for(let i=0;i<marks.children.length;i++){
          const el=marks.children[i],town=places[i],now=engine.town(town,hour);
          const key=pictogram(now.kind,hour),title=report(town,now);
          if(el.title!==title){
            el.title=title;
            el.setAttribute('aria-description',now.label+'，'+now.degrees+' 摄氏度，'+wind(now));
          }
          if(el.dataset.weather!==key){
            el.dataset.weather=key;
            el.querySelector('.wx-sign use').setAttribute('href','#wx-'+key);
          }
        }
      }
      return true;
    }
    watch.addEventListener('click',e=>{
      open(body.hidden);
      if(e.detail)watch.blur();
    });
    layer.addEventListener('click',e=>{
      visible=!visible;applyVisibility();
      if(renderer){terrain.labels();terrain.request()}
      if(e.detail)layer.blur();
    });
    panel.addEventListener('wheel',e=>e.stopPropagation(),{passive:true});
    document.addEventListener('pointerdown',e=>{
      if(!body.hidden&&!panel.contains(e.target))open(false);
    },true);
    document.addEventListener('keydown',e=>{
      if(!body.hidden&&['KeyB','KeyG','KeyM'].includes(e.code))open(false);
      if(e.key==='Escape'&&!body.hidden&&!document.querySelector('dialog[open]')){
        e.preventDefault();e.stopImmediatePropagation();open(false);watch.focus();
      }
    },true);
    world.addEventListener('sightchange',()=>open(false));
    return {update};
  }
  root.HanWeatherUI={install,icon};
})(window);
