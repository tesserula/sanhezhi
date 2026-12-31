// SPDX-License-Identifier: MPL-2.0
/* Real-time campaign presentation. All mutations take place in simulation.js. */
async function startCampaign(){
  'use strict';
  document.body.classList.add('live');
  // Preserve the original automatic slot so older Chengdu saves carry over.
  const key='shanhe.chengdu.1',manual='shanhe.realm.archive.2',previous=read(key);
  let opening=F[0].home;
  try{
    const old=JSON.parse(previous);
    if(old?.v===2&&s.cities[old.cityId])opening=old.cityId;
    if(old?.v===1&&!read('shanhe.chengdu.legacy'))write('shanhe.chengdu.legacy',previous);
  }catch{}
  const source=[battleRules,chengduCatalog,cityGovernance,battleKernel,battleRanks,battleContact,battleDuel,liveBattle,campaignOfficers,liveArmies,campaignRivals,liveCurves,liveRoads,HanTownsfolk.townRoster,chengduSimulation,chengduWorks,chengduThread].map(f=>f.toString()).join('\n')+'\nchengduThread()';
  const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
  const worker=new Worker(url);
  URL.revokeObjectURL(url);
  const post=(type,params={})=>worker.postMessage({type,epoch:state?.epoch,...params});
  let town,land,angle,co,si,origin,suburb,gateName,secondGate,villageName,product,pending=null;
  const book=chengduCatalog(),{groups,tools,policies,advisors}=book;
  const rules=cityGovernance(book);
  function mountLand(id){
    town=G.atlas.places[id];
    const site=HanSites[id],dir='北西南东'[site.turn];
    land=chengduWorks(site);land.name=town.name;
    s.liveLand=land;s.selected=id;
    angle=town.angle*Math.PI/180;co=Math.cos(angle);si=Math.sin(angle);
    origin=cityLoc(land.origin.x,land.origin.z);
    suburb=dir+'郊';gateName=dir+'门';
    secondGate=id===8?'东侧门':site.second?'侧门':'驿道';
    villageName=id===8?'锦北村':town.name+dir+'村';
    product=id===8?'蜀锦':'织锦';
    const local=chengduCatalog({city:town.name,suburb,gateName,secondGate,villageName,product});
    tools.splice(0,tools.length,...local.tools);
    advisors.splice(0,advisors.length,...local.advisors);
  }
  mountLand(opening);
  const launch=HanLaunch;
  launch.start(town.name+suburb);
  let firstUpdate;
  const cityReady=new Promise(resolve=>{firstUpdate=resolve});
  const defs=tools.map(t=>t.color);
  const row=(a,b)=>'<div class="l-row"><span>'+a+'</span><strong>'+b+'</strong></div>';
  const button=(cmd,str,cls='')=>'<button data-live="'+cmd+'" class="'+cls+'">'+str+'</button>';
  const isRoad=k=>tools[k]?.group==='road';
  let buildGroup='plan';
  const saveBase=s.cities.map((c,i)=>({...c,x:G.atlas.places[i].x,y:G.atlas.places[i].z,rank:G.atlas.places[i].rank,kind:G.atlas.places[i].kind}));
  // The planning layer is separate from finished buildings and moving traffic.
  const view=document.createElement('canvas'),plots=document.createElement('canvas');
  view.id='street-life';plots.id='plots';plots.hidden=true;
  atlas.append(view,plots);
  const paint=plots.getContext('2d'),street=view.getContext('2d');
  let state,mesh,scenery,tool=0,hover=-1,stroke=null,lastCell=-1,agents=[],level='街坊精算';
  let building=false,paintPointer=null,inspectPointer=null;
  let ready=false,ctx,ray,workerReady=false,flat=false,tab='city',fallbackScale=1,roadAtlas;
  let inside,area='local',lastSite=-1,focusSite=null;
  const innerStart=land.size;
  let field=null,draft=null,stake=null,control=null,heading=null,press=null,revision=0,flatDrag=null;
  let east=0,south=0;
  const infill=i=>i>=innerStart&&i<innerStart+land.vacant.length;
  const urbanSite=i=>infill(i)||i>=inside?.first;
  const extraParcel=i=>i>=innerStart+land.vacant.length?state.parcels?.[i-innerStart-land.vacant.length]:null;
  const townUI=$('#city');
  const layers=$('#layers');
  layers.setAttribute('aria-label','城邑与视野');
  function layerStrip(){
    if(ready&&workerReady)scoreScene();
    const scope=(name,label)=>'<button data-live="'+name+'" class="'+(area===name?'active':'')+'" aria-pressed="'+(area===name)+'">'+label+'</button>';
    fill(layers,'<button class="r-switch" data-live="roster" aria-label="城邑簿 · 当前经营'+town.name+'" title="切换城邑（G）">'+
      emblem(s.cities[town.id].f)+'<b>'+town.name+'</b>'+icon('down')+'</button>'+
      scope('local',suburb)+scope('overview','城郭')+scope('map',icon('map')+'天下')+
      (ctx&&area==='map'?'<button data-live="vistas" title="山川与城外遗迹（J）">'+icon('mountains')+'山川</button>'+
        '<button data-live="ports" title="港津名录（K）">'+icon('ship')+'港口</button>':''));
  }
  function scoreScene(){
    HanAudio.campaign(sightseeing?'scenic':area==='map'?'realm':'city');
  }
  layerStrip();
  $('#zoom').innerHTML=button('in',icon('plus'))+button('out',icon('minus'))+button('top',icon('birdview'));
  $('#orient').setAttribute('aria-label','经营模式');
  $('#orient').innerHTML='<span class="l-detail"><span class="l-dot"></span><span id="detail">街坊精算</span></span>'+
    '<div id="live-mode" role="group" aria-label="操作模式" class="framed">'+
    button('normal',icon('observe')+'巡视城邑')+button('build',icon('birdview')+'用地规划')+'</div>';
  const normalButton=$('[data-live="normal"]'),buildButton=$('[data-live="build"]');
  normalButton.title='巡视城邑 · 查看与调度（Esc）';
  buildButton.title='用地规划 · 划区、规划道路和公共设施（B）';
  buildButton.setAttribute('aria-controls','bottom plots');
  const roadArt=new Map(groups.road.tools.map(k=>[k,liveRoadModel(tools[k])]));
  const model=k=>roadArt.get(k)||'<i class="model" aria-hidden="true" style="--col:'+k%6+';--row:'+Math.floor(k/6)+'"></i>';
  const palette=chengduBuildBar($('#bottom'),book,{model,blockedTool,atLimit,fill,rules});
  const roadBar=liveRoadBar($('#bottom')),ruler=roadBar.settings;
  const groupTabs=palette.tabs;
  function renderMode(){
    atlas.dataset.mode=building?'build':'normal';
    normalButton.setAttribute('aria-pressed',String(!building));
    buildButton.setAttribute('aria-pressed',String(building));
    $('#bottom').hidden=plots.hidden=!building;
  }
  renderMode();
  function atLimit(i){
    return tools[i].limit&&state.stats.placed[i]>=tools[i].limit;
  }
  function blockedTool(i,count=1){
    const t=tools[i];
    if(t.limit&&state.stats.placed[i]+count>t.limit)return t.name+'全城限建 '+t.limit+' 处，含在建及断路地块';
    return '';
  }
  function waterAdvice(change){
    if(!change)return tools[11].hint;
    if(!state.stats.canAddWell)return '井工不足，暂不能增加供水';
    const n=change.gained.length-change.lost.length;
    return n?'可多供 '+n+' 坊，新增 '+n*16+' 个住位':'附近暂无缺水里坊';
  }
  function caption(){
    if(!state||!building)return;
    const id=stroke?.size?stroke.values().next().value:hover,k=tool;
    let hint=k?tools[k].hint:groups[buildGroup].hint;
    if(urbanSite(id)){
      const failure=inside.blocked(id,isRoad(k)?1:k,state.grid);
      if(failure)return palette.hint(failure,'warn');
      if(k&&stroke){
        const blocked=blockedTool(k);
        return palette.hint(blocked||inside.get(id).label+' · '+rules.title(k)+(rules.uses[k]?' · 按需兴建':' · 预计 '+state.costs[k]+' 金')+'，松开确认',blocked?'warn':'draft');
      }
    }
    if(!k&&area==='overview')hint=state.stats.vacant?'城内禁拆 · 选工具后点金色 ＋ 补建':'城内已建满 · 点街坊查看详情';
    if(isRoad(k)){
      if(draft?.error)return palette.hint(draft.error,'warn');
      if(draft?.aiming)return palette.hint('定转向点 · 下一步选终点','draft');
      if(draft?.l)return palette.hint(roadBar.name+' '+Math.round(draft.l.len)+' 米 · 预计 '+fmt(draft.cost)+' 金','draft');
      if(heading)return palette.hint('点选下一段终点 · 右键结束');
      if(control)return palette.hint('定弧线终点 · 右键撤回转向点');
      if(stake)return palette.hint(ruler.mode==='link'?'选择要接入的道路':ruler.mode==='straight'?'选终点 · 右键取消':'定转向点 · 右键取消');
      return palette.hint(roadBar.hint);
    }
    if(k===10)return palette.hint(draft?.error||(draft?.planned?'撤回规划 · 免费':'迁拆规划 · '+state.costs[k]+' 金 / 处 · 城内与官道禁拆'),'warn');
    const count=draft?.items?.length||1,blocked=blockedTool(k,count);
    if(blocked||draft?.error)return palette.hint(blocked||draft.error,'warn');
    if(draft?.isolated)return palette.hint(rules.title(k)+' × '+count+' · 待道路接通后动工','warn');
    if(k===11&&(draft?.well||state.waterPreview[id]))hint=waterAdvice(draft?.well||state.waterPreview[id]);
    else if(draft?.items?.length){
      const name=field.region.label(draft.l);
      return palette.hint(name+' · '+rules.title(k)+' × '+count+(rules.uses[k]?' · 按需兴建':' · 预计 '+fmt(draft.cost)+' 金'),'draft');
    }else if(k)hint='靠近道路选址，院门自动朝向街道';
    palette.hint((k?rules.title(k)+' · ':'')+hint);
  }
  function profile(t){
    const st=state.stats,k=t.id;
    if(rules.uses[k]){
      const use=rules.uses[k];
      return '<section class="l-profile c-profile" style="--zone:'+t.color+'"><div>'+model(k)+
        '<div><small>用地规划 · 已划 '+st.planned[k]+' 处</small><h2>'+use.name+'</h2><span>划区免费 · 按需动工</span></div></div>'+
        '<p>沿街拖动划区。官吏择需兴建'+use.types.map(i=>tools[i].name).join('、')+'。</p></section>';
    }
    const price=isRoad(k)?'每 48 米 '+state.costs[k]+' 金':state.costs[k]+' 金 · '+state.days[k]+' 日落成';
    const help=!isRoad(k)?t.detail:({
      straight:'拖动或点选两端。金线为官道，两侧可直接建设。接通官道或城门，沿线地块即可运作。',
      arc:'先定起点，再定菱形转向点，最后点终点。右键撤回一步，转弯越缓越便于沿街建房。',
      free:'首段依次定起点、转向点和终点。之后每点一次，顺着上一段续修。右键结束。',
      link:'先后点选两条道路。路头顺势延伸，接入街道中段时自动转向形成路口。'
    })[ruler.mode];
    return '<section class="l-profile" style="--zone:'+t.color+'"><div>'+model(k)+
      '<div><small>'+(t.width?'路宽 '+t.width+' 米 · 通行 '+t.speed+'×':groups[t.group].name+' · 在用 '+st.ops[k]+' / 已设 '+st.placed[k]+(t.limit?' · 限 '+t.limit:''))+'</small>'+
      '<h2>'+t.name+'</h2><span>'+price+'</span></div></div>'+
      (t.crew?'<div class="l-crew"><span>'+t.job+' '+t.crew+' 人</span><span>维护 '+t.upkeep+' 金 / 旬</span></div>':'')+
      '<p>'+help+'</p></section>';
  }
  function set(id,v){const e=document.getElementById(id);if(e&&e.textContent!==String(v))e.textContent=v}
  // Keep the frame, tabs and disclosure controls alive across Worker ticks.
  const sections=[['city','民生',4],['people','户籍',3],['affairs','政务',14],['war','军务',2]];
  townUI.innerHTML='<div class="l-banner"></div><nav class="l-tabs" aria-label="城池事务">'+
    sections.map(([k,t,i])=>button('tab:'+k,art(i)+t)).join('')+'</nav><div class="l-content"></div>'+
    button('log',icon('list')+'<span></span>','l-news');
  const banner=townUI.querySelector('.l-banner'),tabs=townUI.querySelector('.l-tabs');
  const pane=townUI.querySelector('.l-content'),news=townUI.querySelector('.l-news');
  const fold=document.createElement('button');
  fold.className='l-fold';fold.dataset.live='fold';fold.setAttribute('aria-controls','city');
  fold.innerHTML=icon('right');atlas.append(fold);
  function foldCity(hidden){
    document.body.classList.toggle('city-folded',hidden);
    fold.setAttribute('aria-expanded',String(!hidden));
    fold.title=hidden?'展开城池详情':'收起城池详情';
    fold.setAttribute('aria-label',fold.title);
  }
  foldCity(false);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const hud=chengduHud($('#hud'),{row,button,fill,reduced});
  const council=cityCouncilUI({book,rules,button,model,row,fill,post,getState:()=>state,locate:locatePlan,workPoint,
    visit(id){
      enterCity(id);
      if(pending)pending.council=true;
    }});
  const intel=campaignIntelligence({button,book,rules,model,getState:()=>state});
  const realm=liveRealm({button,row,fill,book,rules,intel,getState:()=>state,post,enter:enterCity,select:selectLive,route:showRoute,reset:restart,manual});
  let mapReady;
  const campaignReady=new Promise(resolve=>{mapReady=resolve});
  // Install once, before the first battleReady. The Worker owns its own
  // instance and never puts a module, buffer or handle into a save.
  function installKernel(compiled){
    return new Promise(resolve=>{
      function done(ok){
        worker.removeEventListener('message',check);
        worker.removeEventListener('error',fail);
        resolve(ok);
      }
      function check({data}){if(data.kernelReady!==undefined)done(data.kernelReady)}
      function fail(){done(false)}
      worker.addEventListener('message',check);
      worker.addEventListener('error',fail);
      try{post('battleKernel',{compiled})}
      catch(error){console.warn('战役线程使用 JavaScript 阵型计算',error);fail()}
    });
  }
  const battleUI=liveBattleUI({atlas,post,installKernel,getState:()=>state,campaignReady});
  function glimmer(el){
    if(!reduced.matches)el.animate([{filter:'brightness(1.65)'},{filter:'brightness(1)'}],{duration:480});
  }
  // Only rebuild a changed section. The ten-day clock advances separately.
  function fill(el,html){
    if(el.source===html)return;
    el.source=html;
    const template=document.createElement('template');
    template.innerHTML=html;
    // Keep unchanged controls mounted, including a focused summary or levy
    // button. Native disclosure state belongs to the player, not the Worker.
    function sync(parent,next){
      for(let i=0;i<next.childNodes.length;i++){
        const a=parent.childNodes[i],b=next.childNodes[i];
        if(!a){parent.append(b.cloneNode(true));continue}
        if(a.nodeName!==b.nodeName||a.id!==b.id||a.dataset?.live!==b.dataset?.live){
          a.replaceWith(b.cloneNode(true));continue;
        }
        if(a.nodeType===Node.TEXT_NODE){
          if(a.data!==b.data)a.data=b.data;
          continue;
        }
        if(a.hasAttribute('data-clock')||a.isEqualNode(b))continue;
        for(const name of a.getAttributeNames())if(name!=='open'&&!b.hasAttribute(name))a.removeAttribute(name);
        for(const name of b.getAttributeNames())if(a.getAttribute(name)!==b.getAttribute(name))a.setAttribute(name,b.getAttribute(name));
        sync(a,b);
      }
      while(parent.childNodes.length>next.childNodes.length)parent.lastChild.remove();
    }
    sync(el,template.content);
  }
  // A newly opened sheet should bring its actions into view on short screens.
  pane.addEventListener('toggle',e=>{
    const details=e.target;
    if(!details.open||!details.isConnected)return;
    const box=details.getBoundingClientRect(),base=townUI.getBoundingClientRect();
    const shift=Math.min(box.bottom-base.bottom+8,box.top-base.top-tabs.offsetHeight-6);
    if(shift>0)townUI.scrollBy({top:shift,behavior:reduced.matches?'instant':'smooth'});
  },true);
  function foldout(id,head,body,cls=''){
    return '<details name="chengdu-info" id="info-'+id+'" class="l-foldout '+cls+'"><summary>'+
      head+icon('right','l-arrow')+'</summary><div class="l-sheet">'+body+'</div></details>';
  }
  function line(i,label,value){return art(i)+'<span>'+label+'</span><b>'+value+'</b>'}
  function priority(st){
    if(st.offline)return ['道路中断',st.offline+' 处未连通','接通官道或城门路网，恢复沿线生产。',1];
    if(st.winterReserve&&state.food+state.reserve<st.winterReserve)
      return ['冬粮告急','尚缺 '+fmt(st.winterReserve-state.food-state.reserve)+' 份','可转重农、暂缓征募，或与同令邻城互市补粮。',4];
    if(st.short.length)return ['人手不足',st.short.length+' 处停用','规划安居区，或在城令中选择休兵。',2];
    if(st.homes<state.pop)return ['住房不足','缺 '+fmt(state.pop-st.homes)+' 个住位','沿街补建里坊，或给现有里坊供水。',2];
    if(st.arrivals<st.gross)return ['粮道拥堵','每旬积压 '+fmt(st.gross-st.arrivals)+' 份',st.second?'增建驿站或粮仓，提升运力。':'接通'+secondGate+'可多运 500 份，建驿站可多运 400 份。',20];
    if(st.net<0)return ['口粮短缺','每旬缺粮 '+fmt(-st.net)+' 份','增建田庄，或用陂渠、碓坊提高收成。',4];
    if(st.ops[19]&&!st.woven&&!state.brocade)return ['锦坊待料','缺少生丝','增种桑园，为锦坊供应生丝。',16];
    return ['粮运通畅','道路负荷 '+st.traffic+'%','粮车畅行，可继续开垦或发展商贸。',0];
  }
  function refresh(){
    if(!state)return;
    if(building){palette.render(state,buildGroup,tool,area);caption()}
    const d=state.day,st=state.stats,c=s.cities[s.selected];
    layerStrip();realm.update(level!=='街坊精算');
    const season=state.calendar.season;
    townUI.dataset.season=season;
    for(const [i,b] of Array.from(tabs.children).entries())b.setAttribute('aria-pressed',String(sections[i][0]===tab));
    const place=c.id===town.id?(area==='overview'?(town.id===8?'大城与少城':'城内街坊'):state.village?villageName:gateName+'外'):
      c.f===s.player?'我军辖地':'敌军据点';
    const portrait='<div class="portrait f'+c.f+'">'+face(c.hero)+'<div class="place"><div>'+emblem(c.f)+c.region+' · '+
      (G.officers[c.hero]?.name||'太守缺位')+'</div><h1>'+c.name+'<i class="l-season">'+('春夏秋冬'[season])+'</i></h1><small>'+place+'</small></div></div>';
    const ledgerButton=button('ledger',art(11)+'经营簿','l-ledger l-bookmark');
    const village=state.village?villageName+'已立':'<span id="l-streak" data-clock></span> / '+st.villageDays+' 日';
    let content='';
    const meter=(label,n,col)=>'<div class="l-gauge">'+label+'<em><i style="width:'+Math.min(100,n)+'%;background:'+col+'"></i></em><strong>'+Math.round(n)+'%</strong></div>';
    if(tab==='city'){
      const [subject,subtitle,advice,k]=priority(st);
      const balance=(i,title,v)=>'<div>'+art(i)+'<span>'+title+'</span><strong class="'+(v<0?'debt':'')+'">'+sign(v)+'</strong></div>';
      content='<section class="l-budget"><div class="l-title">每旬收支 <small id="l-tax" data-clock></small></div>'+
        '<div class="l-days" data-clock aria-hidden="true">'+'<i></i>'.repeat(10)+'</div>'+
        '<div class="l-totals">'+balance(1,'粮食',st.net)+balance(0,'金钱',st.trade)+'</div></section>'+
        council.summary(state)+foldout('issue',model(k||6)+'<span>'+subject+'<small>'+subtitle+'</small></span>',
          '<p>'+advice+'</p>'+meter('道路负荷',st.traffic,st.traffic>100?'#ed9160':'#8fcda4')+
          row('收成 / 入仓',fmt(st.gross)+' / '+fmt(st.arrivals))+row('口粮 / 运力',fmt(st.need)+' / '+fmt(st.cap))+
          (k?button('prepare:'+k,icon('birdview')+'规划 · '+rules.title(k),'l-ledger'):''),
          'l-priority '+(k?'urgent':'calm'))+
        foldout('home',line(8,state.village?'安居':'立村进度',state.village?fmt(state.pop)+' 人':village),
          row('可住房位',fmt(st.homes))+meter('坊地身价',st.value,'#e8c075')+
          (state.village?'':'<p>乡亭运作，存粮充足，人口和住位均达 1,200 后开始累计。</p>')+
          button('tab:people','查看户籍','l-ledger'))+
        foldout('levy',line(2,'兵役 · '+(state.civic?.signed?rules.enlist[state.civic.law.draft].name:'常备'),state.target+' 人'),
          row('营位 / 在训',st.beds+' / '+st.training)+row('每批训练',st.batch+' 人 · '+st.drill+' 日')+
          '<p>官吏每五日查看余粮、营位和劳力，再招募或复员。</p>'+button('council:law','议定兵役','l-ledger'));
      content+=ledgerButton;
    }else if(tab==='people'){
      const jobs=st.roles.filter(([,v])=>v);
      content='<div class="l-title">在册人口 <small>上限 '+fmt(st.registry)+'</small></div>'+
        '<div class="l-census">'+art(3)+fmt(state.pop)+' 人</div>'+
        row('农民',fmt(st.farmers))+row('商贩',fmt(st.merchants))+row('可转业平民',fmt(st.free))+
        foldout('jobs',line(11,'户籍明细',jobs.length+' 类'),
          jobs.map(([k,v])=>row(({老幼:'老幼与抚养',驻军:'本地成军',外派:'外派军籍',在训:'在训士卒'})[k]||k,fmt(v))).join(''))+
        foldout('settle',line(8,'立村',village),row('水井供给',st.watered.length+' / '+st.ops[2]+' 坊')+
          row('城内补建',st.inner+' 处已落成')+'<p>乡亭运作、有存粮，且人口与住位均达 1,200，维持 '+st.villageDays+' 日可立村。</p>')+
        '<p class="l-tip">每五日可从'+town.name+'安置至多 '+st.settle+' 人。</p>';
    }else if(tab==='affairs'){
      const working=k=>st.ops[k]?'运作中':st.pending[k]?'在建':st.planned[k]?'已规划':st.counts[k]?'缺人停用':st.placed[k]?'道路中断':'尚未修建';
      content=council.summary(state)+'<div class="l-title">'+town.name+'政务 <small>每旬 · 商税 '+fmt(st.business)+' 金</small></div>'+
        meter('治安',st.order,st.order>=80?'#97d1ad':'#ddb770')+
        '<div class="l-decree">'+row('县署 · 赋役',working(25))+
          '<div class="l-options">'+policies.map((p,i)=>'<button data-live="policy:'+i+'" aria-pressed="'+(i===st.policy)+'" '+(st.ops[25]?'':'disabled')+'>'+p.name+'</button>').join('')+'</div>'+
          '<small>'+(st.ops[25]?policies[st.policy].hint:'建成县署并配齐县吏后可调赋税')+'</small></div>'+
        '<div class="l-decree">'+row('招贤馆',st.advisor?state.candidates[st.advisor].name+' · '+advisors[st.advisor].title:working(28))+
          (st.ops[28]?'<small>'+advisors[st.advisor].hint+'</small>'+button('appoint',st.advisor?'改任主事':'选任主事','l-ledger'):'<small>建成后可任命典农掾、锦官或军司马</small>')+'</div>'+
        foldout('office',line(12,'城务',st.ops[27]?'工曹运作中':st.placed[27]?working(27):'未设工曹'),row('立村进度',village)+
          row('工曹',st.ops[27]?'新建九折 · 省一日':working(27))+button('governors',art(12)+'太守任免','l-ledger'))+
        foldout('silk',line(11,product,st.revenue+' 金 / 旬'),
        '<div class="l-flow"><span>采丝<b>'+st.silk+' 束</b></span><i>→</i><span>织造<b>'+st.woven+' 匹</b></span><i>→</i><span>售出<b>'+st.sales+' 匹</b></span></div>'+
        '<p>'+silkAdvice()+'</p>')+ledgerButton;
    }else{
      content=realm.war(c,state,foldout,line,meter);
    }
    const scroll=townUI.scrollTop,changed=pane.dataset.view!==tab;
    fill(banner,building&&tools[tool].group?profile(tools[tool]):portrait);
    const previous=pane.querySelector('.l-totals')?.textContent;
    pane.dataset.view=tab;
    fill(pane,content);
    set('l-streak',state.streak||0);
    if(tab==='city'){
      set('l-tax',state.calendar.untilTax+' 日后收税');
      const days=pane.querySelector('.l-days');
      if(days.current!==d%10){
        days.children[days.current]?.classList.remove('current');
        days.current=d%10;
        days.children[days.current].classList.add('current');
      }
      const totals=pane.querySelector('.l-totals');
      if(previous&&previous!==totals.textContent)glimmer(totals);
    }
    const danger=state.armies[state.threats[0]];
    const warning=!danger&&intel.warnings(state)[0];
    news.classList.toggle('r-alert',!!(danger||warning));
    const localNews=state.log.find(l=>l.id===town.id||['战','军','盟','报'].includes(l.type));
    const message=danger?s.cities[danger.to].name+'告急 · '+F[danger.f].name+'军 '+G.remaining(s,danger)+'后抵达':
      warning?.text||localNews?.msg||town.name+suburb+' · 在册 '+fmt(state.pop)+' 人';
    if(news.title!==message){news.title=news.querySelector('span').textContent=message;glimmer(news)}
    townUI.scrollTop=changed?0:scroll;
    if(changed&&!reduced.matches)pane.animate([{opacity:.25,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:210});
  }
  function loc(x,y){
    const p=land.point(x,y);
    return cityLoc(p.x,p.z);
  }
  function project(x,y,h=0){
    if(!ctx){
      // Leave room for both toolbars. Keep the plan stationary when B is pressed.
      const k=Math.min((view.clientWidth-22)/23,Math.max(75,view.clientHeight-225)/15)*fallbackScale;
      return {x:view.clientWidth/2+(x-11-east)*k,y:view.clientHeight/2-32+(y-7-south)*k,scale:k*1000/land.step,distance:1};
    }
    const p=loc(x,y);
    return ctx.project(p.x,ctx.geo.surface(town.x,town.z)+land.grade(x,y)*.001+h,p.z);
  }
  function cityLoc(x,z){
    return {x:town.x+(x*co+z*si)*.001,z:town.z+(z*co-x*si)*.001};
  }
  function cityProject(x,z){
    if(!ctx){
      const k=Math.min((view.clientWidth-20)/Math.max(180,town.w*1000+45),Math.max(75,view.clientHeight-225)/Math.max(180,town.d*1000+20))*fallbackScale;
      return {x:view.clientWidth*.5+(x-(focusSite?.x||0))*k,y:view.clientHeight*.5-32+(z-(focusSite?.z||0))*k};
    }
    const p=cityLoc(x,z);
    return ctx.project(p.x,ctx.geo.surface(town.x,town.z)+.00028,p.z);
  }
  function fieldProject(p,h){
    if(!ctx){const v=land.local(p.x,p.z);return project(v.x,v.y)}
    const q=cityLoc(p.x,p.z);
    const y=Number.isFinite(h)?(town.elev+h/1.18)*ctx.geo.exaggeration*.001:ctx.geo.surface(q.x,q.z)+.00022;
    return ctx.project(q.x,y,q.z);
  }
  function parcelProject(id){
    const o=extraParcel(id);
    return o?fieldProject(o,o.h):project(id%land.width,Math.floor(id/land.width),.003);
  }
  function workPoint(job){
    const {i,j}=job,urban=infill(i);
    if(!ctx&&urban!==(area==='overview'))return null;
    let p;
    if(j!=null){
      const r=state.roads[j],curves=roadAtlas.curves;
      const line=curves.shape(r.a,r.b,r.controls,j,job.k);
      p=fieldProject(curves.pose(line,line.len/2));
    }else if(urban){
      const o=inside.get(i);
      p=cityProject(o.x,o.z);
    }else p=parcelProject(i);
    return ctx&&p.distance<=ctx.cam.near?null:p;
  }
  function viewport(key,w,h){
    const center=ctx?field.region.local(ctx.view.x*1000,ctx.view.z*1000):land.point(11+east,7+south);
    // The relief camera measures kilometres. The road index and clipping
    // planes measure metres, including on the flat compatibility map.
    const radius=ctx?Math.max(ctx.view.width,ctx.view.width*h/w)*1360:Math.max(w,h)*1000/project(0,0).scale;
    return {key,center,radius,w,h,bottom:building?$('#bottom').offsetTop:h};
  }
  function hit(e){
    const r=view.getBoundingClientRect(),dx=e.clientX-r.left,dy=e.clientY-r.top;
    const touch=e.pointerType==='touch';
    if(building&&(ctx||area==='overview')){
      const id=inside.marker(dx,dy,state.grid,touch?15:9,ctx?.cam.near||0);
      if(id>=0)return {id};
    }
    let p;
    if(ctx){
      const q=ctx.unproject(dx,dy,true);
      if(q.sky)return {};
      p=field.region.local(q.x*1000,q.z*1000);
      // Old courtyards use the raised town plane. Open ground follows the relief.
      if(field.region.inside(p)){
        const from=ctx.cam.position,base=ctx.geo.surface(town.x,town.z);
        ray.set(dx*2/r.width-1,1-dy*2/r.height,-1).unproject(ctx.cam).sub(from);
        if(ray.y<0){
          const at=(base+.00028-from.y)/ray.y;
          const v=field.region.local((from.x+ray.x*at)*1000,(from.z+ray.z*at)*1000);
          const id=inside.pick(v.x,v.z);
          if(id>=0)return {id};
        }
      }
    }else if(area==='overview'){
      const o=cityProject(0,0),k=cityProject(1,0).x-o.x;
      return {id:inside.pick((dx-o.x)/k,(dy-o.y)/k)};
    }else{
      const o=project(0,0),k=project(1,0).x-o.x;
      p=land.point((dx-o.x)/k,(dy-o.y)/k);
    }
    const limit=Math.max(6,Math.min(17,(touch?12:7)*1000/fieldProject(p).scale));
    return {p,limit,id:field.plan.pick(p)?.id??-1};
  }
  // The compatibility map is static until a layout or the camera changes.
  // Traffic can move over the cached canvas without repainting every roof.
  function drawVillage(key,ratio){
    const paper=drawVillage.paper??=document.createElement('canvas');
    if(key!==drawVillage.key||drawVillage.data!==scenery){
      drawVillage.key=key;drawVillage.data=scenery;
      paper.width=view.width;paper.height=view.height;
      const g=paper.getContext('2d');
      g.setTransform(ratio,0,0,ratio,0,0);
      const north=(x,z)=>{const p=land.local(x,z);return project(p.x,p.y)};
      if(area!=='overview')field.paper(g,viewport(key,view.clientWidth,view.clientHeight));
      inside.village(g,area==='overview'?cityProject:north,scenery,area==='overview',town);
    }
    street.drawImage(paper,0,0,paper.width/ratio,paper.height/ratio);
  }
  function draw(){
    if(!state||!ready||!field)return;
    if(sightseeing){mesh?.update();return}
    if(!inside){
      const actual=ctx?.cities.plans[town.id];
      inside=chengduPlanning(actual?.wards&&actual.streets?actual:HanCities.streetPlan(town,land),land,rules);
    }
    const w=atlas.clientWidth,h=atlas.clientHeight,ratio=Math.min(1.5,devicePixelRatio);
    const camera=ctx?.view;
    const key=[town.id,w,h,ratio,camera?.x,camera?.z,camera?.yaw,camera?.width,camera?.elevation,fallbackScale,east,south,area,focusSite?.id,terrain?.moving].join('/');
    if(draw.key!==key||!ctx&&draw.agents!==agents){
      draw.key=key;draw.agents=agents;
      if(view.width!==Math.round(w*ratio)||view.height!==Math.round(h*ratio)){
        view.width=Math.round(w*ratio);view.height=Math.round(h*ratio);
      }
      if(!ctx||draw.flatMap){
        street.setTransform(ratio,0,0,ratio,0,0);street.clearRect(0,0,w,h);
      }
      draw.flatMap=!ctx;
      const nearest=ctx&&camera.width<Math.max(4.5,overviewWidth()*1.22)?ctx.geo.nearest(camera.x,camera.z):null;
      const local=ctx?!s.follow&&nearest?.id===town.id:area!=='map';
      const traffic=ctx?mesh?.update():area==='local';
      const next=local?'街坊精算':ctx&&camera.width<25?'城郊概览':'全境简算';
      if(next!==level){
        level=next;set('detail',level);
        if(!local)setBuilding(false);
        atlas.classList.toggle('faraway',!local);
        if(!ctx)setWorld();
        if(!terrain?.moving&&!pending&&ctx){
          if(local&&area==='map'){area=ctx.geo.townDistance(nearest,camera.x,camera.z)<.04?'overview':'local';s.selected=town.id;tab='city'}
          if(!local&&area!=='map'){area='map';tab='war'}
        }
        refresh();updateMarkers();
        post('focus',{value:local});
      }
      if(traffic!==draw.traffic){
        if(draw.traffic!==undefined||!traffic)post('traffic',{value:!!traffic});
        draw.traffic=traffic;
      }
      if(!local){
        if(ctx&&!s.follow&&!terrain.moving&&!pending&&camera.width<4.3){
          if(nearest&&nearest.id!==town.id&&s.cities[nearest.id].f===s.player){
            queueMicrotask(()=>enterCity(nearest.id,'field'));
          }
        }
        return;
      }
      if(!ctx){
        drawVillage(key,ratio);
        if(area==='overview'&&!building)return;
      }
      if(!ctx&&area!=='overview')for(let j=0;j<agents.length;j+=land.poseSize){
        const a=land.local(agents[j],agents[j+1]),p=project(a.x,a.y);
        const outfit=agents[j+5];
        street.fillStyle=outfit===1?'#ebc687':outfit===2?'#a74930':'#f1e5cd';
        street.strokeStyle='#31291c';street.beginPath();street.arc(p.x,p.y,1.55,0,Math.PI*2);street.fill();street.stroke();
      }
    }
    if(!building&&level==='街坊精算')council.project(key,w,h);
    if(!building||level!=='街坊精算')return;
    // Pointer movement changes the ghost. Traffic does not invalidate the road overlay.
    const signature=[key,hover,tool,buildGroup,revision,stroke?.size,state.day,state.gold,state.target].join('/');
    if(draw.signature===signature)return;
    draw.signature=signature;
    if(plots.width!==view.width||plots.height!==view.height){
      plots.width=view.width;plots.height=view.height;
    }
    const g=paint;
    g.setTransform(ratio,0,0,ratio,0,0);g.clearRect(0,0,w,h);
    const visible=viewport(key,w,h);
    const tag=(p,text,col='#f5d995')=>{
      if(ctx&&p.distance<=ctx.cam.near)return;
      g.font='600 13px "Songti SC",serif';g.textAlign='center';const tw=g.measureText(text).width+18;
      g.fillStyle='#10211fdf';g.strokeStyle='#dbbe7fbb';g.lineWidth=1;g.fillRect(p.x-tw/2,p.y-12,tw,24);g.strokeRect(p.x-tw/2,p.y-12,tw,24);
      g.fillStyle=col;g.fillText(text,p.x,p.y+4.5);
    };
    // Reserve the clickable gold markers before placing any map captions.
    const annotate=!tool&&(buildGroup==='plan'||buildGroup==='road')&&(hover<0||urbanSite(hover))&&!draft?.q;
    const used=[],bottom=annotate?$('#bottom').offsetTop:0;
    function mapCaption(p,text,col,offsets=[0]){
      if(ctx&&p.distance<=ctx.cam.near)return;
      g.font='600 13px "Songti SC",serif';
      const half=g.measureText(text).width/2+12;
      if(p.x<half||p.x>w-half||p.y<52||p.y>bottom)return;
      const y=offsets.map(n=>p.y+n).find(v=>v>65&&v<bottom-12&&
        !used.some(q=>Math.abs(p.x-q.x)<half+q.half&&Math.abs(v-q.y)<26));
      if(y===undefined)return;
      used.push({x:p.x,y,half});tag({...p,y},text,col);
    }
    if(ctx||area==='overview'){
      if(annotate)for(const o of inside.lots){
        const p=cityProject(o.x,o.z);
        if(!ctx||p.distance>ctx.cam.near)used.push({x:p.x,y:p.y,half:10});
      }
      if(annotate&&urbanSite(hover)){
        const o=inside.get(hover),p=cityProject(o.x,o.z);
        used.push({x:p.x,y:p.y-21,half:100});
      }
      inside.draw(g,cityProject,tag,key,w,h,state,isRoad(tool)?1:tool,hover,stroke,defs,ctx?.cam.near||0,annotate?mapCaption:null);
    }
    const exterior=ctx||area!=='overview';
    if(exterior)field.overlay(g,visible,tool,defs,annotate?mapCaption:null,ruler.magnet||ruler.mode==='link',buildGroup==='road');
    if(!tool&&buildGroup!=='plan'&&buildGroup!=='road')facilityLabels(g,w);
    if(exterior&&buildGroup==='plan'&&annotate&&(!ctx||ctx.view.width<2.2)){
      function mark(k,text){
        const i=state.anchors[k];
        if(i===undefined)return;
        mapCaption(parcelProject(i),text,undefined,[0,-28,28]);
      }
      mark(4,'田庄 · '+state.stats.farmers+' 人');
      mark(2,'里坊 · '+state.pop+' 人');
      if(w>430)mark(5,'营屯 · '+state.stats.beds+' 位');
      if(w>590)mark(6,'粮仓');
      if(w>740)mark(3,'市肆 · '+state.stats.merchants+' 人');
    }
    const water=draft?.well||state.waterPreview[hover];
    if(tool===11&&water){
      const {gained,lost}=water;
      for(const j of [...gained,...lost]){
        const o=inside.get(j),p=o?cityProject(o.x,o.z):parcelProject(j);
        if(p.x<0||p.x>w||p.y<0||p.y>h||p.distance<=ctx?.cam.near)continue;
        const parcel=o||extraParcel(j)||{...land.point(j%land.width,Math.floor(j/land.width)),w:47.7,a:land.angle};
        const corners=roadAtlas.corners(o?{...o,a:0}:parcel).map(q=>o?cityProject(q.x,q.z):fieldProject(q,parcel.h));
        const gain=gained.includes(j),color=gain?'#88ecff':'#ff947a';
        g.beginPath();for(const v of corners)g.lineTo(v.x,v.y);g.closePath();
        g.fillStyle=color+'73';g.fill();g.strokeStyle=color;g.lineWidth=1.7;g.stroke();
        if(Math.abs(corners[1].x-corners[0].x)>45)tag(p,gain?'+16':'−16',color);
      }
    }
    if(exterior&&isRoad(tool)){
      const p=project(11,14.85,.012);
      if(p.y+13>$('#bottom').offsetTop){
        const gate=project(11,14,.012);
        tag({...gate,y:gate.y-23},secondGate+' +500');
      }else tag(p,secondGate+' +500');
    }
    if(exterior)field.ghost(g,draft,tool,visible,defs,tag);
  }
  // Keep facility markers on the construction canvas. Only the selected
  // category is projected, and crowded labels alternate above/below the site.
  function facilityLabels(g,w){
    const sites=state.facilities[buildGroup];
    if(!sites.length)return;
    const bottom=$('#bottom').offsetTop,small=w<540,used=[];
    g.save();g.textAlign='center';g.font='600 '+(small?11:13)+'px "Songti SC",serif';
    for(const id of sites){
      const urban=infill(id);
      if(id===hover||(!ctx&&urban!==(area==='overview')))continue;
      const o=urban?inside.get(id):null;
      const p=o?cityProject(o.x,o.z):parcelProject(id);
      if(p.x<0||p.x>w||p.y<4||p.y>=bottom||ctx&&p.distance<=ctx.cam.near)continue;
      const k=state.grid[id],t=tools[k],b=state.builds.find(item=>item.i===id);
      const issue=state.civic?.plots.includes(id)?'候建':!state.live[id]?'断路':state.stats.short.includes(id)?'缺员':'';
      const color=b?'#f4cc85':issue?'#ffa581':t.color;
      const text=t.name+(b?' · '+(b.due-state.day)+'日':issue?' · '+issue:'');
      const r=g.measureText(text).width/2+7,x=Math.max(r+2,Math.min(w-r-2,p.x));
      const y=[-32,29,-61,58].map(d=>p.y+d).find(y=>y>=60&&y<bottom-14&&
        !used.some(q=>Math.abs(x-q.x)<q.r+r+3&&Math.abs(y-q.y)<25));
      g.strokeStyle=color;g.fillStyle='#0f211ef2';g.lineWidth=1.25;
      if(y!==undefined){
        used.push({x,y,r});
        g.beginPath();g.moveTo(p.x,p.y);g.lineTo(x,y);g.stroke();
        g.fillRect(x-r,y-10,r*2,21);g.strokeRect(x-r,y-10,r*2,21);
        g.fillStyle='#ffedc2';g.fillText(text,x,y+4.6);
      }
      g.beginPath();g.arc(p.x,p.y,3.3,0,Math.PI*2);g.fillStyle='#14231d';g.fill();g.stroke();
    }
    g.restore();
  }
  function applyMesh(data){
    if(!ctx)return;
    mesh??=chengduRenderer(ctx,land);
    mesh.replace(data);terrain.request();
  }
  function cancelStroke(){
    const id=paintPointer;
    stroke=null;paintPointer=null;inspectPointer=null;lastCell=hover=-1;
    draft=stake=control=heading=press=flatDrag=null;revision++;
    roadBar.sync(false);
    if(id!==null&&world.hasPointerCapture(id))world.releasePointerCapture(id);
  }
  function setBuilding(enabled){
    if(enabled===building)return;
    if(enabled&&(pending||s.cities[town.id].f!==s.player||state?.status!=='playing'||!ready||!workerReady||level!=='街坊精算'||dlg.open||terrain?.moving))return;
    cancelStroke();
    building=enabled;tool=0;roadBar.show(false);
    post('building',{value:building});
    world.classList.remove('painting');
    renderMode();
    if(building){
      buildGroup='plan';townUI.scrollTop=0;s.selected=town.id;
      if(tab==='war')tab='city';
    }else{
      palette.clear();
      paint.clearRect(0,0,plots.width,plots.height);
    }
    draw.signature=null;
    refresh();draw();
  }
  function choose(k){
    if(!building||level!=='街坊精算')return;
    if(k!==0&&k!==10&&!groups[buildGroup].tools.includes(k))return;
    cancelStroke();
    palette.dismiss();tool=k;roadBar.show(isRoad(k));townUI.scrollTop=0;refresh();world.classList.toggle('painting',!!k);draw();
  }
  function switchGroup(id){
    if(!building||dlg.open||id===buildGroup||!Object.hasOwn(groups,id))return;
    buildGroup=id;
    // Dropping pointer capture also cancels a drag started in another group.
    choose(0);
  }
  groupTabs.addEventListener('keydown',e=>{
    const ids=Object.keys(groups),index=ids.indexOf(buildGroup);
    const next={ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:ids.length-1}[e.key];
    if(next===undefined)return;
    e.preventDefault();
    switchGroup(ids[(next+ids.length)%ids.length]);
    $('#build-'+buildGroup).focus({preventScroll:true});
  });
  function overviewWidth(){
    const {aspect,h}=ctx.size();
    const compact=Math.max(0,Math.min(1,(475-h)/160));
    const across=Math.max(.32,town.w*1.216);
    const height=Math.max(.36,town.d*1.397)*(1+compact*.21);
    return Math.max(across,Math.min(Math.max(4.15,across*1.9,height*1.6),height*aspect));
  }
  function home(duration=0){
    focusSite=null;east=south=0;
    if(!ctx){fallbackScale=1;draw();return}
    const {aspect,h}=ctx.size();
    // On a short display keep the gate row above the two toolbar rows.
    // Use the same home pose in both modes so switching tools never pans.
    const compact=Math.max(0,Math.min(1,(475-h)/160));
    const short=Math.max(0,Math.min(1,(445-h)/48))+Math.max(0,(310-h)/70);
    // On a roomy display frame the whole north suburb with a lower
    // raking angle. Preserve the construction grid on short and narrow
    // screens and the original overhead framing in plan view.
    const room=flat?0:Math.min(1,Math.max(0,(aspect-1.06)*3),Math.max(0,(h-490)/148));
    // At a shallow angle the two near corners spread past the toolbar
    // and sidebar. Keep their clearance even at intermediate aspect ratios.
    const span=Math.min(4.15,aspect*(1.035+compact*.23));
    const width=Math.max(1.24+.16*room,span*(1.-.292*room));
    const pose=area==='overview'?
      {...cityLoc(0,town.d*(44+compact*41)),width:overviewWidth(),yaw:angle+.047,elevation:flat?1.56:1.09}:
      {...loc(11,8.9+compact*.86+short*.84+room*1.94),width,
        yaw:angle+land.angle+.08+room*.133,elevation:flat?1.56:.88-.267*room};
    terrain.glide(pose,duration);
  }
  function findVacancy(){
    if(!building||!state.stats.vacant)return;
    const n=land.vacant.length;
    for(let i=0;i<n;i++){
      lastSite=(lastSite+1)%n;
      const o=land.vacant[lastSite];
      if(state.grid[o.id])continue;
      cancelStroke();area='overview';focusSite=o;
      layerStrip();
      if(isRoad(tool)||tool===10)choose(0);
      tab='city';s.selected=town.id;hover=o.id;
      if(ctx){
        terrain.glide({...cityLoc(o.x,o.z+6),width:Math.min(.45,Math.max(.173,ctx.size().aspect*.191)),
          yaw:angle+.043,elevation:flat?1.56:1.075},0);
        terrain.sync(s,'terrain');
      }else fallbackScale=6;
      refresh();draw();return;
    }
  }
  function locatePlan(i,zone,road=null){
    const urban=i!=null&&infill(i),segment=road!=null&&state.roads[road];
    const funded=segment?segment.due:state.builds.some(b=>b.i===i);
    s.selected=town.id;
    command(urban?'overview':'local');
    setBuilding(!funded);
    if(i==null&&!segment){switchGroup('plan');choose(zone);return}
    choose(0);
    const curves=roadAtlas.curves;
    const path=segment&&curves.shape(segment.a,segment.b,segment.controls,road,segment.k||1);
    const q=path?curves.pose(path,path.len/2):urban?inside.get(i):extraParcel(i)||land.point(i%land.width,Math.floor(i/land.width));
    if(ctx){
      const aspect=ctx.size().aspect;
      const width=path?Math.max(.28,path.len*.0016*Math.max(1,aspect)):Math.min(.56,Math.max(.17,aspect*.226));
      terrain.glide({...cityLoc(q.x,q.z+8),width,
        yaw:angle+(urban?0:land.angle)+.06,elevation:flat?1.56:.92},0);
    }else{
      if(urban)focusSite=q;
      else{const v=land.local(q.x,q.z);east=v.x-11;south=v.y-7}
      fallbackScale=2.5;
    }
    hover=i??-1;revision++;refresh();draw();
  }
  // Changing cities is a single transaction, including the terrain survey.
  // Don't let a late drag, household request or pointer-up reach another city.
  function change(type,id,place,params={}){
    releaseColumn();hud.hide();setBuilding(false);cancelStroke();
    if(dlg.open)dlg.close();
    pending={id,place};atlas.setAttribute('aria-busy','true');
    post(type,{id,elevation:elevation(id),...params});
  }
  function enterCity(id,place='local'){
    if(!state||pending||s.cities[id]?.f!==s.player)return;
    if(town.id===id){s.selected=id;command(place);return}
    change('switch',id,place);
  }
  function restart(player,difficulty,scenarioId,save,id=G.scenario(scenarioId).factions[player].home){
    change('reset',id,'local',{player,difficulty,scenarioId,save,seed:Date.now()>>>0});
  }
  function selectLive(id,locate=false){
    if(!state||!s.cities[id]||pending)return;
    setBuilding(false);
    releaseColumn();
    const repeated=id===s.selected&&tab==='war'&&area==='map';
    if(repeated&&s.cities[id].f===s.player){enterCity(id);return}
    foldCity(false);s.selected=id;tab='war';
    // An intelligence report can refer to a distant province beyond the
    // overview, or behind the mobile toolbar. Centre the reported city.
    if(locate){area='map';focusSite=null;layerStrip()}
    else if(id!==town.id&&area!=='map'){command('map');return}
    refresh();updateMarkers();
    if(ctx&&area==='map'&&(locate||marks.children[id].hidden)){
      const {x,z}=ctx.geo.towns[id];
      const width=locate?Math.max(300,Math.min(760,ctx.size().aspect*390)):Math.max(180,Math.min(ctx.view.width,680));
      terrain.glide({x,z,width,elevation:1.14,yaw:0},480);
    }else if(!ctx&&locate){draw();zoom=4;centerCity()}
  }
  window.liveSelect=selectLive;
  const convoy=document.createElement('aside');
  convoy.id='live-march';convoy.className='framed';convoy.hidden=true;atlas.append(convoy);
  function releaseColumn(){
    if(s.follow)post('escort',{mid:0});
    s.follow=s.tracked=null;convoy.hidden=true;draw.key=null;
  }
  world.addEventListener('detachcolumn',releaseColumn);
  function marchInfo(){
    const army=state.armies.find(a=>a.mid===s.tracked);
    if(!army){releaseColumn();return}
    const name=G.officers[army.hero]?.name||'随军校尉';
    const lead=s.cities[army.from].name+' → '+s.cities[army.to].name;
    convoy.hidden=false;
    fill(convoy,emblem(army.f)+'<div><b>'+lead+'</b><small>'+name+' · '+fmt(army.n)+'人 · '+G.remaining(s,army)+'</small></div>'+
      (s.follow?(state.speed>0&&state.speed<1?button('restorePace','缓行中','march-slow'):button('advanceColumn','缓行')):
        !state.speed?button('advanceColumn','继续行军'):'')+
      (ctx?button('follow',s.follow?'全程':'随军'):'')+button('closeColumn',icon('close')));
    convoy.style.setProperty('--progress',100*G.progress(s,army)+'%');
    const pace=convoy.querySelector('.march-slow');
    if(pace)pace.title='随军缓行 · 点击恢复原倍速';
    convoy.lastChild.setAttribute('aria-label','收起行军');
  }
  function followColumn(mid){
    const m=state.armies.find(a=>a.mid===mid);
    if(!m||!ctx)return;
    setBuilding(false);s.follow=s.tracked=mid;
    post('escort',{mid});
    area='map';tab='war';s.selected=m.to;
    const line=ctx.geo.track(m.from,m.to),p=HanColumns.position(ctx.geo,s,m);
    const yaw=p.angle+(m.from===line.a?0:Math.PI)+1.02;
    terrain.glide({x:p.x,z:p.z,width:.076,yaw,elevation:.43},0);
    draw.key=null;refresh();updateMarkers();marchInfo();
  }
  function showRoute(index){
    const m=state.armies[index];
    if(!m)return;
    setBuilding(false);foldCity(false);
    if(s.follow)post('escort',{mid:0});
    s.follow=null;s.tracked=m.mid;marchInfo();
    area='map';s.selected=m.to;tab='war';refresh();updateMarkers();
    if(!ctx){draw();zoom=3;centerCity();flatRoutes();return}
    const road=ctx.geo.track(m.from,m.to),{aspect}=ctx.size();
    const width=Math.max(48,1.6*(road.right-road.left),1.65*aspect*(road.bottom-road.top));
    terrain.glide({x:(road.left+road.right)/2,z:(road.top+road.bottom)/2,width,yaw:0,elevation:1.16},610);
  }
  function info(i){
    const k=state.grid[i],st=state.stats;
    const parcel=inside.get(i);
    if(i>=inside.first){
      const o=parcel;
      const detail=o.type==='ward'?row('院落',o.courts+' 处')+row('临街商铺',o.shops+' 处'):
        o.type==='street'?row('路宽',o.width.toFixed(1)+' 米')+row('街长',Math.round(o.length)+' 米'):
        o.usage?row('用途',o.usage):'';
      modal(town.name+' · '+o.label,detail+'<p>城内已有街巷、院落和地标均受保护，不能拆除。</p>');
      return;
    }
    if(!k){
      if(building&&parcel)toast(parcel.label+' 可补建，选中工具后点击金框。');
      return;
    }
    if(state.civic?.plots.includes(i)){
      const choice=rules.propose(state,st,state.civic,state.survey);
      const order=choice.queue.concat(choice.blocked).find(x=>x.i===i);
      modal(rules.title(k)+' · 规划中',row('工费','尚未支取')+
        row('拟办',order?.reason||tools[order?.k||k].name)+'<p>'+order.why+'。动工前可免费撤回。</p>',
        button('unzone:'+i,'撤回规划','plain')+button('council:land','查看营造图','gold confirm'));
      return;
    }
    if(k===2&&state.live[i]){post('household',{i});return}
    const t=tools[k],build=state.builds.find(b=>b.i===i),short=st.short.includes(i);
    const status=build?'施工中，剩余 '+(build.due-state.day)+' 日':!state.live[i]?'道路中断，暂时停用':
      short?'缺少'+t.job+'，暂时停用':parcel?'接入城内街道':'已接入道路';
    const people=({3:['商贩',st.merchants],4:['农民',st.farmers],5:['军籍',st.serving]})[k];
    const extra=(parcel?row('保护状态','城内不可拆'):'')+
      (people?row('全城'+people[0],fmt(people[1])+' 人'):'')+
      (k===11?row('本井供水',(st.byWell[i]?.length||0)+' / 4 坊'):'')+
      (t.crew?row('本处'+t.job,(state.live[i]&&!short?t.crew:0)+' / '+t.crew+' 人'):'');
    record(k,(parcel?parcel.label:extraParcel(i)?'沿路 '+(i-innerStart-land.vacant.length+1)+' 号地':suburb+' '+(i+1)+' 号地')+' · '+status,extra);
  }
  function record(k,status='',extra=''){
    const t=tools[k],st=state.stats;
    if(!t?.group)return;
    const offline=st.placed[k]-st.counts[k]-st.pending[k]-st.planned[k],vacant=st.counts[k]-st.ops[k];
    const detail=(st.planned[k]?row('留地',st.planned[k]+' 处'):'')+(st.pending[k]?row('在建',st.pending[k]+' 处'):'')+(offline?row('道路中断',offline+' 处'):'')+
      (vacant?row('缺人停用',vacant+' 处，需 '+t.job+' '+vacant*t.crew+' 人'):'');
    const header='<div class="l-record">'+model(k)+'<div><h3>'+groups[t.group].name+' · '+t.name+'</h3><p>'+t.hint+'</p></div></div>';
    modal(town.name+' · '+t.name,header+(status?'<p>'+status+'</p>':'')+extra+row('全城在用 / 已设',st.ops[k]+' / '+st.placed[k])+detail+
      (t.crew?row('每处维护',t.upkeep+' 金 / 旬'):'')+'<p>'+t.detail+'</p>',
      button('ledger','经营簿','plain')+([25,28].includes(k)?button('affairs','前往政务','gold confirm'):''));
  }
  function silkAdvice(){
    const st=state.stats;
    if(!st.ops[16]&&state.silk<2)return '在农桑组种桑园，供给锦坊生丝';
    if(!st.ops[19])return '在工商组建锦坊，生丝可织成'+product;
    if(!st.merchants)return '市肆缺少商贩，暂时无法售锦';
    if(st.woven+state.brocade>st.demand)return '销路不足，增建市亭或邸店';
    if(st.silk+state.silk<st.ops[19]*12)return '织工等丝，补建桑园提高产量';
    return product+'每匹 '+st.unitPrice+' 金，每旬可销 '+st.demand+' 匹';
  }
  function ledger(){
    const st=state.stats,a=st.ops;
    const box=(title,body)=>'<section><h3>'+title+'</h3>'+body+'</section>';
    modal(town.name+' · 经营簿','<p class="l-intro">按当前人手与库存估算下一旬。每日收粮，每十日结算金钱与'+product+'。</p><div class="l-accounts">'+
      box('府库　'+sign(st.trade)+' 金',row('商税 / 户税',st.business+' / '+st.poll)+row(product+'收入',st.revenue+' 金')+
        row('军饷 / 设施维护',st.salary+' / '+st.expenses)+row('学舍节省',st.saved+' 金'))+
      box('民粮　'+sign(st.net)+' 份',row('灌溉农民',st.wet+' / '+st.farmers)+row('碓坊加工',sign(st.milled)+' 份')+
        row('义仓存粮',fmt(state.reserve)+' / '+fmt(st.reserveMax))+
        (st.winterReserve?row('预计冬粮缺口',fmt(st.winterReserve)+' 份'):'')+
        (st.shipmentLimit?row('军输前留粮',fmt(st.shipmentHold)+' 份'):'')+
        row('每旬自动拨军粮','至多 '+fmt(st.shipmentLimit)+' 份'))+
      box(product+'　'+st.unitPrice+' 金 / 匹',row('存丝 / 存锦',state.silk+' 束 / '+state.brocade+' 匹')+
        row('产丝 / 织造',st.silk+' 束 / '+st.woven+' 匹')+row('售出 / 销路',st.sales+' / '+st.demand+' 匹')+
        '<small>'+silkAdvice()+'</small>')+
      box('民政与军备',row('开户安置',st.settle+' 人 / 五日')+row('军械存量',state.arms+' 套')+
        row('治安 / 商税系数',st.order+' / '+st.marketRate+'%')+row('招募 / 训练期',st.batch+' 人 / '+st.drill+' 日'))+
      '</div><h3>全城设施 · 在用 / 已设</h3><div class="l-inventory">'+
      tools.filter(t=>t.crew&&st.placed[t.id]).map(t=>button('record:'+t.id,model(t.id)+'<span>'+t.name+'<small>'+
        a[t.id]+' / '+st.placed[t.id]+'</small></span>',a[t.id]<st.placed[t.id]?'partial':'')).join('')+
      '</div><p class="l-intro">含留地、在建、断路和缺人的设施。粮食结余未扣义仓收储和转运。</p>',button('council:report','查本旬收支','gold confirm'),'l-book');
  }
  function appoint(){
    const st=state.stats;
    if(!st.ops[28])return;
    const rows=advisors.map((o,i)=>{
      const person=state.candidates[i],current=st.advisor===i;
      if(!person&&!st.advisor)return '';
      const id=person?town.name+' '+String(person.id).padStart(4,'0'):'';
      return '<button class="l-officer" data-live="advisor:'+i+'" '+(current||o.cost>state.gold?'disabled':'')+'>'+
        '<span><b>'+o.title+'</b> '+(person?person.name+'　'+id:'')+'<small>'+o.hint+'</small></span>'+
        '<strong>'+(current?'在任':!i?'卸任':o.cost+' 金')+'</strong></button>';
    });
    modal('招贤馆 · 选任主事','<p>从本城户籍中选任一人。每次聘任花费 60 金，任期内持续生效。</p>'+
      '<div class="l-candidates">'+rows.slice(1).join('')+rows[0]+'</div>');
  }
  function confirmParcel(i){
    const warning=inside.blocked(i,isRoad(tool)?1:tool,state.grid);
    if(warning){toast(warning);return}
    if(blockedTool(tool)){toast(blockedTool(tool));return}
    const parcel=inside.get(i);
    const use=rules.uses[tool];
    const plan=use?row('可设',use.types.map(k=>tools[k].name).join('、'))+'<p>太守按城令与需求选定设施，再核算工料。</p>':
      row('预计造价',state.costs[tool]+' 金')+row('工期',state.days[tool]+' 日')+
      (tools[tool].crew?row('用人 / 每旬维护',tools[tool].crew+' 人 / '+tools[tool].upkeep+' 金'):'')+
      (tool===11?row('预计供水',waterAdvice(state.waterPreview[i])):'')+'<p>'+tools[tool].detail+'</p>';
    modal('规划'+rules.title(tool)+' · '+parcel.label,
      row('接入道路','城内街巷')+plan+
      '<p class="warn">开工前可免费撤回。城内地块开工后受保护，不可拆改。</p>',
      cancel()+button('infill:'+i,'确认规划','gold confirm'));
  }
  function command(value){
    if(!state||pending)return;
    const [cmd,arg]=value.split(':'),n=+arg;
    if(cmd==='column'){followColumn(n);return}
    if(cmd==='follow'){
      if(s.follow)showRoute(state.armies.findIndex(a=>a.mid===s.follow));
      else followColumn(s.tracked);
      return;
    }
    if(cmd==='closeColumn'){
      const close=!!s.follow;
      releaseColumn();
      if(close)command('map');
      return;
    }
    if(cmd==='restorePace'){post('escort',{mid:0});return}
    if(cmd==='advanceColumn'){
      if(s.follow)post('escort',{mid:s.follow,resume:true});
      else post('speed',{value:1});
      return;
    }
    if(['map','overview','local'].includes(cmd)){
      releaseColumn();
      if(cmd!=='map'&&s.selected!==town.id&&s.cities[s.selected].f===s.player){
        enterCity(s.selected,cmd);return;
      }
      area=cmd;focusSite=null;
      if(cmd==='map')setBuilding(false);
      else if(building)choose(0);
      layerStrip();
    }
    if(cmd==='glance'){
      if(paintPointer!==null||inspectPointer!==null)interrupt();
      hud.toggle(arg);return;
    }
    if(cmd==='dismiss'){hud.hide(true);return}
    if(cmd==='pursue'){
      hud.hide(true);
      if(arg==='ledger')ledger();
      else{
        foldCity(false);s.selected=town.id;command('tab:'+arg);
        tabs.querySelector('[data-live="tab:'+arg+'"]').focus({preventScroll:true});
      }
      return;
    }
    hud.hide();
    if(cmd==='log')hud.readNews();
    if(council.command(cmd,arg)||realm.command(cmd,arg))return;
    if(cmd==='ports'&&!ctx)return;
    if(cmd==='visit'||cmd==='scenery'||cmd==='vistas'||cmd==='ports'){
      if(dlg.open)dlg.close();
      setBuilding(false);
      if(!ctx){
        fallbackGeo??=HanWorld.create();
        gazetteer();return;
      }
      if(!sightseeing)sight();
      if(cmd==='visit')gazetteer();
      if(cmd==='vistas')landmarks();
      if(cmd==='ports')portDirectory();
      return;
    }
    if(cmd==='fold')foldCity(!document.body.classList.contains('city-folded'));
    if(cmd==='prepare'&&tools[n]?.group){
      if(level!=='街坊精算')command('local');
      setBuilding(true);
      if(building){
        switchGroup(tools[n].group);choose(n);
        pane.querySelector('#info-issue').open=false;
      }else toast('请先回到街坊近景，再选择建造');
    }
    if(cmd==='speed')post('speed',{value:n});
    if(cmd==='normal'||cmd==='build')setBuilding(cmd==='build');
    if(cmd==='finish'){
      setBuilding(false);normalButton.focus({preventScroll:true});
    }
    if(cmd==='group')switchGroup(arg);
    if(cmd==='tool')choose(tool===n?0:n);
    if(cmd==='road'&&building&&isRoad(tool)){
      if(arg==='undo')undoPoint();
      else{
        if(arg!=='chain'&&arg!=='magnet')cancelStroke();
        roadBar.select(arg);roadBar.sync(!!stake);
        revision++;refresh();draw();
      }
    }
    if(cmd==='local'||cmd==='overview'){
      tab='city';s.selected=town.id;home();updateMarkers();refresh();draw();
    }
    if(cmd==='vacant')findVacancy();
    if(cmd==='infill'&&building&&dlg.open&&infill(n)&&tool>1&&!isRoad(tool)&&tools[tool]?.group){
      dlg.close();visibility();post('plan',{k:tool,ids:[n]});
    }
    if(cmd==='map'){
      foldCity(false);tab='war';updateMarkers();
      if(ctx)terrain.reset(true);
      refresh();draw();
    }
    if(cmd==='top'){if(area==='map')scale(0);else{flat=!flat;home()}}
    if(cmd==='in'||cmd==='out'){
      // Match the closer opening view with reciprocal button steps.
      // Wheel and pinch keep their continuous sensitivity.
      if(ctx)terrain.zoom(cmd==='in'?2/3:1.5);
      else if(area==='map')scale(cmd==='in'?1.5:-1.5);
      else{fallbackScale=cmd==='in'?Math.min(7,fallbackScale*1.35):Math.max(1,fallbackScale/1.35);if(fallbackScale===1)focusSite=null;draw()}
    }
    if(cmd==='tab'){
      townUI.scrollTop=0;tab=arg;
      if(arg!=='war'){
        if(s.selected!==town.id&&s.cities[s.selected].f===s.player){enterCity(s.selected,'local');pending.tab=arg;return}
        if(s.selected!==town.id){s.selected=town.id;updateMarkers()}
      }else setBuilding(false);
      refresh();
    }
    if(cmd==='policy'||cmd==='advisor'){
      if(dlg.open)dlg.close();
      post(cmd,{id:n});
    }
    if(cmd==='affairs'){dlg.close();command('tab:affairs')}
    if(cmd==='ledger')ledger();
    if(cmd==='record')record(n);
    if(cmd==='appoint')appoint();
    if(cmd==='resume')dlg.close();
    if(cmd==='help')modal('天下战役 · 经营指南',
      '<h3>调度天下</h3><p>点左上角城名或按 G 打开城邑簿。用 [ 和 ] 轮换己方城邑。按 M 俯瞰天下，点城名查看军情，再点己方城名进入经营。攻下敌城后可接管其产业。可从菜单新开战役或手动存读档。</p>'+
      '<h3>各地天气</h3><p>天下图上，城名旁的图标表示当地天气。选中城池，点左上角天气牌看风向、风速和未来一天的预报，也可收起云层与天气图标。按 H 观景后，点「天气」试看雨雪和风沙，退出即恢复。</p>'+
      '<h3>选将与留守</h3><p>可派本城太守、驻将或校尉领兵。太守离城后职位空缺，由统率最高的驻将守城，无驻将时由校尉留守。武将在途不能调任或领第二支军。进驻友城或攻下敌城后可在「武将」中任命太守。</p>'+
      '<h3>随军行进</h3><p>出兵后镜头会展开路线。点军旗或「随军」跟着队伍走，点「全程」看沿途进度。在「天下」点行军可追踪任意队伍。暂停时可点「继续行军」恢复时间。</p>'+
      '<p>出征时的自动胜算按当前守军估算，抵达后按实际军情重算。部署时可选择开战、自动结算或撤退。亲自指挥时，包抄、阵型与战法都会影响战果。</p>'+
      '<h3>阵前单挑</h3><p>双方亲骑在场时，点「单挑」或按 J 让主将出阵。每战至多单挑一次，胜方士气加 3，败方减 3。拒战无惩罚。</p>'+
      '<p>突刺克虚晃，架枪克突刺，虚晃克架枪。金色区间按 F 发力，中间亮带效果更强。发力成功，下一合可接一招。架枪接突刺能追击，虚晃接架枪能卸力，突刺接虚晃能破气。第二合起，选招前按 R 启用或撤回绝技，双方各限一次。</p>'+
      '<p>战果页按 P 回放，点时间轴两侧的动作名定格。按 C 拆招，点「试演」看换招的结果。想先练手，可在<a href="?duel=1#演武" target="_blank" rel="noopener">天水演武</a>按 G 点将、T 练招，也可以直接<a href="?duel=1&amp;hero=赵云&amp;foe=张郃&amp;train=skill#演武" target="_blank" rel="noopener">试练赵云的回马枪</a>。</p>'+
      '<h3>开局与时令</h3><p>从菜单进入「新开战役」，先选年代，再选独立势力。各军自行出兵，可分别议和。</p><p>常速每 2 秒推进 1 小时，零点结算每日收支。点日期查看剧本、收税、募兵和换季时间。点府库、民粮、人口或驻军可查明细，时间继续推进。按空格暂停或继续，点倍速切换流速。</p>'+
      '<h3>先颁城令，再看旬报</h3><p>在己方城池按 V，选方略、用地、工费、粮令和兵役。选「官吏择地」可让太守自行寻地。选「依图营造」只审办你划出的地块。选择「颁令并推至旬报」，到下个旬末会自动暂停，途中仍可改速或暂停。</p>'+
      '<p>城令可以颁给本城、同州或全部辖城。「辖城总览」汇总最近一旬账本，点「待解」查缺粮、断路和工费不足等问题。选择城名就能单独改令。</p>'+
      '<h3>规划用地</h3><p>在「营造规划」选用途，再点临街的十字，可一次选多处。也可按 B 在实景划区、规划道路和公共设施。官吏每日核定需求、用人和府库。开工才支钱，未开工可在工役簿免费撤回。按 Esc 退出规划。</p>'+
      '<h3>修路与临街选址</h3><p>放大到己方城郊，在「道路」选路种。卡片标出路宽、相对街道的通行速度和每 48 米造价。路长至少 8 米，按预览米数结算。避开水面、旧城与已有建筑。金色虚线是官道，两侧空地可划区。</p>'+
      '<p>直线可拖动或点选两端。弧线按起点、转向点、终点依次点选。连续曲线之后每点一次自动续接。连接线只需点选两条道路。右键或「撤点」撤回一步。按住 Alt 临时关闭吸附。点「查看」可比较路速，车马优先走用时短的路线。</p>'+
      '<p>沿路拖动可连续划区，公共设施逐处留地。先规划路，再划区。沿线工程须等道路建成并接通官道或城门后才会动工。点「查看」可平移地图或查道路通行情况。</p>'+
      '<h3>规划分组</h3>'+Object.values(groups).map(g=>row(g.name,g.tools.map(i=>rules.title(i)).join('、'))).join('')+
      '<p>切换分组会取消未提交的操作，回到「查看」。鼠标悬停或用 Tab 聚焦可预览工期和用人。数字键 1 到 5 对应本组从左到右的工具，再按一次取消选择。按 Esc 或点营造栏右侧的 × 退出规划。</p>'+
      '<h3>查看城情</h3><p>旬刻每格一天。点开民生中的提示，查看原因和施政建议。未颁令先划区，默认依图营造，每旬最多用 300 金，留库 300 金。地图右边的箭头可收起或展开城池栏。</p>'+
      '<h3>城内补建</h3><p>点「城郭」查看原有街坊。用地规划时，金框加号代表临街空地，点「城内空地」可逐处定位。城内已有道路，无须铺路。补建需要确认，开工后不可拆除或改建。</p>'+
      '<h3>一条支路解粮荒</h3><p>在「道路」中选街道，从下方横街接到'+secondGate+'。切换到「规划」，沿路划出农桑区，再颁「重农积谷」令。待支路修通，查看工役簿与旬报中的粮运变化。</p>'+
      '<h3>织锦与政务</h3><p>桑园产丝，锦坊织锦，商贩每旬售锦。建市亭和邸店可增销路。建县署后可在「政务」中调整赋税，建招贤馆后可选任一名本地人才。「经营簿」可查各项收支与缺员情况。</p>'+
      '<h3>以民养兵</h3><p>每旬十日。兵役可选休兵、守备、募勇。选择军输，每旬先留足两旬民粮，再给军仓转粮。常住 1,200 人，具备乡亭、足额住房和存粮，坚持 30 日立村。</p>'+
      '<h3>近看街坊，远看天下</h3><p>左键拖动平移，右键旋转，滚轮缩放。军务可调兵、出征。远景关闭街坊人车模拟，沿用同一套粮账。</p>'+
      '<h3>城外遗迹</h3><p>在天下舆图点「山川」或按 J 选择城外遗迹，点「史料」可查复原依据。拉近地图也可点棕色地名直接前往。</p>'+
      '<h3>港口观景</h3><p>在天下舆图点「港口」或按 K，选择商港、水寨、漕港、渔埠、渡港或海港。点船名近看各个泊位，按 P 留影、Esc 返回。观景不改变战役进度。</p>');
  }
  // A touch can open an inspection or confirmation on pointerup. The browser
  // may then target its synthetic click at the new dialog, including its
  // confirm button or backdrop. Only a fresh press may act on the dialog.
  let pressedMap=false;
  document.addEventListener('pointerdown',e=>{pressedMap=world.contains(e.target)},true);
  document.addEventListener('click',e=>{
    if(pressedMap&&e.detail&&dlg.open&&dlg.contains(e.target)){
      pressedMap=false;e.preventDefault();e.stopImmediatePropagation();return;
    }
    pressedMap=false;
    const b=e.target.closest('[data-live]');
    if(!b)return;
    e.stopPropagation();
    HanAudio.play('piece');
    // A mouse selection must not capture the next Space shortcut. Keyboard
    // focus still activates these buttons normally with Enter or Space.
    if(e.detail&&b.matches('#speeds button, #hud [aria-controls="h-detail"]'))b.blur();
    command(b.dataset.live);
  },true);
  document.addEventListener('keydown',e=>{
    if($('#game').inert||pending||dlg.open||!ready||!workerReady||e.repeat||e.ctrlKey||e.metaKey||e.altKey)return;
    if(sightseeing){
      if(e.code==='KeyH'||e.key==='Escape')sight();
      if(e.code==='KeyG'){e.preventDefault();scenicCities()}
      if(e.code==='KeyC')gazetteer();
      if(e.code==='KeyJ')landmarks();
      if(e.code==='KeyK')portDirectory();
      if(e.code==='KeyP')snap();
      return;
    }
    if(e.code==='KeyK'&&ctx){command('ports');return}
    if(e.code==='KeyV'){e.preventDefault();command('council:law');return}
    if(e.code==='KeyH'||e.code==='KeyC'||e.code==='KeyJ'){
      command(e.code==='KeyH'?'scenery':e.code==='KeyC'?'visit':'vistas');return;
    }
    if(e.key==='Escape'&&s.tracked){command('closeColumn');e.preventDefault();return}
    if(e.key==='Escape'&&hud.hide(true)){e.preventDefault();return}
    if(isRoad(tool)&&building&&e.code==='Backspace'){e.preventDefault();undoPoint();return}
    if(e.code==='Space'&&(townUI.contains(e.target)||e.target===fold||e.target.closest('#hud button:focus-visible,#weather button:focus-visible')))return;
    if(e.code==='Space'){e.preventDefault();command(state.speed?'speed:0':'advanceColumn')}
    if(building&&!e.isComposing&&!e.shiftKey&&/^[1-5]$/.test(e.key)){
      const k=groups[buildGroup].tools[Number(e.key)-1];
      if(k){e.preventDefault();command('tool:'+k)}
    }
    if(e.key.toLowerCase()==='b'){hud.hide();setBuilding(!building)}
    if(e.key==='Escape'){if(building)setBuilding(false);else command('menu')}
    if(e.code==='KeyM')command('map');
    if(e.code==='KeyG'){e.preventDefault();command('roster')}
    if(e.code==='BracketLeft'||e.code==='BracketRight')command('cycle:'+(e.code==='BracketLeft'?-1:1));
  });
  let wellFrame;
  const plain=p=>p&&({x:p.x,z:p.z});
  const style=()=>({mode:ruler.mode,control,heading});
  function anchorRoad(a,c=null,h=null){
    cancelStroke();
    stake=plain(a);control=plain(c);heading=plain(h);
    roadBar.sync(true);
    draft=field.preview(tool,stake,null,.2,style(),ruler.magnet,true);
    caption();draw();
  }
  function undoPoint(){
    if(control)anchorRoad(stake);
    else interrupt();
  }
  function preview(pos,alt=false){
    hover=pos.id??-1;draft=null;
    if(pos.p&&!urbanSite(press?.id)){
      const start=stake||press?.p;
      let end=start&&(isRoad(tool)||tool>=2&&tool<=5)?pos.p:null;
      if(isRoad(tool)&&end&&!stake&&roadAtlas.length(start,end)<.01)end=null;
      draft=field.preview(tool,start||pos.p,end,pos.limit,style(),ruler.magnet&&!alt,!!stake);
      if(draft?.o?.id!==undefined)hover=draft.o.id;
      if(draft?.items?.length){
        const fail=blockedTool(tool,draft.items.length);
        if(fail)draft.error=fail;
        if(tool===11&&hover===-1&&!draft.isolated&&!draft.error&&!wellFrame){
          wellFrame=requestAnimationFrame(()=>{
            wellFrame=null;
            if(tool===11&&draft?.o&&hover===-1&&!draft.isolated&&!draft.error)post('well',{a:draft.a,revision});
          });
        }
      }
    }
    revision++;caption();draw();
  }
  world.addEventListener('pointerdown',e=>{
    if(e.target.closest('.march-pin,.site-pin'))return;
    if(e.button===2&&(stake||press)){
      e.stopPropagation();e.preventDefault();undoPoint();return;
    }
    if(sightseeing||pending||!ready||!state||!field||dlg.open||e.button!==0||e.shiftKey||level!=='街坊精算')return;
    if(!e.isPrimary){interrupt();return}
    if(!building||!tool){
      inspectPointer=e.pointerId;
      if(!ctx&&area==='local'){
        e.stopPropagation();world.setPointerCapture(e.pointerId);moved=false;
        flatDrag={x:e.clientX,y:e.clientY,east,south};
      }
      return;
    }
    const pos=hit(e);
    if(!pos.p&&!urbanSite(pos.id))return;
    e.stopPropagation();e.preventDefault();world.setPointerCapture(e.pointerId);
    paintPointer=e.pointerId;press={...pos,x:e.clientX,y:e.clientY};
    if(urbanSite(pos.id)){stroke=new Set([pos.id]);lastCell=pos.id}
    preview(pos,e.altKey);
  });
  world.addEventListener('pointermove',e=>{
    if(flatDrag&&e.pointerId===inspectPointer&&e.buttons){
      const k=project(1,0).x-project(0,0).x;
      if(!moved&&Math.hypot(e.clientX-flatDrag.x,e.clientY-flatDrag.y)<4)return;
      moved=true;
      east=flatDrag.east-(e.clientX-flatDrag.x)/k;south=flatDrag.south-(e.clientY-flatDrag.y)/k;
      draw();
    }
    if(!building||!ready||!field||level!=='街坊精算'||(e.buttons||press)&&e.pointerId!==paintPointer)return;
    preview(hit(e),e.altKey);
  });
  world.addEventListener('pointerleave',()=>{
    if(press)return;
    if(draft||hover!==-1){draft=stake?field.preview(tool,stake,null,.2,style(),ruler.magnet,true):null;revision++;hover=-1;caption();draw()}
  });
  function interrupt(){
    cancelStroke();caption();draw();
  }
  for(const type of ['pointercancel','lostpointercapture'])world.addEventListener(type,e=>{
    if(e.pointerId===paintPointer||e.pointerId===inspectPointer)interrupt();
  });
  window.addEventListener('blur',interrupt);
  world.addEventListener('pointerup',e=>{
    if(press&&paintPointer===e.pointerId){
      const end=hit(e);
      if(building&&tool&&level==='街坊精算'&&!dlg.open&&!document.hidden&&
          world.contains(document.elementFromPoint(e.clientX,e.clientY))){
        if(stroke){
          if(lastCell===end.id)confirmParcel(end.id);
          else toast('城内须逐块补建，已取消本次拖动');
        }else if(end.p){
          const click=Math.hypot(e.clientX-press.x,e.clientY-press.y)<4;
          if(isRoad(tool)&&click&&!stake){
            const pin=field.preview(tool,press.p,null,press.limit,style(),ruler.magnet&&!e.altKey);
            if(pin.error){toast(pin.error);interrupt();return}
            anchorRoad(pin.a);return;
          }
          if(tool===10&&click===false&&roadAtlas.length(press.p,end.p)>10){
            interrupt();return;
          }
          preview(end,e.altKey);
          if(draft?.error){
            toast(draft.error);
            if(isRoad(tool)&&stake){anchorRoad(stake,control,heading);return}
          }
          else if(isRoad(tool)&&draft?.aiming){anchorRoad(draft.a,draft.b);return}
          else if(draft){
            post('plan',{k:tool,a:plain(draft.a),b:plain(draft.b),heights:draft.heights,style:draft.style});
            if(isRoad(tool)&&roadBar.continuous&&draft.l){
              const v=roadAtlas.curves.pose(draft.l,draft.l.len);
              anchorRoad(draft.b,null,ruler.mode==='free'?{x:v.dx,z:v.dz}:null);return;
            }
          }
        }else if(urbanSite(end.id))toast('旧城街巷受保护，请在城外施工');
      }
      interrupt();return;
    }
    if(e.pointerId!==inspectPointer)return;
    inspectPointer=null;flatDrag=null;
    if(!tool&&!moved&&e.button===0&&level==='街坊精算'&&!dlg.open){
      const {p,id,limit}=hit(e);
      if(id>=0){info(id);return}
      const q=p&&field.roadAt(p,limit);
      if(q){
        const l=q.l,custom=l.kind==='road',fixed=l.kind!=='lane'&&!custom;
        const detail=q.order?(q.due?'施工中，预计 '+(q.due-state.day)+' 日后通行。':'尚未开工。可先沿路划区，待通路后动工。'):
          fixed?'官道与城门通道长期开放。可在两侧的空地上划区、建设施或接出支路。':
          q.active?'已接入路网，沿街地块可以运作。':'尚未连通。接到官道或城门后，沿线地块即可运作。';
        modal(q.name,row('道路宽度',Math.round(l.width)+' 米')+row('通行速度',l.speed+' 倍')+(custom?row('路段长度',Math.round(roadAtlas.curves.whole(l).len)+' 米'):'')+
          row('通行',q.order?q.due?'在建':'已规划':q.active?'通路':'断路')+'<p>'+detail+'</p>',
          q.order?button('council:land','查看工役簿','gold confirm'):'');
      }
    }
  });
  function visibility(){
    const value=!document.body.classList.contains('playing')||document.hidden||dlg.open||!!sightseeing;
    if(value)interrupt();
    post('hidden',{value});
  }
  document.addEventListener('visibilitychange',visibility);
  world.addEventListener('sightchange',()=>{
    scoreScene();
    visibility();draw.key=null;
    if(!sightseeing)draw();
  });
  new MutationObserver(visibility).observe(dlg,{attributes:true,attributeFilter:['open']});
  new ResizeObserver(()=>{if(!ctx&&area==='map')setWorld();draw()}).observe(atlas);
  // A captured pointer no longer refers to the same parcel if the renderer changes.
  world.addEventListener('mapfallback',()=>{
    if(sightseeing)sight();
    releaseColumn();setBuilding(false);cancelStroke();
    ctx=null;delete s.visualFraction;fallbackScale=1;document.body.classList.add('no-volume');
    if(state)updateMarkers();
    draw();
  });
  world.addEventListener('maprestored',()=>{
    setBuilding(false);cancelStroke();
    ctx=terrain.ctx;setWorld();document.body.classList.remove('no-volume');
    if(scenery){applyMesh(scenery);mesh.walk(agents)}
    drawVillage.paper=drawVillage.data=null;
    terrain.resize();updateMarkers();draw();
  });
  function bookmark(){
    if(!pending&&state.status==='playing')visitBookmark(command);
  }
  worker.onerror=e=>{
    console.error(e.message);
    launch.fail('城邑模拟未能启动，请重新加载');
    firstUpdate();
  };
  worker.onmessage=e=>{
    const data=e.data;
    if(data.kernelReady!==undefined)return;
    if(data.rooms||data.forecast||data.audit){council.update(data);return}
    if(data.battleOnly){
      if(data.epoch!==state?.epoch)return;
      autoOK=write(key,data.save);
      state.battle=data.battle;battleUI.update(data.battle);return;
    }
    if(data.well){
      if(!pending&&data.epoch===state?.epoch&&data.revision===revision&&tool===11&&draft){
        draft.well=data.well;revision++;caption();draw();
      }
      return;
    }
    if(data.manual){
      dlg.close();toast(write(manual,data.manual)?'战役已存档':'无法写入本地存储');return;
    }
    if((data.household||data.agents)&&(pending||data.epoch!==state?.epoch))return;
    if(data.household){
      const people=data.household;
      const water=state.stats.watered.includes(data.i);
      modal((infill(data.i)?inside.get(data.i).label+' · 里坊':'里坊 '+(data.i+1))+' · '+people.length+' 人',
        '<p>'+town.name+'户籍 · '+(water?'已供水，96 住位':'80 住位，水井可增加 16 住位')+(infill(data.i)?' · 城内不可拆':'')+'</p>'+people.map(v=>row(town.name+' '+String(v.id).padStart(4,'0'),v.name+'　'+v.job)).join(''));
      return;
    }
    if(data.agents){
      agents=data.agents;
      if(ctx){mesh?.walk(agents);terrain.request()}else draw();
      return;
    }
    if(data.travel!==undefined){
      if(data.epoch!==state?.epoch||pending)return;
      s.fraction=data.travel;s.pulseAt=performance.now();
      if(ctx)terrain.request();
      else if(area==='map')flatRoutes();
      if(s.tracked){
        const m=state.armies.find(v=>v.mid===s.tracked);
        if(m)convoy.style.setProperty('--progress',100*G.progress(s,m)+'%');
      }
      return;
    }
    if(data.timeOnly){
      if(data.epoch!==state?.epoch||pending)return;
      state.hour=s.hour=data.hour;state.calendar=data.calendar;s.fraction=data.fraction;s.pulseAt=performance.now();
      if(s.tracked)marchInfo();
      autoOK=write(key,data.save);
      hud.update(state);
      if(state.reviewDay)council.progress(state);
      syncWeather();
      if(ctx&&!ctx.scenic){
        ctx.lighting.cycle(s.season,s.hour,s.speed);
        if(s.routes.length&&area==='map')terrain.labels();
        terrain.request();
      }else if(!ctx&&s.routes.length&&area==='map')flatRoutes();
      if(state.threats.length)refresh();
      return;
    }
    const geometry=data.mesh;delete data.mesh;
    const fresh=state&&data.epoch!==state.epoch;
    const inspect=fresh&&pending?.council&&pending.id===data.cityId;
    const notice=fresh&&pending?.notice,keepView=fresh&&pending?.place==='field';
    if(fresh||!state&&town.id!==data.cityId){
      clearTimeout(notifyTimer);$('#toasts').classList.remove('show');$('#toasts').textContent='';
      mesh?.dispose();mesh=scenery=null;
      mountLand(data.cityId);
      inside=focusSite=null;lastSite=-1;agents=[];fallbackScale=1;
      east=south=0;field=null;
      area=keepView?'local':pending?.place||'local';tab=pending?.tab||'city';
      pending=null;state=null;atlas.removeAttribute('aria-busy');
      level='街坊精算';set('detail',level);atlas.classList.remove('faraway');
      if(!ctx)setWorld();
      draw.key=draw.signature=draw.projection=drawVillage.data=null;
      draw.traffic=undefined;
      foldCity(false);townUI.scrollTop=0;
      for(const d of pane.querySelectorAll('details[open]'))d.open=false;
    }else if(pending&&data.msg&&data.cityId!==pending.id){
      pending=null;atlas.removeAttribute('aria-busy');
    }
    if(geometry?.levels)land.levels.set(geometry.levels);
    if(data.save){autoOK=write(key,data.save);delete data.save}
    const prior=state?.status;
    // Only acknowledge a successful construction in the current town.
    if(!fresh&&state&&data.builds?.length>state.builds.length)HanAudio.play('build');
    if(data.deployed)HanAudio.play('drums');
    state=Object.assign(state||{},data);
    if(data.battle)battleUI.update(data.battle);
    else if(battleUI.active){delete state.battle;battleUI.update(null);HanAudio.play('gong')}
    s.player=state.player;s.difficulty=state.difficulty;
    const yearChanged=s.year!==state.calendar.year;
    s.year=state.calendar.year;
    s.hour=state.hour;s.speed=state.speed;s.fraction=state.fraction;s.epoch=state.epoch;s.pulseAt=performance.now();
    if(s.scenarioId!==state.scenarioId){
      s.scenarioId=state.scenarioId;
      F.splice(0,F.length,...G.scenario(s.scenarioId).factions);
    }
    const movement=s.routes?.length||state.armies.length;
    const priorColumn=s.tracked&&s.routes?.find(m=>m.mid===s.tracked);
    s.routes=state.armies;s.campaignDay=state.day;
    const arrived=priorColumn&&!s.routes.some(m=>m.mid===s.tracked);
    const watched=arrived&&s.follow;
    if(s.tracked)marchInfo();
    let changed=!workerReady||fresh||yearChanged;
    state.cities.forEach(([troops,stock,f,morale,tax,wall,hero,appointed,stationed],i)=>{
      const c=s.cities[i];
      if(c.f!==f||c.troops!==troops||c.hero!==hero)changed=true;
      Object.assign(c,{troops,stock,f,morale,tax,wall,hero,appointed,stationed});
    });
    hud.update(state);council.works(state);
    if(geometry){
      field??=liveRoadUI(roadAtlas,land,ctx?.geo||fallbackGeo,fieldProject,rules);
      field.apply(state);
    }
    if(fresh&&ctx&&!keepView)home();
    if(geometry){draw.signature=null;scenery=geometry;agents=geometry.agents;if(ctx)applyMesh(geometry)}
    const season='春夏秋冬'[state.calendar.season];
    if(s.season!==season){s.season=season;changed=true}
    if(ctx&&!ctx.scenic)ctx.lighting.cycle(s.season,s.hour,s.speed);
    if(changed)updateMarkers();
    else{
      const skyChanged=syncWeather();
      if(movement&&area==='map'){
        if(ctx){terrain.labels();terrain.request()}else flatRoutes();
      }else if(skyChanged&&ctx)terrain.request();
    }
    refresh();draw();
    if(data.deployed&&!pending)showRoute(state.armies.findIndex(m=>m.mid===data.deployed));
    if(arrived&&!pending){
      if(watched&&ctx){
        const to=ctx.geo.towns[priorColumn.to];
        terrain.glide({x:to.x,z:to.z,width:54,yaw:0,elevation:1.18},410);
        updateMarkers();
      }
      const report=state.log.find(e=>e.day===state.day&&e.hour===state.hour&&[priorColumn.to,priorColumn.from].includes(e.id));
      toast(report?.msg||s.cities[priorColumn.to].name+'方向的行军已结束');
    }
    if(notice||data.msg)toast(notice||data.msg);
    council.update(data);
    if((data.reviewReady||inspect)&&!pending&&!dlg.open&&!battleUI.active&&state.status==='playing')
      council.open(inspect?'law':'report');
    if(!workerReady){
      workerReady=true;
      launch.put('worker');
      firstUpdate();
    }
    if(state.status!=='playing'){
      setBuilding(false);
      if(prior!==state.status)modal(state.status==='won'?'一统山河':'大势已去',
        '历经 '+state.day+' 日，'+F[s.player].name+'军'+(state.status==='won'?'收复天下城关。':'已无城池可守。'),
        button('load','读取存档','plain')+button('new','再开战役','gold confirm'));
    }else if(s.cities[town.id].f!==s.player&&!pending){
      const home=s.cities[F[s.player].home],next=home.f===s.player?home:s.cities.find(c=>c.f===s.player);
      if(next){
        enterCity(next.id);
        pending.notice=town.name+'失守，移驻'+next.name;
      }
    }
  };
  const marks=$('#towns');
  const weather=HanWeatherUI.install(atlas,world,marks,s);
  function syncWeather(){return weather.update(ctx,ctx?.geo||(fallbackGeo??=HanWorld.create()))}
  function flatRoutes(){
    const roads=$('#roads');
    if(!roads.querySelector('#r-paths')||flatRoutes.selected!==s.selected){
      const links=HanAtlas.fallback(world,fallbackGeo??=HanWorld.create(),s);
      roads.innerHTML=links+'<g id="r-paths"></g>';
      flatRoutes.selected=s.selected;
    }
    const {x,z,w:W,h:H}=HanAtlas.atlas,paths=$('#r-paths'),armies=s.routes||[];
    // Cache the polyline and pennant, then move only the formation on clock pulses.
    if(paths.armies!==armies){
      paths.armies=armies;
      paths.innerHTML=armies.map(m=>{
        const line=fallbackGeo.track(m.from,m.to);
        const path=line.pts.map(a=>1000*(a.x-x)/W+','+650*(a.z-z)/H).join(' ');
        const color=F[m.f].color;
        return '<g><polyline fill="none" points="'+path+'" stroke="#ffe6a2" stroke-width="1.5" stroke-dasharray="3 2"/>'+
          '<g><g fill="'+color+'" stroke="#ffe6a2" stroke-width=".6">'+
          Array.from({length:9},(_,i)=>'<circle cx="'+(i%3-1)*3+'" cy="'+(Math.floor(i/3)-1)*3.5+'" r="1.45"/>').join('')+
          '<path d="M-3 6 L0 10 3 6Z"/></g><path d="M0 0V-18L14 -17 11 -13 14 -8 0 -9" fill="'+color+'" stroke="#ffe6a2" stroke-width=".8"/>'+
          '<text x="2" y="-10" fill="#fff5c8" font-size="8">'+F[m.f].name+'</text></g></g>';
      }).join('');
    }
    armies.forEach((m,i)=>{
      const line=fallbackGeo.track(m.from,m.to),p=HanColumns.position(fallbackGeo,s,m);
      const marker=paths.children[i].lastElementChild;
      marker.setAttribute('transform','translate('+1000*(p.x-x)/W+' '+650*(p.z-z)/H+') scale('+1/Math.sqrt(zoom)+')');
      marker.firstElementChild.setAttribute('transform','rotate('+((line.a===m.from?0:180)-p.angle*180/Math.PI)+')');
    });
  }
  function updateMarkers(){
    if(!marks.children.length){
      marks.innerHTML=s.cities.map(c=>'<button class="town" style="left:'+c.x+'%;top:'+c.y+'%" data-live="select:'+c.id+
        '"><span class="town-art"><i class="fort"></i></span><span class="plaque"><i class="plaque-flag"></i><strong>'+
        c.name+'</strong>'+HanWeatherUI.icon('clear',8)+'<span></span></span></button>').join('');
    }
    for(const c of s.cities){
      const el=marks.children[c.id],active=c.id===s.selected,capital=F[c.f].home===c.id,near=G.neighbors[s.selected].includes(c.id);
      if(el.scenarioId!==s.scenarioId||el.f!==c.f||el.troops!==c.troops){
        el.scenarioId=s.scenarioId;
        if(el.f!==undefined)el.classList.remove('f'+el.f);
        el.classList.add('f'+c.f);el.f=c.f;el.troops=c.troops;
        el.querySelector('.plaque-flag').textContent=F[c.f].name;
        el.querySelector('.plaque span').textContent=fmt(c.troops);
        el.setAttribute('aria-label',c.name+'，'+F[c.f].name+'军，驻军 '+fmt(c.troops)+' 人');
      }
      el.classList.toggle('selected',active);el.classList.toggle('capital',capital);el.classList.toggle('near',near);
      el.setAttribute('aria-pressed',String(active));
      if(!ctx){
        el.hidden=false;
        el.classList.remove('silent');
        el.classList.toggle('r-pin',!capital&&!active&&!near);
        el.tabIndex=capital||active||near?0:-1;
        const rect=HanAtlas.atlas,t=G.atlas.places[c.id];
        el.style.left=(t.x-rect.x)*100/rect.w+'%';el.style.top=(t.z-rect.z)*100/rect.h+'%';
      }
    }
    syncWeather();
    if(ctx)terrain.sync(s,area==='map'&&!s.follow?'political':'terrain');
    else if(area==='map')flatRoutes();
  }
  // Survey the target town before sending the switch command. Restore the
  // camera's relief scale so a distant political view never distorts grades.
  function elevation(id=town.id){
    const geo=ctx?.geo||fallbackGeo;
    if(!geo)return;
    const t=G.atlas.places[id],l=id===town.id?land:chengduWorks(HanSites[id]);
    const a=t.angle*Math.PI/180,c=Math.cos(a),sn=Math.sin(a);
    const w=l.terrainWidth,h=l.terrainHeight,values=new Float32Array(w*h);
    geo.configure(t.x,t.z,1.2);
    const base=geo.surface(t.x,t.z);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const p=l.point((x-1)/2,(y-1)/2);
      values[y*w+x]=(geo.surface(t.x+.001*(p.x*c+p.z*sn),t.z+.001*(p.z*c-p.x*sn))-base)*1000;
    }
    if(ctx)geo.configure(ctx.view.x,ctx.view.z,ctx.view.width);
    return values;
  }
  await launch.yieldTask();
  terrain=await createTerrain(world,s,launch);
  if(terrain?.active){
    ctx=terrain.ctx;ray=new THREE.Vector3();
    const render=ctx.render;
    ctx.render=t=>{draw();render(t)};
    home();updateMarkers();
  }else{
    ctx=null;
    document.body.classList.add('no-volume');
    for(const name of ['world','slope','biome','materials','textures'])launch.put(name);
  }
  await launch.yieldTask();
  const survey=liveRoadSurvey(ctx?.geo||(fallbackGeo??=HanWorld.create()),ctx?.cities.plans);
  roadAtlas=liveRoads(survey,(ctx?.geo||fallbackGeo).shore);
  post('hidden',{value:true});
  post('init',{waitForField:true,cities:saveBase,links:G.neighbors,sites:HanSites,survey,officers:G.officers,save:previous,
    campaigns:{defaultId:G.defaultId,scenarios:G.scenarios,legacy:G.legacy},elevation:elevation()});
  await cityReady;
  if(launch.failed)return;
  // Apply the saved city and any direct scenic link while still covered.
  // Keep the simulation paused until the controls are available.
  terrain?.prepare();
  window.addEventListener('hashchange',bookmark);
  if(!battleUI.active)bookmark();
  await terrain?.firstFrame();
  ready=true;
  draw();
  if(!battleUI.active){
    if(!terrain?.active){launch.put('settlements');launch.put('lighting')}
    await launch.nextFrame();
    await launch.finish();
  }
  if(launch.failed)return;
  document.body.classList.add('playing');
  mapReady();
  visibility();
  scoreScene();
}
