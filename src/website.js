// SPDX-License-Identifier: MPL-2.0
// Public pages stay independent of the simulation, renderer and save slots.
'use strict';
const one=selector=>document.querySelector(selector);
const all=selector=>Array.from(document.querySelectorAll(selector));

const english=document.documentElement.lang==='en';
const label=(zh,en)=>english?en:zh;
const count=n=>String(n).padStart(2,'0');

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
    menu.setAttribute('aria-label',open?label('收起导航','Close menu'):label('展开导航','Open menu'));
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
  matchMedia('(max-width:860px)').addEventListener('change',()=>toggle(false));
}

function media(){
  const theme=one('#theme'),sound=one('.sound'),dlg=one('#theater'),film=one('#theater video');
  let music=false;
  function sync(){
    sound.setAttribute('aria-pressed',String(music));
    sound.title=label((music?'暂停':'播放')+'主题曲《山河入望》',music?'Pause theme music':'Play theme music');
    sound.setAttribute('aria-label',sound.title);
    if(!music||dlg.open||document.hidden){theme.pause();return}
    theme.play().catch(err=>{
      if(err.name==='AbortError')return;
      music=false;
      sync();
      sound.title=label('音乐未能播放，点击重试','Could not play music. Click to retry.');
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

// The guides and timeline are ordinary articles until the tab controls exist.
function tabs(list,panels,initial){
  list.setAttribute('role','tablist');
  const controls=panels.map((panel,i)=>{
    const tab=document.createElement('button');
    tab.type='button';
    tab.id='tab-'+panel.id;
    if(panel.dataset.year){
      const year=document.createElement('b');
      year.textContent=panel.dataset.year;
      tab.append(year);
      if(!english)tab.append(panel.dataset.name);
      tab.setAttribute('aria-label',panel.dataset.year+' · '+panel.dataset.name);
    }else tab.textContent=panel.dataset.label;
    tab.setAttribute('role','tab');
    tab.setAttribute('aria-controls',panel.id);
    panel.setAttribute('role','tabpanel');
    panel.setAttribute('aria-labelledby',tab.id);
    tab.onclick=()=>select(i,true);
    list.append(tab);
    return tab;
  });
  function select(index,remember=false){
    panels.forEach((panel,i)=>{
      panel.hidden=i!==index;
      controls[i].setAttribute('aria-selected',String(index===i));
      controls[i].tabIndex=index===i?0:-1;
    });
    if(remember){
      // Keep a link to this guide without jumping past the tab row.
      history.replaceState(history.state,'','#'+panels[index].id);
    }
  }
  function fromHash(){
    const index=panels.findIndex(p=>'#'+p.id===location.hash);
    if(index>=0)select(index);
  }
  list.onkeydown=e=>{
    const i=controls.indexOf(e.target),n=controls.length;
    const index={ArrowRight:(i+1)%n,ArrowLeft:(i+n-1)%n,Home:0,End:n-1}[e.key];
    if(index===undefined)return;
    e.preventDefault();
    select(index,true);
    controls[index].focus();
  };
  select(panels.findIndex(p=>p.id===initial));
  fromHash();
  addEventListener('hashchange',fromHash);
  list.hidden=false;
}

function slides(group){
  const photos=Array.from(group.querySelectorAll('figure'));
  const pager=group.querySelector('.pager'),steps=group.querySelector('.steps');
  let current=0;
  function show(index){
    current=(index+photos.length)%photos.length;
    photos.forEach((photo,i)=>{
      photo.hidden=i!==current;
      if(steps)steps.children[i].setAttribute('aria-pressed',String(i===current));
    });
    if(pager)pager.querySelector('output').textContent=count(current+1)+' / '+count(photos.length);
  }
  if(pager){
    const buttons=pager.querySelectorAll('button');
    buttons[0].onclick=()=>show(current-1);
    buttons[1].onclick=()=>show(current+1);
    pager.hidden=false;
  }else{
    photos.forEach((photo,i)=>{
      const button=document.createElement('button');
      button.type='button';
      button.textContent=photo.querySelector('figcaption').textContent;
      button.onclick=()=>show(i);
      steps.append(button);
    });
    steps.hidden=false;
  }
  show(0);
}

// Filter thumbnails in place. Large images are only requested when opened.
function album(){
  const filters=one('.filters'),buttons=all('.filters button'),expand=one('.expand-shots');
  const shots=all('.shot'),more=expand.textContent;
  let region='all',expanded=false;
  function update(){
    for(const btn of buttons)btn.setAttribute('aria-pressed',String(btn.dataset.filter===region));
    shots.forEach((shot,i)=>{
      shot.hidden=region==='all'?(!expanded&&i>=6):shot.dataset.region!==region;
    });
    expand.hidden=region!=='all';
    expand.textContent=expanded?label('收起画廊','Show fewer screenshots'):more;
    expand.setAttribute('aria-expanded',String(expanded));
  }
  for(const btn of buttons)btn.onclick=()=>{
    region=btn.dataset.filter;
    expanded=false;
    update();
  };
  expand.onclick=()=>{
    expanded=!expanded;
    update();
    if(!expanded)filters.scrollIntoView({block:'start'});
  };
  filters.hidden=false;
  update();
  // In the viewer, visitors can step through the whole collection even
  // when only the first six thumbnails are on the page.
  viewer(shots,()=>shots.filter(s=>region==='all'||s.dataset.region===region));
}

function viewer(links,collection=()=>links){
  if(typeof one('#viewer').showModal!=='function')return;
  for(const link of links){
    link.setAttribute('aria-haspopup','dialog');
    link.onclick=e=>{
      if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
      e.preventDefault();
      openImage(collection(),link);
    };
  }
}

function openImage(items,first){
  const modal=one('#viewer'),photo=one('#viewer img'),visit=one('#viewer .visit');
  let index=items.indexOf(first);
  function show(step){
    index=(index+step+items.length)%items.length;
    const item=items[index],note=item.querySelector('img').alt;
    const title=item.querySelector('span')||item.parentElement.querySelector('figcaption');
    one('#shot-name').textContent=title.textContent;
    one('#shot-note').textContent=note;
    one('#viewer output').textContent=count(index+1)+' / '+count(items.length);
    one('#viewer .original').href=item.href;
    visit.hidden=!item.dataset.place;
    if(!visit.hidden){
      visit.href=item.dataset.place;
      visit.textContent=item.closest('.chronicle')?label('选择势力 ↗','Choose a faction ↗'):label('进入游戏 ↗','Visit in game ↗');
    }
    photo.src=item.href;
  }
  one('#viewer .close').onclick=()=>modal.close();
  one('#viewer .previous').onclick=()=>show(-1);
  one('#viewer .next').onclick=()=>show(1);
  modal.onkeydown=e=>{
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();
      show(e.key==='ArrowLeft'?-1:1);
    }
  };
  modal.onclick=e=>{
    if(e.target!==modal)return;
    const rect=modal.getBoundingClientRect();
    if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)modal.close();
  };
  let start;
  photo.ontouchstart=e=>{start=e.touches.length===1?e.touches[0]:null};
  photo.ontouchend=e=>{
    if(!start)return;
    const end=e.changedTouches[0],dx=end.clientX-start.clientX,dy=end.clientY-start.clientY;
    if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.5)show(dx>0?-1:1);
    start=null;
  };
  show(0);
  modal.showModal();
}

navigation();
if(one('.hero')){
  media();
  tabs(one('.mode-list'),all('.modes article'),'manage');
  tabs(one('.years'),all('.chronicle article'),'era-219');
  for(const group of all('.gallery,.lesson')){
    slides(group);
    viewer(Array.from(group.querySelectorAll('.zoom')));
  }
  viewer(all('.chronicle .zoom'));
  album();
}
