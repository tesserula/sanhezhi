// SPDX-License-Identifier: MPL-2.0
// This panel only receives a finished local film. No battle command
// can be sent to the campaign or the practice engine from here.
function duelStudySheet(view,rules,ordinal,artOf){
  'use strict';
  const sheet=document.createElement('dialog');
  sheet.className='duel-study';
  sheet.setAttribute('aria-label','回放拆招');
  const efforts=['未发力','发力','精准'];
  sheet.innerHTML=`
    <header><h2></h2><button data-back aria-label="返回回放">×</button></header>
    <p class="study-foe"></p><p class="study-actual"><span></span><span></span><span></span></p>
    <div class="study-choices" aria-label="试算条件">
      ${efforts.map((name,i)=>`<button data-effort="${i}">${name}</button>`).join('')}
      <button data-tech></button>
    </div>
    <table aria-label="各招损失与剩余气力">
      <thead><tr><th>我方</th><th>我损</th><th>敌损</th><th>净差</th><th>余气</th><th>推演</th></tr></thead>
      <tbody>${rules.moves.map((m,i)=>`<tr><th scope="row">${m.name}</th><td></td><td></td><td></td><td></td>
        <td><button data-take="${i}" aria-label="试演${m.name}">试演</button></td></tr>`).join('')}</tbody>
    </table>
    <output></output>
    <footer><small>试演只重放这一合，保留敌招与发力，不改战果。</small><button data-back>返回回放</button></footer>`;
  view.append(sheet);
  const rows=sheet.querySelectorAll('tbody tr'),buttons=sheet.querySelectorAll('[data-effort]');
  const tech=sheet.querySelector('[data-tech]'),signed=n=>n>0?'+'+n:String(n);
  const label=(s,value)=>sheet.querySelector(s).textContent=value;
  let film,original,selected,take;
  function display(trial){
    selected=trial;
    const {options,available,armed,effort,us,net,move}=trial;
    const art=artOf(film.current,film.current.player);
    const status=available?(armed?'已选':'启用'):us.spent?'已用':'二合可用';
    tech.disabled=!available;tech.textContent=art.name+' · '+status;
    tech.title=art.text;tech.setAttribute('aria-pressed',String(armed));
    buttons.forEach((btn,i)=>btn.setAttribute('aria-pressed',String(i===effort)));
    let best;
    rows.forEach((row,i)=>{
      const result=options[i];
      const link=trial.links?.[film.current.player]===i?rules.links[i]:null;
      const action=row.querySelector('button');
      action.disabled=!result;
      row.cells[0].textContent=rules.moves[i].name+(link?' · '+link.name:'');
      row.cells[0].title=link?.text||'';
      row.classList.toggle('original',i===move);
      row.classList.toggle('unavailable',!result);
      if(!result){
        row.cells[1].colSpan=4;row.cells[1].textContent='气力不足';
        for(let j=2;j<=4;j++)row.cells[j].hidden=true;
        return;
      }
      row.cells[1].colSpan=1;
      const values=[result.own,result.foe,signed(result.net),result.energy];
      values.forEach((v,j)=>{row.cells[j+1].hidden=false;row.cells[j+1].textContent=v});
      row.cells[3].className=result.net>0?'won':result.net<0?'lost':'';
      if(best==null||result.net>options[best].net)best=i;
    });
    const gain=options[best].net-net;
    const lead=rules.moves[best].name+'　战意净差 '+signed(options[best].net);
    label('output',gain>0?lead+'，比实战多 '+gain+' 点':
      gain<0?'按此条件，最佳一招仍比实战少 '+(-gain)+' 点':
      effort===original.effort&&armed===original.armed?'这一合已打出当前条件下的最佳净差':lead+'，与实战持平');
  }
  function open(track,done,settings){
    film=track;
    take=null;
    original=film.study();
    const {them,us,round,foeArt,foeMove,foeEffort,net,move,armed,effort}=original;
    label('h2','第'+ordinal[round]+'合 · 拆招');
    const d=film.current,p=d.player;
    label('.study-foe',them.name+'　'+(foeArt?artOf(d,p==='a'?'d':'a',foeArt).name+' · ':'')+
      rules.moves[foeMove].name+' · '+efforts[foeEffort]);
    label('.study-actual span',us.name+' 起手 '+us.energy+' 气');
    label('.study-actual span:nth-child(2)','实战 '+(armed?artOf(d,p).name+' · ':'')+
      rules.moves[move].name+' · '+efforts[effort]);
    label('.study-actual span:last-child','净差 '+signed(net));
    display(settings?film.study(settings.armed,settings.effort):original);
    sheet.onclose=()=>{film=null;done(take,selected)};
    sheet.showModal();
  }
  sheet.addEventListener('click',e=>{
    e.stopPropagation();
    const button=e.target.closest('button');
    if(!button||button.disabled||!sheet.open)return;
    if(button.hasAttribute('data-back')){sheet.close();return}
    if(button.hasAttribute('data-take')){
      take=selected.rehearse(Number(button.dataset.take));
      if(take)sheet.close();
      return;
    }
    const {armed,effort}=selected;
    display(button===tech?film.study(!armed,effort):film.study(armed,Number(button.dataset.effort)));
  });
  return {open,close:()=>sheet.close(),get showing(){return sheet.open}};
}
