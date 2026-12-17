
'use strict';
const G=Han, $=sel=>document.querySelector(sel), dlg=$('#dialog'), atlas=$('#atlas'), world=$('#world');
const F=G.factions, fmt=n=>Number(n).toLocaleString('en-US'), sign=n=>(n>=0?'+':'')+fmt(n);
const icon=(id,cl='')=>`<svg class="ico ${cl}" aria-hidden="true"><use href="#${id}"/></svg>`;
const art=i=>`<i aria-hidden="true" class="art art-${i}" style="--col:${i%4};--row:${Math.floor(i/4)}"></i>`;
const face=id=>id===-1?'<i class="face absent"></i>':`<i aria-hidden="true" class="face ${id<4?'lord':''}" style="background-position:${id<4?id%2*100:(id-4)%4*100/3}% ${id<4?Math.floor(id/2)*100:Math.floor((id-4)/4)*100/3}%"></i>`;
const escapeHtml=str=>String(str).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[m]);
const btn=(action,content,cl='',title='',attr='')=>`<button type="button" class="${cl}" data-act="${action}"${title?` aria-label="${escapeHtml(title)}" data-tip="${escapeHtml(title)}"`:''} ${attr}>${content}</button>`;
const emblem=f=>`<i class="emblem f${f}">${F[f].name}</i>`;
const AUTO='shanhe.autosave.v3', MANUAL='shanhe.archive.v3', SOUND='shanhe.sound';
const read=key=>{try{return localStorage.getItem(key)}catch{return null}};
const write=(key,data)=>{try{localStorage.setItem(key,data);return true}catch{return false}};
function load(key){
  try{const data=JSON.parse(read(key));return G.validate(data)?data:null}catch{return null}
}
let s=load(AUTO)||G.create(),sound=read(SOUND)!=='0',audio,mode='terrain',zoom=1,panX=0,panY=0,drag=null,moved=false;
let newPlayer=s.player,newDiff=s.difficulty,route={},notifyTimer,autoOK=true;
let terrain=null;
const own=()=>G.cities(s), city=()=>s.cities[s.selected], nation=()=>s.nations[s.player];
const autosave=()=>{autoOK=write(AUTO,JSON.stringify(s))};
const profile=f=>F[f].lord+'军';
const cn=n=>n<10?'零一二三四五六七八九'[n]:n<100?(n<20?'':cn(Math.floor(n/10)))+'十'+(n%10?cn(n%10):''):String(n);
function chime(kind='click'){
  if(!sound)return;
  try{
    audio=audio||new (window.AudioContext||window.webkitAudioContext)();
    if(audio.state==='suspended')audio.resume();
    const notes=({click:[554],good:[392,587,784],battle:[147,110,98],turn:[330,392,494,659],win:[392,494,587,784,988]})[kind]||[554];
    notes.forEach((freq,i)=>{
      const o=audio.createOscillator(),v=audio.createGain(),t=audio.currentTime+i*.085;
      o.type=kind==='battle'?'triangle':'sine';o.frequency.value=freq;
      v.gain.setValueAtTime(.0001,t);v.gain.exponentialRampToValueAtTime(.048,t+.008);
      v.gain.exponentialRampToValueAtTime(.0001,t+(kind==='click'?.14:.6));
      o.connect(v).connect(audio.destination);o.start(t);o.stop(t+.65);
    });
  }catch{}
}
function toast(msg){
  const el=$('#toasts');el.textContent=msg;el.classList.add('show');
  clearTimeout(notifyTimer);notifyTimer=setTimeout(()=>el.classList.remove('show'),2600);
}
function header(){
  const d=G.turnDate(s),inc=G.income(s),n=nation(),max=G.apMax(s);
  const stat=(i,title,val,tip)=>btn('finance',`${art(i)}<span><small>${title}</small><b>${fmt(val)}</b></span>`,'stat',tip);
  $('#hud').innerHTML=`<button class="logo" data-act="menu" aria-label="山河志 · 游戏菜单"><span>山河志</span><i>三国</i></button>
    ${btn('factions',`${emblem(s.player)}<span>${profile(s.player)}<small>${own().length} 城</small></span>${icon('down')}`,'player','天下势力与外交')}
    <div class="date"><i class="almanac season-${d.season}" aria-hidden="true"></i><span><small>${d.year} 年</small><b><em class="season season-${d.season}">${d.season}</em> ${cn(d.month)}月</b></span></div>
    <div class="resources">
      ${stat(0,'金钱',n.gold,'本月金钱收入 '+sign(inc.gold))}
      ${stat(1,'粮草',n.rice,'扣除军粮后每月 '+sign(inc.rice))}
      ${stat(2,'兵力',inc.army,'全军兵力 · 每月耗粮 '+fmt(inc.upkeep))}
      ${btn('help',`${art(3)}<span><small>政令</small><b>${s.ap}<em> / ${max}</em></b></span>`,'stat authority','每项行动消耗一道政令，每月恢复')}
    </div>
    <div class="tools">${btn('sound',icon(sound?'sound':'mute'),'tool',sound?'关闭音效':'开启音效')}${btn('help',icon('help'),'tool','玩法说明')}${btn('menu',icon('menu'),'tool','游戏菜单 · 存档与开局')}</div>`;
}
function drawMap(){

  const sel=city(),political=mode==='political',volume=terrain?.active;
  const tab=(key,symbol,label,tip)=>btn('layer:'+key,icon(symbol)+label,mode===key?'active':'',tip,`aria-pressed="${mode===key}"`);
  $('#layers').innerHTML=tab('terrain','mountains','山河','山河地貌')+tab('political','flag','势力','各军疆域')+
    (volume?tab('flat','birdview','俯视','俯视地形')+btn('sight',icon('observe')+'观景','sight-btn','进入观景模式 · H'):'');
  $('#orient').innerHTML=volume?btn('rot:-1',icon('rotate'),'rot','向左旋转')+
    btn('north','<i class="dial"><span>北</span></i>','compass','指北 · 恢复朝向')+
    btn('rot:1',icon('rotate'),'rot right','向右旋转'):'';
  $('#zoom').innerHTML=btn('home',icon('flag'),'','定位所选城池')+btn('look',icon('focus'),'','近看城池 · 双击城市进入城门')+btn('zoom:1',icon('plus'),'','放大地图')+btn('zoom:0',icon('map'),'','天下全图')+btn('zoom:-1',icon('minus'),'','缩小地图');
  $('#ranges').innerHTML=volume?[['all','天下'],['region','州郡'],['city','城郭'],['gate','城门']].map(([k,n])=>btn('scope:'+k,n,'','','data-scope="'+k+'"')).join(''):'';
  $('#roads').innerHTML=volume?'':(political?territory():'')+HanAtlas.fallback(world,fallbackGeo??=HanWorld.create(),s);
  $('#towns').innerHTML=s.cities.map(c=>{
    const active=c===sel,big=F[c.f].home===c.id,near=G.neighbors[sel.id].includes(c.id);
    return `<button class="town f${c.f} ${active?'selected':''} ${big?'capital':''} ${near?'near':''}" style="left:${c.x}%;top:${c.y}%" data-act="select:${c.id}" aria-label="${c.name}，${profile(c.f)}，驻军 ${c.troops} 人" aria-pressed="${active}">
      <span class="town-art"><i class="ring"></i><i class="fort"></i><i class="pole"><i class="banner">${F[c.f].name}</i></i></span>
      <span class="plaque"><i class="plaque-flag">${F[c.f].name}</i><strong>${c.name}</strong><span>${icon('army')}${fmt(c.troops)}</span></span>
    </button>`;
  }).join('');
  $('#bottom').innerHTML=`${btn('history',`${icon('list')}<span><small>军情纪要</small><span>${escapeHtml(s.log[0]?.msg||'暂无军情')}</span></span>${icon('right')}`,'journal framed')}
    <nav class="framed">${[['cities',8,'城池'],['heroes',12,'武将'],['factions',14,'外交'],['finance',11,'收支']].map(([key,i,text])=>btn(key,art(i)+`<span>${text}</span>`)).join('')}</nav>`;
  setWorld();terrain?.sync(s,mode);
}
function territory(){
  // Voronoi cells clipped by all other city bisectors.
  return s.cities.map(a=>{
    let poly=[[0,0],[1000,0],[1000,650],[0,650]];
    for(const b of s.cities){
      if(a===b)continue;
      const x=(a.x+b.x)*5,y=(a.y+b.y)*3.25,dx=(b.x-a.x)*10,dy=(b.y-a.y)*6.5;
      const side=p=>(p[0]-x)*dx+(p[1]-y)*dy;
      const cut=[];
      poly.forEach((p,i)=>{
        const q=poly[(i+1)%poly.length],u=side(p),v=side(q);
        if(u<=0)cut.push(p);
        if((u<=0)!==(v<=0)){const t=u/(u-v);cut.push([p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])]);}
      });
      poly=cut;
    }
    return `<polygon points="${poly.map(p=>p.join(',')).join(' ')}" fill="${F[a.f].color}" fill-opacity=".48" stroke="#fff3be" stroke-opacity=".58"/>`;
  }).join('');
}
function panel(){
  const c=city(),hero=G.general(c),ours=c.f===s.player;
  const bar=(field,name)=>`<div class="meter ${field}"><label>${name}</label><div class="track"><i style="width:${c[field]}%"></i></div><b>${c[field]}</b></div>`;
  const actions=[['farm',4],['trade',5],['recruit',6],['drill',7],['repair',8],['send',10]];
  const head=`<div class="portrait f${c.f}">${face(c.hero)}<div class="place"><div>${emblem(c.f)}<span>${c.region}${c.id===F[c.f].home?' · 都城':''}</span></div><h1><button class="history-link" data-act="gazetteer" aria-label="查看${c.name}城志">${c.name}<i>城志</i></button></h1>
    ${btn(ours?'appoint':'heroes:'+c.f,`<small>太守</small> ${hero.name}${icon('right')}`,'governor',ours?'任命太守':'查看对方武将')}</div>
    ${btn('cycle:1',icon('right'),'cycle','下一座己方城池')}</div>`;
  const info=`<div class="details"><div class="troops">${art(2)}驻军 <b>${fmt(c.troops)}</b><small>人</small></div>${bar('morale','士气')}${bar('wall','城防')}${bar('farm','农业')}${bar('trade','商业')}</div>`;
  const section=`<h2 class="ribbon">${ours?'城池指令':'敌城情报'}</h2>`;
  const command=ours?`<div class="commands">${actions.map(([key,i])=>{
    const o=G.orders[key],err=o?G.orderError(s,c,key):G.check(s,c);
    return btn(o?'order:'+key:'transfer',`${art(i)}<span>${o?o.name:'调兵'}</span>`,err?'dim':'',err||(o?o.label+' +'+fmt(G.effect(c,key))+' · 金钱 '+fmt(o.g)+(o.r?' · 粮草 '+fmt(o.r):''):'向相邻己方城池调兵'));
  }).join('')}</div>`:`<div class="enemy"><p>${profile(c.f)}　${s.nations[c.f].peace?'停战中 · 余 '+s.nations[c.f].peace+' 月':'交战中'}</p><span>相邻己方城池</span><div>${G.neighbors[c.id].filter(id=>s.cities[id].f===s.player).map(id=>btn('select:'+id,s.cities[id].name,'mini')).join('')||'暂无，请先打通道路'}</div>${btn('factions','商议停战','mini')}</div>`;
  const attack=btn('attack',art(9)+`<span>${ours?'出 征':'攻打'+c.name}</span>`,'march');
  const end=btn(s.status==='playing'?'next':'result',`${s.status==='playing'?'结束本月':'查看结局'}${icon('next')}`,'gold endturn');
  $('#city').innerHTML=`${head}<div class="management">${info}${section}${command}${attack}</div><footer>${end}</footer>`;
}
function draw(){header();drawMap();panel();$('#tip').classList.remove('visible')}
function select(id,center=false){
  if(!s.cities[id])return;
  if(id!==s.selected){
    s.selected=id;
    if(terrain?.projected){
      // Preserve the actual button between clicks, including double taps.
      world.querySelectorAll('.town').forEach((el,i)=>{
        el.classList.toggle('selected',i===id);
        el.classList.toggle('near',G.neighbors[id].includes(i));
        el.setAttribute('aria-pressed',String(i===id));
      });
      terrain.sync(s,mode);
    }else drawMap();
    panel();autosave();
  }
  if(center)centerCity();
}

function setWorld(){
  if(terrain?.active){terrain.resize();return}
  const w=atlas.clientWidth,h=atlas.clientHeight;
  const width=Math.max(w,880,h*HanWorld.W/HanWorld.H)*zoom,height=width*HanWorld.H/HanWorld.W;
  panX=Math.min(0,Math.max(w-width,panX));panY=Math.min(0,Math.max(h-height,panY));
  world.style.width=width+'px';world.style.height=height+'px';world.style.transform=`translate3d(${panX}px,${panY}px,0)`;
}
function centerCity(inspect=false){
  if(terrain?.active){terrain.focus(s.selected,inspect);return}
  const c=city();
  if(inspect)zoom=5;
  setWorld();
  panX=atlas.clientWidth*.5-world.clientWidth*c.x/100;
  panY=atlas.clientHeight*.52-world.clientHeight*c.y/100;setWorld();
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
world.addEventListener('mapfallback',()=>{if(sightseeing)sight();mode='terrain';drawMap();centerCity()});
world.addEventListener('maprestored',()=>{
  for(const key of ['width','height','transform'])world.style.removeProperty(key);
  mode='terrain';drawMap();terrain.reset(false);
});
world.addEventListener('oblique',()=>{
  if(mode!=='flat')return;
  mode='terrain';
  for(const button of $('#layers').querySelectorAll('[aria-pressed]')){
    const selected=button.dataset.act==='layer:terrain';
    button.classList.toggle('active',selected);button.setAttribute('aria-pressed',String(selected));
  }
});
atlas.addEventListener('wheel',e=>{
  if(terrain?.busy)return;e.preventDefault();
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
  if(!e.target.closest('#world')||e.button===1||terrain?.busy)return;
  touches.set(e.pointerId,{x:e.clientX,y:e.clientY});moved=touches.size>1;
  drag={turn:e.button===2||e.shiftKey,x:e.clientX,y:e.clientY,ox:panX,oy:panY,id:e.pointerId};
});
atlas.addEventListener('pointermove',e=>{
  if(!touches.has(e.pointerId)||terrain?.busy)return;
  const prev=gesture();
  touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(prev&&terrain?.active){
    moved=true;
    const now=gesture(),rect=atlas.getBoundingClientRect();
    if(now.length>15&&prev.length>15){
      terrain.zoom(prev.length/now.length,now.x-rect.left,now.y-rect.top);
      terrain.rotate(prev.angle-now.angle,0);terrain.pan(now.x-prev.x,now.y-prev.y);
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
// Landmark hints appear only during a pause. Keep game controls and the
// unobstructed scenic camera independent of map hit testing.
const surveyTip=document.createElement('div');
surveyTip.id='survey';surveyTip.hidden=true;atlas.append(surveyTip);
let surveyTimer;
function hideSurvey(){
  clearTimeout(surveyTimer);
  if(!surveyTip.hidden){surveyTip.hidden=true;world.removeAttribute('data-survey')}
}
function surveyAt(clientX,clientY){
  const r=world.getBoundingClientRect();
  return HanSurvey.identify(terrain.ctx,clientX-r.left,clientY-r.top);
}
for(const type of ['pointerleave','pointerdown','surveyend','mapfallback'])world.addEventListener(type,hideSurvey);
window.addEventListener('blur',hideSurvey);
world.addEventListener('pointermove',e=>{
  hideSurvey();
  if(e.pointerType!=='mouse'||e.buttons||e.target.closest('.town')||!terrain?.projected||terrain.busy||sightseeing)return;
  const {clientX,clientY}=e;
  surveyTimer=setTimeout(()=>{
    if(!terrain.projected||terrain.busy||terrain.moving||sightseeing||dlg.open)return;
    const p=surveyAt(clientX,clientY);if(!p)return;
    const box=atlas.getBoundingClientRect();
    surveyTip.innerHTML='<strong>'+escapeHtml(p.title)+'</strong>'+(p.detail?'<span>'+escapeHtml(p.detail)+'</span>':'');
    surveyTip.hidden=false;world.setAttribute('data-survey','');
    const x=clientX-box.left,y=clientY-box.top;
    const w=surveyTip.offsetWidth,h=surveyTip.offsetHeight;
    surveyTip.style.left=Math.max(6,Math.min(x-w*.5,box.width-w-6))+'px';
    surveyTip.style.top=(y>h+22?y-h-14:y+21)+'px';
  },380);
});
atlas.addEventListener('dblclick',e=>{
  if(moved||terrain?.busy||!e.target.closest('#world')||e.button)return;
  if(e.target.closest('.town'))return centerCity(true);
  if(!terrain?.projected)return;
  const {ctx}=terrain,box=world.getBoundingClientRect();
  const p=surveyAt(e.clientX,e.clientY)||ctx.unproject(e.clientX-box.left,e.clientY-box.top,true);
  const {aspect}=ctx.size();
  terrain.glide({x:p.x,z:p.z,width:ctx.view.width*.233,elevation:Math.min(.669,ctx.view.elevation)});
});
window.addEventListener('resize',()=>{setWorld();if(!terrain?.active)centerCity()});


// Viewing a different city or season here never alters the campaign or save.
let sightseeing=null;

  const lookoutNames={city:'城郭',gate:'城门',hall:'宫署',street:'街市',river:'城郊',avenue:'官道'};
  const landmarkOrder=HanSurvey.groups.flatMap(a=>a[1]);
  function atlasTitle(){
    if(!sightseeing)return city().name;
    return sightseeing.spot==null?G.atlas.places[sightseeing.index].name:terrain.ctx.geo.vistas[sightseeing.spot].name;
  }
  function viewBar(){
    const {lighting,cities}=terrain.ctx,btns=$('#sight');
    const {index,kind,spot}=sightseeing;
    const t=G.atlas.places[index],outdoors=spot!=null;
    const sites=outdoors?'处山川':'座城市';
    const pass=outdoors&&terrain.ctx.geo.vistas[spot].heading!=null;
    const focus=!outdoors&&kind.includes('/')?HanSurvey.detailPose(terrain.ctx,index,kind).label:'';
    const plan=cities.plans[index];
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
    btns.innerHTML=btn('sight',icon('close')+'返回','','结束观景 · Esc')+
      btn('tour:-1',icon('right'),'back','上一'+sites)+
      btn(outdoors?'landmarks':'sightCities',atlasTitle(),'current',outdoors?'选择山川':'查找观景城市')+
      btn('tour:1',icon('right'),'','下一'+sites)+
      btn('season',`<i class="almanac season-${lighting.season}"></i>${lighting.season}`,'preview-season','预览下一季，不改变战役进度')+
      btn('light',lighting.states[lighting.light].title,'change-light','切换晴日、晨曦、夕照、月夜')+
      btn('photo',icon('photo'),'save-photo','保存无界面实景 · P')+
      `<div class="lookouts framed">${Object.entries(lookoutNames).map(([k,n])=>btn('view:'+k,label(k,n),k===kind&&!outdoors?'active':'')).join('')}${btn('gazetteer','城图',focus?'active':'','查看城图与分区 · C')}${btn('landmarks','山川',outdoors?'active':'','浏览名山大川')}</div>`+
      (pass?btn('passView',sightseeing.overview?(spot===35?'近看栈道':'近看关楼'):'远观地势','at-spot framed'):
        focus?btn('gazetteer',atlasTitle()+' · '+focus,'at-spot framed','打开城图 · C'):'');
  }
  function tour(dir,instant=false){
    if(sightseeing.spot!=null){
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
  function landmarks(){
    if(!terrain?.projected)return;
    const {geo}=terrain.ctx;
    const rows=HanSurvey.groups.map(([name,items])=>{
      const cards=items.map(i=>{
        const a=geo.vistas[i],pos=HanWorld.coordinates(a.x,a.z);
        const x=20*(i%6),y=20*Math.floor(i/6);
        const width=HanSurvey.landmark(terrain.ctx,i).width;
        const span=width<1?Math.round(width*1000)+' 米':Math.round(width)+' 公里';
        return btn('vista:'+i,
          `<i aria-hidden="true" style="background-position:${x}% ${y}%"></i><span>${a.name}<small>${span}</small></span>`,
          'vista'+(sightseeing?.spot===i?' selected':''),`${pos.lon.toFixed(3)}°E　${pos.lat.toFixed(3)}°N`);
      }).join('');
      return `<h3>${name}<small>　${items.length} 处</small></h3><div class="vista-row">${cards}</div>`;
    }).join('');
    modal('山川巡游',rows,btn(sightseeing?'sightCities':'cities','城池名录','plain')+btn('close','返回','plain'),'itinerary');
    const current=dlg.querySelector('.vista.selected');
    current?.scrollIntoView({block:'nearest'});
  }

function sight(){
  $('#tip').classList.remove('visible');
  if(sightseeing){
    document.body.classList.remove('scenic');
    if(terrain?.projected){
      terrain.resize();terrain.glide(sightseeing.pose,0);terrain.sync(s,mode);
    }
    sightseeing=null;
    $('#sight').replaceChildren();
    return;
  }
  if(!terrain?.projected)return;
  if(dlg.open)dlg.close();
  sightseeing={index:s.selected,kind:'city',spot:null,pose:{...terrain.ctx.view}};
  document.body.classList.add('scenic');
  terrain.resize();terrain.light(G.turnDate(s).season,0);
  tour(0,true);
}
async function snap(){
  try{
    const blob=await terrain.capture(),url=URL.createObjectURL(blob);
    const link=document.createElement('a'),{lighting}=terrain.ctx;
    link.href=url;
    link.download=`山河志·${atlasTitle()}·${lighting.season}·${lighting.states[lighting.light].title}.png`;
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
const block=msg=>`<p class="warn">${escapeHtml(msg||'')}</p>`;
const cancel=()=>btn('close','取消','plain');
const cost=(gold,rice,ap=1)=>`<div class="cost">${gold?art(0)+fmt(gold):''}${rice?art(1)+fmt(rice):''}${art(3)}政令 ${ap}</div>`;
function commit(result){
  if(result.err){modal('暂不可用',block(result.err),confirmBtn('close','知道了'));return false;}
  dlg.close();autosave();draw();chime('good');
  if(result.msg)toast(result.msg);
  return true;
}
function develop(key){
  const c=city(),o=G.orders[key],err=G.orderError(s,c,key),gain=G.effect(c,key),prev=c[o.field];
  const text={farm:'提高粮草月产量，秋季收获更多。',trade:'提高每月金钱收入，可用于征兵与建设。',repair:'修缮城垣，降低敌方攻城胜算。',recruit:'新兵立即加入驻军，每月需要额外军粮。',drill:'鼓舞军心，提高进攻与防守时的战力。'};
  modal(c.name+' · '+o.name,`<div class="order-preview">${art(({farm:4,trade:5,repair:8,recruit:6,drill:7})[key])}<div><small>${o.label}</small><h3>${fmt(prev)} ${icon('right')} <strong>${fmt(prev+gain)}</strong></h3></div></div><p class="center">${text[key]}</p>${cost(o.g,o.r)}${block(err)}`,cancel()+confirmBtn('do:'+key,'确认'+o.name,err));
}


function dispatch(attack){
 const cur=city(),valid=a=>G.neighbors[a.id].map(id=>s.cities[id]).filter(b=>(b.f!==s.player)===attack);
 let sources=own().filter(a=>valid(a).length);
 if(cur.f!==s.player)sources=sources.filter(a=>valid(a).includes(cur));
 if(!sources.length)return modal('道路不通','请先选择与目标相邻的己方城池，或先攻克沿途城池。',confirmBtn('close','知道了'));
 let a=sources.includes(cur)?cur:sources.sort((x,y)=>y.troops-x.troops)[0];
 route={attack,sources,a,b:cur.f!==s.player?cur:valid(a).sort((x,y)=>x.troops-y.troops)[0],tid:0,count:Math.max(1000,a.troops-1000)};
 marchDialog();
}
function routeInfo(a,b){
 const path=(terrain?.ctx.geo||fallbackGeo)?.track(a.id,b.id);
 if(!path)return '';
 const count=path.bridges.length;
 return '行程约 '+Math.round(path.total)+' 公里'+(count?'　·　途中 '+count+' 处桥渡':'');
}
function marchDialog(){
 const {attack,a,b,sources,tid,count}=route;
 const targets=G.neighbors[a.id].map(id=>s.cities[id]).filter(t=>(t.f!==s.player)===attack);
 const options=(list,c)=>list.map(t=>`<option value="${t.id}" ${t===c?'selected':''}>${t.name} · ${fmt(t.troops)}</option>`).join('');
 const side=(c,list,id)=>`<div>${face(c.hero)}<select aria-label="${id==='from'?'出发地':'目的地'}" id="${id}">${options(list,c)}</select><small>${profile(c.f)} · ${G.general(c).name}</small></div>`;
 modal(attack?'调兵出征':'调兵增援',`<div class="versus">${side(a,sources,'from')}${icon('next')}${side(b,targets,'to')}</div>
 <div class="march-route">${routeInfo(a,b)}</div>
 <div class="summary"><span>派遣兵力 <b id="count"></b></span><span>留守 <b id="remain"></b></span></div>
 <input type="range" aria-label="派遣兵力" id="force" min="1000" max="${Math.max(1000,a.troops-1000)}" step="100" value="${count}">
 ${attack?`<div class="tactics">${G.tactics.map((t,i)=>btn('tactic:'+i,t.name,i===tid?'chosen':'')).join('')}</div><p class="center muted">${G.tactics[tid].desc}</p>`:''}
 <div id="forecast"></div>`,cancel()+confirmBtn('march',attack?'确认出征':'确认调兵'),'wide');
 $('#from').onchange=e=>{route.a=s.cities[+e.target.value];route.count=Math.max(1000,route.a.troops-1000);if(!G.neighbors[route.a.id].includes(b.id))route.b=G.neighbors[route.a.id].map(id=>s.cities[id]).filter(t=>(t.f!==s.player)===attack).sort((x,y)=>x.troops-y.troops)[0];marchDialog()};
 $('#to').onchange=e=>{route.b=s.cities[+e.target.value];marchDialog()};
 $('#force').oninput=e=>{route.count=+e.target.value;forecast()};forecast();
}
function forecast(){
 const {a,b,tid,count,attack}=route,e=G.estimate(s,a,b,count,tid),err=G.moveError(s,a,b,count,tid);
 $('#count').textContent=fmt(count);$('#remain').textContent=fmt(a.troops-count);
 $('#forecast').innerHTML=(attack?`<h3 class="center">预计胜算　<strong>${e.chance}%</strong></h3>`:'')+cost(0,e.cost)+block(err);
 dlg.querySelector('.confirm').disabled=!!err;
}

let bulletin=null,marchEnabled=read('shanhe.march')!=='0';
function travel(report,done,replay=false){
  if(!terrain?.canPlay||(!replay&&!marchEnabled)){done();return}
  dlg.close();
  const {att,def,from,to,count}=report;
  // Keep the source colours and defending flag in view until arrival. The
  // campaign has already been saved, including when the tab closes mid-shot.
  const visual={...s,cities:s.cities.map(c=>({...c}))};
  visual.cities[from].f=att;
  visual.cities[to].f=def;
  visual.cities[to].troops=report.before;
  terrain.sync(visual,'terrain');
  const el=$('#journey'),game=$('#game');
  el.innerHTML=`<div class="progress-box framed">${emblem(att)}
    <div class="itinerary"><small>${replay?'军情回放':att===def?'调兵增援':'出征'} · ${fmt(count)} 人</small>
    <strong>${s.cities[from].name} ${icon('next')} ${s.cities[to].name}</strong>
    <span class="line"><i></i></span></div>
    ${btn('skip','跳过 '+icon('next'),'mini','跳过行军 · 空格键')}</div>`;
  const bar=el.querySelector('.line i');
  const end=()=>{
    document.body.classList.remove('marching');el.hidden=true;game.inert=false;
    terrain.resize();
    terrain.sync(s,mode);done();
  };
  el.hidden=false;game.inert=true;
  document.body.classList.add('marching');terrain.resize();
  el.querySelector('button').focus({preventScroll:true});
  if(!terrain.play(report,({progress})=>{bar.style.transform='scaleX('+progress+')'},end))end();
}
function march(){
  const {a,b,count,tid,attack}=route;
  const record={from:a.id,to:b.id,count,att:a.f,def:b.f,before:b.troops};
  const r=G.move(s,a.id,b.id,count,tid);
  if(r.err){commit(r);return}
  autosave();
  travel({...record,...r},()=>{
    if(!attack){commit(r);centerCity();return}
    draw();centerCity();chime(r.win?'win':'battle');
    modal(s.cities[r.to].name+'之战',`<div class="scene">${r.win?'大捷':'兵败'}</div><p class="center">${r.msg}</p><div class="summary"><span>${r.commander} · 损兵 ${fmt(r.atkLoss)}</span><span>${r.guard} · ${r.win?'守军溃散':'损兵 '+fmt(r.defLoss)}</span></div>${r.fallen?'<p>敌军覆灭，所属武将归顺，缴获金钱 1,500。</p>':''}`,confirmBtn(s.status==='playing'?'close':'result','继续'));
  });
}
function factions(){
 modal('天下势力',F.map((f,i)=>{
 const n=s.nations[i],land=G.cities(s,i);
 return `<div class="row">${face(i)}<div class="grow"><h3>${profile(i)} · ${land.length} 城</h3><small>${fmt(G.income(s,i).army)} 人 · ${f.trait}</small></div>${!land.length?'覆灭':i===s.player?'我军':n.peace?'停战 '+n.peace+' 月':n.cooldown?'再议 '+n.cooldown+' 月':btn('peace:'+i,'议和','mini')}</div>`;
 }).join('')+'<p class="muted">议和消耗 2,200 金钱和一道政令，双方停战三个月，七个月后可再议。</p>',confirmBtn('new','更换势力开新局'));
}
function heroes(f=s.player,appoint=false){
 modal(appoint?'任命太守 · '+city().name:profile(f)+' · 武将',`<p class="muted">${appoint?'消耗一道政令。已任职的武将将与本城太守互换。':'统率影响征战，政务影响内政，智略影响奇袭。'}</p>`+s.nations[f].heroes.map(id=>{
 const h=G.officers[id],job=s.cities.find(c=>c.hero===id);
 return `<div class="row">${face(id)}<div class="grow"><h3>${h.name} <small>${job?.name||'待命'}</small></h3><small>统 ${h.war}　政 ${h.gov}　智 ${h.wit}</small></div>${appoint?job===city()?'在任':btn('hire:'+id,'任命','mini'):job?btn('goto:'+job.id,'前往','mini'):''}</div>`;
 }).join(''),!appoint&&city().f===s.player&&f===s.player?confirmBtn('appoint','任命太守'):'');
}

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
function cities(scenic=false){
  const all=G.atlas.places,regions=[...new Set(all.map(t=>t.region))];
  const points=terrain?.projected?terrain.ctx.cities.plans.map(visitPoints):null;
  const filters=`<div class="find">
    <input type="search" autocomplete="off" id="cityQuery" placeholder="${points?'城名、今址、太守或城内地名':'城名、古称、今址或太守'}" aria-label="查找城池">
    <select id="province" aria-label="州"><option value="">各州</option>${regions.map(n=>`<option>${n}</option>`).join('')}</select>
    <select id="faction" aria-label="势力"><option value="">各军</option>${F.map((f,i)=>`<option value="${i}">${profile(i)}</option>`).join('')}</select>
    </div><div class="find-result"><small id="cityCount"></small><label><input id="front" type="checkbox"> 仅看前线</label></div>`;
  modal(scenic?'选取观景地':'天下城池',filters+'<div id="foundCities"></div>',terrain?.projected?btn('landmarks',icon('mountains')+'山川巡游','plain')+btn('close','返回','plain'):'','gazette');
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
    $('#cityCount').textContent=`${results.length} / ${all.length} 城　·　${regions.length} 州`;
    list.innerHTML=results.map(t=>{
      const c=s.cities[t.id],active=t.id===(scenic?sightseeing.index:s.selected);
      const spot=visits.get(t.id),action=spot?'inspect:'+spot[1]:(scenic?'viewCity:':'goto:')+t.id;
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
    <defs><pattern width="${w/15}" height="${d/13}" patternUnits="userSpaceOnUse" id="plots"><rect width="${w/15}" height="${d/13}" fill="#584d35" stroke="#997e52" stroke-width="${l*.48}"/></pattern>
     <clipPath id="boundary"><polygon points="${shape}"/></clipPath></defs>
    ${p.ditches.map(q=>`<polygon points="${[q.a,q.b,q.c,q.d].join(' ')}" fill="#66989f" stroke="#8fbec5" stroke-width="${l*.19}"/>`).join('')}
    <polygon points="${shape}" stroke="#edcc90" stroke-width="${l*1.34}" fill="url(#plots)"/>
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
  const links=G.neighbors[t.id].map(id=>{
    const r=roads.track(t.id,id);
    return btn((sightseeing?'viewCity:':'goto:')+id,`${s.cities[id].name} <small>${Math.round(r.total)} 公里</small>`,'mini');
  }).join('');
  const jump=(k,n)=>btn('inspect:'+k,n,'mini'+(sightseeing?.kind===k?' here':''));
  const quarters=p.districts.map(a=>jump('district/'+a.id,a.title)).join('');
  const gates=p.gates.map(g=>jump('entry/'+g.id,g.title.replace(' · ',''))).join('');
  const waterways=p.canals.map((q,i)=>jump('canal/'+i,'水巷'+(p.canals.length>1?cn(i+1):''))).join('')+
    p.links.map((q,i)=>jump('link/'+i,q.title)).join('')+p.ponds.map(q=>jump('pool/'+q.id,q.title)).join('');
  const ledge=p.districts.find(a=>a.kind==='terraces');
  const sites=ledge?['冰井台','铜雀台','金虎台'].map((n,i)=>jump('platform/'+ledge.id+'/'+i,n)).join(''):'';
  const detail=`<div class="place-plan"><div>${plan}<small>${pill} · 示意</small></div>
    <div><h3>${t.region}　${t.name}</h3><p>${t.alias}</p><p>今址约在${t.modern}</p>
    <small>东经 ${t.lon.toFixed(3)}°　北纬 ${t.lat.toFixed(3)}°<br>地面高程约 ${t.elev} 米</small>
    </div></div>
    <p>${p.note}</p>
    <div class="plan-scale">场景城内约 ${p.area.toFixed(p.area<1?3:2)} 平方公里　${p.gates.length} 座陆门${p.canals.length?' · '+p.canals.length*2+' 座水门':''}${p.moat?' · 城濠':''}</div>
    ${volume?`<div class="inspect-sites"><h3>入城观景 <small>点图中院落、城门或下方地名</small></h3>
    <div class="ports">${quarters}${sites}${waterways}</div><div class="ports gate-list">${gates}</div></div>`:''}
    <h3>相邻城池</h3><div class="ports">${links}</div>
    <p class="muted">以今测地形为底。古河道、城垣、街市和建筑按遗址资料与地形推演，图示为游戏布局。</p>`;
  const actions=sightseeing?btn('inspect:city','城郭','plain')+confirmBtn('close','继续观景'):
    volume?btn('scope:region','州郡','plain')+btn('scope:gate','城门','plain')+confirmBtn('sight','观景'):btn('close','返回','plain');
  modal(c.name+' · 城志',detail,btn('sources','资料依据','plain')+actions,'gazette wide');
}
function sources(){
  const ref=(url,n)=>`<a href="${url}" target="_blank" rel="noopener noreferrer">${n}</a>`;
  modal('地理与城制依据',`<h3>地形与水系</h3><p>地图覆盖约 3,840 × 3,456 公里，采用 WGS 84 经纬度和兰伯特等角圆锥投影。远景适度夸大高程，城郭视距恢复近自然比例。全图采用 1 公里网格。城市周边细化至 250 米和 62.5 米，72 处山地及观景区域进一步细化至 31.25 米。采样间距与实测精度有别。海岸依据现代岸线，部分古河段按历史资料重绘。</p>
    <p>${ref('https://registry.opendata.aws/terrain-tiles/','Mapzen Terrain Tiles')} · ${ref('https://github.com/tilezen/joerd/blob/master/docs/attribution.md','DEM 来源')} · ${ref('https://www.naturalearthdata.com/downloads/10m-physical-vectors/','Natural Earth')} · ${ref('https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-map/','NASA Blue Marble')}</p>
    <small>SRTM data courtesy of the U.S. Geological Survey. NASA, NGA, GMTED2010, NOAA ETOPO1. Land cover estimates from NASA Earth Observatory, May 2004.</small>
    <h3>关隘与古道</h3><p>按 J 可选 36 处山川。剑门、武关、虎牢关、阳平关、潼关、秦汉两处函谷关及褒斜栈道另有近景。点「远观地势」查看山谷。各处取古道附近地望，建筑年代、规模和细部均有推演，部分遗迹跨越多个时代。</p>
    <p>${ref('https://iidos.cn/uploadfiles/2022/11/20221124155246422.pdf#page=9','汉函谷关坐标')} · ${ref('https://www.lingbao.gov.cn/16031/616500000/1265843.html','秦函谷关')} · ${ref('https://www.cssn.cn/skgz/bwyc/202211/t20221111_5563218.shtml','武关道')} · ${ref('https://lishiwenhua.snnu.edu.cn/info/2003/13841.htm','古阳平关')} · ${ref('https://www.htq.gov.cn/hzshtqzf/zjht/lswh/202104/ad1c853e723f40e68b72aa961214665e.shtml','褒斜栈道')}</p>
    <h3>历史城市</h3><p>州郡、县治和关隘共 ${G.atlas.places.length} 处。30 处重点城关有单独的城制方案，其他各城的院区也分别安排。部分城市能从考古资料确认主要格局，院落与建筑按汉代形制推演。未央宫沧池岸长参考考古勘探记录，渐台和其他池苑为推演。地图兼用古称和便于辨认的常用名。三方疆域、道路、驻军、桥渡和建筑细节为战役设定。</p>
    <p>${ref('https://www.lsdlyj.com.cn/EN/abstract/article/2096-6822/70654','成都')} · ${ref('https://www.cass.cn/xueshuchengguo/xscg_lsyjy/202109/t20210927_5363422.shtml','汉长安城')} · ${ref('https://www.zywhyj.cn/Uploads/PdfFile/2023-04-11/643503e53f1c0.pdf#page=2','洛阳十二门')} · ${ref('https://www.xinhuanet.com/politics/2016-03/24/c_128827877.htm','两宫复道')} · ${ref('https://www.cssn.cn/lsx/lsx_kgx/202210/t20221024_5552623.shtml','三台与戚里')} · ${ref('https://www.hbswwkg.com/2021-12/26/content_8697074.html','邺北城')} · ${ref('https://www.jianan.gov.cn/jagk/002003/20180711/21d701f7-882c-4a7a-9f56-a59b579a75dc.html','许都')} · ${ref('https://nbxc.nanjing.gov.cn/xcdt/202605/t20260528_5848078.html','建业')} · ${ref('https://dfzb.suzhou.gov.cn/dfzb/szdq/202509/594654cf1bd54131abe74ddbbd1eb684.shtml','吴城水陆门')} · ${ref('https://m.bjnews.com.cn/detail/1785282367019095.html','未央宫沧池')} · ${ref('https://www.lsdlyj.com.cn/CN/Y2020/V40/I2/52','江陵城址')}</p>`,btn('gazetteer','返回城志','plain')+confirmBtn('close','关闭'),'wide');
}

function finance(){
 const i=G.income(s);
 modal('每月收支',`<h3>${profile(s.player)} · ${own().length} 城</h3>`+[['金钱收入',sign(i.gold)],['粮草产量',sign(i.gross)],['军粮支出','−'+fmt(i.upkeep)],['粮草净增',sign(i.rice)],['全军兵力',fmt(i.army)]].map(([k,v])=>`<div class="summary">${k}<b>${v}</b></div>`).join('')+`<p class="muted">${F[s.player].trait} · ${F[s.player].perk}。秋季额外增产 40%。</p>`);
}
function next(){
 const r=G.next(s);if(r.err)return result();
 autosave();draw();chime('turn');
 if(s.status!=='playing')return result();
 bulletin=r;reportMonth();
}
function reportMonth(){
 const r=bulletin;
 const d=G.turnDate(s);
 const battles=r.reports.map((w,i)=>`<div class="row"><span class="grow">${w.msg}</span>${terrain?.canPlay?btn('replay:'+i,'回放','mini'):''}</div>`).join('');
 modal(`${d.year} 年 ${cn(d.month)}月 · ${d.season}`,`<div class="summary">金钱 ${sign(r.inc.gold)}<span>粮草 ${sign(r.inc.rice)}</span></div>`+battles+r.news.map(x=>`<p class="row">${x}</p>`).join('')+(!r.reports.length&&!r.news.length?'<p>本月边境安定，诸军休整。</p>':'')+`<p class="muted">政令已恢复至 ${s.ap} 道。</p>`,confirmBtn('close','继续理政'));
}
function result(){
 modal('战局已定',`<div class="scene">${s.status==='won'?'一统天下':'山河易主'}</div><p>${profile(s.player)}历经 ${s.turn+1} 个月，${s.status==='won'?'天下城邑尽归麾下。':'失去最后一城。'}</p>`,btn('menu','读取存档','plain')+confirmBtn('new','再启新局'));
}
function setup(){
 const f=F[newPlayer];
 modal('三国鼎立 · 选择势力',`<p class="muted">建安二十年三月 · 架空战役</p><div class="tactics choices">${F.map((n,i)=>btn('pick:'+i,face(i)+`<h3>${n.name} · ${n.lord}</h3><small>${G.startCount[i]} 城</small>`,newPlayer===i?'chosen':'')).join('')}</div><p>${f.desc}</p><p class="muted">${f.trait} · ${f.perk}</p><div class="tactics">${['轻松','标准','挑战'].map((t,i)=>btn('difficulty:'+i,t,i===newDiff?'chosen':'')).join('')}</div><small>新局将替换自动进度，手动存档会保留。</small>`,cancel()+confirmBtn('start','起兵争雄'),'wide');
}
function menu(){
 const m=load(MANUAL),d=m&&G.turnDate(m);
 modal('山河志 · 三国',`<div class="scene"></div><div class="menu-grid">${btn('new','开启新局')}${btn('save','手动存档')}${btn('load','读取存档','','',m?'':'disabled')}${btn('help','玩法说明')}${btn('sound',sound?'关闭音效':'开启音效')}${terrain?.canPlay?btn('motion',marchEnabled?'关闭行军演出':'开启行军演出'):''}${terrain?.projected?btn('sight','山河观景'):''}${btn('close','继续游戏')}</div><small>${m?'手动存档　'+profile(m.player)+' · '+d.year+'年'+d.month+'月 · '+G.cities(m).length+' 城':'暂无手动存档'}</small><p class="muted">${autoOK?'当前进度自动保存于本浏览器。':'当前浏览器无法保存进度。'}</p>`);
}
function help(){
 modal('行军指南',`<h3>一统天下</h3><p>占领全图 ${s.cities.length} 城即获胜，失去最后一城即败。每月恢复三道政令，相对开局净增六城后增至四道，以后每增十四城再加一道，最多十道。</p><h3>内政与人事</h3><p>开垦增粮、通商增金。征兵扩军、训练提升士气、筑城加固防御。点太守姓名可以换将。每次行动耗一道政令。</p><h3>调兵与出征</h3><p>沿道路向相邻城调兵或出征，空格可跳过行军。后方城点击出征会自动推荐前线，出发地和目标均能切换。预估胜算考虑了兵力、将领、士气、城防与战法。</p><h3>山河舆图</h3><p>按 M 查看天下，按 G 搜索古今地名。按 C 或点击城志查看布局，点院落、门位或地名进入实景。滚轮缩放，左键拖动平移，右键或 Shift 拖动旋转和俯仰。鼠标悬停可辨认关隘、渡口、驿道和河流。双击城池或地形近看，点击小地图移动视角。点击势力查看疆域，点罗盘恢复北向。按 H 进入观景，按 J 浏览山川。切换季节和光照后，按 P 保存画面，Esc 返回。菜单可存档或换势力。</p>`,confirmBtn('close','明白了'));
}
atlas.addEventListener('contextmenu',e=>e.preventDefault());
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-act]');if(!b)return;
 if(moved&&b.closest('#world')){moved=false;return}
 const [act,arg]=b.dataset.act.split(':'),v=Number(arg);
 if(terrain?.busy&&act!=='skip')return;
 if(act!=='sound')chime();
 switch(act){
 case 'select':select(v);break;
 case 'goto':dlg.close();select(v,true);break;
 case 'cycle':{const land=own();if(land.length)select(land[(land.indexOf(city())+1)%land.length].id,true);break}
 case 'layer':mode=arg;terrain?.set(arg);drawMap();break;
 case 'home':terrain?.active?terrain.reset(false):centerCity();break;
 case 'north':if(terrain?.active)terrain.glide({yaw:Math.round(terrain.ctx.view.yaw/(Math.PI*2))*Math.PI*2});break;
 case 'sight':sight();break;
 case 'view':if(sightseeing){sightseeing.kind=arg;sightseeing.spot=null;tour(0)}break;
 case 'landmarks':landmarks();break;
 case 'passView':
   if(sightseeing?.spot!=null){
     sightseeing.overview=!sightseeing.overview;tour(0);
   }
   break;
 case 'vista':
   if(!terrain?.projected)break;
   dlg.close();
   if(!sightseeing)sight();
   sightseeing.spot=v;sightseeing.overview=false;tour(0);
   break;
 case 'sightCities':cities(true);break;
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
 case 'scope':{
   if(!terrain?.active)break;
   dlg.close();
   if(arg==='all')terrain.reset(true);
   else terrain.go(s.selected,arg);
   break;
 }
 case 'tour':tour(v);break;
 case 'photo':snap();break;
 case 'light':{
   const l=terrain.ctx.lighting;terrain.light(l.season,(l.light+1)%l.states.length);viewBar();break;
 }
 case 'season':{
   const l=terrain.ctx.lighting;terrain.light('春夏秋冬'[('春夏秋冬'.indexOf(l.season)+1)%4],l.light);viewBar();break;
 }
 case 'look':centerCity(true);break;
 case 'rot':terrain?.rotate(v*.19,0);break;
 case 'tilt':terrain?.rotate(0,v*.14);break;
 case 'zoom':scale(v);break;
 case 'order':develop(arg);break;
 case 'do':commit(G.develop(s,s.selected,arg));break;
 case 'transfer':case 'attack':dispatch(act==='attack');break;
 case 'tactic':route.tid=v;marchDialog();break;
 case 'march':march();break;
 case 'skip':terrain?.skip();break;
 case 'motion':marchEnabled=!marchEnabled;write('shanhe.march',marchEnabled?'1':'0');menu();break;
 case 'replay':if(bulletin?.reports[v])travel(bulletin.reports[v],reportMonth,true);break;
 case 'finance':finance();break;
 case 'heroes':heroes(arg?v:s.player);break;
 case 'appoint':heroes(s.player,true);break;
 case 'hire':commit(G.appoint(s,s.selected,v));break;
 case 'cities':cities();break;
 case 'factions':factions();break;
 case 'peace':modal('与'+profile(v)+'议和','双方三个月内不能互相攻城。'+cost(2200,0)+block(G.check(s,own()[0],2200)),cancel()+confirmBtn('truce:'+v,'缔结停战',G.check(s,own()[0],2200)));break;
 case 'truce':commit(G.truce(s,v));break;
 case 'history':modal('军情纪要',s.log.map(l=>`<div class="row"><small>${escapeHtml(l.date)}</small><span>${escapeHtml(l.msg)}</span></div>`).join(''));break;
 case 'next':next();break;
 case 'result':result();break;
 case 'menu':menu();break;
 case 'help':help();break;
 case 'sound':sound=!sound;write(SOUND,sound?'1':'0');header();if(dlg.open)menu();chime('good');break;
 case 'new':newPlayer=s.player;newDiff=s.difficulty;setup();break;
 case 'pick':newPlayer=v;setup();break;
 case 'difficulty':newDiff=v;setup();break;
 case 'start':s=G.create(newPlayer,Date.now(),newDiff);commit({msg:profile(s.player)+'起兵，逐鹿天下。'});terrain?.active?terrain.reset(false):scale(0);break;
 case 'save':if(load(MANUAL))modal('覆盖手动存档','要用当前进度替换原有手动存档吗？',cancel()+confirmBtn('archive','确认覆盖'));else archive();break;
 case 'archive':archive();break;
 case 'load':modal('读取存档','读取后会替换当前自动进度。',cancel()+confirmBtn('restore','确认读取'));break;
 case 'restore':{const m=load(MANUAL);if(m){s=m;commit({msg:'已读取存档。'});scale(0)}break}
 case 'close':dlg.close();break;
 }
});
function archive(){const ok=write(MANUAL,JSON.stringify(s));dlg.close();toast(ok?'手动存档已保存。':'无法写入本地存档。')}
dlg.addEventListener('click',e=>{if(e.target===dlg){const r=dlg.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dlg.close()}});
document.addEventListener('pointerover',e=>{
 const el=e.target.closest('[data-tip]'),tip=$('#tip');tip.classList.remove('visible');
 if(!el||dlg.open||e.pointerType==='touch')return;
 const r=el.getBoundingClientRect();tip.textContent=el.dataset.tip;tip.classList.add('visible');
 tip.style.left=Math.max(5,Math.min(innerWidth-tip.offsetWidth-8,r.left+r.width/2-tip.offsetWidth/2))+'px';tip.style.top=(r.top<90?r.bottom+8:r.top-tip.offsetHeight-6)+'px';
});
document.addEventListener('keydown',e=>{
 if(dlg.open||!document.body.classList.contains('playing'))return;
 if(terrain?.busy){
   if(e.key==='Escape'||e.code==='Space'){e.preventDefault();terrain.skip()}
   return;
 }
 if(e.metaKey||e.altKey||e.ctrlKey)return;
 if(e.key.toLowerCase()==='g'){cities(!!sightseeing);return}
 if(e.key.toLowerCase()==='j'){landmarks();return}
 if(e.key.toLowerCase()==='c'){gazetteer();return}
 if(e.key.toLowerCase()==='m'&&!sightseeing){scale(0);return}
 if(e.key.toLowerCase()==='h'||sightseeing&&e.key==='Escape'){sight();return}
 if(sightseeing&&e.key.toLowerCase()==='p'){snap();return}
 if(e.key==='Escape')menu();
 if(e.key==='ArrowLeft'||e.key==='ArrowRight')terrain?.rotate(e.key==='ArrowLeft'?-.12:.12,0);
 if(e.key==='ArrowUp'||e.key==='ArrowDown')terrain?.rotate(0,e.key==='ArrowUp'?.12:-.12);
});

  let fallbackGeo=null;
  // Bookmarks only move the survey camera. They never issue commands,
  // appoint officers, advance a month, or change the saved selection.
  function visitBookmark(){
    if(!location.hash||s.status!=='playing'||!terrain?.projected||terrain.busy||dlg.open)return;
    let parts;
    try{parts=decodeURIComponent(location.hash.slice(1)).split('/').filter(Boolean)}
    catch{return}
    const [name,detail='']=parts;
    if(!name)return;
    if(name==='天下'){
      if(sightseeing)sight();
      terrain.ctx.reset(s.selected,true);
      terrain.glide({...terrain.ctx.view},0);
      return;
    }
    if(name==='山川'){landmarks();return}
    const c=terrain.ctx,spot=c.geo.vistas.find(o=>o.name===name);
    const place=c.geo.towns.find(o=>o.name===name);
    if(!spot&&!place)return;
    if(!sightseeing)sight();
    const day=c.lighting.states.findIndex(o=>parts.includes(o.title));
    const season=parts.find(a=>['春','夏','秋','冬'].includes(a));
    terrain.light(season||G.turnDate(s).season,day<0?0:day);
    if(spot){
      sightseeing.overview=parts.includes('地势');
      sightseeing.spot=spot.i;
      tour(0,true);
      return;
    }
    const p=c.cities.plans[place.id];
    const all=[
      ...Object.entries(lookoutNames).map(([key,label])=>[label,key]),
      ['水巷','river'],['郫江','river'],['临水','river'],['州郡','region'],
      ...visitPoints(p)
    ];
    Object.assign(sightseeing,{index:place.id,spot:null,kind:all.find(a=>a[0]===detail)?.[1]||'city'});
    tour(0,true);
    if(detail==='城志'||detail==='城图')gazetteer();
  }
  window.addEventListener('hashchange',visitBookmark);
  function resolveLoading(){
    document.body.classList.add('playing');
    $('#loading')?.remove();
    visitBookmark();
  }
  async function start(){
    try{
      await HanWorld.load();
      $('#loading p').textContent='正在铺设山川与城郭';
      await new Promise(resolve=>requestAnimationFrame(resolve));
      atlas.addEventListener('mapready',resolveLoading,{once:true});
      terrain=createTerrain(world,s);
      draw();
      if(!terrain?.active){centerCity();resolveLoading()}
      autosave();if(s.status!=='playing')result();
    }catch(error){
      console.error(error);
      const p=$('#loading p');
      if(p)p.innerHTML='舆图加载失败，请重新打开游戏。<br><button type="button" class="plain">重新加载</button>';
      p?.querySelector('button')?.addEventListener('click',()=>location.reload());
    }
  }
  start();

