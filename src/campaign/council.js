// SPDX-License-Identifier: MPL-2.0
/* City council, survey and ten-day accounts. Drafts stay in this dialog.
 * The Worker alone approves parcels, hires crews and settles the ledger. */
function cityCouncilUI(helpers){
  'use strict';
  const {book,rules,button,model,row,fill,post,getState,locate,workPoint,visit}=helpers;
  const {tools}=book,{aims,bands,grain,enlist,uses}=rules;
  const pages={law:'颁布法令',land:'营造规划',report:'施政旬报',audit:'辖城总览'};
  const zoneColors={2:'#94cd9d',3:'#efac62',4:'#dbce72',5:'#e48b78'};
  const zone=k=>uses[k]?k:({civil:2,trade:3,farm:4,military:5,politics:2})[tools[k].group];
  const task=k=>tools[k].name;
  const projectName=x=>x.remove!=null?'迁拆'+task(x.target):task(x.k);
  const color=k=>zoneColors[zone(k)]||'#d9c4a2';
  const action=(cmd,label,on,cls='')=>'<button class="'+cls+'" data-live="'+cmd+'" aria-pressed="'+on+'">'+label+'</button>';
  const header=(text,tail='')=>'<div class="c-heading"><b>'+text+'</b>'+tail+'</div>';
  const delta=(n,unit)=>'<strong class="'+(n<0?'c-minus':'c-plus')+'">'+sign(n)+' '+unit+'</strong>';
  const live=()=>dlg.open&&dlg.classList.contains('council');
  const matrix=(st,law)=>rules.propose(st,st.stats,st.civic,st.survey,law);
  const scopeCount=(st,key)=>rules.jurisdiction(s.cities,st.player,st.cityId,key).length;
  let page,law,scope,drafted,zoneKey,selection,rooms,issue,entryEpoch,waiting=false;
  let audit,filter;
  let seq=0,forecastKey='',estimate,zoom=false;
  const timer=document.createElement('button'),sites=document.createElement('div');
  timer.className='c-timer';timer.dataset.live='stopReview';timer.hidden=true;
  timer.title='推至旬报期间保持日照，点击暂停';
  sites.className='c-flags';sites.setAttribute('aria-hidden','true');
  atlas.append(timer,sites);
  let jobs=[],frameKey;
  function progress(st){
    timer.hidden=!st.reviewDay;
    if(!timer.hidden){
      fill(timer,'<b>'+s.cities[st.cityId].name+'</b><span>距旬报 '+(st.reviewDay-st.day)+' 日</span>'+
        '<em>暂停</em><i></i>');
      timer.style.setProperty('--elapsed',((st.day%10+st.hour/24)/10).toFixed(4));
    }
  }
  function works(st){
    progress(st);
    jobs=st.builds.filter(b=>b.crew).map(b=>({...b,k:st.grid[b.i]}))
      .concat(st.survey.roads.filter(r=>r.due));
    frameKey=null;
    fill(sites,jobs.map(job=>'<span>'+task(job.k)+' · '+(job.due-st.day)+' 日</span>').join(''));
  }
  function project(key,w,h){
    if(!jobs.length||key===frameKey)return;
    frameKey=key;
    const placed=[];
    for(const [n,job] of jobs.entries()){
      const node=sites.children[n],p=workPoint(job);
      node.hidden=!p||p.x<54||p.x>w-54||p.y<92||p.y>h-26;
      if(node.hidden)continue;
      const rise=placed.some(q=>Math.abs(q.x-p.x)<111&&Math.abs(q.y-p.y)<30)?58:26;
      placed.push({x:p.x,y:p.y-rise+26});
      node.style.setProperty('--line',rise+'px');
      node.style.transform='translate('+Math.round(p.x)+'px,'+Math.round(p.y-rise)+'px) translate(-50%,-100%)';
    }
  }
  function outlook(){
    if(!estimate)return '<span>推算本城收支…</span>';
    const {cash,stores,people,days,sent,troops}=estimate;
    const measure=(label,n)=>'<span>'+label+' '+delta(n,'')+'</span>';
    return '<small>至旬末 · '+days+' 日</small>'+measure('府库',cash)+measure('民粮',stores)+
      (sent?measure('军粮',sent):troops?measure('驻军',troops):measure('人口',people));
  }
  function title(st){
    const town=s.cities[st.cityId];
    return town.name+' · 城政';
  }
  function describe(st,i){
    const land=s.liveLand;
    return i<0?'城郊':i<land.size?'郊外 '+(i+1)+' 号地':i<land.size+land.vacant.length?
      '城内 '+(i-land.size+1)+' 号地':'沿路 '+(i-land.size-land.vacant.length+1)+' 号地';
  }
  function summary(st){
    const c=st.civic,{next,reason}=matrix(st,c?.law||rules.template(0));
    const name=c?.signed?aims[c.law.aim].name:'颁布城令';
    const actions=st.builds.map(b=>({k:st.grid[b.i],due:b.due})).concat(st.survey.roads.filter(r=>r.due));
    const working=actions.sort((a,b)=>a.due-b.due)[0];
    const status=working?task(working.k)+' · '+(working.due-st.day)+' 日后落成':
      next?(c?'拟办':'建言')+' · '+projectName(next):reason;
    const review=st.reviewDay?'距旬报 '+(st.reviewDay-st.day)+' 日':'推至旬报';
    const body='<i class="c-sign">令</i><span><b>'+name+'</b><small>'+status+'</small></span>'+icon('right');
    return '<section class="c-summary">'+button('council:law',body,'c-primary')+
      '<div>'+button('council:land','营造图')+button('council:report',c?.history.length?'查旬报':'本旬账')+
      (c?button(st.reviewDay?'stopReview':'review',review,'c-advance'):'')+'</div></section>';
  }
  function field(st,interactive=false,mark=null){
    const grid=st.grid||[],land=s.liveLand,w=land.width,h=land.height,held=new Set(st.civic?.plots);
    const underway=new Set(st.builds.map(b=>b.i));
    let paths='',yards='',hot='',key='',lines='';
    const removing=new Set(st.survey.removals.map(r=>r.i));
    const position=p=>{
      const {x,y}=land.local(p.x,p.z);
      return [Math.round((x+.5)*20),Math.round((y+.5)*20)];
    };
    for(const [j,r] of st.roads.entries()){
      const controls=r.controls||[];
      const path='M'+position(r.a)+['L','Q','C'][controls.length]+[...controls,r.b].map(position).join(' ');
      const k=r.k||1;
      const status=r.order?r.due?'施工中':'规划中':st.open[j]?'通行':'断路';
      const tint=st.survey.removals.some(o=>o.road===j)?'#f58466':r.order?'#ffd677':st.open[j]?'#e3c288':'#b56c51';
      lines+='<path d="'+path+'" stroke="'+tint+'" stroke-width="'+Math.max(3,tools[k].width*20/48)+'" fill="none"'+
        (r.order?' stroke-dasharray="5 3"':'')+'><title>'+task(k)+' · '+status+'</title></path>';
    }
    for(const [j,o] of st.parcels.entries())if(o){
      const i=land.size+land.vacant.length+j,[x,y]=position(o);
      const paint=held.has(i)?'none':underway.has(i)?'url(#c-rake)':color(o.k);
      yards+='<circle cx="'+x+'" cy="'+y+'" r="7" fill="'+paint+'" stroke="'+color(o.k)+'"><title>'+
        describe(st,i)+' · '+(held.has(i)?rules.title(o.k):task(o.k))+'</title></circle>';
    }
    const buttonAt=(i,name,op,style,label)=>{
      const x=(i%w+.5)*100/w,y=(Math.floor(i/w)+.5)*100/h;
      return '<button aria-label="'+name+'" title="'+name+'" data-live="'+op+'" class="c-cell '+style+'" style="left:'+x+'%;top:'+y+'%;--c:'+zoneColors[zoneKey]+'">'+label+'</button>';
    };
    for(let i=0;i<w*h;i++){
      const x=(i%w)*20,y=Math.floor(i/w)*20,k=grid[i];
      if(removing.has(i))hot+='<i class="c-erase" style="left:'+(x+10)*5/w+'%;top:'+(y+10)*5/h+'%">×</i>';
      if(!k)continue;
      if(k===1){
        if((i+1)%w&&grid[i+1]===1)paths+='M'+(x+10)+' '+(y+10)+'h20';
        if(grid[i+w]===1)paths+='M'+(x+10)+' '+(y+10)+'v20';
        if(i===st.gate)paths+='M'+(x+10)+' '+(y+10)+'v12';
        continue;
      }
      const reserved=held.has(i),work=underway.has(i),tint=color(k);
      const detail=reserved?rules.title(k)+' · 留地':task(k)+(work?' · 在建':st.live[i]?'':' · 断路');
      const paint=reserved?'none':work?'url(#c-rake)':!st.live[i]?'#ab6352':tint;
      const glyph=reserved?'':k===4?'<path d="M4 3v11M8 3v11M12 3v11" stroke="#734d28" opacity=".55"/>':
        '<path d="M2 6 8 2l6 4v2H2zM4 9h8v4H4z" fill="#10241e" opacity=".74"/>';
      yards+='<g transform="translate('+(x+2)+' '+(y+2)+')"><title>'+describe(st,i)+' · '+detail+'</title>'+
        '<rect width="16" height="16" rx="1" fill="'+paint+'" stroke="'+tint+'"'+(reserved?' stroke-dasharray="3 2"':'')+'/>'+glyph+'</g>';
    }
    if(interactive&&rooms)for(const i of rooms){
      const on=selection.has(i);
      hot+=buttonAt(i,describe(st,i)+(on?' · 已选':' · 可划区'),'c-plot:'+i,on?'chosen':'',on?'✓':'+');
    }
    if(mark!=null&&mark>=0&&mark<land.size){
      const x=(mark%w+.5)*100/w,y=(Math.floor(mark/w)+.5)*100/h;
      hot+='<span class="c-pin" style="left:'+x+'%;top:'+y+'%"></span>';
    }
    for(const [k,use] of Object.entries(uses))key+='<span style="--c:'+zoneColors[k]+'">'+use.name.slice(0,2)+'</span>';
    return '<div class="c-chart'+(interactive?' interactive':'')+'"><div class="c-viewport'+(interactive&&zoom?' enlarged':'')+'">'+
      '<div class="c-plan" role="group" aria-label="城郊临街用地">'+
      '<svg viewBox="0 0 '+(w*20)+' '+(h*20)+'" aria-hidden="true"><defs>'+
      '<pattern id="c-grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" stroke="#cbb988" stroke-opacity=".15" fill="none"/></pattern>'+
      '<pattern id="c-rake" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="3" height="6" fill="#f4c96e"/></pattern></defs>'+
      '<rect width="100%" height="100%" fill="url(#c-grid)"/><path d="'+paths+'" stroke="#352d1e" stroke-width="12" stroke-linecap="square"/>'+
      '<path d="'+paths+'" stroke="#d5ba83" stroke-width="8" stroke-linecap="square"/>'+lines+yards+'</svg>'+hot+
      '<i class="c-turn">'+('北西南东'[land.turn])+'郊</i><i class="c-gate">城门</i></div></div><div class="c-key">'+key+'</div></div>';
  }
  function head(st){
    const town=s.cities[st.cityId],cal=st.calendar;
    const tabs=Object.entries(pages).map(([k,label])=>action('c-tab:'+k,label,page===k)).join('');
    return '<div class="c-tabs" role="group" aria-label="城政事务">'+tabs+'</div>'+
      '<small>'+emblem(town.f)+G.general(town).name+'　'+cal.year+' 年 '+cal.month+' 月 '+cal.day+' 日</small>';
  }
  function settings(st){
    const preview=matrix(st,law),next=preview.next||preview.blocked[0],band=bands[law.works];
    const choices=aims.map((a,i)=>action('c-aim:'+i,model(a.art)+'<b>'+a.name+'</b>',law.aim===i)).join('');
    const options=(title,key,items,hint)=>{
      const selected=law[key];
      return '<section class="c-options"><div><h3>'+title+'</h3><div role="group" aria-label="'+title+'">'+
        items.map((label,i)=>action('c-'+key+':'+i,label,i===Number(selected))).join('')+
        '</div></div><small>'+hint+'</small></section>';
    };
    const cap=band.limit?((scope==='city'?'每旬上限 ':'每城每旬 ')+band.limit+' 金 · '+band.teams+' 支工队 · 留库 '+rules.floor+' 金'):'已动工的工程继续，暂缓一切新工程。';
    const supply=preview.reason||(next?'次日审办':'');
    const target=rules.target(law,st.pop);
    const winter=law.grain&&st.stats.winterReserve?' 秋冬另留 '+fmt(st.stats.winterReserve)+' 份。':'';
    let reach='';
    if(law.grain===1){
      const cover=rules.jurisdiction(s.cities,st.player,st.cityId,scope);
      const neighbors=G.neighbors[st.cityId].filter(id=>st.cities[id][2]===st.player&&st.provinces[id].market&&
        (st.provinces[id].barter||cover.includes(id)));
      reach=!st.stats.merchants?'本城尚无商贩。':neighbors.length?'互市可通 '+neighbors.length+' 座邻城。':'邻城尚未开市。';
    }
    const idle=next?.idle;
    const helper=next?'<div class="c-advice">'+model(next.target||next.k)+'<div><b>'+
      (idle?rules.title(next.k)+' · 留地':projectName(next)+' <small>'+next.price+' 金 · '+next.days+' 日 · '+next.crew+' 人</small>')+
      '</b><p>'+next.why+'</p></div></div>':
      '<div class="c-advice">'+model(25)+'<div><b>'+supply+'</b><p>'+(law.auto?'若供需变化，太守会重新核定。':'可在营造图划区，或交由官吏择地。')+'</p></div></div>';
    return '<div class="c-aims" role="group" aria-label="施政方略">'+choices+'</div>'+
      '<div class="c-spread"><section class="c-orders">'+
      '<div class="c-maxim"><span>'+aims[law.aim].name+'</span><p>'+aims[law.aim].brief+'</p>'+
      '<small class="c-peek">'+(preview.next?'次日拟办 '+projectName(next)+' · '+next.price+' 金':supply)+'</small></div>'+
      '<div class="c-outlook" aria-live="polite" title="本城至旬末的预计净变化，计入开工与征兵，不含战事、邻城互市">'+outlook()+'</div>'+
      options('用地','auto',['依图营造','官吏择地'],law.auto?'先审图上所划地块。其余可在城外临街空地选址。':
        scope==='city'?'只办图上规划，需求不足的地块留待日后。':'按各城图纸营造。没有留地或路段的城暂不开工。')+
      options('工费','works',bands.map(b=>b.name),cap)+
      options('粮令','grain',grain.map(g=>g.name),grain[law.grain].brief+winter)+
      options('兵役','draft',enlist.map(e=>e.name),(target?'目标 '+target+' 人。':'')+enlist[law.draft].brief)+
      '</section><section class="c-prediction">'+header('太守拟办','<small class="'+(preview.reason?'c-hold':'')+'">'+supply+'</small>')+
      field(st,false,next?.i)+helper+
      '<div class="c-total">本旬工费可用 <b>'+fmt(preview.available)+' 金</b><span>已用 '+preview.spent+' 金</span></div>'+
      '<small class="c-footnote">'+reach+'本城推算未计战事和互市收支。</small>'+
      '</section></div>';
  }

  function workList(st){
    const d=matrix(st,drafted?law:st.civic?.law||rules.standard),entries=[];
    const find=(i,road)=>button(road!=null?'c-road:'+road:'c-find:'+i,icon('focus'),'c-find');
    function entry(k,title,detail,action='',tone=''){
      entries.push('<li class="'+tone+'">'+model(k)+'<div><b>'+title+'</b><small>'+detail+'</small></div>'+action+'</li>');
    }
    for(const b of st.builds){
      const k=st.grid[b.i];
      entry(k,task(k)+' · 在建',describe(st,b.i)+' · 还需 '+(b.due-st.day)+' 日',find(b.i),'underway');
    }
    for(const r of st.survey.roads)if(r.due)entry(r.k,task(r.k)+' · 在建',r.length+' 米 · 还需 '+(r.due-st.day)+' 日',find(null,r.j),'underway');
    // Several zones can meet the same immediate need. Show the one
    // assigned at each future dawn, never promise a copy in every slot.
    const schedule=new Map((estimate?.schedule||[]).map(order=>[order.i,order]));
    const when=x=>schedule.get(x.i)?.day??(x===d.next?st.day+1:Infinity);
    const plans=d.queue.concat(d.blocked).sort((a,b)=>when(a)-when(b));
    for(const x of plans){
      if(x.remove!=null){
        const r=st.survey.removals[x.remove];
        entry(x.target,projectName(x),x.reason||'次日复核 · '+x.price+' 金',
          find(r.i,r.road)+button('unclear:'+x.remove,'撤回','c-withdraw'),x.reason?'deferred':'');
        continue;
      }
      const reserved=st.civic?.plots.includes(x.i),road=x.road!=null;
      if(!reserved&&!road&&x!==d.next)continue;
      const slot=schedule.get(x.i),expected=slot?.k??x.k;
      const name=reserved&&uses[st.grid[x.i]]?rules.title(st.grid[x.i])+
        (slot||d.next===x?' → '+task(expected):''):task(expected);
      const where=road?'道路':describe(st,x.i);
      const badge=slot?(slot.day-st.day===1?'明日拟办':(slot.day-st.day)+' 日后拟办')+' · '+slot.price+' 金':
        x.reason||(d.next===x?'拟先办 · '+x.price+' 金':'候办，届时核定');
      const cancel=reserved||road?button((road?'unroad:'+x.road:'unzone:'+x.i),'撤回','c-withdraw'):'';
      const focus=find(x.i,x.road);
      entry(expected,name,'<span>'+where+'</span> · '+badge,focus+cancel,x.reason&&!slot?'deferred':'');
    }
    const status=st.stats.builders<st.stats.assigned?'民夫不足，工期顺延':d.reason;
    const heading=drafted?'工役簿 · 令稿推算':'工役簿';
    const crews=d.teams>d.capacity?d.teams+' 队收尾':d.teams+' / '+d.capacity+' 队';
    return header(heading,'<small>'+crews+' · '+st.stats.builders+' 名民夫</small>')+
      '<div class="c-total">工费 <b>'+d.spent+' / '+d.limit+' 金</b><span>'+(status||'次日审办')+'</span></div>'+
      '<ul class="c-tasks">'+(entries.join('')||'<li><div>尚无工程<small>选择用地，再点图上临街空地。</small></div></li>')+'</ul>'+
      (drafted?'<small class="c-draft">已划用地会保留。新令尚未颁布，须回到「颁布法令」生效。</small>':'');
  }
  function landPage(st){
    const choices=Object.entries(uses).map(([k,v])=>action('c-zone:'+k,'<i style="--c:'+zoneColors[k]+'"></i>'+v.name,zoneKey===+k)).join('');
    const service=uses[zoneKey].types.map(task).join('、');
    const scale=action('c-zoom',zoom?'缩小':'放大',zoom,'c-enlarge');
    return '<div class="c-spread c-zoning"><section>'+header('城郊用地',scale+button('c-map',icon('birdview')+'大地图规划','c-link'))+
      '<div class="c-zones" role="group" aria-label="划区用途">'+choices+'</div>'+
      field(st,true)+
      '<div class="c-zonememo"><b>'+uses[zoneKey].name+'</b> 可设'+service+'。</div>'+
      '<small>'+(zoom?'滑动查看地块。':'')+'点金色十字选地，可多选。虚线为留地，斜纹为施工。开工前可免费撤回。</small>'+
      '</section><section class="c-worklist">'+workList(st)+'</section></div>';
  }
  function report(st){
    const c=st.civic,past=c?.history||[];
    const tabs=[action('c-back:-1','本旬至今',issue===-1),...past.map((q,j)=>action('c-back:'+j,j===0?'最近旬报':'前 '+(j+1)+' 旬',j===issue))];
    const r=past[issue]||rules.summarize(c?st:{...st,civic:rules.create(st,st.day)},st.day);
    const tile=(artId,title,n,deltaN,unit)=>'<div>'+art(artId)+'<div><small>'+title+'</small><b>'+fmt(n)+'</b></div>'+delta(deltaN,unit)+'</div>';
    const history=issue!==-1&&!!past[issue];
    const list=items=>{
      const counts=new Map();
      for(const k of items)counts.set(k,1+(counts.get(k)||0));
      return [...counts].map(([k,n])=>task(k)+(n>1?' × '+n:'')).join('、')||'无';
    };
    const box=(title,body)=>'<section>'+header(title)+body+'</section>';
    const condition=r.shortage?'有 '+fmt(r.shortage)+' 份口粮未能供应':r.departed?'已有 '+r.departed+' 人迁出，请检视住位与余粮':r.sales?'织锦售出 '+r.sales+' 匹，收入 '+r.revenue+' 金':
      r.trained?'新兵入伍 '+r.trained+' 人':r.settled?'已安置 '+r.settled+' 名新户':'民粮'+(r.stores>=0?'有余':'动用了存粮');
    const grainTrade=(r.exports-r.imports)/10;
    const works='<div class="c-completed">'+model(r.done[0]||r.started[0]||25)+'<div><b>落成　'+list(r.done)+'</b>'+
      '<small>新开工　'+list(r.started)+(r.removed.length?'　迁拆　'+list(r.removed):'')+'</small></div>'+
      '<div class="c-remark">'+(c?'<b>'+(r.signed?aims[r.aim].name:'依图营造')+'</b><small>'+
        (r.day===r.from?'今日尚未结算':condition)+'</small>':'颁令或划区后，官吏会开始逐日记账。')+'</div></div>';
    return '<div class="c-history"><div role="group" aria-label="旬报日期">'+tabs.join('')+'</div><small>'+
      (history?'第 '+(r.from+1)+' 至 '+r.day+' 日':st.calendar.untilTax+' 日后结算')+'</small></div>'+
      '<div class="c-overview">'+tile(0,'府库',r.gold+r.cash,r.cash,'金')+tile(1,'民粮',r.food+r.stores,r.stores,'份')+
        tile(3,'在册人口',r.pop+r.people,r.people,'人')+'</div>'+
      works+'<div class="c-bulletin">'+
      box('钱粮出纳',row('税售扣饷与维护',sign(r.tax)+' 金')+row('营造支出',fmt(r.spent)+' 金')+row('新兵入营',fmt(r.wages)+' 金')+
        row('互市收支',sign(grainTrade)+' 金')+row('其他收支',sign(r.other)+' 金'))+
      box('仓储与军需',row('实收入仓',fmt(r.arrivals)+' 份')+row('已供口粮',fmt(r.rations)+' 份')+
        row('义仓收储 / 赈出',sign(r.relief)+' 份')+row('购粮 / 售粮',r.imports+' / '+r.exports+' 份')+row('转入军仓',r.sent+' 份'))+
      box('人户与织造',row('安置 / 迁出',r.settled+' / '+r.departed+' 人')+row('新兵成军',r.trained+' 人')+
        row('产丝 / 织造',r.silk+' 束 / '+r.woven+' 匹')+row('售锦',r.sales+' 匹')+row('其中售锦收入',r.revenue+' 金'))+
      '</div>';
  }
  function districts(st){
    if(!audit)return '<p role="status">正在核对各城账册…</p>';
    const region=s.cities[st.cityId].region;
    const groups={all:audit,region:audit.filter(r=>s.cities[r.id].region===region),
      trouble:audit.filter(r=>r.priority),unsigned:audit.filter(r=>!r.signed)};
    const labels={all:'全境',region,trouble:'待解',unsigned:'未颁令'};
    const buttons=Object.keys(groups).filter(k=>k!=='region'||groups[k].length!==audit.length)
      .map(k=>action('c-filter:'+k,labels[k]+' '+groups[k].length,filter===k)).join('');
    const rows=groups[filter],reports=rows.map(r=>r.settled).filter(Boolean);
    const sum=k=>reports.reduce((total,r)=>total+r[k],0);
    const volume=(key,name,id)=>'<div>'+art(id)+'<div><small>'+name+'</small><b>'+
      (reports.length?sign(sum(key)):'—')+'</b></div></div>';
    const recent=st.day-st.day%10;
    const date=recent?'第 '+(recent-9)+' 至 '+recent+' 日':'首旬尚未结算';
    const totals='<div class="c-overview c-net">'+volume('cash','府库增减 · 金',0)+
      volume('stores','民粮增减 · 份',1)+volume('people','人口增减 · 人',3)+'</div>';
    const summary='<div class="c-aggregate"><b>近旬入账 '+reports.length+' / '+rows.length+' 城</b>'+
      (reports.length?'<span>落成 '+sum('done')+' 项 · 工费 '+fmt(sum('spent'))+' 金</span>'+
        '<span>购粮 '+fmt(sum('imports'))+' · 售粮 '+fmt(sum('exports'))+' · 军输 '+fmt(sum('sent'))+' 份</span>':
        '<span>各城自首次颁令或划地之日起记账。</span>')+'</div>';
    const list=rows.map(r=>{
      const city=s.cities[r.id],p=st.provinces[r.id],here=r.id===st.cityId;
      const label=r.signed?aims[p.aim].name:r.charted?'依图营造':'未颁令';
      const body='<b>'+city.name+(here?' <small>本城</small>':'')+'</b><span>'+label+(r.charted&&!r.settled?' <small>待结</small>':'')+'</span>'+
        '<span>府库 '+fmt(p.gold)+'</span><span>民粮 '+fmt(p.food)+'</span>'+
        '<strong class="'+(r.priority?'c-minus':'')+'">'+r.status+'</strong>'+icon('right');
      return button('c-visit:'+city.id,body,'c-seat'+(here?' here':''));
    }).join('');
    return '<div class="c-history c-filters"><div role="group" aria-label="筛选辖城">'+buttons+
      '</div><small>'+date+'</small></div>'+totals+summary+
      header('各城现况','<small>选择城池议定当地城令</small>')+
      '<section class="c-seats" aria-label="辖城列表">'+(list||'<p>'+(filter==='unsigned'?'所辖城池均已颁令。':'当前没有待解的急务。')+'</p>')+'</section>';
  }
  function footer(st){
    if(page==='law'){
      const count=scopeCount(st,'realm'),local=scopeCount(st,'region');
      const place=s.cities[st.cityId].region;
      const range='<div class="c-scope"><span>施行于</span>'+action('c-scope:city','本城',scope==='city')+
        (local>1&&local<count?action('c-scope:region',place+' '+local+' 城',scope==='region'):'')+
        (count>1?action('c-scope:realm','全境 '+count+' 城',scope==='realm'):'')+'</div>';
      return range+button('c-enact:0','仅颁令','plain')+
        button('c-enact:1',(scope==='region'?'本州':scope==='realm'?'全境':'')+'颁令并推至旬报','gold confirm');
    }
    if(page==='land'){
      return '<small>'+(!rooms?'勘测中':selection.size?'已选 '+selection.size+' 处 · '+uses[zoneKey].name:'可划 '+rooms.length+' 处')+'</small>'+
        button('c-tab:law',drafted?'回去颁令':'调整城令','plain')+
        '<button class="gold confirm" data-live="c-submit" '+(!selection.size||waiting?'disabled':'')+'>划定用地</button>';
    }
    if(page==='audit')return '<small>'+(drafted?'切换城池会放弃未颁的草案':'总计只含已入账城池，现况按今日显示')+'</small>'+
      button('c-tab:report','本城旬报','plain')+button('c-tab:law','回到城令','gold confirm');
    return '<small>每旬十日，按实收实支记账</small>'+button('c-tab:law','调整城令','plain')+
      (st.civic?button('review','推至下一旬','gold confirm'):button('c-tab:land','规划用地','gold confirm'));
  }
  function render(reset=false){
    const st=getState();
    if(!live()||entryEpoch!==st.epoch)return;
    const preview=page==='law'||drafted?law:null;
    if((page==='land'||page==='law')&&forecastKey!==JSON.stringify(preview)){
      forecastKey=JSON.stringify(preview);estimate=null;
      post('forecast',{law:preview,seq:++seq});
    }
    const body=dlg.querySelector('.dlg-body');
    const old=body.querySelector('.c-viewport.enlarged'),x=old?.scrollLeft,y=old?.scrollTop;
    const list=body.querySelector('.c-tasks'),scroll=list?.scrollTop;
    const focus=dlg.contains(document.activeElement)&&document.activeElement.dataset.live;
    fill(dlg.querySelector('.c-head'),head(st));
    fill(body,page==='law'?settings(st):page==='land'?landPage(st):page==='audit'?districts(st):report(st));
    fill(dlg.querySelector('.dlg-foot'),footer(st));
    if(reset)body.scrollTop=0;
    const map=body.querySelector('.c-viewport.enlarged');
    if(map){
      map.scrollLeft=x??(map.scrollWidth-map.clientWidth)/2;
      map.scrollTop=y??(map.scrollHeight-map.clientHeight)/2;
    }
    if(scroll&&page==='land')body.querySelector('.c-tasks').scrollTop=scroll;
    if(focus&&!dlg.contains(document.activeElement)){
      dlg.querySelector('[data-live="'+focus+'"]')?.focus({preventScroll:true});
    }
    for(const target of dlg.querySelectorAll('.c-find')){
      target.title='在地图上查看';
      const [type,id]=target.dataset.live.split(':');
      target.setAttribute('aria-label','在地图上查看 '+(type==='c-road'?'道路 '+(+id+1):describe(st,+id)));
    }
  }
  function open(name='law'){
    const st=getState();
    if(s.cities[st.cityId].f!==st.player||st.status!=='playing')return;
    entryEpoch=st.epoch;
    forecastKey='';zoom=false;
    law={...(st.civic?.signed?st.civic.law:rules.template(0))};
    scope='city';drafted=false;zoneKey=2;selection=new Set();rooms=null;waiting=false;
    audit=null;filter='all';
    issue=st.civic?.history.length?0:-1;
    page=name in pages?name:'law';
    modal(title(st),' ',' ','council');
    const strip=document.createElement('div');
    strip.className='c-head';
    dlg.querySelector('.dlg-head').after(strip);
    render(true);
    if(page==='land')post('survey');
    if(page==='audit')post('audit');
  }
  function update(data){
    if(!live()||data.epoch!==entryEpoch)return;
    if(data.audit){
      const seat=getState().cityId;
      audit=data.audit.sort((a,b)=>b.priority-a.priority||Number(b.id===seat)-Number(a.id===seat)||
        Number(!!b.settled)-Number(!!a.settled)||a.id-b.id);
      if(page==='audit')render();
      return;
    }
    if(data.forecast){
      if(data.seq===seq){
        estimate=data.forecast;
        if(page==='law'||page==='land')render();
      }
      return;
    }
    if(!data.rooms){
      forecastKey='';audit=null;
      if(page==='audit')post('audit');
    }
    if(data.rooms){
      rooms=data.rooms;selection=new Set([...selection].filter(i=>rooms.includes(i)));
      waiting=false;
    }else if(page==='land'&&data.grid){
      rooms=null;selection.clear();post('survey');
    }else if(waiting)waiting=false;
    render();
  }
  function command(cmd,arg){
    const st=getState(),n=Number(arg);
    if(cmd==='council'){open(arg);return true}
    if(cmd==='stopReview'){post('speed',{value:0});return true}
    if(cmd==='review'||cmd==='unzone'||cmd==='unroad'||cmd==='unclear'){
      if(cmd==='review'){
        if(dlg.open)dlg.close();
        post('review');
      }else{
        if(!live())dlg.close();
        post('withdraw',cmd==='unzone'?{i:n}:cmd==='unclear'?{remove:n}:{road:n});
      }
      return true;
    }
    if(!cmd.startsWith('c-')||!live()||st.epoch!==entryEpoch)return false;
    const key=cmd.slice(2);
    if(key==='visit'){
      if(n===st.cityId){page='law';render(true)}
      else if(s.cities[n]?.f===st.player)visit(n);
      return true;
    }
    if(key==='filter'){filter=arg;render(true);return true}
    if(key==='tab'){
      page=arg;render(true);
      if(page==='land'&&!rooms)post('survey');
      if(page==='audit'&&!audit)post('audit');
      return true;
    }
    if(key==='enact'){
      dlg.close();post('decree',{law,scope,review:!!n});return true;
    }
    if(key==='map'||key==='find'){
      dlg.close();locate(key==='map'?null:n,zoneKey);return true;
    }
    if(key==='road'&&st.roads[n]){
      dlg.close();locate(null,zoneKey,n);return true;
    }
    if(key==='submit'){
      if(!selection.size||waiting)return true;
      waiting=true;post('design',{ids:[...selection],k:zoneKey});
    }
    if(key==='plot'&&rooms?.includes(n)){
      if(selection.has(n))selection.delete(n);else selection.add(n);
    }
    if(key==='aim'){
      const {works,auto}=law;
      law={...rules.template(n),works,auto};
    }
    if(key==='scope')scope=arg;
    if(key==='zoom')zoom=!zoom;
    if(key==='zone')zoneKey=n;
    if(key==='auto')law.auto=!!n;
    if(['grain','draft','works'].includes(key))law[key]=n;
    if(['aim','auto','grain','draft','works'].includes(key))
      drafted=!st.civic?.signed||Object.keys(law).some(k=>law[k]!==st.civic.law[k]);
    if(key==='back')issue=n;
    render();return true;
  }
  return {summary,command,update,open,works,progress,project};
}
