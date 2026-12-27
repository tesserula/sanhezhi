// SPDX-License-Identifier: MPL-2.0
/* Campaign construction palette. Button selection never commits an edit. */
function chengduBuildBar(root,book,helpers){
  'use strict';
  const {groups,tools}=book;
  const {model,blockedTool,atLimit,fill,rules}=helpers;
  root.innerHTML=`<div class="l-box framed" role="group" aria-label="营造">
    <div class="b-title" aria-hidden="true">营造</div>
    <div id="build-tabs" role="tablist" aria-label="建造分组">${
      Object.entries(groups).map(([id,g])=>`<button id="build-${id}" role="tab" aria-controls="build-tools" data-live="group:${id}">${art(g.art)}${g.name}</button>`).join('')
    }</div>
    <div id="caption"></div>
    <button class="l-vacant" data-live="vacant">${icon('focus')}<span>城内空地</span><b></b></button>
    <button class="b-close" data-live="finish" aria-label="退出用地规划" title="退出用地规划（Esc）">${icon('close')}</button>
    <div id="blueprint"></div>
    <div id="build-preview" role="tooltip" hidden></div>
  </div>`;
  const box=root.querySelector('.l-box'),tabs=root.querySelector('#build-tabs');
  const blueprint=root.querySelector('#blueprint'),card=root.querySelector('#build-preview');
  const vacancy=root.querySelector('.l-vacant'),vacantText=vacancy.querySelector('span'),number=vacancy.querySelector('b');
  const caption=root.querySelector('#caption');
  const text=(el,value)=>{if(el.textContent!==value)el.textContent=value};
  const attr=(el,name,value)=>{if(el.getAttribute(name)!==value)el.setAttribute(name,value)};
  let state,preview=null,timer;
  function toolButton(i,index){
    const t=tools[i],action=!t.group;
    const symbol=action?icon(i?'dismantle':'observe'):model(i);
    const key=action?'':`aria-keyshortcuts="${index+1}"`;
    return `<button data-live="tool:${i}" aria-label="${rules.title(i)}" ${key} style="--zone:${t.color}">
      <span class="b-emblem">${symbol}</span><span class="b-item">${rules.title(i)}${
        t.width?'<span class="b-road-spec">'+t.width+'米 · '+t.speed+'×</span>':''
      }${
        action?'':`<span class="b-price">${rules.uses[i]?'':art(0)}<small></small></span>`
      }</span>${action?'':'<em class="b-work" aria-hidden="true"></em>'}</button>`;
  }
  function dismiss(){
    clearTimeout(timer);
    if(preview)preview.removeAttribute('aria-describedby');
    preview=null;
    card.hidden=true;
  }
  function position(){
    if(!preview||card.hidden)return;
    const r=preview.getBoundingClientRect(),bar=box.getBoundingClientRect();
    const center=r.left+r.width/2-bar.left;
    const left=Math.max(0,Math.min(center-card.offsetWidth/2,bar.width-card.offsetWidth));
    card.style.left=Math.round(left)+'px';
    card.style.setProperty('--pin',Math.round(center-left)+'px');
  }
  function describe(){
    const k=Number(preview.dataset.live.split(':')[1]),t=tools[k],st=state.stats;
    if(rules.uses[k]){
      const use=rules.uses[k];
      fill(card,'<div class="b-preview-title"><b>'+use.name+'</b><span>留地 '+st.planned[k]+' 处</span></div>'+
        '<p>官吏按需安排'+use.types.map(i=>tools[i].name).join('、')+'。</p><small>沿街拖动可连划。动工前可免费撤回。</small>');
      return;
    }
    const fail=blockedTool(k),cost=state.costs[k],days=state.days[k];
    const qty=t.group?`在用 ${st.ops[k]} / 已设 ${st.placed[k]}`+(t.limit?' · 上限 '+t.limit:''):'';
    const construction=t.width?t.detail:t.group?[days?days+' 日建成':'即刻通行',t.crew?t.job+' '+t.crew+' 人':'',t.upkeep?'维护 '+t.upkeep+' 金 / 旬':''].filter(Boolean).join(' · '):'';
    const discount=cost<t.cost?`<del>${t.cost}</del>`:'';
    const key=preview.getAttribute('aria-keyshortcuts');
    const price=k?`<span>${art(0)}${discount}${cost} 金${t.width?' / 48 米':k===10?' / 处':''}</span>`:'';
    const status=fail||(st.pending[k]?st.pending[k]+' 处在建':st.planned[k]?st.planned[k]+' 处待办':t.group?'留地免费，获准开工后扣款':'');
    fill(card,`<div class="b-preview-title"><b>${t.name}</b>${key?'<kbd>'+key+'</kbd>':''}${price}</div>
      <p>${t.hint}</p>${construction?'<small>'+construction+'</small>':''}
      ${qty?'<small>'+qty+'</small>':''}${status?'<strong class="'+(fail?'b-warn':'')+'">'+status+'</strong>':''}`);
  }
  function inspect(e,delay){
    const b=e.target.closest('button');
    if(!b||b===preview||root.hidden)return;
    dismiss();preview=b;
    const show=()=>{
      if(preview!==b||root.hidden||!b.isConnected)return;
      describe();
      b.setAttribute('aria-describedby',card.id);
      card.hidden=false;
      position();
    };
    if(delay)timer=setTimeout(show,210);
    else show();
  }
  blueprint.addEventListener('pointerover',e=>{if(e.pointerType==='mouse'&&!e.buttons)inspect(e,true)});
  blueprint.addEventListener('pointerout',e=>{
    if(preview&&!preview.contains(e.relatedTarget))dismiss();
  });
  blueprint.addEventListener('focusin',e=>{if(e.target.matches(':focus-visible'))inspect(e,false)});
  blueprint.addEventListener('focusout',dismiss);
  blueprint.addEventListener('pointerdown',dismiss);
  new ResizeObserver(position).observe(box);
  function render(snapshot,group,current,area){
    state=snapshot;
    if(!blueprint.childElementCount){
      blueprint.innerHTML=toolButton(0)+'<div id="build-tools" role="tabpanel"></div>'+toolButton(10);
    }
    const panel=blueprint.querySelector('#build-tools'),label='build-'+group;
    if(panel.getAttribute('aria-labelledby')!==label){
      dismiss();
      for(const tab of tabs.children){
        const active=tab.id===label;
        tab.setAttribute('aria-selected',String(active));
        tab.tabIndex=active?0:-1;
      }
      panel.setAttribute('aria-labelledby',label);
      panel.innerHTML=groups[group].tools.map(toolButton).join('');
    }
    for(const b of blueprint.querySelectorAll('button')){
      const k=Number(b.dataset.live.split(':')[1]),t=tools[k];
      const price=state.costs[k]+' 金',blocked=blockedTool(k);
      attr(b,'aria-pressed',String(current===k));
      if(t.group){
        const limited=!!atLimit(k),pending=state.stats.pending[k],planned=state.stats.planned[k];
        text(b.querySelector('small'),rules.uses[k]?'按需营造':limited?'已达上限':price);
        text(b.querySelector('.b-work'),pending?'在建 '+pending:planned?'留地 '+planned:'');
        b.classList.toggle('at-limit',limited);
        b.classList.toggle('unavailable',!!blocked);
        b.classList.toggle('discount',state.costs[k]<t.cost);
      }
      attr(b,'aria-description',rules.uses[k]?'沿街划区，按需营建':(k?price+(t.width?' / 48 米 · ':' / 处 · '):'')+(blocked||t.hint));
    }
    const free=state.stats.vacant;
    text(vacantText,free?(area==='overview'?'下一处空地':'城内空地'):'城内已建满');
    text(number,free?String(free):'');
    vacancy.disabled=!free;
    if(!card.hidden)describe();
  }
  function hint(message,tone=''){
    text(caption,message);
    attr(caption,'data-tone',tone);
  }
  function clear(){
    dismiss();
    blueprint.replaceChildren();
    hint('');
  }
  return {tabs,render,hint,dismiss,clear};
}

/* The smaller surveyor's palette stays attached to the road tool. The
 * game can discard an unfinished stroke without changing the line style. */
function liveRoadBar(root){
  'use strict';
  const bar=document.createElement('div');
  bar.id='road-tools';bar.className='framed';bar.hidden=true;
  bar.setAttribute('role','group');bar.setAttribute('aria-label','道路形状与吸附');
  const modes={
    straight:['直线','拖动或先后点选两端','M4 18 L26 5'],
    arc:['弧线','先定起点，再点转向点和终点','M4 18 Q5 1 26 5'],
    free:['连续曲线','首段定三点，之后逐点续接，右键结束','M4 18 C14 19 13 3 26 5'],
    link:['连接线','点选两条已有道路，自动衔接两端','M4 18 C17 18 12 5 26 5']
  };
  const options={
    chain:['连修','保留上一段终点，接着修路','M12 9 L16 5 A5 5 0 1 1 23 12 L19 16 M18 14 L14 18 A5 5 0 1 1 7 11 L11 7 M11 15 L19 8'],
    magnet:['吸附','对齐路头、街道与官道，按住 Alt 临时关闭','M5 4 V12 A10 9 0 0 0 25 12 V4 H19 V12 A4 3 0 0 1 11 12 V4 Z M5 8 H11 M19 8 H25'],
    undo:['撤点','撤回上一个定位点（右键或退格键）','M9 3 L3 9 L9 15 M4 9 H19 Q26 9 26 15 Q26 20 20 20 H15']
  };
  const make=(k,[name,hint,path])=>{
    const b=document.createElement('button');
    b.dataset.live='road:'+k;b.title=name+' · '+hint;b.setAttribute('aria-label',name);
    const ends=k in modes?'<circle cx="4" cy="18" r="2.6"/><circle cx="26" cy="5" r="2.6"/>':'';
    const base=k==='link'?'<path d="M4 9V22 M26 1V14" stroke-width="3.5" opacity=".65"/>':'';
    b.innerHTML='<svg viewBox="0 0 30 23" aria-hidden="true">'+base+'<path d="'+path+'"/>'+ends+'</svg><span>'+name+'</span>';
    bar.append(b);
    return b;
  };
  const buttons={};
  for(const [key,value] of Object.entries({...modes,...options}))buttons[key]=make(key,value);
  root.querySelector('.l-box').append(bar);
  const settings={mode:'straight',chain:false,magnet:true};
  function sync(anchored){
    for(const [k,b] of Object.entries(buttons)){
      if(k==='undo'){b.disabled=!anchored;continue}
      const locked=k==='chain'&&settings.mode==='free'||k==='magnet'&&settings.mode==='link';
      b.disabled=locked;
      b.setAttribute('aria-pressed',String(locked||(k in modes?settings.mode===k:settings[k])));
    }
  }
  function select(key){
    if(key in modes)settings.mode=key;
    else if(key==='chain'||key==='magnet')settings[key]=!settings[key];
    sync(false);
  }
  sync(false);
  return {settings,select,sync,show:on=>{bar.hidden=!on},get name(){return modes[settings.mode][0]},
    get hint(){return modes[settings.mode][1]},get continuous(){return settings.chain||settings.mode==='free'}};
}

/* Isometric swatches use the same relative widths, wheel tracks and
 * shoulders as the four construction meshes. */
function liveRoadModel(t){
  const w=t.width,r=5+w*1.12,d=r+4;
  const strip=(a,b,fill)=>'<path d="M'+a+' -38 H'+b+' V38 H'+a+'Z" fill="'+fill+'"/>';
  const stone=w>=12,divided=w===16;
  let paving=strip(-r,r,w===4?'#c69453':divided?'#b0a38a':w===12?'#dda968':'#ceab78');
  for(const side of [-1,1]){
    paving+=strip(side*(r-1.6),side*r,stone?'#e1cda2':'#987249');
    const lane=divided?r/2:0;
    for(const dx of divided?[-3.1,3.1]:[Math.min(r*.33,4)]){
      const x=side*(lane+dx);
      paving+=strip(x-.74,x+.74,'#7053379c')+strip(x+.74,x+1.51,'#f6d798b3');
    }
    if(stone)for(let j=-38;j<38;j+=8)paving+='<path d="M'+(side*(r-2.5))+' '+j+'h'+(side*4)+'" stroke="#645946" stroke-width="1.3"/>';
  }
  if(divided)paving+=strip(-1.6,1.6,'#ead0a1');
  let props='';
  for(const [side,z] of [[-1,23],[1,-24],[-1,-23],[1,23]]){
    const x=side*(r+2);
    props+='<g transform="translate('+(55+.93*x-.73*z)+' '+(53+.43*x+.44*z)+')">'+
      '<ellipse rx="6" ry="2.3" fill="#302d1a80"/>'+
      (stone?'<path d="M-2 0V-14L0-16 2-14V0Z" fill="#765333"/><path d="M-2-14L0-15V0H-2Z" fill="#e5bd72"/><path d="M-2-11H2" stroke="#2a3124" stroke-width="2"/>'+
        (divided||side===1&&z<0?'<path d="M0-2V-23" stroke="#6b381f" stroke-width="2"/><path d="M1-22L14-18 9-16 14-12 1-14Z" fill="#ae3921" stroke="#e8ac55" stroke-width="1"/>':''):
        '<path d="M0 0v-9" stroke="#764724" stroke-width="2"/><path d="M-6-6L-5-12 0-17 5-13 6-6 0-4Z" fill="#496536"/><path d="M-6-6L-5-12 0-17 1-8Z" fill="#93a555"/>')+'</g>';
  }
  return '<svg class="model road-model" viewBox="0 0 110 96" aria-hidden="true"><g transform="matrix(.93 .43 -.73 .44 55 53)">'+
    strip(-d,d,'#685130')+strip(-d+1,d-1,'#7d8440')+paving+'</g>'+props+'</svg>';
}
