// SPDX-License-Identifier: MPL-2.0

'use strict';
const points=JSON.parse(document.getElementById('records').textContent);
const search=document.getElementById('query'),region=document.getElementById('region');
const results=document.getElementById('atlas'),buttons=[...document.querySelectorAll('[data-tab]')];
const base=new URL(location.protocol==='file:'?'../山河志.html':'../play.html',location.href);
const address=ref=>base.href+'#'+ref.split('/').map(encodeURIComponent).join('/');
document.getElementById('allMap').href=address('天下');
const main=['成都','长安','洛阳','邺城','吴郡','襄阳','江陵','建业','许昌','汉中','永安','下邳'];
const order=['巫峡','剑门','褒斜道','祁连山','瞿塘峡','长白山','华山'];
function priority(p){
  const k=(p.spot?order:main).indexOf(p.name);
  return k>=0?k:p.id+(p.special?20:320);
}
points.sort((a,b)=>priority(a)-priority(b));
const button=(text,ref,cl='')=>{
  const a=document.createElement('a');
  a.href=address(ref);a.target='_blank';a.rel='noopener';
  a.className=cl;a.textContent=text;
  return a;
};
function element(tag,value='',cl=''){
  const n=document.createElement(tag);n.textContent=value;n.className=cl;return n;
}
let tab='cities';
function display(p){
  const tile=element('article');
  const opening=p.name+(p.light?'/晨曦':'');
  const cover=button('',opening,'picture');
  const im=new Image(608,376);im.loading='lazy';im.decoding='async';im.src=p.art;im.alt=p.name+'三维实景';
  const foot=element('span',p.region||p.detail);
  foot.append(element('em',p.lon.toFixed(2)+'°E　'+p.lat.toFixed(2)+'°N'));
  cover.append(im,foot);
  const line=element('div','','heading'),name=element('h2');
  name.append(button(p.name,opening));
  line.append(name,element('span',p.spot?p.close?'近景与远眺':'山川实景':p.detail,p.special?'key':''));
  tile.append(cover,line);
  const row=element('div','','join');
  if(p.spot){
    for(const key of ['晴日','晨曦','夕照','月夜'])row.append(button(key,p.name+'/'+key));
    if(p.close)row.append(button('远观地势',p.name+'/地势'));
    tile.append(row);
    return tile;
  }
  const desc=element('p','','desc');
  desc.append(element('b',p.alias),document.createElement('br'),document.createTextNode('今 '+p.modern));
  row.append(button('入城 ↗',p.name));
  for(const label of ['城志','城门','街市',p.water?'水巷':'城郊'])row.append(button(label,p.name+'/'+label));
  const info=element('details');
  info.append(element('summary',p.area+' 平方公里　'+p.gates+' 座陆门　'+(p.water?p.water+' 座水门　':'')+'城制说明'));
  const badges=element('div','','hot');
  for(const label of [...p.labels,...p.links,...p.named])badges.append(button(label,p.name+'/'+label));
  info.append(element('p',p.note,'intro'),badges);
  tile.append(desc,row,info);
  return tile;
}
function entries(){
  return points.filter(o=>tab==='sites'?o.spot:!o.spot&&(tab!=='key'||o.special));
}
function render(){
  const terms=search.value.trim().split(/\s+/);
  const visible=entries().filter(p=>{
    if(region.value&&(p.region||p.detail)!==region.value)return false;
    const keywords=[p.region,p.alias,p.name,p.modern,p.detail,...p.labels,...p.links,...p.named].join(' ');
    return terms.every(t=>keywords.includes(t));
  });
  document.getElementById('count').textContent='共 '+visible.length+' 处';
  document.getElementById('none').hidden=visible.length!==0;
  document.getElementById('note').textContent=tab==='sites'?'选取时辰进入山川。七处关楼与褒斜道可以切换到远景。':'选图入城，展开城制说明可直达门楼与院落。各处均为引擎实景。';
  const block=document.createDocumentFragment();
  for(const p of visible)block.append(display(p));
  results.replaceChildren(block);
}
function choose(key){
  tab=key;search.value='';
  for(const b of buttons){
    const picked=key===b.dataset.tab;
    b.classList.toggle('active',picked);
    b.setAttribute('aria-pressed',String(picked));
  }
  region.replaceChildren(new Option(key==='sites'?'全部地貌':'全部地区',''));
  for(const area of new Set(entries().map(p=>p.region||p.detail)))region.add(new Option(area,area));
  search.placeholder=key==='sites'?'搜索山川、关隘或古道':'搜索古今地名、宫苑或城门';
  render();
}
function topOfList(){
  const y=document.querySelector('nav').offsetHeight;
  if(document.querySelector('main').getBoundingClientRect().top<y-1){
    window.scrollTo(0,document.querySelector('main').offsetTop-y);
  }
}
for(const b of buttons)b.addEventListener('click',()=>{choose(b.dataset.tab);topOfList()});
region.addEventListener('change',()=>{render();topOfList()});
search.addEventListener('input',()=>{render();topOfList()});
choose('cities');

