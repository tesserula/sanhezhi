// SPDX-License-Identifier: MPL-2.0
/* Campaign resource bar. The clock and stocks are supplied by Worker snapshots. */
function chengduHud(root,helpers){
  'use strict';
  const {row,button,fill,reduced}=helpers,seasons='春夏秋冬';
  const resources=[
    {key:'cash',label:'府库',unit:'金',image:0,alert:'每旬亏损'},
    {key:'food',label:'民粮',unit:'份',image:1,alert:'每旬缺粮'},
    {key:'res',label:'在册人口',unit:'人',image:3,alert:'住位不足'},
    {key:'troop',label:'本城驻军',unit:'人',image:2,alert:'军仓无粮'}
  ];
  const speedButton=n=>`<button data-live="speed:${n}" aria-label="${n?n+' 倍速':'暂停'}" aria-pressed="false">
    <span class="h-glyph" aria-hidden="true">${'<i></i>'.repeat(n===8?3:n===1?1:2)}</span>
    <span>${n?n+'×':'暂停'}</span></button>`;
  const inspect='aria-expanded="false" aria-controls="h-detail"';
  const resource=({key,label,image})=>`<button data-live="glance:${key}" ${inspect} class="l-stat">
    <span class="h-token">${art(image)}</span>
    <span class="h-value"><small>${label}${icon('down')}</small><strong id="${key}"></strong></span>
    <span class="h-change" aria-hidden="true"></span></button>`;
  root.innerHTML=`
    <button data-live="campaigns" class="logo" aria-label="山河志 · 选择战役" title="选择战役与势力"><span>山河志</span><i>战役</i></button>
    <div class="h-time">
      <button data-live="glance:date" ${inspect} class="l-date" id="l-date">
        <i class="almanac" aria-hidden="true"><i class="h-hand"></i></i>
        <span><small><span id="h-year"></span><time id="h-hour"></time></small><b id="h-date"></b></span>
      </button>
      <div id="speeds" role="group" aria-label="时间流速">${[0,1,3,8].map(speedButton).join('')}</div>
    </div>
    <div class="h-resources" role="group" aria-label="本城资源">${resources.map(resource).join('')}</div>
    <div class="h-actions">
      <button data-live="log" aria-label="天下纪事">${art(11)}<span>纪事</span></button>
      <button data-live="help" aria-label="经营指南">${art(13)}<span>指南</span></button>
      <button data-live="menu" aria-label="游戏菜单">${art(14)}${icon('menu')}<span>菜单</span></button>
    </div>
    <section id="h-detail" aria-labelledby="h-heading" hidden>
      <div class="h-head"><h2 id="h-heading"></h2><button data-live="dismiss" aria-label="收起详情">${icon('close')}</button></div>
      <div class="h-lines"></div>
    </section>`;
  const find=q=>root.querySelector(q);
  const wheel=find('.almanac'),hand=find('.h-hand'),date=find('#l-date');
  const year=find('#h-year'),day=find('#h-date'),log=find('[data-live="log"]');
  const speeds=Array.from(find('#speeds').children);
  const sheet=find('#h-detail'),heading=find('#h-heading'),lines=find('.h-lines');
  const closeBtn=sheet.querySelector('[data-live="dismiss"]');
  const cell={};
  for(const item of resources){
    const value=find('#'+item.key),trigger=value.closest('button');
    cell[item.key]={...item,value,trigger,change:trigger.querySelector('.h-change')};
  }
  let active=null,latest,lastLog,lastSpeed,lastDay;
  const assign=(el,text)=>{if(el.textContent!==text)el.textContent=text};
  const signed=(n,unit)=>`<span class="${n<0?'h-loss':'h-gain'}">${sign(n)} ${unit}</span>`;
  function renderSheet(){
    if(!active)return;
    const {calendar:c,stats:st,cities,reserve,arms,cityId}=latest;
    const city=s.cities[cityId].name;
    const key=active.dataset.live.split(':')[1];
    const entry=cell[key];
    const more=(target,label)=>button('pursue:'+target,label+icon('right'),'l-ledger');
    if(entry)assign(heading,entry.label+' · '+fmt(entry.last)+' '+entry.unit);
    let html;
    switch(key){
      case 'date':{
        assign(heading,c.year+' 年 '+c.month+' 月 '+c.day+' 日 · '+seasons[c.season]);
        const next=seasons[(c.season+1)%4];
        const branch='子丑寅卯辰巳午未申酉戌亥'[Math.floor((c.hour+1)/2)%12];
        html=row(G.scenario(latest.scenarioId).title,phase(c.hour)+' · '+branch+'时 '+hourText(c.hour))+
          row('时令收成',c.rate*100+'%')+
          row('下次募兵与安置',c.untilRecruit+' 日后')+
          row('收税与售锦',c.untilTax+' 日后')+
          row('距入'+next,c.untilSeason+' 日')+
          '<p>常速每 2 秒走 1 小时，零点换日。入'+next+'后收成为平季的 '+c.nextRate*100+'%。</p>'+button('new','选择战役与势力'+icon('right'),'l-ledger');
        break;
      }
      case 'cash':
        html=row('每旬预计结余',signed(st.trade,'金'))+
          row('商税 / 户税',fmt(st.business)+' / '+fmt(st.poll))+
          row('售锦收入',fmt(st.revenue)+' 金')+
          row('军饷 / 净维护费',fmt(st.salary)+' / '+fmt(st.expenses-st.saved))+
          '<p>'+c.untilTax+' 日后收税。营造、募兵等另计。</p>'+more('ledger','查阅经营簿');
        break;
      case 'food':
        html=row('每旬预计结余',signed(st.net,'份'))+
          row('收成 / 运力',fmt(st.gross)+' / '+fmt(st.cap))+
          row('入仓 / 口粮',fmt(st.arrivals)+' / '+fmt(st.need))+
          row('义仓储备',fmt(reserve)+' 份')+
          (st.winterReserve?row('预计过冬另需',fmt(st.winterReserve)+' 份'):'')+
          '<p>每日入仓，义仓调剂和军粮调拨另计。</p>'+more('ledger','查阅经营簿');
        break;
      case 'res':
        html=row('住位 / 户籍上限',fmt(st.homes)+' / '+fmt(st.registry))+
          row('农民 / 商贩',fmt(st.farmers)+' / '+fmt(st.merchants))+
          row('可转业平民',fmt(st.free)+' 人')+
          '<p>每五日可从'+city+'安置至多 '+st.settle+' 人。</p>'+more('people','查看'+city+'户籍');
        break;
      case 'troop':
        html=row('军仓存粮',fmt(cities[cityId][1])+' 份')+
          row('士气',cities[cityId][3]+'%')+row('在训新兵',fmt(st.training)+' 人')+
          row('军械储备',fmt(arms)+' 套')+more('war','查看'+city+'军务');
        break;
    }
    fill(lines,html);
  }
  function position(){
    if(!active)return;
    const {left,width}=active.getBoundingClientRect();
    const center=left+width/2;
    const x=Math.max(6,Math.min(center-sheet.offsetWidth/2,root.clientWidth-sheet.offsetWidth-6));
    sheet.style.left=Math.round(x)+'px';
    sheet.style.setProperty('--pin',Math.round(center-x)+'px');
  }
  function hide(returnFocus=false){
    if(!active)return false;
    const former=active;
    active=null;
    former.setAttribute('aria-expanded','false');
    sheet.hidden=true;
    if(returnFocus)former.focus({preventScroll:true});
    return true;
  }
  function toggle(key){
    const trigger=key==='date'?date:cell[key]?.trigger;
    const same=trigger===active;
    hide();
    if(same||!trigger||!latest)return;
    active=trigger;
    active.setAttribute('aria-expanded','true');
    renderSheet();
    sheet.hidden=false;
    position();
    if(trigger.matches(':focus-visible'))closeBtn.focus({preventScroll:true});
  }
  new ResizeObserver(position).observe(root);
  document.addEventListener('pointerdown',e=>{
    if(!active||sheet.contains(e.target)||e.target.closest('#hud [aria-controls="h-detail"]'))return;
    // A map press dismissing a resource detail must not also demolish a plot.
    hide();
    if(world.contains(e.target))e.stopPropagation();
  },true);
  document.addEventListener('focusin',e=>{
    if(active&&!root.contains(e.target))hide();
  });
  function readNews(){
    log.classList.remove('h-unread');
    log.setAttribute('aria-label','天下纪事');
  }
  // Never round stocks up to funds the player cannot actually spend.
  function shortStock(n,full){
    if(n<100000)return full;
    const base=n<1e8?1e4:1e8;
    const precision=n>=base*1000?1:10;
    return Math.floor(n*precision/base)/precision+(base===1e4?'万':'亿');
  }
  function stock(item,n,loss,d,reset){
    if(item.last===n&&item.loss===loss)return;
    item.loss=loss;
    item.trigger.classList.toggle('h-short',loss);
    const delta=n-item.last;
    item.last=n;
    const value=fmt(n);
    assign(item.value,value);
    item.value.classList.toggle('h-long',n>=100000&&n<1000000);
    item.value.classList.toggle('h-abbr',n>=1000000);
    item.value.dataset.short=shortStock(n,value);
    item.trigger.setAttribute('aria-label',item.label+' '+value+' '+item.unit+(loss?'，'+item.alert:'')+'，查看明细');
    // Avoid four floating messages per second from daily grain movement at 8x.
    if(!delta||reset||reduced.matches||(item.key==='food'&&d!==lastDay&&Math.abs(delta)<500))return;
    const el=item.change;
    assign(el,sign(delta));
    el.classList.toggle('h-loss',delta<0);
    el.classList.toggle('h-gain',delta>0);
    item.animation?.cancel();
    item.animation=el.animate([
      {opacity:0,transform:'translateY(5px)'},{opacity:1,transform:'none',offset:.16},
      {opacity:1,transform:'none',offset:.68},{opacity:0,transform:'translateY(-6px)'}
    ],{duration:1150});
    item.animation.onfinish=()=>{el.textContent=''};
  }
  function update(data){
    if(latest?.epoch!==data.epoch){
      hide();
      const name=s.cities[data.cityId].name;
      find('.h-resources').setAttribute('aria-label',name+'资源');
      cell.troop.label=name+'驻军';
      cell.troop.trigger.querySelector('small').firstChild.data=cell.troop.label;
      for(const item of Object.values(cell)){
        item.animation?.cancel();item.change.textContent='';item.last=undefined;
      }
      lastDay=undefined;
    }
    latest=data;
    const {day:d,calendar:c,speed,stats:st}=data;
    const h=c.hour,period=phase(h),clock=hourText(h);
    document.body.dataset.phase=period;
    assign(find('#h-hour'),clock);
    hand.style.transform='rotate('+((24*d+h)*15+180)+'deg)';
    date.setAttribute('aria-label',c.year+' 年 '+c.month+' 月 '+c.day+' 日，'+seasons[c.season]+'季，'+period+clock+'，查看时令');
    date.title=G.scenario(data.scenarioId).title+' · '+period+' '+clock;
    const reset=lastDay===undefined||d<lastDay;
    if(d!==lastDay){
      const season=seasons[c.season];
      wheel.className='almanac season-'+season;
      hand.style.transition=reset?'none':'';
      assign(year,c.year+season);
      const dayText=c.day>20&&c.day<30?'廿'+cn(c.day-20):(c.day<=10?'初':'')+cn(c.day);
      assign(day,cn(c.month)+'月'+dayText);
      date.dataset.season=season;
    }
    if(speed!==lastSpeed){
      const fast=speeds.at(-1),review=speed===48;
      assign(fast.lastElementChild,review?'48×':'8×');
      fast.setAttribute('aria-label',review?'推至旬报中，点此改为 8 倍速':'8 倍速');
      for(const b of speeds){
        const on=Number(b.dataset.live.split(':')[1])===speed||b===fast&&review;
        b.classList.toggle('active',on);
        b.setAttribute('aria-pressed',String(on));
      }
      root.dataset.speed=speed;
      lastSpeed=speed;
    }
    stock(cell.cash,data.gold,st.trade<0,d,reset);
    stock(cell.food,data.food,st.net<0,d,reset);
    stock(cell.res,data.pop,st.homes<data.pop,d,reset);
    stock(cell.troop,data.cities[data.cityId][0],!data.cities[data.cityId][1],d,reset);
    const event=data.log[0].day+' '+data.log[0].msg;
    if(reset)readNews();
    else if(lastLog!==event){
      log.classList.add('h-unread');
      log.setAttribute('aria-label','天下纪事，有新消息');
    }
    const alert=data.threats.length>0||data.rivals.some(r=>r?.goal?.enemy===data.player);
    log.classList.toggle('h-alarm',alert);
    assign(log.querySelector('span'),alert?'军报':'纪事');
    log.title=alert?'边境有军情，查看军报':'查看天下纪事';
    log.setAttribute('aria-label',alert?log.title:log.classList.contains('h-unread')?'天下纪事，有新消息':'天下纪事');
    lastLog=event;lastDay=d;
    renderSheet();
  }
  return {toggle,hide,readNews,update};
}
