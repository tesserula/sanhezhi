// SPDX-License-Identifier: MPL-2.0
'use strict';
// Unaccelerated campaign clock, real WebGL uniforms, manual and automatic saves.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const base=process.env.GAME_URL||'http://127.0.0.1:4173/';
const key='shanhe.chengdu.1';
async function check(browser,packed){
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.stack));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,360))});
  page.setDefaultTimeout(18000);
  const control=k=>page.locator('[data-live="'+k+'"]:visible').first();
  const click=k=>control(k).click();
  const esc=()=>page.keyboard.press('Escape');
  const read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
  const arrive=id=>page.waitForFunction(id=>s.scenarioId===id&&!atlas.hasAttribute('aria-busy')&&document.body.classList.contains('playing'),id);
  const shot=async name=>{
    if(packed||!process.env.CAMPAIGN_SHOTS)return;
    await page.mouse.move(5,5);
    await page.waitForTimeout(400);
    await page.screenshot({path:path.join(process.env.CAMPAIGN_SHOTS,name+'.jpg'),quality:92});
  };
  try{
    const address=packed?pathToFileURL(path.resolve(__dirname,'../山河志.html')).href:base;
    await page.goto(address+'#战役/184');
    await page.waitForSelector('.realm-new[open]');
    assert.equal(await page.locator('.r-eras button').count(),9);
    assert.equal(await control('era:184').getAttribute('aria-pressed'),'true');
    assert.match(await control('begin').innerText(),/张角/);
    await click('begin');await arrive(184);
    assert.deepEqual(await page.evaluate(()=>[s.player,s.selected,F.length,s.hour]),[3,37,17,8]);
    await shot('巨鹿白昼');
    await click('speed:8');
    await page.waitForFunction(()=>s.hour>=20);
    await click('speed:0');await page.waitForFunction(()=>!s.speed);
    const night=await read();
    assert.equal(night.day,0);
    assert.deepEqual(await page.evaluate(()=>[terrain.ctx.uniforms.night.value,terrain.ctx.uniforms.lamps.value]),[1,1]);
    await shot('巨鹿月夜');
    await page.keyboard.press('h');await page.waitForSelector('body.scenic');
    assert.equal(await page.evaluate(()=>terrain.ctx.uniforms.night.value),0);
    await page.keyboard.press('h');await page.waitForSelector('body:not(.scenic) #hud');
    assert.equal(await page.evaluate(()=>terrain.ctx.uniforms.night.value),1);
    await click('menu');await click('save');await page.waitForSelector('#dialog[open]',{state:'hidden'});
    await page.reload();await arrive(184);
    assert.deepEqual(await read(),night);
    await click('campaigns');await click('era:190');await shot('群雄讨董');
    assert.equal(await page.locator('.r-house').count(),26);
    for(const width of [320,390,720,1024,1440]){
      await page.setViewportSize({width,height:width<500?760:900});
      const clips=await page.evaluate(()=>[...document.querySelectorAll('.realm-new,.r-houses,.r-eras,.r-story,.r-pick,#r-leader,.r-house')].filter(n=>n.scrollWidth>n.clientWidth+2).map(n=>n.className));
      assert.deepEqual(clips,[],width+' 横向溢出');
      if(width===390)await shot('手机选战役');
    }
    await click('faction:22');await click('begin');await arrive(190);
    assert.deepEqual(await page.evaluate(()=>[F.length,F[s.player].lord,s.selected,s.hour]),[26,'刘繇',101,8]);
    await click('menu');await click('governors');
    await page.selectOption('#r-order','gov');
    await page.fill('#r-officer','张英');await page.locator('#dialog .l-officer:visible').click();
    await page.waitForFunction(()=>G.general(s.cities[s.selected]).name==='张英');
    await click('map');await page.waitForSelector('#realm-bar:visible');await shot('群雄舆图');
    await click('diplomacy');assert.equal(await page.locator('.r-faction').count(),26);await esc();
    await click('menu');await click('new');await click('era:222');await click('faction:1');await click('begin');await arrive(222);
    assert.deepEqual(await page.evaluate(()=>[F[s.player].lord,s.selected]),['曹丕',2]);
    await click('menu');await click('load');
    assert.match(await page.locator('#dialog').innerText(),/黄巾起义.*张角/);
    await click('restore');await arrive(184);assert.deepEqual(await read(),night);
    assert.equal(await page.evaluate(()=>terrain.ctx.uniforms.night.value),1);
    assert.deepEqual(errors,[]);
    console.log((packed?'离线':'本机')+'选局、武将调任、实时时钟、夜景、观景返回和跨剧本恢复通过');
  }finally{await page.close()}
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{await check(browser,false);await check(browser,true)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
