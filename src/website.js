// SPDX-License-Identifier: MPL-2.0
// Public pages stay independent of the simulation, renderer and save slots.
'use strict';
const one=selector=>document.querySelector(selector);
const all=selector=>Array.from(document.querySelectorAll(selector));

function navigation(){
  const bar=one('.mast'),menu=one('.menu');
  const links=all('#navigation a[href^="#"]');
  const anchors=links.map(a=>document.getElementById(a.hash.slice(1)));
  const hero=one('.hero');
  let pending=false;
  function update(){
    pending=false;
    bar.classList.toggle('solid',scrollY>24);
    if(hero)bar.classList.toggle('past-intro',scrollY>hero.offsetHeight*.73);
    const edge=bar.offsetHeight+innerHeight*.28;
    let index=0;
    anchors.forEach((el,i)=>{if(el.getBoundingClientRect().top<=edge)index=i});
    if(scrollY+innerHeight>=document.documentElement.scrollHeight-4)index=links.length-1;
    links.forEach((link,i)=>{
      if(i===index)link.setAttribute('aria-current','location');
      else link.removeAttribute('aria-current');
    });
  }
  function schedule(){
    if(!pending)requestAnimationFrame(update);
    pending=true;
  }
  update();
  addEventListener('scroll',schedule,{passive:true});
  addEventListener('resize',schedule);
  function toggle(open){
    bar.classList.toggle('open',open);
    menu.setAttribute('aria-expanded',String(open));
    menu.setAttribute('aria-label',open?'收起导航':'展开导航');
  }
  menu.hidden=false;
  menu.onclick=e=>{
    const open=!bar.classList.contains('open');
    toggle(open);
    if(open&&!e.detail)links[0].focus();
  };
  document.addEventListener('click',e=>{
    if(!menu.contains(e.target)&&bar.classList.contains('open'))toggle(false);
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&bar.classList.contains('open')){toggle(false);menu.focus()}
  });
  bar.addEventListener('focusout',e=>{
    if(e.relatedTarget&&!bar.contains(e.relatedTarget))toggle(false);
  });
  matchMedia('(max-width:760px)').addEventListener('change',()=>toggle(false));
}

function media(){
  const theme=one('#theme'),sound=one('.sound'),dlg=one('#theater'),film=one('#theater video');
  let music=false;
  function sync(){
    sound.setAttribute('aria-pressed',String(music));
    sound.title=(music?'暂停':'播放')+'主题曲《山河入望》';
    sound.setAttribute('aria-label',sound.title);
    if(!music||dlg.open||document.hidden){theme.pause();return}
    theme.play().catch(err=>{
      if(err.name==='AbortError')return;
      music=false;
      sync();
      sound.title='音乐未能播放，点击重试';
    });
  }
  theme.volume=.44;
  sound.hidden=false;
  sound.onclick=()=>{music=!music;sync()};
  document.addEventListener('visibilitychange',sync);
  if(typeof dlg.showModal!=='function')return;
  one('.watch').onclick=event=>{
    event.preventDefault();
    dlg.showModal();
    sync();
    film.play().catch(()=>{}); // Native controls remain available on restricted browsers.
  };
  one('#theater button').onclick=()=>dlg.close();
  dlg.addEventListener('click',e=>{
    if(e.target!==dlg)return;
    const rect=dlg.getBoundingClientRect();
    if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)dlg.close();
  });
  dlg.addEventListener('close',()=>{
    film.pause();film.currentTime=0;
    sync();
  });
}

function gallery(){
  const photos=all('.gallery figure'),pager=one('.pager'),buttons=all('.pager button');
  const count=n=>String(n).padStart(2,'0');
  let current=0;
  function show(delta){
    photos[current].hidden=true;
    current=(current+delta+photos.length)%photos.length;
    photos[current].hidden=false;
    pager.querySelector('output').textContent=count(current+1)+' / '+count(photos.length);
  }
  buttons[0].onclick=()=>show(-1);
  buttons[1].onclick=()=>show(1);
  pager.hidden=false;
}

function modes(){
  const list=one('.mode-list'),panels=all('.modes article');
  list.setAttribute('role','tablist');
  function select(index){
    panels.forEach((p,i)=>{
      p.hidden=i!==index;
      tabs[i].setAttribute('aria-selected',String(index===i));
      tabs[i].tabIndex=index===i?0:-1;
    });
  }
  const tabs=panels.map((panel,i)=>{
    const tab=document.createElement('button');
    tab.type='button';tab.id='tab-'+panel.id;
    tab.textContent=panel.dataset.label;
    tab.setAttribute('role','tab');
    tab.setAttribute('aria-controls',panel.id);
    panel.setAttribute('role','tabpanel');
    panel.setAttribute('aria-labelledby',tab.id);
    tab.onclick=()=>select(i);
    list.append(tab);
    return tab;
  });
  function fromHash(){
    const index=panels.findIndex(p=>'#'+p.id===location.hash);
    if(index>=0)select(index);
  }
  list.onkeydown=e=>{
    const i=tabs.indexOf(e.target),n=tabs.length;
    const index={ArrowRight:(i+1)%n,ArrowLeft:(i+n-1)%n,Home:0,End:n-1}[e.key];
    if(index===undefined)return;
    e.preventDefault();select(index);tabs[index].focus();
  };
  select(0);fromHash();
  addEventListener('hashchange',fromHash);
  list.hidden=false;
}
navigation();
if(one('.hero')){media();gallery();modes()}
