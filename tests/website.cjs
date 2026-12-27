// SPDX-License-Identifier: MPL-2.0
// Run against npm start or set GAME_URL to the local Pages preview directory.
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {siteURL}=require('../tools/game-url.cjs');
const play=new URL('play.html',siteURL).href;
const years=['184','190','194','200','208','211','215','219','222'];
const stories=['xu','xuanquan','hecang','weir'];

async function campaigns(page,click){
  const buttons=page.locator('.years button'),active=page.locator('.chronicle article[data-year]:visible');
  assert.equal(await buttons.count(),years.length);
  assert.equal(await active.getAttribute('data-year'),'219');
  for(const year of years){
    await click(buttons.filter({hasText:year}));
    assert.equal(await active.getAttribute('data-year'),year);
    assert.equal(await active.locator('.more').getAttribute('href'),'play.html#战役/'+year);
    const map=active.locator('figure img');
    assert.equal(await map.getAttribute('src'),'assets/site/maps/'+year+'.webp');
    await map.evaluate(img=>img.decode());
  }
}

async function screenshots(page,click){
  const shots=page.locator('#gallery .shot:visible');
  assert.equal(await page.locator('#gallery .shot').count(),24);
  assert.equal(await shots.count(),6);
  assert.equal(await page.evaluate(()=>performance.getEntriesByType('resource')
    .some(r=>r.name.includes('/assets/site/views/'))),false,'点开前不下载画廊原图');
  await click(page.locator('.expand-shots'));
  assert.equal(await shots.count(),24);
  for(const region of ['water','army','world','city']){
    await click(page.locator('[data-filter="'+region+'"]'));
    assert.deepEqual(await shots.evaluateAll(list=>list.map(a=>a.dataset.region)),Array(6).fill(region));
  }
  await click(shots.first().locator('img'));
  const viewer=page.locator('#viewer'),photo=viewer.locator('img:visible');
  await viewer.waitFor();
  const source=()=>photo.evaluate(async img=>{await img.decode();return img.src});
  const first=await source();
  const target=viewer.locator('.visit');
  assert.equal(await target.getAttribute('href'),await shots.first().getAttribute('data-place'));
  await page.keyboard.press('ArrowRight');
  assert.notEqual(await source(),first);
  assert.equal(await target.getAttribute('href'),await shots.nth(1).getAttribute('data-place'));
  await page.keyboard.press('ArrowLeft');
  assert.equal(await source(),first);
  await page.keyboard.press('Escape');
  await viewer.waitFor({state:'hidden'});
}

async function check(browser,mobile){
  const viewport=mobile?{width:375,height:812}:{width:1440,height:900};
  const page=await browser.newPage({viewport,locale:'zh-CN',hasTouch:mobile,reducedMotion:'reduce',serviceWorkers:'block'});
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
    await screenshots(page,click);
    await layout();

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
    assert.equal(labels.length,6);
    assert.equal(await page.locator('.mode-list button').count(),labels.length);
    for(const label of labels){
      await click(page.locator('.mode-list button').filter({hasText:label}));
      const active=page.locator('.modes article[data-label]:visible');
      assert.equal(await active.getAttribute('data-label'),label);
      const images=active.locator('img'),steps=page.locator('.lesson:visible .steps button');
      assert.equal(await images.count(),2);
      assert.equal(await steps.count(),2);
      assert.ok(await images.first().isVisible());
      await images.first().evaluate(img=>img.decode());
      await click(steps.last());
      assert.ok(await images.first().isHidden());
      assert.ok(await images.last().isVisible());
      await images.last().evaluate(img=>img.decode());
      await click(steps.first());
      assert.ok(await images.first().isVisible());
      await layout();
    }
    await campaigns(page,click);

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

async function language(browser){
  const page=await browser.newPage({locale:'en-US',viewport:{width:375,height:812},hasTouch:true,reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const tap=el=>el.tap();
  try{
    await page.goto(siteURL,{waitUntil:'commit'});
    await page.waitForURL(siteURL+'en.html');
    assert.equal(await page.locator('html').getAttribute('lang'),'en');
    const menu=page.locator('.menu');
    assert.equal(await menu.getAttribute('aria-expanded'),'false');
    await tap(menu);
    assert.equal(await menu.getAttribute('aria-expanded'),'true');
    assert.match(await menu.getAttribute('aria-label'),/close/i);
    await tap(page.locator('#navigation a[href="#features"]'));
    await page.waitForURL(siteURL+'en.html#features');
    assert.equal(await menu.getAttribute('aria-expanded'),'false');
    assert.match(await menu.getAttribute('aria-label'),/open/i);
    await campaigns(page,tap);
    await screenshots(page,tap);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));

    await page.goto(siteURL+'history.html#xuanquan',{waitUntil:'commit'});
    await page.waitForURL(siteURL+'history-en.html#xuanquan');
    await tap(page.locator('a.language'));
    await page.waitForURL(siteURL+'history.html#xuanquan');
    // The explicit preference follows the visitor between the notes and the homepage.
    await page.goto(siteURL+'#features');
    assert.equal(await page.locator('html').getAttribute('lang'),'zh-CN');
    await tap(page.locator('a.language'));
    await page.waitForURL(siteURL+'en.html#features');
    await page.goto(siteURL+'history.html#weir',{waitUntil:'commit'});
    await page.waitForURL(siteURL+'history-en.html#weir');

    // Old game bookmarks must bypass language selection, even with an English preference.
    const visits=[];
    page.on('request',r=>{if(r.isNavigationRequest())visits.push(new URL(r.url()).pathname)});
    await page.route(play+'*',route=>route.fulfill({contentType:'text/html',body:'<!doctype html>'}));
    await page.goto(siteURL+'?engine=js#天下',{waitUntil:'commit'});
    await page.waitForURL(play+'?engine=js#'+encodeURIComponent('天下'));
    assert.deepEqual(visits,[new URL(siteURL).pathname,new URL(play).pathname]);
    assert.deepEqual(errors,[]);
  }finally{await page.close()}
}

async function staticContent(browser){
  const page=await browser.newPage({javaScriptEnabled:false,locale:'en-US'});
  try{
    for(const en of [false,true]){
      const history=en?'history-en.html':'history.html';
      await page.goto(siteURL+(en?'en.html':''));
      assert.equal(await page.locator('html').getAttribute('lang'),en?'en':'zh-CN');
      assert.match(await page.locator('h1').innerText(),en?/Shanhe Zhi/i:/山河志/);
      assert.equal(await page.locator('.hero .play:visible').getAttribute('href'),'play.html');
      assert.equal(await page.locator('.modes article[data-label]:visible').count(),6);
      assert.equal(await page.locator('.modes article[data-label] img:visible').count(),12);
      assert.equal(await page.locator('#gallery .shot:visible').count(),24);
      assert.equal(await page.locator('.chronicle article[data-year]:visible').count(),years.length);
      assert.deepEqual(await page.locator('.chronicle article a.more:visible').evaluateAll(links=>links.map(a=>a.getAttribute('href'))),
        years.map(y=>'play.html#战役/'+y));
      assert.equal(await page.locator('details [itemprop="text"]').count(),en?6:5);
      for(const id of stories)assert.equal(await page.locator('#sources a[href="'+history+'#'+id+'"]:visible').count(),1);
      await page.goto(siteURL+history);
      assert.equal(await page.locator('html').getAttribute('lang'),en?'en':'zh-CN');
      assert.equal(await page.locator('.record:visible').count(),4);
      assert.equal(await page.locator('.record .references a').count(),8);
      assert.equal(await page.locator('.record a[href^="play.html#"]:visible').count(),4);
    }
  }finally{await page.close()}
}

async function languageLinks(browser){
  const page=await browser.newPage({locale:'zh-TW',viewport:{width:320,height:568},reducedMotion:'reduce'});
  try{
    // Links must work even if the browser refuses persistent preferences.
    await page.addInitScript(()=>{
      Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Disabled','SecurityError')}});
    });
    await page.goto(siteURL+'#battle');
    await page.locator('#battle').waitFor();
    assert.equal(await page.locator('html').getAttribute('lang'),'zh-CN');
    await page.locator('a.language').click();
    await page.waitForURL(siteURL+'en.html?lang=en#battle');
    await page.locator('#battle').waitFor();
    await page.locator('#tab-policy').click();
    await page.locator('a.language').click();
    await page.waitForURL(siteURL+'index.html?lang=zh#policy');
    await page.locator('#policy').waitFor();
    await page.locator('.stories a').first().click();
    await page.waitForURL(siteURL+'history.html?lang=zh#xu');
    await page.addInitScript(()=>Object.defineProperty(navigator,'languages',{value:['fr-FR','ja-JP']}));
    await page.goto(siteURL+'?from=demo#era-208',{waitUntil:'commit'});
    await page.waitForURL(siteURL+'en.html?from=demo#era-208');
    await page.locator('#era-208').waitFor();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }finally{await page.close()}
}

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']});
  try{
    await staticContent(browser);await languageLinks(browser);await language(browser);
    await check(browser,false);await check(browser,true);
    console.log('双语官网、语言选择、静态正文、首屏请求、影音和图库、窄屏导航、玩法与剧本、史料、进入游戏、返回官网和旧书签通过');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
