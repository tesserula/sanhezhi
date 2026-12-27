// SPDX-License-Identifier: MPL-2.0
'use strict';
// Run against either the development server or the bundled file. All saves
// used for date and stock edge cases live only in the test browser context.
const {chromium}=require('playwright');
const {gameURL}=require('../tools/game-url.cjs');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const key='shanhe.chengdu.1';

async function check(browser,offline){
  const url=offline?pathToFileURL(path.resolve(__dirname,'../山河志.html')).href:gameURL;
  const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true});
  require('./fast-clock.cjs')(page);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,220))});
  page.setDefaultTimeout(12000);
  const ctl=k=>page.locator('[data-live="'+k+'"]').first();
  const click=k=>ctl(k).click();
  const keypress=k=>page.keyboard.press(k);
  const read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
  const detail=page.locator('#h-detail');
  const ready=()=>page.waitForSelector('body.playing');
  const speed=v=>page.waitForSelector('#speeds [data-live="speed:'+v+'"].active[aria-pressed="true"]');
  const screen=async(width,height)=>{
    await page.setViewportSize({width,height});
    const problems=await page.evaluate(()=>{
      const bar=document.querySelector('#hud');
      const targets=bar.querySelectorAll('button:not(#h-detail button),.h-value,.h-time,.h-resources');
      const problems=[];
      for(const el of [bar,...targets]){
        if(!el.clientWidth)continue;
        const rect=el.getBoundingClientRect();
        if(el.scrollWidth>el.clientWidth+2||rect.left<-.5||rect.right>innerWidth+.5)
          problems.push([el.dataset.live||el.id||el.className,rect.left,rect.width,el.scrollWidth]);
      }
      return problems;
    });
    assert.deepEqual(problems,[],width+'px 顶栏溢出 '+JSON.stringify(problems));
    for(const id of ['date','cash','food','res','troop'])assert.ok(await ctl('glance:'+id).isVisible());
  };
  await page.goto(url+'#live');await ready();await speed(0);
  const initial=await read();
  assert.equal(await page.locator('#h-date').innerText(),'三月初一');
  await ctl('glance:date').focus();
  await keypress('Space');
  assert.match(await detail.innerText(),/10 日后/);
  await keypress('Escape');
  assert.equal(await detail.isVisible(),false);
  assert.equal(await page.locator('#dialog[open]').count(),0);
  assert.ok(await ctl('glance:date').evaluate(el=>el===document.activeElement));

  await click('glance:cash');
  assert.match(await detail.innerText(),/2,800 金/);
  await click('glance:food');
  assert.match(await detail.innerText(),/1,600 \/ 1,300/);
  assert.equal(await page.locator('#hud [aria-expanded=true]').count(),1);
  await click('pursue:ledger');await page.waitForSelector('#dialog[open] .l-accounts');
  await keypress('Escape');
  assert.ok(await detail.isHidden());
  await click('fold');await click('glance:res');await click('pursue:people');
  assert.ok(await page.locator('#city .l-census').isVisible());
  await click('glance:troop');await click('pursue:war');
  assert.ok(await ctl('send').isVisible());
  assert.deepEqual(await read(),initial);
  await click('local');await click('build');await click('tool:10');
  await click('glance:troop');await keypress('Escape');
  assert.equal(await ctl('tool:10').getAttribute('aria-pressed'),'true');
  await click('glance:cash');
  const xy=await page.evaluate(()=>{
    const ctx=terrain.ctx,t=ctx.geo.towns[8],a=s.liveLand.point(8,8),r=document.querySelector('#atlas').getBoundingClientRect();
    const p=ctx.project(t.x+.001*(a.x*t.co+a.z*t.si),ctx.geo.surface(t.x,t.z)+.001*s.liveLand.grade(8,8),t.z+.001*(a.z*t.co-a.x*t.si));
    return [p.x+r.x,p.y+r.y];
  });
  await page.mouse.click(...xy);
  await click('normal');
  assert.ok(await detail.isHidden());
  assert.deepEqual(await read(),initial);

  await click('speed:3');await speed(3);
  await keypress('Space');await speed(0);
  await click('speed:8');await speed(8);
  await click('glance:date');
  await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).day>=6,key);
  assert.ok(await detail.isVisible());
  await keypress('Space');await speed(0);
  const now=await read();
  assert.match(await detail.innerText(),new RegExp((now.day+1)+' 日'));
  assert.equal(await page.locator('#food').textContent(),now.food.toLocaleString('en-US'));
  await click('log');await page.waitForSelector('#dialog[open]');
  assert.equal(await page.locator('#hud .h-unread').count(),0);
  await keypress('Escape');
  // Test a long date, six-digit cash, a multi-million grain reserve, and a
  // digit rollover without waiting through several game years.
  const save={...initial,day:268,gold:888888,food:8888888};
  await page.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[key,save]);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.reload();await ready();await speed(0);
  assert.equal(await page.locator('#h-date').textContent(),'十一月廿九');
  for(const [w,h] of [[1920,1080],[1600,900],[1440,900],[1371,768],[1241,767],[1121,740],
    [1024,768],[961,640],[863,640],[844,390],[761,960],[760,911],[667,375],[540,320],
    [485,760],[390,844],[360,740],[320,568]])await screen(w,h);
  for(const item of ['cash','food','res','troop','date']){
    await ctl('glance:'+item).tap();
    const rect=await detail.boundingBox();
    assert.ok(rect&&rect.x>=0&&rect.y>=0&&rect.x+rect.width<=320&&rect.y+rect.height<=568,item);
    if(item==='cash')assert.match(await detail.innerText(),/888,888 金/);
    if(item==='food')assert.match(await detail.innerText(),/8,888,888 份/);
  }
  await ctl('dismiss').tap();
  await ctl('speed:8').tap();await speed(8);
  await page.waitForSelector('#l-date[data-season="冬"]');
  await ctl('speed:0').tap();await speed(0);
  assert.equal(await page.locator('#city').getAttribute('data-season'),'3');
  assert.equal(await page.locator('#hud').evaluate(el=>el.getAnimations({subtree:true}).length),0);
  assert.deepEqual(errors,[]);
  console.log(offline?'离线版':'本机服务','时令、资源联动、收放、快捷键、换季、触屏和大额库存检查通过');
  await page.close();
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    await check(browser,false);
    await check(browser,true);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
