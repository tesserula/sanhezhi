// SPDX-License-Identifier: MPL-2.0
'use strict';
// Run with the local game server and Playwright, in an isolated campaign.
const {chromium}=require('playwright');
const {gameURL}=require('../tools/game-url.cjs');
const assert=require('node:assert/strict');

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const page=await browser.newPage({viewport:{width:1600,height:960},hasTouch:true});
    require('./fast-clock.cjs')(page);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const control=k=>page.locator('[data-live="'+k+'"]').first();
    const click=k=>control(k).click();
    const panel=page.locator('#city');
    const details=id=>panel.locator('#info-'+id);
    const heading=id=>details(id).locator('summary');
    const snapshot=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('shanhe.chengdu.1')));
    const capture=async name=>{
      if(!process.env.HUD_SHOTS)return;
      await page.mouse.move(5,6);
      await page.waitForTimeout(350);
      await panel.screenshot({path:process.env.HUD_SHOTS+'/'+name+'.png'});
    };
    await page.goto(gameURL+'#live');
    await page.waitForSelector('body.playing');
    const start=await snapshot();
    assert.ok((await panel.boundingBox()).width<=260);
    assert.equal(await panel.locator('details[open]').count(),0);
    assert.equal(await control('levy:20').isVisible(),false);
    await click('fold');
    assert.equal(await panel.isVisible(),false);
    assert.equal(await control('fold').getAttribute('aria-expanded'),'false');
    await click('fold');
    await heading('issue').focus();
    await page.keyboard.press('Space');
    await control('prepare:20').waitFor();
    assert.match(await details('issue').innerText(),/1,600.*1,300/);
    await click('prepare:20');
    assert.equal(await control('tool:20').getAttribute('aria-pressed'),'true');
    assert.deepEqual(await snapshot(),start);
    await click('normal');
    await heading('levy').click();
    await details('levy').locator('[data-live="council:law"]').click();
    await click('c-auto:0');await click('c-draft:2');await click('c-enact:0');
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('shanhe.chengdu.1')).target===200);
    await click('council:law');await click('c-draft:1');await click('c-enact:0');
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('shanhe.chengdu.1')).target===100);
    await heading('issue').click();
    assert.equal(await panel.locator('details[open]').count(),1);
    const original=await heading('issue').elementHandle();
    await click('speed:8');
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('shanhe.chengdu.1')).day>=35);
    await click('speed:0');
    await page.waitForSelector('[data-live="speed:0"].active');
    assert.ok(await original.evaluate(el=>el.isConnected&&el.parentElement.open));
    const save=await snapshot();
    assert.ok(save.village);
    assert.equal(save.target,100);
    assert.equal(await panel.locator('#l-tax').innerText(),(10-save.day%10)+' 日后收税');
    await capture('village-details');
    await heading('issue').click();await capture('village');
    await page.emulateMedia({reducedMotion:'reduce'});
    for(const [width,height] of [[1280,720],[390,844],[320,568],[667,375]]){
      await page.setViewportSize({width,height});
      await click('tab:city');
      await heading('issue').tap();
      await control('prepare:20').waitFor();
      assert.ok(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
      if(width<=390){
        await page.waitForFunction(()=>{
          const a=document.querySelector('#city').getBoundingClientRect();
          const b=document.querySelector('[data-live="prepare:20"]').getBoundingClientRect();
          return b.bottom<=a.bottom&&b.top>=document.querySelector('.l-tabs').getBoundingClientRect().bottom;
        },null,{timeout:3500});
      }
      await capture('narrow-'+width);
      await heading('issue').tap();
      for(const tab of ['people','affairs','war']){
        await click('tab:'+tab);
        assert.ok(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth+1),tab+' overflow at '+width);
      }
    }
    assert.deepEqual(errors,[]);
    console.log('侧栏收放、键盘与触屏、预选建造、快进立村、四页窄屏检查通过');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
