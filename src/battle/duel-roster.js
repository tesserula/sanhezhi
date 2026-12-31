// SPDX-License-Identifier: MPL-2.0
// Practice matches have no campaign seats. Only published officer names
// are accepted in a link. Never copy an arbitrary query into the roster.
function duelPractice(officers,home,away,params){
  'use strict';
  const direct=params.get('duel')==='1';
  const find=key=>officers.find(o=>o.name===params.get(key))?.id;
  const a=direct?find('hero')??home:home;
  let d=direct?find('foe')??away:away;
  if(d===a)d=a===away?home:away;
  const level=direct&&/^[012]$/.test(params.get('level'))?Number(params.get('level')):1;
  return {direct,a,d,level};
}

// The practice field can pair two officers of one house. Use full names
// on matching standards, and preserve compound surnames on separate ones.
function duelStandards(left,right){
  const family=name=>/^(诸葛|司马|夏侯|公孙|皇甫|太史|淳于|成公|北宫)/.exec(name)?.[0]||
    name.slice(0,name.length>3?2:1);
  const a=family(left),d=family(right);
  return a===d?{a:left.slice(0,3),d:right.slice(0,3)}:{a,d};
}

function duelRoster(view,drill,rules,armory){
  'use strict';
  const {moves,style,profile}=rules;
  const candidates=drill.officers.map(o=>{
    const {skill,specialty}=profile(o),{weapon}=battleRegalia({hero:o.id,name:o.name});
    const art=armory(weapon).arts[style({...o,skill,specialty})];
    const search=o.name+weapon+art.name+moves[specialty].name;
    return {id:o.id,name:o.name,skill,wit:o.wit,weapon,specialty,art,search};
  });
  const presets=[['张飞','吕布'],['马超','许褚'],['赵云','张郃'],['关羽','黄忠']]
    .map(pair=>pair.map(name=>candidates.find(f=>f.name===name))).filter(pair=>pair.every(Boolean));
  const sheet=document.createElement('dialog');
  sheet.className='duel-roster';sheet.setAttribute('aria-label','演武点将');
  const seat=(side,name)=>`<button class="roster-seat" data-seat="${side}">
    <span><i>${name}</i><b></b><em></em></span><small></small><span class="roster-gift"></span>
  </button>`;
  sheet.innerHTML=`
    <section class="roster-head"><h2>演武点将</h2><span>不拘年代与阵营，演武不计入战役</span>
      <button data-picker="back" aria-label="关闭点将台">×</button>
    </section>
    <div class="roster-seats">
      ${seat('a','我方')}
      <button class="roster-swap" data-picker="swap" title="交换双方" aria-label="交换双方">⇄</button>
      ${seat('d','对手')}
    </div>
    <div class="roster-presets" aria-label="推荐对阵">${presets.map(([a,d],i)=>
      `<button data-match="${i}">${a.name}<i> 对 </i>${d.name}</button>`).join('')}</div>
    <div class="roster-filter">
      <strong></strong>
      <input type="search" autocomplete="off" placeholder="搜姓名、兵器或绝技" aria-label="搜索武将">
      <select aria-label="武将排序"><option value="skill">武艺优先</option><option value="wit">智略优先</option></select>
    </div>
    <div class="roster-list" role="group" aria-label="候选武将"></div>
    <div class="roster-actions">
      <label>难度<select aria-label="演武难度"><option value="0">入门</option><option value="1">常规</option><option value="2">困难</option></select></label>
      <button data-picker="cancel">取消</button><button data-picker="apply">两军列阵</button>
    </div>`;
  view.append(sheet);
  const get=s=>sheet.querySelector(s),list=get('.roster-list'),query=get('input');
  const order=get('.roster-filter select'),difficulty=get('.roster-actions select');
  let pair,seatId;
  // The list is built once, on first use. Keyboard and pointer focus
  // survive a pick even with a long filtered list on a small phone.
  for(const f of candidates){
    const btn=f.button=document.createElement('button');
    btn.dataset.candidate=f.id;
    btn.innerHTML='<b></b><i></i><span></span>';
    btn.querySelector('b').textContent=f.name;
    btn.querySelector('i').textContent=f.art.name;
    btn.title=f.weapon+' · '+f.art.text;
    btn.querySelector('span').textContent='武 '+f.skill+'　智 '+f.wit;
  }
  function filter(){
    const key=order.value,needle=query.value.trim();
    const matches=candidates.filter(o=>o.search.includes(needle));
    matches.sort((x,y)=>y[key]-x[key]||y.skill-x.skill||x.id-y.id);
    get('.roster-filter strong').textContent=(seatId==='a'?'我方':'对手')+' · '+matches.length;
    list.replaceChildren(...matches.map(o=>o.button));
    if(!matches.length){
      const msg=document.createElement('p');msg.textContent='未找到武将，试试姓名或兵器。';list.append(msg);
    }
    list.scrollTop=0;
  }
  function display(){
    for(const s of ['a','d']){
      const f=candidates[pair[s]],node=get('[data-seat="'+s+'"]');
      node.setAttribute('aria-pressed',String(s===seatId));
      node.querySelector('b').textContent=f.name;
      node.querySelector('em').textContent=f.weapon;
      node.querySelector('small').textContent='武艺 '+f.skill+'　智略 '+f.wit+'　擅长'+moves[f.specialty].name;
      node.querySelector('.roster-gift').textContent=f.art.name+' · '+f.art.text;
    }
    const other=seatId==='a'?'d':'a';
    for(const f of candidates){
      f.button.disabled=f.id===pair[other];
      f.button.setAttribute('aria-pressed',String(f.id===pair[seatId]));
    }
    for(const btn of sheet.querySelectorAll('[data-match]')){
      const [a,d]=presets[btn.dataset.match];
      btn.setAttribute('aria-pressed',String(pair.a===a.id&&pair.d===d.id));
    }
    get('.roster-filter strong').textContent=(seatId==='a'?'我方':'对手')+' · '+list.querySelectorAll('button').length;
  }
  function close(){if(sheet.open)sheet.close()}
  function open(d){
    pair={a:d.a.hero,d:d.d.hero};seatId='a';
    query.value='';difficulty.value=String(drill.level);
    filter();display();sheet.showModal();get('[data-seat=a]').focus({preventScroll:true});
  }
  query.addEventListener('input',filter);
  function key(e){
    if(e.target!==query||e.key!=='Enter'||e.isComposing)return;
    e.preventDefault();list.querySelector('button:enabled')?.click();
  }
  order.addEventListener('change',filter);
  sheet.addEventListener('click',e=>{
    e.stopPropagation();
    const btn=e.target.closest('button');
    if(!btn||btn.disabled)return;
    const {candidate,seat,match,picker}=btn.dataset;
    if(picker==='back'||picker==='cancel'){close();return}
    if(picker==='apply'){
      close();drill.match(pair.a,pair.d,Number(difficulty.value));return;
    }
    if(picker==='swap')pair={a:pair.d,d:pair.a};
    if(candidate!=null)pair[seatId]=Number(candidate);
    if(seat){seatId=seat;query.value='';filter()}
    if(match!=null){
      const [a,d]=presets[match];pair={a:a.id,d:d.id};query.value='';filter();
    }
    HanAudio.play('piece');display();
  });
  return {open,close,key,get showing(){return sheet.open}};
}
if(typeof module!=='undefined')module.exports={duelPractice,duelStandards};
