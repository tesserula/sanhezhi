// SPDX-License-Identifier: MPL-2.0
'use strict';
// The palette only previews/arms tools. Money moves on a map edit.
const {chromium}=require('playwright');
const {gameURL}=require('../tools/game-url.cjs');
const assert=require('node:assert/strict');

async function check(browser){
  const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true});
  require('./fast-clock.cjs')(page);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))});
  page.setDefaultTimeout(12000);
  const ctl=k=>page.locator('[data-live="'+k+'"]').first();
  const click=k=>ctl(k).click();
  const press=k=>page.keyboard.press(k);
  const active=()=>page.locator('#blueprint [aria-pressed=true]').getAttribute('data-live');
  const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('shanhe.chengdu.1')));
  const preview=page.locator('#build-preview');
  const caption=page.locator('#caption');
  await page.goto(gameURL+'#live');
  await page.waitForSelector('body.playing');
  const first=await read();
  await press('1');
  assert.equal(await page.locator('#bottom').isVisible(),false);
  await press('b');
  await click('group:civil');
  await ctl('tool:11').hover();
  await preview.waitFor();
  assert.match(await preview.innerText(),/水井[\s\S]+60 金[\s\S]+4 日建成.*井工 2 人.*维护 2 金/);
  assert.equal(await ctl('tool:11').getAttribute('aria-describedby'),'build-preview');
  await page.mouse.move(1,1);
  await preview.waitFor({state:'hidden'});
  await ctl('tool:0').focus();
  await press('Tab');
  assert.equal(await page.locator(':focus').getAttribute('data-live'),'tool:11');
  await preview.waitFor();
  await press('1');
  assert.equal(await preview.isVisible(),false);
  assert.equal(await active(),'tool:11');
  await press('5'); // only four civil facilities
  assert.equal(await active(),'tool:11');
  await press('1');
  assert.equal(await active(),'tool:0');
  await click('tool:10');
  assert.equal(await caption.getAttribute('data-tone'),'warn');
  assert.match(await caption.innerText(),/5 金.*禁拆/);
  await click('group:politics');
  assert.equal(await active(),'tool:0');
  await press('5');
  assert.equal(await active(),'tool:28');
  await click('finish');
  assert.equal(await page.locator('#bottom').isVisible(),false);
  assert.equal(await page.locator('#world.painting').count(),0);
  assert.deepEqual(await read(),first);

  // Follow the actual construction queue through to the works discount.
  await click('build');await click('group:politics');await press('4');
  assert.equal(await active(),'tool:27');
  const coords=await page.evaluate(()=>{
    const ctx=terrain.ctx,t=ctx.geo.towns[8],a=s.liveLand.point(7,12);
    const q=ctx.project(t.x+.001*(a.x*t.co+a.z*t.si),ctx.geo.surface(t.x,t.z)+.001*s.liveLand.grade(7,12),
      t.z+.001*(a.z*t.co-a.x*t.si));
    const r=document.querySelector('#atlas').getBoundingClientRect();
    return [r.x+q.x,r.y+q.y];
  });
  await page.mouse.click(...coords);
  const works=ctl('tool:27');
  await works.locator('.b-work').waitFor();
  assert.match(await works.innerText(),/已达上限[\s\S]+留地 1/);
  assert.equal((await read()).gold,first.gold);
  await works.hover();await preview.waitFor();
  assert.match(await preview.innerText(),/全城限建 1 处/);
  const receipt=await page.locator('#toasts').boundingBox(),tip=await preview.boundingBox();
  assert.ok(receipt.y+receipt.height<tip.y,'开工回执挡住了设施预览');
  await click('speed:8');
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('shanhe.chengdu.1')).civic.account.spent===190);
  await works.locator('.b-work').waitFor({state:'hidden'});
  await click('speed:0');
  assert.equal((await read()).builds.length,0);
  const hall=ctl('tool:28');
  assert.match(await hall.innerText(),/216 金/);
  await hall.hover();await preview.waitFor();
  assert.equal(await preview.locator('del').textContent(),'240');
  assert.match(await preview.innerText(),/6 日建成/);

  // Check labels, the five-card group and the whole gate road in compact layouts.
  await page.emulateMedia({reducedMotion:'reduce'});
  for(const [width,height] of [[1280,518],[1024,768],[1280,800],[1366,768],[1536,875],[960,577],[844,390],[720,375],[568,320],
    [430,930],[390,844],[375,700],[320,568]]){
    await page.setViewportSize({width,height});
    await ctl('local').tap();
    await hall.tap();
    assert.equal(await preview.isVisible(),false);
    const issues=await page.evaluate(()=>{
      const problems=[],map=document.querySelector('#atlas').getBoundingClientRect();
      const bar=document.querySelector('#bottom');
      if(bar.getAnimations({subtree:true}).length)problems.push('仍在播放动画');
      for(const node of document.querySelectorAll('#bottom button,#build-tabs,#build-tools,#blueprint,.l-profile')){
        const r=node.getBoundingClientRect();
        if(node.scrollWidth>node.clientWidth+1||r.x<0||r.right>innerWidth+1)
          problems.push(node.dataset.live||node.id||node.className);
      }
      const ctx=terrain.ctx,t=ctx.geo.towns[8];
      for(let x=0;x<23;x++){
        const a=s.liveLand.point(x,14);
        const q=ctx.project(t.x+.001*(a.x*t.co+a.z*t.si),ctx.geo.surface(t.x,t.z)+.001*s.liveLand.grade(x,14),
          t.z+.001*(a.z*t.co-a.x*t.si));
        const hit=document.elementFromPoint(map.x+q.x,map.y+q.y);
        if(!document.querySelector('#world').contains(hit))problems.push('城门行被遮挡 '+x);
      }
      return problems;
    });
    assert.deepEqual(issues,[],width+'×'+height+' '+issues.join('、'));
  }
  assert.deepEqual(errors,[]);
  console.log('营造栏预览、快捷键、在建、限建、工曹折价、触屏及地图遮挡检查通过');
}

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{await check(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
