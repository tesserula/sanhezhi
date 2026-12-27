// SPDX-License-Identifier: MPL-2.0
// Run against npm start or set GAME_URL to the local Pages preview directory.
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {siteURL}=require('../tools/game-url.cjs');
const play=new URL('play.html',siteURL).href;

async function check(browser,mobile){
  const viewport=mobile?{width:375,height:812}:{width:1440,height:900};
  const page=await browser.newPage({viewport,hasTouch:mobile,reducedMotion:'reduce',serviceWorkers:'block'});
  page.setDefaultTimeout(25000);
  const errors=[];
  let playing=false,watching=false,listen=false;
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  await page.route('**/*',route=>{
    const url=route.request().url();
    if(/^https?:/.test(url)&&!url.startsWith(siteURL)){
      errors.push('站点外请求 '+url);
      return route.abort();
    }
    const file=url.slice(siteURL.length).split(/[?#]/)[0];
    if(!playing&&/^(?:play\.html|vendor\/|data\/|src\/(?:main|launch|game)\.js|src\/(?:world|battle|campaign)\/)|\.(?:wasm|bin|glb)$/.test(file))
      errors.push('官网提前载入游戏 '+file);
    if(!playing&&/\.(?:mp3|mp4|ogg|webm|wav)$/.test(file)&&!(watching&&file.endsWith('.mp4'))&&!(listen&&file==='assets/audio/realm.mp3'))
      errors.push('未点击即载入音视频 '+file);
    return route.continue();
  });
  const click=el=>mobile?el.tap():el.click();
  const menu=page.locator('.menu');
  const layout=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),
    viewport.width+'px 页面横向溢出');
  try{
    await page.goto(siteURL);
    await page.locator('.panorama img').evaluate(img=>img.decode());
    await page.evaluate(()=>document.fonts.ready);
    await layout();
    const cta=page.locator('.hero .play');
    assert.ok(await cta.evaluate(el=>{
      const r=el.getBoundingClientRect();
      return r.width>0&&r.height>0&&r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;
    }),'游玩入口应完整出现在首屏');
    assert.deepEqual(errors,[]);

    listen=true;
    await click(page.locator('.sound'));
    await page.waitForFunction(()=>!document.querySelector('#theme').paused);
    watching=true;
    await click(page.locator('.watch'));
    const dialog=page.locator('#theater[open]');
    await dialog.waitFor();
    await page.waitForFunction(()=>document.querySelector('#theater video').videoWidth>0);
    assert.ok(await page.locator('#theme').evaluate(a=>a.paused));
    if(mobile)await click(dialog.locator('button'));else await page.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});
    await page.waitForFunction(()=>document.querySelector('#theater video').paused);
    await page.waitForFunction(()=>!document.querySelector('#theme').paused);
    await click(page.locator('.sound'));
    await page.waitForFunction(()=>document.querySelector('#theme').paused);

    await click(page.getByRole('button',{name:'下一张实景'}));
    assert.match(await page.locator('.gallery figure:visible').innerText(),/吴郡/);
    await click(page.getByRole('button',{name:'上一张实景'}));
    assert.match(await page.locator('.gallery figure:visible').innerText(),/成都/);

    if(mobile){
      assert.equal(await menu.getAttribute('aria-expanded'),'false');
      await click(menu);
      assert.equal(await menu.getAttribute('aria-expanded'),'true');
      await layout();
    }
    await click(page.locator('#navigation a[href="#features"]'));
    await page.waitForURL(siteURL+'#features');
    if(mobile)assert.equal(await menu.getAttribute('aria-expanded'),'false');
    const panels=page.locator('.modes article[data-label]');
    const labels=await panels.evaluateAll(list=>list.map(el=>el.dataset.label));
    assert.ok(labels.length>1);
    assert.equal(await page.locator('.mode-list button').count(),labels.length);
    for(const label of labels){
      await click(page.locator('.mode-list button').filter({hasText:label}));
      const active=page.locator('.modes article:not([hidden])');
      assert.equal(await active.getAttribute('data-label'),label);
      await active.locator('img').evaluate(img=>img.decode());
      await layout();
    }

    const stories=['xu','xuanquan','hecang','weir'];
    for(const id of stories)assert.equal(await page.locator('#sources a[href="history.html#'+id+'"]').count(),1);
    await click(page.locator('#sources a[href="history.html#xuanquan"]'));
    await page.waitForURL(siteURL+'history.html#xuanquan');
    for(const id of stories)await page.locator('#'+id).waitFor();
    await layout();
    assert.deepEqual(errors,[]);

    await page.goto(siteURL);
    playing=true;
    if(mobile){
      // A saved scenic link can also be pasted while the homepage is open.
      await page.goto(siteURL+'#成都',{waitUntil:'commit'});
      await page.waitForURL(play+'#'+encodeURIComponent('成都'));
      await page.waitForSelector('body.playing.scenic #world.is3d');
      assert.equal(await page.locator('#sight .current').innerText(),'成都');
    }else{
      await click(cta);
      await page.waitForURL(play);
      await page.waitForSelector('body.live.playing #world.is3d');
      await click(page.locator('[data-live="menu"]:visible').first());
      await click(page.getByRole('link',{name:'返回官网'}));
      await page.waitForURL(siteURL);
      await cta.waitFor();
      await page.goto(siteURL+'?engine=js#天下',{waitUntil:'commit'});
      await page.waitForURL(play+'?engine=js#'+encodeURIComponent('天下'));
      await page.waitForSelector('body.playing #realm-bar:visible');
    }
    assert.deepEqual(errors,[]);
  }finally{await page.close()}
}

async function staticContent(browser){
  const page=await browser.newPage({javaScriptEnabled:false});
  try{
    await page.goto(siteURL);
    assert.match(await page.locator('h1').innerText(),/山河志/);
    assert.equal(await page.locator('article[data-label]:visible').count(),4);
    assert.equal(await page.locator('.years a').count(),9);
    assert.equal(await page.locator('details [itemprop="text"]').count(),5);
    await page.goto(new URL('history.html',siteURL).href);
    assert.equal(await page.locator('.record:visible').count(),4);
    assert.equal(await page.locator('.record .references a').count(),8);
  }finally{await page.close()}
}

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']});
  try{
    await staticContent(browser);await check(browser,false);await check(browser,true);
    console.log('官网静态正文、首屏请求、影音切换、窄屏导航、玩法与史料、进入游戏、返回官网和旧书签通过');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
