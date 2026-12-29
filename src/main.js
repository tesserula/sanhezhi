// SPDX-License-Identifier: MPL-2.0
'use strict';
const G=Han, $=sel=>document.querySelector(sel), dlg=$('#dialog'), atlas=$('#atlas'), world=$('#world');
const F=G.factions.slice(), fmt=n=>Number(n).toLocaleString('en-US'), sign=n=>(n>=0?'+':'')+fmt(n);
const icon=(id,cl='')=>`<svg class="ico ${cl}" aria-hidden="true"><use href="#${id}"/></svg>`;
const art=i=>`<i aria-hidden="true" class="art art-${i}" style="--col:${i%4};--row:${Math.floor(i/4)}"></i>`;
const factionStyles=document.createElement('style');
factionStyles.textContent=G.palette.map((color,i)=>'.f'+i+'{--realm:'+color+';--deep:color-mix(in srgb,'+color+' 44%,#081716);--rim:color-mix(in srgb,'+color+' 47%,#fff6d6)}').join('');
document.head.append(factionStyles);
const hourText=h=>String(h).padStart(2,'0')+':00';
const phase=h=>h<5||h>=20?'月夜':h<8?'晨曦':h<17?'白昼':'黄昏';
const face=id=>id>=20?'<i aria-hidden="true" class="face name-seal"><b>'+G.officers[id].name[0]+'</b></i>':id===-1?'<i class="face absent"></i>':`<i aria-hidden="true" class="face ${id<4?'lord':''}" style="background-position:${id<4?id%2*100:(id-4)%4*100/3}% ${id<4?Math.floor(id/2)*100:Math.floor((id-4)/4)*100/3}%"></i>`;
const escapeHtml=str=>String(str).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[m]);
const btn=(action,content,cl='',title='',attr='')=>`<button type="button" class="${cl}" data-act="${action}"${title?` aria-label="${escapeHtml(title)}" data-tip="${escapeHtml(title)}"`:''} ${attr}>${content}</button>`;
const emblem=f=>`<i class="emblem f${f}">${F[f].name}</i>`;
const read=key=>{try{return localStorage.getItem(key)}catch{return null}};
const write=(key,data)=>{try{localStorage.setItem(key,data);return true}catch{return false}};
const s={...G.create(),factions:F},city=()=>s.cities[s.selected];
let terrain=null,fallbackGeo=null,notifyTimer,autoOK=true;
let zoom=1,panX=0,panY=0,drag=null,moved=false;
const profile=f=>F[f].lord+'军';
const cn=n=>n<10?'零一二三四五六七八九'[n]:n<100?(n<20?'':cn(Math.floor(n/10)))+'十'+(n%10?cn(n%10):''):String(n);
function toast(msg){
  const el=$('#toasts');el.textContent=msg;el.classList.add('show');
  clearTimeout(notifyTimer);notifyTimer=setTimeout(()=>el.classList.remove('show'),2600);
}

function setWorld(){
  if(terrain?.active||!atlas.classList.contains('faraway')){
    for(const key of ['width','height','transform'])world.style.removeProperty(key);
    zoom=1;panX=panY=0;
    return;
  }
  const w=atlas.clientWidth,h=atlas.clientHeight;
  const width=w*zoom,height=h*zoom;
  panX=Math.min(0,Math.max(w-width,panX));panY=Math.min(0,Math.max(h-height,panY));
  world.style.width=width+'px';world.style.height=height+'px';world.style.transform=`translate3d(${panX}px,${panY}px,0)`;
}
function centerCity(){
  const c=G.atlas.places[city().id],rect=HanAtlas.atlas;
  setWorld();
  panX=atlas.clientWidth*.5-world.clientWidth*(c.x-rect.x)/rect.w;
  panY=atlas.clientHeight*.52-world.clientHeight*(c.z-rect.z)/rect.h;setWorld();
}
function scale(dir,px=atlas.clientWidth/2,py=atlas.clientHeight/2){
  if(terrain?.active){
    if(!dir)terrain.reset();
    else terrain.zoom(Math.exp(-.25*dir),px,py);
    return;
  }
  const next=dir===0?1:Math.min(11,Math.max(1,zoom*Math.exp(.23*dir)));
  panX=px-(px-panX)*next/zoom;panY=py-(py-panY)*next/zoom;zoom=next;setWorld();
  if(dir===0)centerCity();
}
atlas.addEventListener('wheel',e=>{
  e.preventDefault();
  // A horizontal trackpad event has no zoom delta. scale(0) belongs to
  // the reset control and would launch a flight to the whole map.
  if(!e.deltaY)return;
  const box=atlas.getBoundingClientRect(),step=e.deltaY*(e.deltaMode===1?16:1)*(e.ctrlKey?.04:.008);
  scale(Math.max(-2,Math.min(2,-step)),e.clientX-box.left,e.clientY-box.top);
},{passive:false});
const touches=new Map();
function gesture(){
  const [a,b]=[...touches.values()];
  if(!a||!b)return null;
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,length:Math.hypot(a.x-b.x,a.y-b.y),angle:Math.atan2(b.y-a.y,b.x-a.x)};
}
atlas.addEventListener('pointerdown',e=>{
  if(!e.target.closest('#world')||e.button===1)return;
  touches.set(e.pointerId,{x:e.clientX,y:e.clientY});moved=touches.size>1;
  drag={turn:e.button===2||e.shiftKey,x:e.clientX,y:e.clientY,ox:panX,oy:panY,id:e.pointerId};
});
atlas.addEventListener('pointermove',e=>{
  if(!touches.has(e.pointerId))return;
  const prev=gesture();
  touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(prev&&terrain?.active){
    moved=true;
    const now=gesture(),rect=atlas.getBoundingClientRect();
    if(now.length>15&&prev.length>15){
      terrain.zoom(prev.length/now.length,now.x-rect.left,now.y-rect.top);
      terrain.rotate(prev.angle-now.angle,0);
      // During a pinch each finger moves in its own event. Midpoint drift
      // must not detach the camera or leak into a one-finger drag on lift.
      if(terrain.cruising)drag=null;
      else terrain.pan(now.x-prev.x,now.y-prev.y);
    }
    return;
  }
  if(!drag||e.pointerId!==drag.id)return;
  const x=e.clientX-drag.x,y=e.clientY-drag.y;
  if(!moved&&Math.hypot(x,y)<4)return;
  if(!moved)atlas.setPointerCapture(e.pointerId);
  moved=true;
  if(terrain?.active){
    if(drag.turn)terrain.rotate(-x*.006,y*.004);else terrain.pan(x,y);
    drag.x=e.clientX;drag.y=e.clientY;
  }else{panX=drag.ox+x;panY=drag.oy+y;setWorld()}
});
for(const type of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(type,e=>{
  touches.delete(e.pointerId);if(drag?.id===e.pointerId)drag=null;
});
window.addEventListener('resize',()=>{setWorld();if(!terrain?.active)centerCity()});


// Viewing a different city or season here never alters the campaign or save.
let sightseeing=null;
world.addEventListener('detachship',()=>{
  if(!sightseeing?.spot?.berths)return;
  sightseeing.shot='free';viewBar();
});

const lookoutNames={city:'城郭',gate:'城门',hall:'宫署',street:'街市',river:'城郊',avenue:'官道'};
const landmarkOrder=HanSurvey.groups.flatMap(a=>a[1]);
function atlasTitle(){
  if(!sightseeing)return city().name;
  if(sightseeing.spot?.historic)return terrain.ctx.history.name(sightseeing.spot);
  if(sightseeing.spot?.berths||HanSurvey.waters.includes(sightseeing.spot))return sightseeing.spot.name;
  return sightseeing.spot==null?G.atlas.places[sightseeing.index].name:terrain.ctx.geo.vistas[sightseeing.spot].name;
}
function viewBar(){
  const {lighting,cities,weather}=terrain.ctx,btns=$('#sight');
  const {index,kind,spot}=sightseeing;
  const t=G.atlas.places[index],outdoors=spot!=null;
  const water=HanSurvey.waters.includes(spot);
  const port=spot?.berths?spot:null;
  const historic=spot?.historic;
  const sites=historic?'处遗迹':port?'座港口':water?'处水景':outdoors?'处山川':'座城市';
  const pass=outdoors&&!water&&!port&&!historic&&terrain.ctx.geo.vistas[spot].heading!=null;
  const focus=!outdoors&&kind.includes('/')?HanSurvey.detailPose(terrain.ctx,index,kind).label:'';
  const plan=cities.plans[index];
  const bazaar=HanSurvey.market(plan);
  const closeStreet=['lane','people','counter','talk'].includes(kind);
  const inMarket=!outdoors&&bazaar?.kind==='market'&&
    (kind==='street'||kind==='district/'+bazaar.id||closeStreet);
  const streetViews=()=>'<div class="at-spot street-views framed">'+
    (kind==='people'?btn('view:lane','退至街口'):btn('view:people','走入人群','','平视街市行人'))+
    (HanMarket.hasCorner(bazaar)?btn('view:talk','街谈',kind==='talk'?'active':'','看行人相逢、问候与寒暄')+
      btn('view:counter','摊前',kind==='counter'?'active':'','走近摊位，看顾客选购与交接钱货'):'')+
    (closeStreet?btn('view:street','街市全景'):btn('view:lane','走近'+bazaar.title))+'</div>';
  const label=(k,n)=>{
    if(k==='river'){
      if(t.kind==='chengdu')return '郫江';
      if(cities.plans[index].canals.length)return '水巷';
      if(t.name==='江州')return '两江';
      if(t.name==='襄阳')return '汉水';
      if(t.name==='永安')return '峡口';
    }
    if(k==='hall')return plan.districts[0].title;
    if(k==='gate'&&plan.gates[0].name)return plan.gates.find(g=>g.central).title;
    if(k==='street')return HanSurvey.market(plan)?.title||'里坊';
    return n;
  };
  const lookouts=historic?(spot.study?btn('relicStudy',sightseeing.study?'全景':spot.study[0]):'')+
    btn('passView',sightseeing.overview?'近看细节':'远观地势')+
    btn('historicNotes',icon('book')+'史料')+btn('view:city',spot.city)+btn('landmarks','山川')+
    (spot.id==='beacon'?btn('beacons','沿塞寻燧'):''):port?portBar(port):Object.entries(lookoutNames)
    .map(([k,n])=>btn('view:'+k,label(k,n),k===kind&&!outdoors?'active':'')).join('')+
    btn('gazetteer','城图',focus?'active':'','查看城图与分区 · C')+
    btn('landmarks','山川',outdoors?'active':'','浏览名山大川')+btn('ports','港口','','港津名录 · K');
  btns.innerHTML=btn('sight',icon('close')+'返回','','结束观景 · Esc')+
    btn('tour:-1',icon('right'),'back','上一'+sites)+
    btn(port?'ports':outdoors?'landmarks':'sightCities',atlasTitle(),'current',port?'港津名录 · K':outdoors?'选择山川':'查找观景城市')+
    btn('tour:1',icon('right'),'','下一'+sites)+
    btn('season',`<i class="almanac season-${lighting.season}"></i>${lighting.season}`,'preview-season','预览下一季，不改变战役进度')+
    btn('light',lighting.states[lighting.light].title,'change-light','切换白昼、晨曦、夕照、月夜')+
    btn('weather',HanWeather.kinds[weather.preview]||'天气','change-weather','预览天气，当前'+(HanWeather.kinds[weather.preview]||'跟随当地'))+
    btn('sound',icon('sound'),'view-sound','配乐与音效','aria-haspopup="dialog"')+
    btn('photo',icon('photo'),'save-photo','保存无界面实景 · P')+
    `<div class="lookouts framed${port?' port-strip':historic?' historic-strip':''}">${lookouts}</div>`+
    (spot===26?btn('relic:1','近看湔堋','at-spot framed'):pass?btn('passView',sightseeing.overview?(spot===35?'近看栈道':spot===16?'近看遗迹':'近看关道'):'远观地势','at-spot framed'):
      inMarket?streetViews():
      focus?btn('gazetteer',atlasTitle()+' · '+focus,'at-spot framed','打开城图 · C'):'');
  HanAudio.paint();
}
function tour(dir,instant=false){
  const water=HanSurvey.waters.indexOf(sightseeing.spot);
  if(sightseeing.spot?.historic){
    const ctx=terrain.ctx,{sites}=ctx.history;
    if(dir){
      sightseeing.spot=sites[(sightseeing.spot.i+dir+sites.length)%sites.length];
      sightseeing.overview=sightseeing.study=false;
    }
    const spot=sightseeing.spot;
    sightseeing.index=ctx.geo.towns.find(t=>t.name===spot.city).id;
    terrain.glide(HanAntiquities.pose(spot,sightseeing.overview,ctx.size().aspect,sightseeing.study),instant?0:930);
  }else if(sightseeing.spot?.berths){
    const c=terrain.ctx,list=c.ports.sites;
    const port=sightseeing.spot=list[(sightseeing.spot.id+dir+list.length)%list.length];
    sightseeing.index=port.town;
    if(sightseeing.shot==='free')sightseeing.shot='all';
    if(!port.sailing.length&&sightseeing.shot==='sail')sightseeing.shot='ship';
    const cruise=sightseeing.shot==='sail'?port:null;
    terrain.glide(HanHarbors.view(c,port,sightseeing.shot),instant?0:dir?1060:784,cruise);
  }else if(water>=0){
    const n=HanSurvey.waters.length;
    const point=sightseeing.spot=HanSurvey.waters[(water+dir+n)%n];
    sightseeing.index=terrain.ctx.geo.nearest(point.x,point.z).id;
    if(dir)terrain.light(terrain.ctx.lighting.season,point.light);
    terrain.glide(HanSurvey.waterView(terrain.ctx,point),instant?0:1050);
  }else if(sightseeing.spot!=null){
    const k=landmarkOrder.indexOf(sightseeing.spot),n=landmarkOrder.length;
    const i=sightseeing.spot=landmarkOrder[(k+dir+n)%n];
    const point=terrain.ctx.geo.vistas[i];
    sightseeing.index=terrain.ctx.geo.nearest(point.x,point.z).id;
    if(dir)sightseeing.overview=false;
    terrain.glide(HanSurvey.landmark(terrain.ctx,i,sightseeing.overview),instant?0:1064);
  }else{
    const count=s.cities.length;
    const index=sightseeing.index=(sightseeing.index+dir+count)%count;
    if(dir&&sightseeing.kind.includes('/'))sightseeing.kind=sightseeing.kind.startsWith('entry/')?'gate':'hall';
    terrain.go(index,sightseeing.kind,instant?0:846);
  }
  viewBar();
}
function portBar(p){
  const shot=(mode,label,title)=>btn('berth:'+mode,label,sightseeing.shot===mode?'active':'',title);
  const hint=matchMedia('(pointer:coarse)').matches?'双指缩放旋转，单指拖动离开':'右键旋转，左键拖动离开';
  const boats=p.berths.map(({type},i)=>{
    const a=HanShips.types[type];
    return shot(HanHarbors.shots[i],a.name.slice(-2),a.name+' · 船长 '+a.length+' 米');
  });
  return shot('all','全港',p.name+' · '+p.water)+shot('pier','栈桥','近看码头')+
    boats.join('')+(p.sailing.length?shot('sail','随船','跟随'+HanShips.types[p.sailing[0]].name+' · '+hint):'')+
    btn('ports','换港','','港津名录 · K')+
    btn('view:city','城郭','','前往'+p.city)+btn('landmarks','山川','','山川巡游 · J');
}

function portDirectory(){
  if(!terrain?.projected)return;
  const {sites}=terrain.ctx.ports;
  const cards=Object.entries(HanPorts.kinds).map(([kind,info])=>{
    const ports=sites.filter(p=>p.kind===kind);
    const fleet=info.fleet.map(t=>HanShips.types[t].name).join('、');
    return `<section data-kind="${kind}"><h3>${info.name}<small>${fleet}</small></h3><div class="vista-row">`+
      ports.map(p=>{
        const x=(p.id%10)*100/9,y=Math.floor(p.id/10)*25;
        const title=p.name+' · '+p.water;
        return btn('port:'+p.id,
          `<i aria-hidden="true" style="background-position:${x}% ${y}%"></i><span>${p.name}<small>${p.water}</small></span>`,
          'vista port-view'+(sightseeing?.spot===p?' selected':''),title);
      }).join('')+'</div></section>';
  }).join('');
  const options=[['','全部'],...Object.entries(HanPorts.kinds).map(([k,a])=>[k,a.name])];
  const select=options.map(([key,label])=>`<button data-filter="${key}" aria-pressed="${!key}">${label}</button>`).join('');
  modal('港津名录 · '+sites.length+' 处',`<div class="port-filters" role="group" aria-label="港口用途">${select}</div>`+cards,
    btn('landmarks','山川巡游','plain')+btn('sightCities','城池名录','plain')+btn('close','返回','plain'),'itinerary port-book');
  const filters=dlg.querySelector('.port-filters');
  filters.onclick=e=>{
    const key=e.target.dataset.filter;
    if(key===undefined)return;
    for(const button of filters.children)button.setAttribute('aria-pressed',button.dataset.filter===key);
    for(const el of dlg.querySelectorAll('[data-kind]'))el.hidden=!!key&&key!==el.dataset.kind;
    dlg.querySelector('.dlg-body').scrollTop=0;
  };
  dlg.querySelector('.vista.selected')?.scrollIntoView({block:'center'});
}

function relicCards(){
  const {sites,name}=terrain.ctx.history;
  return '<h3>城外遗迹<small>　'+sites.length+' 处 · 可查史料</small></h3><div class="vista-row">'+sites.map(a=>{
    const frame=a.id==='farm'&&s.year<196?8:a.i;
    const pos=25*(frame%5)+'% '+100*Math.floor(frame/5)+'%';
    return btn('relic:'+a.i,'<i aria-hidden="true" style="background-position:'+pos+'"></i><span>'+
      name(a)+'<small>'+a.tag+'</small></span>','vista relic-view'+
      (sightseeing?.spot?.historic&&sightseeing.spot.i===a.i?' selected':''));
  }).join('')+'</div>';
}
function historicNotes(){
  const site=HanAntiquities.describe(sightseeing.spot,s.year);
  const [source,url]=site.source;
  modal(site.name+' · '+site.tag,
    '<div class="historic-text"><small>观景位置　'+HanSurvey.coordinateLabel(site.x,site.z,3)+'</small>'+
    '<p>'+site.note+'</p><h3>复原范围</h3><p>'+site.inference+'</p>'+
    '<a target="_blank" rel="noopener noreferrer" href="'+url+'">'+source+' ↗</a></div>',
    (site.id==='beacon'?btn('beacons','沿塞寻燧','plain'):'')+btn('landmarks','山川巡游','plain')+
    confirmBtn('close','继续观景'),'gazette');
}
function beacons(){
  const {chain}=terrain.ctx.history;
  modal('玉门汉塞 · '+chain.length+' 处','<p>由西向东，依调查点排列。墩名沿用遗址名称，图上仅复原各处邻近的墙段。</p>'+
    '<div class="beacon-list">'+chain.map(a=>btn('beacon:'+a.j,a.name,'mini'+(a===sightseeing?.spot?' here':''))).join('')+
    '</div>',btn('landmarks','山川巡游','plain')+btn('close','返回','plain'),'gazette');
}
function landmarks(){
  if(!terrain?.projected)return;
  const {geo}=terrain.ctx;
  const waterCards=HanSurvey.waters.map((a,i)=>{
    const pos=HanWorld.coordinates(a.x,a.z);
    const x=100*(i%4)/3,y=100*Math.floor(i/4);
    const time=terrain.ctx.lighting.states[a.light].title;
    return btn('water:'+i,
      `<i aria-hidden="true" style="background-position:${x}% ${y}%"></i><span>${a.name}<small>${time}</small></span>`,
      'vista water-view'+(sightseeing?.spot===a?' selected':''),`${a.name}　${pos.lon.toFixed(3)}°E　${pos.lat.toFixed(3)}°N`);
  }).join('');
  const waters=`<h3>江河湖海<small>　${HanSurvey.waters.length} 处</small></h3><div class="vista-row">${waterCards}</div>`;
  const rows=HanSurvey.groups.map(([name,items])=>{
    const cards=items.map(i=>{
      const a=geo.vistas[i],pos=HanWorld.coordinates(a.x,a.z);
      const early=a.name==='潼关'&&s.year<196;
      const x=early?100:20*(i%6),y=early?100:20*Math.floor(i/6);
      const width=HanSurvey.landmark(terrain.ctx,i).width;
      const span=width<1?Math.round(width*1000)+' 米':Math.round(width)+' 公里';
      return btn('vista:'+i,
        `<i aria-hidden="true" style="background-position:${x}% ${y}%"></i><span>${a.name}<small>${span}</small></span>`,
        (early?'vista early-pass':'vista')+(sightseeing?.spot===i?' selected':''),`${pos.lon.toFixed(3)}°E　${pos.lat.toFixed(3)}°N`);
    }).join('');
    return `<h3>${name}<small>　${items.length} 处</small></h3><div class="vista-row">${cards}</div>`;
  }).join('');
  modal('山川巡游',relicCards()+waters+rows,btn('ports',icon('ship')+'港津名录','plain')+btn('sightCities','城池名录','plain')+btn('close','返回','plain'),'itinerary');
  const current=dlg.querySelector('.vista.selected');
  current?.scrollIntoView({block:'nearest'});
}

function sight(port=null){
  $('#tip').classList.remove('visible');
  if(sightseeing){
    document.body.classList.remove('scenic');
    if(terrain){terrain.ctx.weather.setPreview(null);terrain.ctx.scenic=false}
    if(terrain?.projected){
      terrain.resize();terrain.glide(sightseeing.pose,0);terrain.sync(s);
    }
    sightseeing=null;
    $('#sight').replaceChildren();
    world.dispatchEvent(new Event('sightchange'));
    return;
  }
  if(!terrain?.projected)return;
  if(dlg.open)dlg.close();
  sightseeing={index:s.selected,kind:'city',spot:port,shot:'all',pose:{...terrain.ctx.view}};
  document.body.classList.add('scenic');
  terrain.ctx.scenic=true;
  terrain.resize();terrain.light(s.season,0);
  tour(0,true);
  world.dispatchEvent(new Event('sightchange'));
}
async function snap(){
  try{
    const blob=await terrain.capture(),url=URL.createObjectURL(blob);
    const link=document.createElement('a'),{lighting,weather}=terrain.ctx;
    link.href=url;
    link.download=`山河志·${atlasTitle()}·${lighting.season}·${lighting.states[lighting.light].title}·${weather.local.label}.png`;
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),6000);
    toast('实景已导出');
  }catch{toast('无法保存画面，请检查浏览器的下载设置。')}
}

function modal(title,content,footer='',cls=''){
  $('#tip').classList.remove('visible');
  dlg.className=cls;
  dlg.innerHTML=`<div class="dlg-head"><h2 id="dlgTitle">${title}</h2>${btn('close',icon('close'),'tool','关闭')}</div><div class="dlg-body">${content}</div>${footer?`<div class="dlg-foot">${footer}</div>`:''}`;
  if(!dlg.open)dlg.showModal();
  dlg.querySelector('.dlg-body').scrollTop=0;
}
const confirmBtn=(action,label,err='')=>btn(action,label,'gold confirm','',err?'disabled':'');
const cancel=()=>btn('close','取消','plain');

function visitPoints(p){
  const points=[
    ...p.districts.map(o=>[o.title,'district/'+o.id]),
    ...p.gates.map(o=>[o.title,'entry/'+o.id]),
    ...p.ponds.map(o=>[o.title,'pool/'+o.id]),
    ...p.links.map((o,i)=>[o.title,'link/'+i])
  ];
  const terrace=p.districts.find(o=>o.kind==='terraces');
  if(terrace)for(const [i,n] of ['冰井台','铜雀台','金虎台'].entries())points.push([n,'platform/'+terrace.id+'/'+i]);
  if(p.canals.length)points.push(['水巷','river']);
  return points;
}
function scenicCities(){
  const all=G.atlas.places,regions=[...new Set(all.map(t=>t.region))];
  const points=terrain?.projected?terrain.ctx.cities.plans.map(visitPoints):null;
  const filters=`<div class="find">
    <input type="search" autocomplete="off" id="cityQuery" placeholder="${points?'城名、今址、太守或城内地名':'城名、古称、今址或太守'}" aria-label="查找城池">
    <select id="province" aria-label="地区"><option value="">各地</option>${regions.map(n=>`<option>${n}</option>`).join('')}</select>
    <select id="faction" aria-label="势力"><option value="">各军</option>${F.map((f,i)=>`<option value="${i}">${profile(i)}</option>`).join('')}</select>
    </div><div class="find-result"><small id="cityCount"></small><label><input id="front" type="checkbox"> 仅看前线</label></div>`;
  modal('选取观景地',filters+'<div id="foundCities"></div>',terrain?.projected?btn('landmarks',icon('mountains')+'山川巡游','plain')+btn('close','返回','plain'):'','gazette');
  const q=$('#cityQuery'),r=$('#province'),f=$('#faction'),list=$('#foundCities');
  function find(){
    const term=q.value.trim(),terms=term.split(/\s+/),visits=new Map();
    const results=all.filter(t=>{
      const c=s.cities[t.id];
      if(f.value!==''&&c.f!==+f.value||r.value&&t.region!==r.value)return false;
      if($('#front').checked&&!G.neighbors[c.id].some(k=>s.cities[k].f!==c.f))return false;
      if(!term)return true;
      const place=[c.name,c.region,t.alias,t.modern,G.general(c).name].join(' ');
      const extra=terms.filter(k=>!place.includes(k));
      if(!extra.length)return true;
      const options=points?.[t.id];
      const match=options?.find(([name])=>name===extra.join(''))||
        options?.find(([name])=>extra.every(k=>name.includes(k)));
      if(match)visits.set(t.id,match);
      return !!match;
    }).sort((a,b)=>(term?+(b.name===term)-+(a.name===term):0)||
      +(visits.get(b.id)?.[0]===term)-+(visits.get(a.id)?.[0]===term)||b.rank-a.rank||a.id-b.id);
    $('#cityCount').textContent=`${results.length} / ${all.length} 城　·　${regions.length} 个地区`;
    list.innerHTML=results.map(t=>{
      const c=s.cities[t.id],active=t.id===sightseeing.index;
      const spot=visits.get(t.id),action=spot?'inspect:'+spot[1]:'viewCity:'+t.id;
      return btn(action,`${emblem(c.f)}<b>${t.name}</b><small>${c.region}</small><span class="where">${spot?'观景 · '+spot[0]:t.modern}</span><small>${G.general(c).name}</small><span class="garrison">${fmt(c.troops)}</span>${icon('right')}`,'row'+(active?' local':''),'',`data-city="${t.id}"`);
    }).join('')||'<p class="muted">未找到城池。请更换关键字或放宽筛选条件。</p>';
    list.scrollTop=0;
  }
  q.addEventListener('input',find);
  for(const el of [r,f,$('#front')])el.addEventListener('change',find);
  q.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing)list.querySelector('button')?.click()});
  find();if(innerWidth>760)q.focus({preventScroll:true});
}
function diagram(t,p,volume){
  const w=p.w,d=p.d,l=Math.max(w,d)/134;
  const shape=p.nodes.map(a=>a.join(',')).join(' ');
  const jump=(key,label,body)=>volume?`<g class="spot-link" data-act="inspect:${key}" role="button" aria-label="观赏${label}"><title>${label}</title>${body}</g>`:body;
  const districts=p.districts.map(a=>{
    const tag=a.title;
    const f=Math.min(l*6.4,a.w/(tag.length+.61),a.d*.37);
    return jump('district/'+a.id,tag,`<rect x="${a.x-a.w/2}" y="${a.z-a.d/2}" width="${a.w}" height="${a.d}" fill="${a.kind==='palace'?'#995233':['market','garden'].includes(a.kind)?'#515f43':'#7a674b'}" stroke="#dab882" stroke-width="${l*.4}"/>
     <text x="${a.x}" y="${a.z+f*.34}" text-anchor="middle" font-size="${f}" fill="#fff0c7">${tag}</text>`);
  }).join('');
  const margin=Math.max(5*l,p.moat+32);
  return `<svg class="plan" viewBox="${-w/2-margin} ${-d/2-margin} ${w+2*margin} ${d+2*margin}" aria-label="${t.name}城垣推演平面图" role="group">
    <defs><pattern width="${w/15}" height="${d/13}" patternUnits="userSpaceOnUse" id="plan-plots"><rect width="${w/15}" height="${d/13}" fill="#584d35" stroke="#997e52" stroke-width="${l*.48}"/></pattern>
     <clipPath id="boundary"><polygon points="${shape}"/></clipPath></defs>
    ${p.ditches.map(q=>`<polygon points="${[q.a,q.b,q.c,q.d].join(' ')}" fill="#66989f" stroke="#8fbec5" stroke-width="${l*.19}"/>`).join('')}
    <polygon points="${shape}" stroke="#edcc90" stroke-width="${l*1.34}" fill="url(#plan-plots)"/>
    <g clip-path="url(#boundary)">${p.gates.map(g=>`<path d="${g.side%2?`M${g.x} ${g.z}H0`:`M${g.x} ${g.z}V0`}" stroke="#baa278" stroke-width="${l*(g.main?1.43:.72)}" fill="none"/>`).join('')}</g>
    ${p.canals.map((q,i)=>jump('canal/'+i,'水巷',`<path d="M${q.from-28-p.moat} ${q.at}H${q.to+28+p.moat}" transform="${q.axis?'matrix(0 1 1 0 0 0)':'translate(0)'}" stroke="#86bfc7" stroke-width="${Math.max(l*1.21,q.width)}"/>`)).join('')}
    ${p.spans.map(q=>`<path d="M0 ${-q.length*.5}v${q.length}" transform="translate(${q.x},${q.z}) rotate(${-q.angle*180/Math.PI})" stroke="#ddb983" stroke-width="${l*.95}"/>`).join('')}
    ${p.divider!==null?`<path d="M${p.divider} ${-d*.49}v${d*.974}" stroke="#d1ae78" stroke-width="${l}"/>`:''}
    ${p.cross!==null?`<path d="M${-w*.49} ${p.cross}h${w*.98}" stroke="#d1ae78" stroke-width="${l}"/>`:''}
    ${p.links.map((a,i)=>jump('link/'+i,a.title,`<path d="M${a.x} ${a.z-a.d/2}v${a.d}" stroke="#d9ac79" stroke-width="${l*1.56}"/>`)).join('')}
    ${p.gates.map(g=>jump('entry/'+g.id,g.title,`<circle cx="${g.x}" cy="${g.z}" r="${l*2.4}" fill="#ece0ae" stroke="#603418" stroke-width="${l*.72}"/>`)).join('')}
    ${districts}
    ${p.ponds.map(q=>jump('pool/'+q.id,q.title,`<polygon points="${q.rim.map(([x,z])=>(x+q.x)+','+(z+q.z)).join(' ')}" fill="#63959b" stroke="#acdcd8" stroke-width="${l*.34}"/>`)).join('')}
  </svg>`;
}
function gazetteer(){
  const c=sightseeing?s.cities[sightseeing.index]:city(),t=G.atlas.places[c.id],volume=terrain?.projected;
  const p=volume?terrain.ctx.cities.plans[c.id]:HanPlans.plan(t);
  const roads=volume?terrain.ctx.geo:fallbackGeo;
  const plan=diagram(t,p,volume);
  const pill=t.perimeter?'遗址格局推演':p.special?'专门城图':'推演城图';
  const ports=volume?terrain.ctx.ports.sites.filter(port=>port.town===c.id).map(port=>
    btn('port:'+port.id,icon('ship')+port.name+' <small>'+port.water+'</small>','mini')).join(''):'';
  const links=G.neighbors[t.id].map(id=>{
    const r=roads.track(t.id,id);
    return btn((sightseeing?'viewCity:':'goto:')+id,`${s.cities[id].name} <small>${r.sea?'渡海 · ':''}${Math.round(r.total)} 公里</small>`,'mini');
  }).join('');
  const jump=(k,n)=>btn('inspect:'+k,n,'mini'+(sightseeing?.kind===k?' here':''));
  const quarters=p.districts.map(a=>jump('district/'+a.id,a.title)).join('');
  const gates=p.gates.map(g=>jump('entry/'+g.id,g.title.replace(' · ',''))).join('');
  const waterways=p.canals.map((q,i)=>jump('canal/'+i,'水巷'+(p.canals.length>1?cn(i+1):''))).join('')+
    p.links.map((q,i)=>jump('link/'+i,q.title)).join('')+p.ponds.map(q=>jump('pool/'+q.id,q.title)).join('');
  const ledge=p.districts.find(a=>a.kind==='terraces');
  const sites=ledge?['冰井台','铜雀台','金虎台'].map((n,i)=>jump('platform/'+ledge.id+'/'+i,n)).join(''):'';
  const detail=`<div class="place-plan"><div>${plan}<small>${pill} · 示意</small></div>
    <div><h3>${t.region}　${t.name}</h3><p>${t.alias}</p><p>${p.eastern?'':'今址约在'}${t.modern}</p>
    <small>东经 ${t.lon.toFixed(3)}°　北纬 ${t.lat.toFixed(3)}°<br>地面高程约 ${t.elev} 米</small>
    </div></div>
    <p>${p.note}</p>
    <div class="plan-scale">场景城内约 ${p.area.toFixed(p.area<1?3:2)} 平方公里　${p.gates.length} 座陆门${p.canals.length?' · '+p.canals.length*2+' 座水门':''}${p.moat?' · 城濠':''}</div>
    ${volume?`<div class="inspect-sites"><h3>入城观景 <small>点图中院落、城门或下方地名</small></h3>
    <div class="ports">${quarters}${sites}${waterways}</div><div class="ports gate-list">${gates}</div></div>`:''}
    ${ports?'<h3>沿岸港津</h3><div class="ports">'+ports+'</div>':''}
    ${volume&&terrain.ctx.history.sites.some(a=>a.city===t.name)?'<h3>城外遗迹</h3><div class="ports">'+
      terrain.ctx.history.sites.filter(a=>a.city===t.name).map(a=>btn('relic:'+a.i,terrain.ctx.history.name(a),'mini')).join('')+'</div>':''}
    <h3>相邻城池</h3><div class="ports">${links}</div>
    <p class="muted">以今测地形为底。古河道、城垣、街市和建筑按遗址资料与地形推演。港名、泊位与船型为游戏设计。</p>`;
  const actions=sightseeing?btn('inspect:city','城郭','plain')+confirmBtn('close','继续观景'):
    btn('close','返回','plain');
  modal(c.name+' · 城志',detail,btn('sources','资料依据','plain')+actions,'gazette wide');
}
function sources(){
  const ref=(url,n)=>`<a href="${url}" target="_blank" rel="noopener noreferrer">${n}</a>`;
  const project='https://github.com/yorkiemakoto/sanhezhi';
  modal('地理与城制依据',`<h3>地形与水系</h3><p>地图核心区约 3,840 × 3,456 公里，采用 WGS 84 经纬度和兰伯特等角圆锥投影。远景适度夸大高程，城郭视距恢复近自然比例。核心区采用 1 公里网格，外围采用 4 公里网格。城市周边细化至 250 米和 62.5 米，72 处山地及观景区域进一步细化至 31.25 米。采样间距与实测精度有别。海岸依据现代岸线，部分古河段按历史资料重绘。</p>
    <p>${ref('https://registry.opendata.aws/terrain-tiles/','Mapzen Terrain Tiles')} · ${ref('https://github.com/tilezen/joerd/blob/master/docs/attribution.md','DEM 来源')} · ${ref('https://www.naturalearthdata.com/downloads/10m-physical-vectors/','Natural Earth')} · ${ref('https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-map/','NASA Blue Marble')}</p>
    <small>SRTM data courtesy of the U.S. Geological Survey. NASA, NGA, GMTED2010, NOAA ETOPO1. Land cover estimates from NASA Earth Observatory, May 2004.</small>
    <h3>关隘与古道</h3><p>按 J 可选 36 处山川和 8 处城外遗迹。城外观景时点「史料」可查复原依据。剑门、武关、虎牢关、阳平关、潼关、秦汉两处函谷关及褒斜栈道另有近景。函谷关东迁新安后，灵宝旧关按故垒表现。剑门以木栅和栈道示意，潼关在 196 年前按简易木障推演。点「远观地势」查看山谷。天下图上的金色道名标示古道大致通行方向，线形沿用战役道路。各处取古道附近地望，建筑年代、规模和细部均有推演，部分遗迹跨越多个时代。</p>
    <p>${ref('https://iidos.cn/uploadfiles/2022/11/20221124155246422.pdf#page=9','汉函谷关坐标')} · ${ref('https://www.lingbao.gov.cn/16031/616500000/1265843.html','秦函谷关')} · ${ref('https://www.cssn.cn/skgz/bwyc/202211/t20221111_5563218.shtml','武关道')} · ${ref('https://lishiwenhua.snnu.edu.cn/info/2003/13841.htm','古阳平关')} · ${ref('https://www.htq.gov.cn/hzshtqzf/zjht/lswh/202104/ad1c853e723f40e68b72aa961214665e.shtml','褒斜栈道')}</p>
    <h3>历史城市</h3><p>城邑、聚落和关隘共 ${G.atlas.places.length} 处。73 处有专门城图，其他各城的院区也分别安排。部分城市能从考古资料确认主要格局，院落与建筑结合当地同时期遗存推演。未央宫沧池岸长参考考古勘探记录，渐台和其他池苑为推演。地图兼用古称和便于辨认的常用名。各剧本的势力、武将任地、道路、驻军、桥渡和建筑细节均为游戏设定。</p>
    <p>${ref('https://www.lsdlyj.com.cn/EN/abstract/article/2096-6822/70654','成都')} · ${ref('https://www.cass.cn/xueshuchengguo/xscg_lsyjy/202109/t20210927_5363422.shtml','汉长安城')} · ${ref('https://www.zywhyj.cn/Uploads/PdfFile/2023-04-11/643503e53f1c0.pdf#page=2','洛阳十二门')} · ${ref('https://www.xinhuanet.com/politics/2016-03/24/c_128827877.htm','两宫复道')} · ${ref('https://www.cssn.cn/lsx/lsx_kgx/202210/t20221024_5552623.shtml','三台与戚里')} · ${ref('https://www.hbswwkg.com/2021-12/26/content_8697074.html','邺北城')} · ${ref('https://www.jianan.gov.cn/jagk/002003/20180711/21d701f7-882c-4a7a-9f56-a59b579a75dc.html','许都')} · ${ref('https://nbxc.nanjing.gov.cn/xcdt/202605/t20260528_5848078.html','建业')} · ${ref('https://dfzb.suzhou.gov.cn/dfzb/szdq/202509/594654cf1bd54131abe74ddbbd1eb684.shtml','吴城水陆门')} · ${ref('https://m.bjnews.com.cn/detail/1785282367019095.html','未央宫沧池')} · ${ref('https://www.lsdlyj.com.cn/CN/Y2020/V40/I2/52','江陵城址')}</p>
    <h3>西域、中亚、天竺与中东</h3><p>自玉门、阳关西行，南北两道会于疏勒。巴克特拉以南经富楼沙入天竺，木鹿以西通往安息、大秦。六组旗号供战役选择，部分首领以职衔代称。桑奇式塔院、安息拱厅和绿洲柱廊为场景推演。</p>
    <p>${ref('https://whc.unesco.org/en/list/524/','桑奇')} · ${ref('https://whc.unesco.org/en/list/139/','塔克西拉')} · ${ref('https://whc.unesco.org/en/list/277/','哈特拉')} · ${ref('https://whc.unesco.org/en/list/23/','帕尔米拉')} · ${ref('https://www.iranicaonline.org/articles/ctesiphon/','泰西封')}</p>
    <h3>海东、三韩与倭地</h3><p>部分国名借指中心聚落，旗号与辖地为战役编组。目支、不耐等地采用候选位置，吉野里沿用遗址名。海峡航道、建筑尺度和城防均为场景推演。</p>
    <p>${ref('https://contents.history.go.kr/front/hm/view.do?levelId=hm_005_0030','弁韩铁贸易')} · ${ref('https://contents.history.go.kr/front/hm/view.do?levelId=hm_007_0020','三韩苏涂')} · ${ref('https://www.iki-haku.jp/harunotsuji/harunotsuji-1.html','原之辻')} · ${ref('https://www.yoshinogari.jp/introduction/restore/kitanaikaku/','吉野里北内郭')}</p>
    <h3>开源与署名</h3><p>《山河志》的自研代码采用 MPL-2.0，模型与美术素材单独授权。</p>
    <p>${ref(project,'游戏源码')} · ${ref(project+'/blob/main/LICENSE','MPL-2.0 全文')} · ${ref(project+'/blob/main/NOTICE.txt','资源与第三方署名')}</p>`,btn('gazetteer','返回城志','plain')+confirmBtn('close','关闭'),'wide');
}

atlas.addEventListener('contextmenu',e=>e.preventDefault());
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-act]');if(!b)return;
 if(moved&&b.closest('#world')){moved=false;return}
 const [act,arg]=b.dataset.act.split(':'),v=Number(arg);
 HanAudio.play('piece');
 switch(act){
 case 'goto':dlg.close();window.liveSelect(v);break;
 case 'sight':sight();break;
 case 'sound':modal('声音设置',HanAudio.controls(),'','view-audio');HanAudio.paint();break;
 case 'view':if(sightseeing){sightseeing.kind=arg;sightseeing.spot=null;tour(0)}break;
 case 'landmarks':landmarks();break;
 case 'ports':portDirectory();break;
 case 'port':{
   const p=terrain?.projected&&terrain.ctx.ports.sites[v];
   if(!p)break;
   dlg.close();
   if(!sightseeing)sight(p);
   else {sightseeing.spot=p;sightseeing.shot='all';tour(0)}
   break;
 }
 case 'berth':
   if(sightseeing?.spot?.berths){sightseeing.shot=arg;tour(0)}
   break;
 case 'relicStudy':
   if(sightseeing?.spot?.study){
     sightseeing.study=!sightseeing.study;sightseeing.overview=false;tour(0);
   }
   break;
 case 'passView':
   if(sightseeing?.spot!=null){
     sightseeing.study=false;sightseeing.overview=!sightseeing.overview;tour(0);
   }
   break;
 case 'beacons':beacons();break;
 case 'historicNotes':historicNotes();break;
 case 'beacon':
 case 'relic':{
   const h=terrain?.ctx.history;
   const a=(act==='relic'?h?.sites:h?.chain)?.[v];
   if(!a)break;
   dlg.close();
   if(!sightseeing)sight(a);
   else {sightseeing.spot=a;sightseeing.study=sightseeing.overview=false;tour(0)}
   break;
 }
 case 'water':
   if(!terrain?.projected||!HanSurvey.waters[v])break;
   dlg.close();
   if(!sightseeing)sight();
   sightseeing.spot=HanSurvey.waters[v];sightseeing.overview=false;
   terrain.light(terrain.ctx.lighting.season,sightseeing.spot.light);
   tour(0);
   break;
 case 'vista':
   if(!terrain?.projected)break;
   dlg.close();
   if(!sightseeing)sight();
   sightseeing.spot=v;sightseeing.overview=false;tour(0);
   break;
 case 'sightCities':scenicCities();break;
 case 'viewCity':dlg.close();sightseeing.index=v;sightseeing.spot=null;if(sightseeing.kind.includes('/'))sightseeing.kind='city';tour(0);break;
 case 'inspect':{
   if(!terrain?.projected)break;
   dlg.close();
   if(!sightseeing)sight();
   if(b.hasAttribute('data-city'))sightseeing.index=Number(b.dataset.city);
   sightseeing.kind=arg;sightseeing.spot=null;
   tour(0);break;
 }
 case 'gazetteer':gazetteer();break;
 case 'sources':sources();break;
 case 'tour':tour(v);break;
 case 'photo':snap();break;
 case 'weather':{
   const {weather}=terrain.ctx,real=weather.natural;
   const cards=weather.presets.map(k=>btn('sky:'+(k||'local'),
     HanWeatherUI.icon(k||real.kind,12)+(k?HanWeather.kinds[k]:'随当地 · '+real.label),
     k?'':'wx-real','','aria-pressed="'+(weather.preview===k)+'"')).join('');
   modal('观景天气','<div class="wx-presets">'+cards+'</div><p>仅在观景时预览，返回战役后恢复各地天气。</p>','','wx-dialog');
   break;
 }
 case 'sky':
   terrain.ctx.weather.setPreview(arg==='local'?null:arg);
   dlg.close();terrain.request();viewBar();break;
 case 'light':{
   const l=terrain.ctx.lighting;terrain.light(l.season,(l.light+1)%l.states.length);viewBar();break;
 }
 case 'season':{
   const l=terrain.ctx.lighting;terrain.light('春夏秋冬'[('春夏秋冬'.indexOf(l.season)+1)%4],l.light);viewBar();break;
 }
 case 'close':dlg.close();break;
 }
});
dlg.addEventListener('click',e=>{if(e.target===dlg){const r=dlg.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dlg.close()}});
document.addEventListener('pointerover',e=>{
 const el=e.target.closest('[data-tip]'),tip=$('#tip');tip.classList.remove('visible');
 if(!el||dlg.open||e.pointerType==='touch')return;
 const r=el.getBoundingClientRect();tip.textContent=el.dataset.tip;tip.classList.add('visible');
 tip.style.left=Math.max(5,Math.min(innerWidth-tip.offsetWidth-8,r.left+r.width/2-tip.offsetWidth/2))+'px';tip.style.top=(r.top<90?r.bottom+8:r.top-tip.offsetHeight-6)+'px';
});

// A bookmark changes the view only after both the map and the campaign
// have loaded. All addresses start the same simulation and use its save.
function visitBookmark(command){
  if(!location.hash||dlg.open)return;
  let parts;
  try{parts=decodeURIComponent(location.hash.slice(1)).split('/').filter(Boolean)}
  catch{return}
  const [name,detail='']=parts;
  if(!name)return;
  if(name==='战役'){
    if(sightseeing)sight();
    command('campaigns');
    const era=G.scenarios.find(e=>String(e.id)===detail||e.title===detail);
    if(era)command('era:'+era.id);
    return;
  }
  if(name==='天下'){
    if(sightseeing)sight();
    command('map');
    const region=HanSurvey.regions.find(o=>o.name===detail);
    if(terrain?.projected&&region){
      const {x,z,width,yaw,elevation}=region;
      terrain.glide({x,z,width,yaw,elevation},0);
    }
    return;
  }
  if(!terrain?.projected)return;
  if(name==='山川'){command('vistas');return}
  if(name==='港口'&&!detail){command('ports');return}
  const c=terrain.ctx,spot=c.geo.vistas.find(o=>o.name===name);
  const place=c.geo.towns.find(o=>o.name===name);
  const water=HanSurvey.waters.find(o=>o.name===name);
  const port=c.ports.sites.find(o=>o.name===(name==='港口'?detail:name));
  const relic=name==='都江堰'&&!parts.includes('地势')?c.history.sites.find(a=>a.id==='water'):
    c.history.all.find(a=>a.name===name||c.history.name(a)===name);
  if(!spot&&!place&&!water&&!port&&!relic)return;
  if(!sightseeing)command('scenery');
  const day=c.lighting.states.findIndex(o=>parts.includes(o.title));
  const season=parts.find(a=>['春','夏','秋','冬'].includes(a));
  terrain.light(season||s.season,day<0?(water?.light??0):day);
  // A shared scenic address can include a local weather preview. This
  // never writes to the campaign weather, even on a cold start.
  const forecast=c.weather.presets.find(k=>k&&parts.slice(1).includes(HanWeather.kinds[k]));
  c.weather.setPreview(forecast||null);
  if(relic){
    sightseeing.spot=relic;sightseeing.overview=parts.includes('地势');
    sightseeing.study=!!relic.study&&!sightseeing.overview&&parts.includes(relic.study[0]);
    tour(0,true);return;
  }
  if(port){
    const k=port.berths.findIndex(o=>parts.includes(HanShips.types[o.type].name));
    sightseeing.spot=port;
    sightseeing.shot=parts.includes('随船')?'sail':k>=0?HanHarbors.shots[k]:parts.includes('船舷')?'ship':parts.includes('栈桥')?'pier':'all';
    tour(0,true);return;
  }
  if(water){
    sightseeing.spot=water;sightseeing.overview=false;
    tour(0,true);
    return;
  }
  if(spot){
    sightseeing.overview=parts.includes('地势');
    sightseeing.spot=spot.i;
    tour(0,true);
    return;
  }
  const p=c.cities.plans[place.id];
  const all=[
    ...Object.entries(lookoutNames).map(([key,label])=>[label,key]),
    ['市井','lane'],['街头','people'],['街谈','talk'],['摊前','counter'],
    ['水巷','river'],['郫江','river'],['临水','river'],['州郡','region'],
    ...visitPoints(p)
  ];
  Object.assign(sightseeing,{index:place.id,spot:null,kind:all.find(a=>a[0]===detail)?.[1]||'city'});
  tour(0,true);
  if(detail==='城志'||detail==='城图')gazetteer();
}

// A separate entry point lets the player practise without loading a save.
const drillAddress='#'+encodeURIComponent('演武'),drilling=location.hash===drillAddress;
window.addEventListener('hashchange',()=>{
  if(drilling!==(location.hash===drillAddress))location.reload();
});
if(drilling){
  startFieldDrill();
}else if(!window.HanLaunch){
  $('#loading p').textContent='启动程序载入失败';
  const retry=$('#loading button');
  retry.hidden=false;retry.onclick=()=>location.reload();
}else if(!HanLaunch.failed){
  startCampaign().catch(error=>{
    console.error(error);
    HanLaunch.fail('游戏载入失败，请重新加载');
  });
}
