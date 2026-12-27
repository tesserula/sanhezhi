// SPDX-License-Identifier: MPL-2.0
/* The military register is a read-only view of the same reports as the map.
 * Staging is an intention, with an earliest date. Only a march has an ETA. */
function campaignIntelligence(helpers){
  'use strict';
  const {book,rules,getState,button,model}=helpers;
  const name=id=>s.cities[id].name;
  const gap=n=>(n>0?'+':'')+fmt(n);
  const intent=(f,g)=>F[f].name+'军在'+name(g.from)+'集结，拟取'+name(g.to);
  const date=(g,day)=>g.ready>day?'最早 '+(g.ready-day)+' 日后出兵':'待命，尚未出兵';
  function warnings(st){
    return st.rivals.flatMap((state,f)=>{
      const g=state?.goal;
      return g?.enemy===s.player?[{f,g,text:intent(f,g)}]:[];
    }).sort((a,b)=>a.g.ready-b.g.ready||a.f-b.f);
  }
  function bulletins(st){
    return warnings(st).map(({f,g,text})=>button('intel:'+f,art(9)+'<span>'+text+
      '<small>'+date(g,st.day)+' · 查看动向</small></span>'+icon('right'),'r-alert r-event')).join('');
  }
  function operations(f,st){
    const hostile=m=>(!m.purpose||m.purpose==='attack')&&s.cities[m.to].f!==m.f;
    const incoming=st.armies.filter(m=>m.f!==f&&hostile(m)&&s.cities[m.to].f===f&&
      (m.f!==s.player||st.peace[f]<=m.due)).sort((a,b)=>a.due-b.due);
    const moving=st.armies.filter(m=>m.f===f);
    const attack=moving.find(m=>hostile(m)&&s.cities[m.to].f===s.player&&st.peace[f]<=m.due)||
      moving.find(m=>hostile(m)&&s.cities[m.to].f!==s.player);
    const rival=st.rivals[f],goal=rival.goal;
    const relief=moving.find(m=>m.purpose==='rescue'&&s.cities[m.to].f===f);
    const guard=moving.find(m=>m.purpose==='guard'&&s.cities[m.to].f===f);
    const status=attack?'出征':goal?'集结':relief?'驰援':incoming.length?'守城':guard?'增防':rival.rest>st.day?'休整':'治政';
    const danger=goal?.enemy===s.player||attack&&s.cities[attack.to].f===s.player;
    return {incoming,moving,attack,goal,relief,guard,status,danger};
  }
  function badge(f,st){
    const {status,danger}=operations(f,st);
    return button('intel:'+f,'察看动向 · '+status,'l-ledger ri-link'+(danger?' r-alert':''));
  }
  const project=p=>p.project?book.tools[p.project].name+' · '+p.next+' 日后':
    p.opened?'上旬建成'+book.tools[p.opened].name:'暂无新工';
  const aim=p=>rules.aims[p.aim]?.name||'尚未布政';
  function local(c,st,front){
    const p=st.provinces[c.id];
    return button('intel:'+c.f,'<b>'+c.name+'军情</b><em>'+F[c.f].name+'军动向'+icon('right')+'</em>'+
      '<small><span>'+(front?'前线':'腹地')+' · '+aim(p)+'</span><span>'+project(p)+'</span></small>','ri-local');
  }
  function reliefEstimate(to,days,st){
    const army=st.threats.map(i=>st.armies[i]).find(m=>m.to===to);
    if(army){
      // Marching at the same hour is too late. Orders settle in dispatch order.
      const lead=(army.due-st.day-days)*24+(army.startHour||0)-st.hour;
      const time=Math.floor(Math.abs(lead)/24)+' 日 '+Math.abs(lead)%24+' 时';
      const note=lead>0?'援军早到 '+time:lead<0?'援军晚到 '+time:'同时抵达，敌军先接战';
      return '<p class="ri-arrival'+(lead>0?'':' warn')+'">'+F[army.f].name+'军 '+fmt(army.n)+' 人正在进攻。'+note+'。</p>';
    }
    const signal=warnings(st).find(w=>w.g.to===to);
    if(!signal)return '';
    const {f,g}=signal;
    const early=st.day+days<g.ready;
    return '<p class="ri-arrival">'+F[f].name+'军在'+name(g.from)+'集结，'+date(g,st.day)+'。'+
      (early?'援军能在对方最早出兵前到达。':'对方可能先行出兵，仍需留意军报。')+'</p>';
  }
  function situation(f,st,ops){
    const {goal,attack,incoming,relief,danger}=ops;
    const movement=attack||relief||incoming[0]||ops.guard;
    let text,sub,link='',target;
    if(goal){
      target=goal.to;
      text=intent(f,goal);
      sub='<span>'+date(goal,st.day)+'。</span>'+name(goal.from)+'驻军 '+fmt(s.cities[goal.from].troops)+
        ' 人，'+name(goal.to)+'守军 '+fmt(s.cities[goal.to].troops)+' 人。';
      link=button('scout:'+goal.from,'察看'+name(goal.from),'plain');
    }else if(movement){
      const m=movement;
      target=m.to;
      const action=m===relief?'驰援':m===ops.guard?'增防':book.tactics[m.tid].name;
      text=F[m.f].name+'军自'+name(m.from)+action+name(m.to);
      sub=fmt(m.n)+' 人已在路上，'+G.remaining(s,m)+'后抵达。';
      link=button('route:'+st.armies.indexOf(m),'追踪行军','plain');
    }else if(st.day<6){
      text='各城勘察农桑，清点兵粮';
      sub='开局六日内陆续颁令，此后每旬按城情调整。';
    }else{
      const rest=st.rivals[f].rest-st.day;
      text=rest>0?'军队休整，暂缓出征':'各城治政，尚无出征军令';
      sub=rest>0?'尚余 '+rest+' 日，各城仍可调兵驰援。':'留意各城的粮草、募兵与营造进度。';
    }
    if(danger&&G.neighbors[target].some(i=>s.cities[i].f===s.player))
      link+=button('aid:'+target,'增援'+name(target),'gold');
    return '<section class="ri-situation'+(danger?' r-alert':'')+'"><div><b>'+text+'</b><small>'+sub+'</small></div>'+
      (link?'<div class="ri-response">'+link+'</div>':'')+'</section>';
  }
  function visit(f){
    const st=getState(),r=st.rivals[f],land=s.cities.filter(c=>c.f===f);
    if(!r||!land.length)return;
    const ops=operations(f,st);
    const current=new Set(s.cities.map(c=>c.f));
    const options=F.map((v,i)=>i!==s.player&&current.has(i)?'<option value="'+i+'" '+(i===f?'selected':'')+'>'+
      v.name+' · '+v.lord+'</option>':'').join('');
    const p=c=>st.provinces[c.id];
    const total=read=>land.reduce((v,c)=>v+read(c),0);
    const men=total(c=>c.troops)+ops.moving.reduce((v,m)=>v+m.n,0);
    const number=(key,n)=>'<div><small>'+key+'</small><b>'+fmt(n)+'</b></div>';
    const tally=number('辖城',land.length)+number('在册人口',total(c=>p(c).pop))+number('总兵力',men)+number('在建',total(c=>p(c).works));
    const account=r.returns?['上旬 · '+r.returns+' 城报账','新建 '+r.done+' 处','户口 '+gap(r.people),'练兵 '+fmt(r.trained),'军输 '+fmt(r.sent)]
      .map(item=>'<span>'+item+'</span>').join(''):
      '各城每旬结算一次，届时可查营造、户口、练兵和军粮。';
    const treaty=st.peace[f]-st.day,left=st.cooldown[f]-st.day;
    const truce=treaty>0?'<small>停战尚余 '+treaty+' 日</small>':left>0?'<small>'+left+' 日后可议和</small>':
      st.gold<2200?'<small>议和缺 '+fmt(2200-st.gold)+' 金</small>':button('truce:'+f,'议和 · 2,200 金','plain');
    const isFront=c=>G.neighbors[c.id].some(i=>s.cities[i].f!==f);
    const filters=[['全部城邑',()=>true],['临敌',isFront],['营造',c=>p(c).works],['粮减',c=>p(c).net<0]];
    const rank=c=>(c.id===s.selected?100:0)+(c.id===ops.goal?.from||c.id===ops.attack?.from?60:0)+
      (ops.incoming.some(m=>m.to===c.id)?45:0)+(c.id===F[f].home?30:0)+(isFront(c)?10:0)+(p(c).works?5:0);
    land.sort((a,b)=>rank(b)-rank(a)||b.troops-a.troops||a.id-b.id);
    modal('诸侯动向','<div class="ri-header f'+f+'"><div class="ri-side">'+face(F[f].hero)+
      '<div><small>'+ops.status+' · '+(treaty>0?'与我停战':'第 '+(st.day+1)+' 日')+'</small>'+
      '<select aria-label="切换势力" id="ri-owner">'+options+'</select></div></div><div class="ri-totals">'+tally+'</div></div>'+
      situation(f,st,ops)+'<div class="ri-account">'+account+'</div>'+
      '<div class="ri-filter" role="group" aria-label="筛选城邑">'+filters.map(([title,test],i)=>
        '<button data-filter="'+i+'" aria-pressed="'+(i===0)+'">'+title+' '+land.filter(test).length+'</button>').join('')+'</div>'+
      '<div id="ri-cities" aria-label="城邑动向"></div>',button('diplomacy','天下形势','plain')+truce,'wide ri-book');
    $('#ri-owner').onchange=e=>visit(Number(e.target.value));
    const list=$('#ri-cities');
    function draw(index){
      list.innerHTML=land.filter(filters[index][1]).map(c=>{
        const info=p(c),k=info.project||info.opened||rules.aims[info.aim]?.art||9;
        const place=c.id===ops.goal?.from?'集结地':c.id===F[f].home?'治所':isFront(c)?'前线':'腹地';
        return button('scout:'+c.id,'<span><b>'+c.name+'</b><small>'+place+' · '+(G.officers[c.hero]?.name||'太守缺位')+'</small></span>'+
          '<span>'+aim(info)+'<small>'+(info.aim==null?'尚无政令':rules.grain[info.grain].name+' · '+rules.enlist[info.draft].name)+'</small></span>'+
          '<span>驻军 '+fmt(c.troops)+'<small>民粮 '+fmt(info.food)+' <em class="'+(info.net<0?'warn':'')+'">'+gap(info.net)+'/旬</em></small></span>'+
          '<span class="ri-work">'+model(k)+'<span>'+project(info)+'<small>府库 '+fmt(info.gold)+' 金</small></span></span>'+icon('right'),'ri-city');
      }).join('')||'<p>本势力暂无符合条件的城邑。</p>';
      list.scrollTop=0;
    }
    const filter=dlg.querySelector('.ri-filter');
    filter.onclick=e=>{
      const b=e.target.closest('button');
      if(!b)return;
      for(const tab of filter.children)tab.setAttribute('aria-pressed',tab===b);
      draw(Number(b.dataset.filter));
    };
    draw(0);
  }
  return {visit,local,badge,warnings,bulletins,reliefEstimate};
}
