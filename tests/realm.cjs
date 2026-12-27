// SPDX-License-Identifier: MPL-2.0
'use strict';
// Real clicks, real campaign Worker and real WebGL projection. No save editing.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const base=process.env.GAME_URL||'http://127.0.0.1:4173/';

async function campaign(browser,{touch=false,packed=false,flat=false}={}){
  const p=await browser.newPage({viewport:touch?{width:390,height:844}:{width:1440,height:900},
    hasTouch:touch,reducedMotion:touch||packed?'reduce':'no-preference'});
  require('./fast-clock.cjs')(p);
  const problems=[];
  p.setDefaultTimeout(15000);
  p.on('pageerror',e=>{problems.push(e.stack);console.error(e.message)});
  p.on('console',m=>{if(m.type()==='error')problems.push(m.text().slice(0,160))});
  if(flat)await p.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(name,...rest){return name==='webgl2'?null:get.call(this,name,...rest)};
  });
  const auto=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('shanhe.chengdu.1')));
  const ctl=(id,scope='')=>p.locator((scope?scope+' ':'')+'[data-live="'+id+'"]:visible').first();
  const click=(id,scope)=>touch?ctl(id,scope).tap():ctl(id,scope).click();
  const city=id=>p.waitForFunction(id=>s.liveLand?.cityId===id&&!document.querySelector('#atlas').hasAttribute('aria-busy')&&
    document.querySelector('body.playing')&&document.querySelector('#layers .r-switch b').textContent===s.cities[id].name,id);
  const snap=async key=>{
    if(!process.env.REALM_SHOTS)return;
    await p.waitForTimeout(350);
    await p.screenshot({path:path.join(process.env.REALM_SHOTS,(touch?'mobile-':packed?'file-':flat?'flat-':'')+key+'.png')});
  };
  const enter=async (id,name)=>{
    await click('roster','#layers');
    await p.fill('#realm-search',name);
    await click('enter:'+id,'#dialog');await city(id);
    assert.equal(await p.locator('#atlas').getAttribute('data-mode'),'normal');
    assert.match(await ctl('glance:troop').getAttribute('aria-label'),new RegExp(name+'驻军'));
  };
  const press=async (x,y,lot=false,offset=0)=>{
    const [u,v]=await p.evaluate(([x,y,lot])=>{
      const rect=document.querySelector('#atlas').getBoundingClientRect();
      if(!terrain?.active){
        if(lot){
          const t=G.atlas.places[s.liveLand.cityId],a=s.liveLand.vacant[x];
          const k=Math.min((rect.width-20)/Math.max(180,t.w*1000+45),Math.max(75,rect.height-225)/Math.max(180,t.d*1000+20));
          return [rect.left+rect.width/2+a.x*k,rect.top+rect.height/2-32+a.z*k];
        }
        const k=Math.min((rect.width-22)/23,Math.max(75,rect.height-225)/15);
        return [rect.left+rect.width/2+(x-11)*k,rect.top+rect.height/2-32+(y-7)*k];
      }
      const ctx=terrain.ctx,t=ctx.geo.towns[s.liveLand.cityId],a=lot?s.liveLand.vacant[x]:s.liveLand.point(x,y);
      const q=ctx.project(t.x+(a.x*t.co+a.z*t.si)*.001,ctx.geo.surface(t.x,t.z)+(lot?.00028:s.liveLand.grade(x,y)*.001),t.z+(a.z*t.co-a.x*t.si)*.001);
      return [q.x+rect.left,q.y+rect.top];
    },[x,y,lot]);
    if(touch)await p.touchscreen.tap(u+offset,v);else await p.mouse.click(u+offset,v);
  };
  try{
    await p.goto(packed?pathToFileURL(path.resolve(__dirname,'../山河志.html')).href:base);
    await city(8);
    assert.equal(await p.evaluate(()=>Boolean(terrain?.active)),!flat);
    await snap('chengdu');
    await click('roster','#layers');
    assert.equal(await p.locator('#realm-cities button').count(),44);
    await snap('roster');
    await p.selectOption('#realm-filter select','-1');assert.equal(await p.locator('#realm-cities button').count(),241);
    await p.fill('#realm-search','张飞');
    assert.equal(await p.locator('#realm-cities button').count(),1);
    await click('enter:7');await city(7);await snap('hanzhong');
    await click('build');await click('tool:2');await press(11,12);
    await p.waitForFunction(()=>JSON.parse(localStorage.getItem('shanhe.chengdu.1')).grid[287]===2);
    await enter(129,'雒城');
    assert.equal((await auto()).grid[287],0);
    await click('build');await click('group:military');await click('tool:22');await press(11,12);
    await p.waitForFunction(()=>JSON.parse(localStorage.getItem('shanhe.chengdu.1')).grid[287]===22);
    await snap('west');
    if(!flat){
      await click('vacant');await click('group:politics');await click('tool:25');await press(0,0,true);
      await click('infill:345');await p.waitForFunction(()=>JSON.parse(localStorage.getItem('shanhe.chengdu.1')).infill[0]===25);
    }
    await enter(128,'江州');
    await click('build');await click('tool:3');await press(11,12);
    await p.waitForFunction(()=>JSON.parse(localStorage.getItem('shanhe.chengdu.1')).grid[287]===3);
    await click('map');await p.waitForSelector('#realm-bar:visible');await snap('map');
    if(flat){
      assert.equal(await p.locator('#towns .town:visible').count(),241);
      await click('in','#zoom');
      assert.ok(await p.evaluate(()=>world.clientWidth>atlas.clientWidth));
      await click('top','#zoom');
      assert.ok(await p.evaluate(()=>world.clientWidth===atlas.clientWidth));
    }
    await click('roster','#layers');await click('listby:works');
    assert.equal(await p.locator('#realm-cities button').count(),3);
    await p.selectOption('#realm-filter select','1');await p.fill('#realm-search','天水');await click('select:0','#dialog');
    await p.waitForFunction(()=>s.selected===0);
    assert.equal((await auto()).cityId,128);
    assert.equal(await ctl('build').isVisible(),false);
    await click('attack:0');
    await p.selectOption('#from','7');await click('tactic:1');
    await p.locator('#force').evaluate(el=>{el.value=12000;el.dispatchEvent(new Event('input'))});
    assert.match(await p.locator('#estimate').innerText(),/100%/);
    await snap('march');await click('march');
    await p.waitForFunction(()=>s.routes.length===1);
    const march=(await auto()).armies[0];
    assert.deepEqual([march.from,march.to,march.n,march.tid],[7,0,12000,1]);
    await click('armies','#realm-bar');await click('route:0');
    if(!flat)await p.waitForFunction(()=>terrain.ctx.view.width<880&&!terrain.moving);
    await click('speed:8');
    await p.waitForFunction(()=>s.campaignDay>=5);
    await click('speed:0');await p.waitForSelector('[data-live="speed:0"].active');
    await snap('route');
    await click('menu','.h-actions');await click('save','#dialog');
    await p.waitForSelector('#dialog[open]',{state:'hidden'});
    const saved=await auto();
    assert.equal(saved.armies.length,1);
    assert.equal(saved.districts[7].builds.length,0);
    await p.reload();await city(128);
    assert.deepEqual(await auto(),saved);
    await click('speed:8');
    // A player-led attack now opens the deployment screen on arrival.
    // Complete the battle before testing capture and the new town's works.
    for(const command of ['start','auto','confirm']){
      const control=p.locator('#battlefield [data-battle-command="'+command+'"]');
      if(touch)await control.tap();else await control.click();
    }
    await p.waitForFunction(()=>s.cities[0].f===s.player);
    await click('speed:0');await p.waitForSelector('[data-live="speed:0"].active');
    assert.equal((await auto()).armies.length,0);
    await enter(0,'天水');await click('build');await click('group:military');await click('tool:24');await press(11,12);
    await p.waitForFunction(()=>JSON.parse(localStorage.getItem('shanhe.chengdu.1')).grid[287]===24);
    await snap('capture');
    if(!flat){
      await click('normal');await click('menu','.h-actions');await click('governors','#dialog');
      await click('governor:5');await p.waitForFunction(()=>s.cities[0].hero===5);
      await enter(8,'成都');
      await click('menu','.h-actions');await click('diplomacy','#dialog');await snap('diplomacy');
      await click('truce:1');await click('peace:1');
      await p.waitForFunction(()=>JSON.parse(localStorage.getItem('shanhe.chengdu.1')).peace[1]>0);
    }
    await click('menu','.h-actions');await click('new');await click('faction:2');await click('difficulty:2');
    await snap('factions');await click('begin');await city(12);
    const wu=await auto();
    assert.deepEqual([wu.day,wu.player,wu.difficulty,wu.armies.length],[0,2,2,0]);
    await snap('wu');
    // A plus sign remains clickable even when the real plot is only 2px wide.
    await click('menu','.h-actions');await click('new');await click('faction:1');await click('begin');await city(4);
    await enter(1,'长安');await click('overview');
    if(!flat)await p.waitForFunction(()=>!terrain.moving);
    await click('build');await click('tool:2');await press(0,0,true,touch?10:5);
    await ctl('infill:345').waitFor();
    assert.equal((await auto()).infill[0],0);
    await p.keyboard.press('Escape');await click('normal');
    await click('menu','.h-actions');await click('load');await click('restore');await city(128);
    assert.deepEqual(await auto(),saved);
    assert.deepEqual(problems,[]);
    console.log([packed?'离线':'本机',touch?'触屏':'键鼠',flat?'二维':'三维','跨城施工、切城、攻取天水、接管营造、换势力及存读档通过'].join(' '));
  }catch(err){
    console.error('当前画面',await p.locator('body').innerText().then(v=>v.slice(0,380)),problems);
    await snap('failed');throw err;
  }finally{await p.close()}
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    for(const [id,opts] of Object.entries({desktop:{},touch:{touch:true},flat:{flat:true},packed:{packed:true}})){
      if(!process.env.MODE||process.env.MODE===id)await campaign(browser,opts);
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

