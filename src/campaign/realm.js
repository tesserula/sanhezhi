// SPDX-License-Identifier: MPL-2.0
/* Strategic controls. The campaign Worker owns all city and army records.
 * The browser only selects a seat, presents estimates and submits commands. */
function liveRealm(helpers){
  'use strict';
  const {button,row,fill,book,rules,intel,getState,post,enter,select,route,reset,manual}=helpers;
  const bar=document.createElement('nav');
  bar.id='realm-bar';bar.className='framed';bar.hidden=true;bar.setAttribute('aria-label','天下军政');
  atlas.append(bar);
  const front=c=>G.neighbors[c.id].some(i=>s.cities[i].f!==c.f);
  const ownCities=f=>s.cities.filter(c=>c.f===f);
  const current=()=>s.cities[getState().cityId];
  const general=(id,other='守城校尉')=>G.officers[id]?.name||other;
  const duels=battleDuel(),{armory}=duelChoreography();
  const profiles=new Map();
  function profile(id,unit='a3'){
    // Unnamed deputies on opposite sides carry different polearms.
    const key=id>=0?id:unit;
    if(!profiles.has(key)){
      const o=G.officers[id]||book.combat.deputy;
      const fighter=duels.profile(o),weapon=battleRegalia({hero:id,name:o.name,unit}).weapon;
      const art=armory(weapon).arts[duels.style({...o,...fighter})];
      profiles.set(key,{...fighter,art,weapon});
    }
    return profiles.get(key);
  }
  const guard=(city,except=-1)=>general(book.combat.leader(city,except));
  const heading=c=>emblem(c.f)+'<b>'+c.name+'</b>';
  const home=id=>button('enter:'+id,art(8)+'经营'+s.cities[id].name,'march r-enter');
  const tab=(cmd,name,active)=>'<button data-live="'+cmd+'" aria-pressed="'+active+'">'+name+'</button>';
  function update(map){
    bar.hidden=!map;
    if(!map)return;
    const st=getState();
    const tally=F.map((f,i)=>ownCities(i).length);
    const report=st.armies.filter(m=>m.f===s.player||s.cities[m.to].f===s.player);
    const overview=F.length>3?
      button('roster:'+s.player,emblem(s.player)+'<b>'+tally[s.player]+' 城</b>')+button('diplomacy',tally.filter(Boolean).length+' 家'):
      F.map((f,i)=>button('roster:'+i,emblem(i)+'<b>'+tally[i]+'</b>')).join('');
    fill(bar,button('roster',art(8)+'城邑','r-index')+
      '<div class="r-territory"><div>'+overview+'</div>'+
      '<div class="r-fronts">'+tally.map((n,i)=>n?'<i class="f'+i+'" style="flex:'+n+'"></i>':'').join('')+'</div></div>'+
      button('armies',art(9)+'行军'+(report.length?'<b>'+report.length+'</b>':''))+
      button('governors',art(12)+'武将')+button('diplomacy',art(14)+'外交'));
  }
  function war(c,st,foldout,line,meter){
    const mine=c.f===s.player,here=c.id===st.cityId;
    const origins=G.neighbors[c.id].filter(i=>s.cities[i].f===s.player);
    const info=st.provinces[c.id];
    const arrivals=st.armies.filter(m=>m.from===c.id||m.to===c.id);
    const makeButton=(i)=>button('select:'+i,(G.crossesSea(c.id,i)?'渡海 · ':'')+s.cities[i].name,s.cities[i].f!==s.player?'hostile':'');
    const title=mine?'<div class="l-title">'+c.name+'军情 <small>'+F[c.f].name+'军 · '+(front(c)?'前线':'腹地')+'</small></div>':
      intel.local(c,st,front(c));
    return title+
      (mine&&(!here||atlas.classList.contains('faraway'))?home(c.id):'')+
      row('守将',guard(c)+(mine&&c.stationed.length?' · 驻将 '+c.stationed.length+' 人':''))+
      row('驻军',fmt(c.troops)+' 人')+row('军仓',fmt(st.cities[c.id][1])+' 份')+
      meter('士气',c.morale,'#dbab72')+meter('城防',c.wall,'#88b6d9')+
      (mine&&here?foldout('arms',line(6,'军械',st.arms+' 套'),row('每批训练',st.stats.batch+' 人 · '+st.stats.drill+' 日')+
        row('本城出兵','省 '+info.stable+' 日 · 节粮 '+info.depot*20+'%')+
        button('council:law','议定军输与兵役','l-ledger')+button('governors','查看驻将与任免','l-ledger')):'')+
      foldout('neighbors',line(15,'邻城',G.neighbors[c.id].length+' 座'),
        '<div class="l-links">'+G.neighbors[c.id].map(makeButton).join('')+'</div>')+
      (mine?button('send','调兵 / 出征','march'):origins.length?button('attack:'+c.id,'进攻'+c.name,'march'):
        '<p class="l-tip">尚无相邻的己方城池。先夺取一座邻城。</p>')+
      (arrivals.length?button('armies',art(9)+'途经本城 '+arrivals.length+' 支','l-ledger'):'')+
      '<div class="r-links">'+button('roster','城邑簿','plain')+button('diplomacy','外交','plain')+'</div>';
  }

  function roster(faction=s.player){
    const st=getState();
    let owner=faction,by='all',area='';
    const areas={'西域与中亚':['西域','中亚'],'印度及周边':['犍陀罗','天竺'],'中东':['安息','大秦'],'半岛与列岛':['海东','三韩','倭地']};
    modal('天下城邑','<div class="r-find"><div id="realm-filter"></div>'+
      '<label>'+icon('focus')+'<input id="realm-search" type="search" placeholder="城名、地区或武将" aria-label="搜索城邑" maxlength="40"></label></div>'+
      '<div class="r-sort"><div id="realm-by"></div><small id="realm-count"></small></div>'+
      '<section id="realm-cities" aria-label="城池列表"></section>','','wide realm-book');
    const search=$('#realm-search'),list=$('#realm-cities');
    const counts=F.map((_,i)=>ownCities(i).length);
    const threats=new Set(st.threats.map(i=>st.armies[i].to));
    const many=F.length>4;
    if(many){
      $('#realm-filter').innerHTML='<select aria-label="按势力筛选城池">'+[s.player,...F.map((_,i)=>i).filter(i=>i!==s.player),-1].map(i=>
        '<option value="'+i+'">'+(i<0?'全图 '+s.cities.length:(i===s.player?'我军 · ':'')+F[i].lord+' '+counts[i]+' 城')+'</option>').join('')+
        '<optgroup label="按地区">'+Object.keys(areas).map(n=>'<option>'+n+'</option>').join('')+'</optgroup></select>';
      $('#realm-filter select').onchange=e=>roster.filter(e.target.value,false);
    }
    function draw(){
      if(many)$('#realm-filter select').value=area||owner;
      else fill($('#realm-filter'),[s.player,...F.map((_,i)=>i).filter(i=>i!==s.player),-1].map(i=>
        tab('side:'+i,i<0?'全图 '+s.cities.length:emblem(i)+(i===s.player?'己方 ':'')+counts[i],owner===i)).join(''));
      const filters=[['all','全部'],['front','前线']];
      if(owner===s.player||owner<0)filters.push(['works','营造'],['need','缺粮']);
      fill($('#realm-by'),filters.map(([k,v])=>tab('listby:'+k,v,k===by)).join(''));
      const terms=search.value.trim().toLowerCase().split(/\s+/);
      const matches=s.cities.filter(c=>{
        const p=st.provinces[c.id],place=G.atlas.places[c.id];
        if(owner>=0&&c.f!==owner||area&&!areas[area].includes(c.region))return false;
        if(by==='front'&&!front(c)||by==='works'&&(c.f!==s.player||!(p.works||p.planned))||by==='need'&&(c.f!==s.player||p.net>=0&&p.food>0))return false;
        const keywords=[c.name,c.region,F[c.f].name,F[c.f].lord,G.general(c).name,...c.stationed.map(i=>general(i)),place.alias,place.modern,rules.aims[p.aim]?.name].join(' ').toLowerCase();
        return terms.every(k=>keywords.includes(k));
      });
      matches.sort((a,b)=>Number(threats.has(b.id))-Number(threats.has(a.id))||
        (by==='need'?st.provinces[a.id].net-st.provinces[b.id].net:by==='works'?st.provinces[a.id].next-st.provinces[b.id].next:0)||
        Number(b.id===st.cityId)-Number(a.id===st.cityId)||Number(b.id===F[b.f].home)-Number(a.id===F[a.f].home)||
        G.atlas.places[b.id].rank-G.atlas.places[a.id].rank||a.id-b.id);
      $('#realm-count').textContent=matches.length+' 座';
      list.innerHTML=matches.map(c=>{
        const p=st.provinces[c.id],owned=c.f===s.player;
        const danger=threats.has(c.id);
        const status=danger?'告急':by==='need'?(!p.food?'粮尽':'缺粮'):by==='works'?(p.works?'在建 '+p.works:'待办 '+p.planned):
          c.id===st.cityId?'当前':owned&&p.aim!=null?rules.aims[p.aim].name:owned&&p.works?'在建 '+p.works:front(c)?'前线':owned&&p.village?'已立村':'';
        const totals=by==='need'?art(1)+fmt(p.food)+' <small>'+sign(p.net)+' / 旬</small>':by==='works'?
          art(15)+(p.works?'最近 '+p.next+' 日后落成':'待审规划'):art(2)+fmt(c.troops)+(owned?art(0)+fmt(p.gold):'<small>查看军情</small>');
        const body='<span class="r-city-name">'+heading(c)+'<small>'+c.region+'</small><em class="'+(danger?'warn':'')+'">'+status+'</em></span>'+
          '<span class="r-quantity">'+totals+icon('right')+'</span>';
        return button((owned?'enter:':'select:')+c.id,body,'r-city f'+c.f+(c.id===st.cityId?' current':''));
      }).join('')||'<p>当前范围内没有匹配的城池。可切换至「全图」再查找。</p>';
      list.scrollTop=0;
    }
    search.oninput=draw;
    search.onkeydown=e=>{
      if(e.key==='Enter'&&!e.isComposing)list.querySelector('button')?.click();
    };
    roster.filter=(value,sort)=>{if(sort)by=value;else{area=areas[value]?value:'';owner=area?-1:+value;by='all'}draw()};
    draw();
    if(matchMedia('(pointer:fine)').matches)search.focus({preventScroll:true});
  }
  function openArmy(from,to){
    const st=getState(),locked=Number.isInteger(to);
    const sources=locked?G.neighbors[to].map(i=>s.cities[i]).filter(c=>c.f===s.player):[s.cities[from]];
    if(!sources.length||sources[0].f!==s.player)return;
    const options=arr=>arr.map(c=>'<option value="'+c.id+'">'+F[c.f].name+' · '+c.name+' '+fmt(c.troops)+'</option>').join('');
    modal('调兵出征','<div class="r-dispatch"><label>发兵城<select id="from">'+options(sources)+'</select></label>'+
      '<label>目的地<select id="to"></select></label></div>'+
      '<div class="r-command"><label>领兵主将<select id="commander"></select></label>'+
      '<div id="r-guard" aria-live="polite"></div></div>'+
      '<div class="r-quantity r-men">'+art(2)+'出兵 <b id="r-total"></b><small id="r-left"></small></div>'+
      '<input type="range" id="force" min="100" step="100" value="1000" aria-label="出兵人数">'+
      '<div id="r-tactics" class="tactics"></div><div id="estimate" aria-live="polite"></div>',
      '<div class="r-quick-odds" hidden aria-hidden="true">自动胜算<b></b></div>'+
      cancel()+button('march','确认发兵','gold confirm'),'r-expedition');
    let tactic=0,expected,chosen;
    const src=$('#from'),dst=$('#to'),range=$('#force'),commander=$('#commander');
    const tactics=$('#r-tactics'),confirm=dlg.querySelector('[data-live="march"]');
    const quick=dlg.querySelector('.r-quick-odds');
    function update(){
      const a=s.cities[+src.value],b=s.cities[+dst.value],n=+range.value,hero=+commander.value;
      const p=st.provinces[a.id],friendly=a.f===b.f,leaving=hero>=0&&a.hero===hero;
      if(friendly)tactic=0;
      tactics.hidden=quick.hidden=friendly;
      fill(tactics,book.tactics.map((t,i)=>tab('tactic:'+i,t.name,tactic===i)).join(''));
      const {days,cost}=book.march(saveBase(a),saveBase(b),n,{id:a.id,ops:{22:p.stable,24:p.depot}},tactic);
      const err=a.troops-n<500?'须留守至少 500 人':a.stock<cost?'出发城军粮不足':
        !friendly&&st.peace[b.f]>st.day?'停战尚余 '+(st.peace[b.f]-st.day)+' 日':'';
      const leavingNote=leaving?'太守随军，暂时空缺':a.hero>=0?'太守留任':'太守空缺';
      fill($('#r-guard'),'<span>'+a.name+'留守 · <b>'+guard(a,hero)+'</b></span><small'+(leaving?' class="r-away"':'')+'>'+leavingNote+'</small>');
      $('#r-total').textContent=fmt(n)+' 人';$('#r-left').textContent='留守 '+fmt(Math.max(0,a.troops-n));
      let estimate=row(G.crossesSea(a.id,b.id)?'渡海行军':'行程',days+' 日后抵达')+row('耗粮 / 军仓',fmt(cost)+' / '+fmt(a.stock));
      if(friendly)estimate+=intel.reliefEstimate(b.id,days,st)+
        (hero>=0?'<p>'+general(hero)+'随军驻守'+b.name+'，到达前不可另行任命。</p>':'');
      else{
        const forecast=book.strength({hero,morale:a.morale},b,n,tactic,G.officers,F);
        const {terms,attack,defense,chance}=forecast;
        quick.querySelector('b').textContent=chance+'%';
        const factor=Math.round((terms.factor-1)*100);
        const effect=tactic===2?'双方智略 '+terms.atkWit+' 对 '+terms.defWit+'，奇袭使攻势'+
          (factor===0?'不变':(factor>0?'提高 ':'降低 ')+Math.abs(factor)+'%'):book.tactics[tactic].desc;
        const known=st.armies.filter(m=>m.f===b.f&&m.to===b.id&&
          (m.due<st.day+days||m.due===st.day+days&&(m.startHour||0)<=st.hour)).reduce((sum,m)=>sum+m.n,0);
        const fighter=profile(hero),opponent=profile(book.combat.leader(b),'d3');
        estimate+=row('守将 · '+guard(b),'城防 '+b.wall+' · 士气 '+b.morale)+
          row('单挑武艺',fighter.skill+'（'+duels.moves[fighter.specialty].name+'）对 '+opponent.skill+'（'+duels.moves[opponent.specialty].name+'）')+
          row('阵前绝技',fighter.art.name+' 对 '+opponent.art.name)+
          '<div class="r-odds"><div><small>攻势 '+fmt(Math.round(attack))+'</small><small>守势 '+fmt(Math.round(defense))+'</small></div>'+
          '<div class="r-ratio" aria-hidden="true"><i style="width:'+100*attack/Math.max(1,attack+defense)+'%"></i></div>'+
          '<div><span>按当前守军估算 · 自动胜算</span><b>'+chance+'%</b></div></div>'+
          '<p>'+effect+'。'+
          (known?'另有 '+fmt(known)+' 名援军预计先到，尚未计入。':'敌军可能增援，抵达后重算胜算。')+'</p>';
      }
      fill($('#estimate'),estimate+(err?'<p class="warn">'+err+'</p>':''));
      confirm.disabled=!!err;confirm.textContent=friendly?'确认增援':'确认出征';
    }
    function saveBase(c){const place=G.atlas.places[c.id];return {id:c.id,f:c.f,x:place.x,y:place.z}}
    function changeTarget(){
      const a=s.cities[+src.value],b=s.cities[+dst.value];
      expected=b.f;
      const resident=[a.hero,...a.stationed].filter(id=>id>=0);
      commander.innerHTML=resident.map(i=>{
        const g=G.officers[i];
        return '<option value="'+i+'">'+g.name+(a.hero===i?' · 太守':' · 驻将')+'　统'+g.war+' 智'+g.wit+'</option>';
      }).join('')+'<option value="-1">'+book.combat.deputy.name+'　统'+book.combat.deputy.war+' 智'+book.combat.deputy.wit+'</option>';
      commander.value=String(chosen??(a.f===b.f?-1:book.combat.leader(a)));
      update();
    }
    function changeSource(){
      chosen=undefined;
      const a=s.cities[+src.value];
      dst.innerHTML=options(locked?[s.cities[to]]:G.neighbors[a.id].map(i=>s.cities[i]));
      range.max=Math.max(100,Math.floor((a.troops-500)/100)*100);range.value=Math.min(+range.max,1000);
      changeTarget();
    }
    src.onchange=changeSource;dst.onchange=changeTarget;range.oninput=update;
    commander.onchange=()=>{chosen=+commander.value;update()};
    openArmy.tactic=i=>{tactic=i;update()};
    openArmy.send=()=>{
      if(confirm.disabled)return;
      post('march',{from:+src.value,to:+dst.value,n:+range.value,tid:tactic,hero:+commander.value,
        manual:s.player!==expected,targetFaction:expected});
      dlg.close();
    };
    changeSource();
  }
  function diplomacy(){
    const st=getState();
    modal('天下形势',intel.bulletins(st)+'<div class="r-factions">'+F.map((f,i)=>{
      const owned=ownCities(i);
      const wait=st.cooldown[i]-st.day,peace=st.peace[i]-st.day;
      const status=i===s.player?'我军':!owned.length?'已覆灭':peace>0?'停战 '+peace+' 日':wait>0?'交战 · '+wait+' 日后可议和':'交战中';
      const total=owned.reduce((v,c)=>v+c.troops,0)+st.armies.filter(m=>m.f===i).reduce((v,m)=>v+m.n,0);
      return '<section class="r-faction f'+i+'"><div>'+emblem(i)+'<b>'+f.lord+'</b><small>'+status+'</small></div>'+
        row('城池',owned.length+' 座')+row('兵力',fmt(total)+' 人')+
        (i!==s.player&&owned.length?intel.badge(i,st):'')+
        (owned.length?button('roster:'+i,'查看城池','l-ledger'):'')+
        (i!==s.player&&wait<=0&&owned.length?(st.gold<2200?'<button disabled class="l-ledger">议和 · 缺 '+fmt(2200-st.gold)+' 金</button>':
          button('truce:'+i,'议和 · 2,200 金','l-ledger')):'')+'</section>';
    }).join('')+'</div><p>由'+current().name+'府库出资，现有 '+fmt(st.gold)+' 金。议和后停战九十日，二百一十日内不得再议。停战时抵达的进攻部队会撤回。</p>','','wide');
  }
  function governors(){
    const st=getState(),c=current();
    const candidates=G.officers.filter(g=>st.loyalty[g.id]===s.player);
    const posts=new Map(),residents=new Map(),moving=new Map();
    for(const v of s.cities){
      if(v.hero>=0)posts.set(v.hero,v);
      for(const id of v.stationed)residents.set(id,v);
    }
    for(const m of st.armies)if(m.hero>=0)moving.set(m.hero,m);
    modal('武将任免 · '+c.name,'<div class="r-find"><label>'+icon('focus')+
      '<input type="search" id="r-officer" placeholder="搜武将、驻地、兵器或绝技" aria-label="搜索武将"></label>'+
      '<select id="r-order" aria-label="武将排序"><option value="war">统率优先</option><option value="duel">武艺优先</option><option value="gov">政务优先</option>'+
      '<option value="wit">智略优先</option><option value="local">只看本城</option>'+
      '<option value="idle">只看驻将</option><option value="marching">领兵在途</option></select></div>'+
      '<p>太守领兵离城后，由驻将中统率最高者守城，无驻将时由校尉留守。行军途中不可调任。两城太守调任时对调，任满十日可再调。</p>'+
      '<h3 id="r-officer-count"></h3><div class="l-candidates"></div>','','wide r-officers');
    const search=$('#r-officer'),order=$('#r-order');
    function draw(){
      const by=order.value;
      const status=id=>{
        const m=moving.get(id),job=posts.get(id);
        if(m)return s.cities[m.from].name+' → '+s.cities[m.to].name;
        if(job)return job.name+'太守';
        const town=residents.get(id);
        return town?town.name+(book.combat.leader(town)===id?'守将':'待命'):'待命';
      };
      const matches=candidates.filter(g=>{
        if(by==='marching'&&!moving.has(g.id)||by==='idle'&&!residents.has(g.id))return false;
        if(by==='local'&&posts.get(g.id)!==c&&residents.get(g.id)!==c)return false;
        const {art,weapon}=profile(g.id);
        return (g.name+status(g.id)+art.name+weapon).includes(search.value.trim());
      });
      const stat=['war','gov','wit'].includes(by)?by:'war';
      const rank=by==='duel'?g=>profile(g.id).skill:g=>g[stat];
      matches.sort((a,b)=>rank(b)-rank(a));
      $('#r-officer-count').textContent=F[s.player].lord+'军 · '+matches.length+' / '+candidates.length+' 人';
      fill(dlg.querySelector('.l-candidates'),matches.map(g=>{
        const prev=posts.get(g.id),left=Math.max(c.appointed||0,prev?.appointed||0)-st.day;
        const m=moving.get(g.id),locked=!!m||prev===c||left>0||st.status!=='playing';
        const {skill,weapon,art,specialty}=profile(g.id);
        const show=by==='duel'||search.value.trim()&&(weapon+art.name).includes(search.value.trim());
        const ability=show?'<em title="'+art.text+'">'+weapon+' · '+art.name+' · 擅长'+duels.moves[specialty].name+'</em>':'';
        return '<button class="l-officer f'+s.player+'" data-live="governor:'+g.id+'" '+(locked?'disabled':'')+'>'+face(g.id)+'<span><b>'+g.name+'</b>'+
          status(g.id)+'<small>统 '+g.war+'　武 '+skill+'　政 '+g.gov+'　智 '+g.wit+'</small>'+ability+'</span><strong>'+
          (m?'领兵中':prev===c?'在任':left>0?left+' 日后':prev&&c.hero>=0?'对调':'任命')+'</strong></button>';
      }).join('')||'<p>没有符合条件的武将。</p>');
    }
    search.oninput=order.onchange=draw;draw();
  }
  function journal(filter='all'){
    const st=getState();
    const threats=st.threats.map(i=>{
      const m=st.armies[i];
      return button('route:'+i,art(9)+'<span>'+s.cities[m.to].name+'告急<small>'+F[m.f].name+'军 '+fmt(m.n)+' 人</small></span>'+
        '<b>'+G.remaining(s,m)+'后</b>'+icon('right'),'r-alert r-event');
    }).join('');
    const entries=st.log.filter(l=>filter==='all'||(filter==='local'?l.id===st.cityId:['战','军','盟','报'].includes(l.type)));
    modal('天下纪事',threats+intel.bulletins(st)+'<div class="tactics">'+tab('journal:all','全部',filter==='all')+
      tab('journal:local',current().name,filter==='local')+tab('journal:war','军报',filter==='war')+'</div>'+
      (entries.map(l=>{
        const c=s.cities[l.id],body='<small>第 '+(l.day+1)+' 日'+(l.hour==null?'':' '+hourText(l.hour))+'</small><span>'+escapeHtml(l.msg)+'</span>';
        if(!c)return '<div class="r-event">'+body+'</div>';
        return button((c.f===s.player?'enter:':'select:')+c.id,body+icon('right'),'r-event');
      }).join('')||'<p>暂无纪事。</p>'),'','wide');
  }
  function marchLabel(m,b){
    const help={rally:'集结',rescue:'驰援',guard:'增防',aid:'增援'}[m.purpose];
    if(help)return b.f===m.f?help:'目的地易手，抵达后撤回';
    return b.f===m.f?'增援':book.tactics[m.tid].name;
  }
  function listArmies(){
    const st=getState();
    modal('各路行军','<div class="l-candidates">'+(st.armies.map((m,i)=>{
      const a=s.cities[m.from],b=s.cities[m.to];
      return button('route:'+i,'<span>'+emblem(m.f)+'<b>'+a.name+' → '+b.name+'</b><small>'+(G.crossesSea(a.id,b.id)?'渡海 · ':'')+fmt(m.n)+' 人 · '+
        general(m.hero,'随军校尉')+' · '+marchLabel(m,b)+'</small></span><strong>'+G.remaining(s,m)+'后</strong>','l-officer');
    }).join('')||'<p>暂无在途军队。选中己方城池，在军务中向相邻城池派兵。</p>')+'</div>');
  }
  const previews=new Map();
  function preview(era,f){
    const canvas=$('#r-preview'),ctx=canvas.getContext('2d');
    const capital=G.atlas.places[era.factions[f].home],rect=HanAtlas.sheet(capital);
    if(!previews.has(rect))previews.set(rect,HanAtlas.relief(terrain?.ctx.geo||fallbackGeo,canvas.width,rect));
    ctx.drawImage(previews.get(rect),0,0);ctx.fillStyle='#08191785';ctx.fillRect(0,0,canvas.width,canvas.height);
    const scale=canvas.width/rect.w;
    ctx.save();ctx.translate(-rect.x*scale,-rect.z*scale);
    for(const [i,place] of G.atlas.places.entries()){
      const ours=era.owners[i]===f;
      ctx.fillStyle=ours?'#ffe396':'#e8dfbb70';
      const r=ours?4:1.8;ctx.beginPath();ctx.arc(place.x*scale,place.z*scale,r,0,Math.PI*2);ctx.fill();
    }
    ctx.beginPath();ctx.arc(capital.x*scale,capital.z*scale,11,0,Math.PI*2);
    ctx.strokeStyle='#33170e';ctx.lineWidth=6;ctx.stroke();
    ctx.strokeStyle='#ffde81';ctx.lineWidth=3;ctx.stroke();ctx.restore();
  }
  function newGame(){
    const st=getState();
    let era=G.scenario(st.scenarioId||G.defaultId),f=st.scenarioId?s.player:0,d=st.difficulty;
    modal('新开战役 · 选择年代与势力','<div class="r-eras" role="group" aria-label="战役年代">'+
      G.scenarios.map(e=>tab('era:'+e.id,'<small>'+e.id+'</small>'+e.title,e===era)).join('')+'</div>'+
      '<div class="r-setup"><div class="r-story"></div><div class="r-pick">'+
      '<canvas width="400" height="360" id="r-preview" aria-label="金色标记为己方城池"></canvas><div id="r-leader"></div></div>'+
      '<div class="r-options"></div><div class="r-houses" role="group" aria-label="选择势力"></div></div>',
      '<small>开局会替换自动存档，保留手动存档。</small>'+cancel()+button('begin','','gold confirm'),'wide realm-new');
    const choices=dlg.querySelector('.r-houses'),begin=dlg.querySelector('[data-live="begin"]');
    function render(){
      for(const b of dlg.querySelectorAll('.r-eras button'))b.setAttribute('aria-pressed',b.dataset.live==='era:'+era.id);
      const v=era.factions[f],c=s.cities[v.home];
      const local={
        海东:'海东推演 · 以不耐侯起兵，北联沃沮，循山海间的谷道接近乐浪、伯济与斯卢。',
        三韩:'三韩推演 · 辰王坐镇目支，北据汉江土垒，南守狗邪铁市。由狗邪可渡海至对马。',
        倭地:'倭地推演 · 伊都王据北九州。沿末卢、一支、对马向北渡海，或留守列岛，发展稻作与铸造。',
        西域:'龟兹王驻守北道。东出楼兰，可沿阳关进入河西。沿疏勒南下于阗，可将绿洲南北两道相连。',
        中亚:'粟特商团聚于撒马尔罕。东接疏勒，西通木鹿，南下巴克特拉便能进入通往富楼沙的山道。',
        犍陀罗:'贵霜王驻富楼沙，北守迦毕试山口，东经呾叉始罗深入印度河平原。三城一线，首尾需互相支援。',
        天竺:'以秣菟罗为中心，沿恒河诸城向东运粮。南线经毗提舍、乌阇衍那通向德干，北面需防贵霜骑兵。',
        安息:'安息王坐镇泰西封，向东联络米底山城与苏萨，西北据哈特拉，扼守通往叙利亚的商道。',
        大秦:'从安条克出发，北经埃德萨或东出帕尔米拉，均可向哈特拉进军。南线依靠大马士革接济佩特拉。'
      }[c.region];
      fill(dlg.querySelector('.r-story'),'<b>'+era.id+' 年 '+cn(era.month)+'月</b>'+(local||era.story));
      const aides=G.officers.filter(o=>era.loyalty[o.id]===f&&o.id!==v.hero)
        .sort((a,b)=>Math.max(b.war,b.gov,b.wit)-Math.max(a.war,a.gov,a.wit)).slice(0,4);
      $('#r-leader').className='portrait f'+f;
      fill($('#r-leader'),face(v.hero)+'<div><small>'+c.region+' · '+c.name+'</small><h3>'+v.lord+'</h3>'+
        '<b>'+era.counts[f]+' 城　'+v.count+' 将　驻军 '+fmt(era.troops[v.home])+'</b>'+
        '<small>'+(aides.map(g=>g.name).join(' · ')||'孤军起兵')+'</small></div>');
      preview(era,f);
      fill(dlg.querySelector('.r-options'),'<b>'+era.factions.length+' 家势力</b><div class="tactics" role="group" aria-label="难度">'+
        ['从容','常规','劲敌'].map((name,i)=>tab('difficulty:'+i,name,i===d)).join('')+'</div>');
      fill(choices,era.factions.map((army,i)=>
        '<button data-live="faction:'+i+'" class="r-house f'+i+'" aria-pressed="'+(i===f)+'">'+
        '<i class="emblem">'+army.name+'</i><span><strong>'+army.lord+'</strong><small>'+s.cities[army.home].name+' · '+era.counts[i]+' 城</small></span></button>').join(''));
      begin.textContent='以'+v.lord+'开局';
    }
    newGame.choose=(cmd,n)=>{
      if(cmd==='era'){
        era=G.scenario(n);f=({184:3,190:3,194:2,211:3})[n]??0;choices.scrollTop=0;
      }else if(cmd==='faction')f=n;
      else if(cmd==='difficulty')d=n;
      else{
        if(location.hash.startsWith('#'+encodeURIComponent('战役'))){
          try{history.replaceState(null,'',location.href.split('#')[0])}catch{}
        }
        dlg.close();reset(f,d,era.id);return;
      }
      render();
    };
    render();
    const selected=choices.querySelector('[aria-pressed="true"]');
    choices.scrollTop=Math.max(0,selected.offsetTop-choices.clientHeight+selected.offsetHeight);
  }
  function menu(){
    const st=getState(),c=current();
    modal('山河志 · 天下战役','<p class="r-intro">'+emblem(s.player)+G.scenario(st.scenarioId).title+' · '+F[s.player].lord+' · '+ownCities(s.player).length+' 城　'+c.name+' · '+hourText(st.hour)+'</p>'+
      '<div class="menu-grid">'+button('roster',art(8)+'城邑簿')+button('diplomacy',art(14)+'天下形势')+
      button('governors',art(12)+'太守任免')+button('armies',art(9)+'行军簿')+
      button('help','操作指南')+button('visit','城志与观景')+
      button('save','手动存档')+button('load','读取存档')+button('new','新开战役　·　选择年代与势力')+'</div>'+
      HanAudio.controls()+
      '<p>'+ (autoOK?'当前战役已自动保存。':'无法写入本地存储，当前进度仅在内存中。')+'</p>',
      (location.protocol==='file:'?'':'<a class="to-website" href="./">返回官网</a>')+
      button('resume','返回战役','gold confirm'));
    HanAudio.paint();
  }
  function command(cmd,arg){
    const n=Number(arg),st=getState();
    switch(cmd){
      case 'roster':roster(arg===undefined?s.player:n);break;
      case 'side':roster.filter(n,false);break;
      case 'listby':roster.filter(arg,true);break;
      case 'cycle':{
        const all=ownCities(s.player),i=all.indexOf(current());
        if(all.length)enter(all[(i+n+all.length)%all.length].id);break;
      }
      case 'enter':dlg.close();enter(n);break;
      case 'select':case 'scout':dlg.close();select(n,cmd==='scout');break;
      case 'armies':listArmies();break;
      case 'route':dlg.close();route(n);break;
      case 'log':journal();break;
      case 'journal':journal(arg);break;
      case 'diplomacy':diplomacy();break;
      case 'intel':intel.visit(n);break;
      case 'aid':if(s.cities[n]?.f===s.player)openArmy(null,n);break;
      case 'governors':governors();break;
      case 'governor':dlg.close();post('governor',{hero:n});break;
      case 'truce':modal('议和 · '+F[n].lord,'由'+current().name+'府库支付 2,200 金，双方停战九十日。',cancel()+button('peace:'+n,'确认议和','gold confirm'));break;
      case 'peace':dlg.close();post('truce',{f:n});break;
      case 'send':openArmy(s.selected);break;
      case 'attack':openArmy(null,n);break;
      case 'tactic':openArmy.tactic(n);break;
      case 'march':openArmy.send();break;
      case 'campaigns':case 'new':newGame();break;
      case 'era':case 'faction':case 'difficulty':case 'begin':newGame.choose(cmd,n);break;
      case 'menu':menu();break;
      case 'save':
        if(read(manual))modal('覆盖手动存档','使用当前战役进度替换上次手动保存的战役。',cancel()+button('archive','确认覆盖','gold confirm'));
        else post('save');
        break;
      case 'archive':post('save');break;
      case 'load':{
        const data=read(manual);
        if(!data){toast('尚无手动存档');dlg.close();break}
        let prev;try{prev=JSON.parse(data)}catch{}
        const era=G.scenario(prev?.scenarioId??0);
        if(prev?.v!==2||!s.cities[prev.cityId]||!era?.factions[prev.player]){dlg.close();toast('无法读取存档');break}
        modal('读取战役','恢复「'+era.title+'」'+era.factions[prev.player].lord+'在'+s.cities[prev.cityId].name+'的第 '+(prev.day+1)+' 日 '+hourText(prev.hour??8)+' 进度，替换当前自动存档。',cancel()+button('restore','确认读取','gold confirm'));
        command.restore=()=>reset(prev.player,prev.difficulty,era.id,data,prev.cityId);break;
      }
      case 'restore':dlg.close();command.restore();break;
      default:return false;
    }
    return true;
  }
  return {command,update,war,home};
}
