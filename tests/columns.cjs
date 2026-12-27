// SPDX-License-Identifier: MPL-2.0
'use strict';
// Run with real time to catch stalls between two hourly snapshots.
const {chromium}=require('playwright');
const {gameURL}=require('../tools/game-url.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const page=await browser.newPage({viewport:{width:1440,height:900}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.stack));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,360))});
    const click=k=>page.locator('[data-live="'+k+'"]:visible').first().click();
    const shot=async name=>{
      if(!process.env.CAMPAIGN_SHOTS)return;
      await page.mouse.move(4,4);await page.waitForTimeout(450);
      await page.screenshot({path:path.join(process.env.CAMPAIGN_SHOTS,name+'.jpg'),quality:93});
    };
    const locate=()=>page.evaluate(()=>{
      const m=s.routes[0],ctx=terrain.ctx,unit=ctx.columns.active.get(m.mid),p=unit.group.position;
      return [p.x,p.z,s.hour,unit.men.count,unit.group.visible,Han.progress(s,m)];
    });
    const ready=()=>page.waitForSelector('body.playing #world.is3d');
    await page.goto(gameURL);await ready();
    await click('tab:war');await click('send');await page.selectOption('#to','129');
    await page.locator('#force').evaluate(el=>{el.value=8600;el.dispatchEvent(new Event('input'))});
    await click('march');
    await page.waitForFunction(()=>s.tracked&&!terrain.moving&&terrain.ctx.columns.active.size===1);
    const a=await locate();assert.equal(a[2],8);assert.ok(a[4]&&a[3]>1);
    await click('advanceColumn');
    await page.waitForFunction(()=>s.hour===8&&s.fraction>.25);
    const b=await locate();assert.equal(b[2],8);assert.ok(Math.hypot(a[0]-b[0],a[1]-b[1])>.001);
    await page.waitForFunction(()=>s.hour===11);
    await click('speed:0');await page.waitForFunction(()=>!s.speed);
    await click('follow');
    // The camera pose changes synchronously. The formation switches to its
    // detailed model on the next terrain frame, even when capture is disabled.
    await page.waitForFunction(count=>s.follow&&terrain.ctx.view.width<.2&&
      terrain.ctx.columns.active.get(s.follow)?.men.count>count,b[3]);
    const c=await locate();assert.ok(c[4]&&c[3]>b[3]);
    await page.waitForTimeout(280);assert.deepEqual(await locate(),c);
    await click('advanceColumn');
    await page.waitForFunction(()=>s.speed===1/200);
    await page.waitForFunction(x=>Math.abs(terrain.ctx.view.x-x)>.002,c[0]);
    await shot('随军行进');
    assert.equal((await locate())[2],c[2]);
    await click('restorePace');await page.waitForFunction(()=>s.speed===1);
    await click('speed:0');await page.waitForFunction(()=>!s.speed);
    await click('follow');await page.waitForFunction(()=>!s.follow&&!terrain.moving);
    await click('speed:8');await page.waitForFunction(()=>Han.progress(s,s.routes[0])>=.47);
    await click('speed:0');await page.waitForFunction(()=>!s.speed);
    await shot('沿官道行军');
    const saved=await locate();assert.ok(saved[5]>.45&&saved[5]<.6);
    await page.reload();await ready();
    await click('map');await click('armies');await click('route:0');
    await page.waitForFunction(()=>!terrain.moving&&terrain.ctx.columns.active.size===1);
    assert.deepEqual(await locate(),saved);
    await page.locator('.march-pin').first().click();
    await page.waitForFunction(()=>s.follow);
    await click('speed:8');
    await page.waitForFunction(()=>!s.routes.length&&!s.follow&&terrain.ctx.columns.active.size===0);
    assert.equal(await page.locator('.march-pin').count(),0);
    assert.equal(await page.locator('#live-march').isVisible(),false);
    assert.deepEqual(errors,[]);
    console.log('整点内沿路推进、暂停、近景跟随、重载定位、抵达撤除通过');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
