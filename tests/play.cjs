// SPDX-License-Identifier: MPL-2.0

'use strict';
/* Optional browser checks. The game and its rule tests have no npm runtime
 * dependencies. For this test use a separate Playwright installation. */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');

async function check(browser,packed){
  const base=new URL(process.env.GAME_URL||'http://127.0.0.1:4173/');
  const page=await browser.newPage({viewport:{width:1280,height:760},acceptDownloads:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.stack||e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,500))});
  page.on('request',request=>{
    const u=new URL(request.url());
    if(u.protocol.startsWith('http')&&(packed||!u.href.startsWith(base.href)))errors.push(u.href);
  });
  page.setDefaultTimeout(24000);
  const click=async action=>page.locator(`[data-act="${action}"]:visible`).last().click();
  const live=action=>page.locator(`[data-live="${action}"]:visible`).first().click();
  const read=()=>page.evaluate(()=>localStorage.getItem('shanhe.chengdu.1'));
  const ready=()=>page.waitForSelector('body.live.playing #world.is3d');
  const address=packed?pathToFileURL(path.resolve(__dirname,'../山河志.html')).href:base.href;
  // Stale bookmarks must never resume or overwrite either retired slot.
  await page.addInitScript(()=>{
    for(const key of ['shanhe.autosave.v3','shanhe.archive.v3']){
      if(localStorage.getItem(key)===null)localStorage.setItem(key,'untouched');
    }
  });
  await page.goto(address+'#classic');await ready();
  const initial=await read();assert.equal(JSON.parse(initial).cityId,8);
  const arrived=async()=>page.waitForFunction(()=>!terrain.moving);
  assert.equal(await page.locator('[data-act="next"],[data-live="classic"],#journey').count(),0);
  await live('menu');
  assert.doesNotMatch(await page.locator('#dialog').innerText(),/经典|回合|政令/);
  await live('resume');
  await page.keyboard.press('c');await page.waitForSelector('svg.plan');
  await click('sources');await click('gazetteer');await click('close');
  assert.equal(await page.locator('body.scenic').count(),1);
  const before=await page.evaluate(()=>terrain.ctx.view.width);
  await page.mouse.move(350,390);await page.mouse.wheel(0,-100);
  await page.waitForFunction(w=>terrain.ctx.view.width<w,before);
  const zoomed=await page.evaluate(()=>({...terrain.ctx.view}));
  await page.mouse.move(225,356);await page.mouse.down({button:'right'});
  await page.mouse.move(297,396,{steps:6});await page.mouse.up({button:'right'});
  assert.ok(Math.abs(await page.evaluate(()=>terrain.ctx.view.yaw)-zoomed.yaw)>.2);
  await click('season');await click('light');await click('tour:1');
  await arrived();
  assert.deepEqual(await page.evaluate(()=>[terrain.ctx.lighting.season,terrain.ctx.lighting.light,sightseeing.index]),['夏',1,9]);
  const [download]=await Promise.all([page.waitForEvent('download'),click('photo')]);
  const fs=require('node:fs');
  const png=fs.readFileSync(await download.path());
  assert.equal(png.toString('ascii',1,4),'PNG');assert.ok(png.length>200000);
  await page.keyboard.press('Escape');assert.equal(await read(),initial);
  await page.keyboard.press('j');
  assert.equal(await page.locator('dialog [data-act^="vista:"]').count(),36);
  assert.equal(await page.locator('dialog .water-view').count(),8);
  await click('vista:11');await arrived();
  assert.ok(await page.evaluate(()=>{
    const {view,geo}=terrain.ctx,o=geo.vistas[11];
    return sightseeing.spot===11&&o.name==='瞿塘峡'&&Math.hypot(o.x-view.x,o.z-view.z)<.01;
  }));
  await click('tour:1');await arrived();
  assert.equal(await page.evaluate(()=>sightseeing.spot),10);
  await page.keyboard.press('j');
  assert.equal(await page.locator('.vista small').filter({hasText:/^0 公里/}).count(),0);
  await click('vista:2');await arrived();
  assert.ok(await page.evaluate(()=>terrain.ctx.passes.cache.get(terrain.ctx.geo.vistas[2])?.group.visible));
  assert.equal(await page.locator('.at-spot').textContent(),'远观地势');
  await click('passView');await arrived();
  assert.ok(await page.evaluate(()=>terrain.ctx.view.width>1&&sightseeing.overview));
  await click('passView');await arrived();
  assert.ok(await page.evaluate(()=>terrain.ctx.view.width<.25&&!sightseeing.overview));
  await click('tour:1');await arrived();
  assert.equal(await page.evaluate(()=>sightseeing.spot),35);
  for(const [name,id,items] of [
    ['吴郡',99,[['canal/3','水巷']]],
    ['长安',1,[['entry/1','安门'],['pool/0','沧池与渐台']]],
    ['洛阳',2,[['link/0','复道']]],
    ['邺城',3,[['platform/1/1','铜雀台']]]
  ]){
    await page.keyboard.press('g');
    await page.locator('#cityQuery').fill(name);
    await click('viewCity:'+id);await arrived();
    if(id===99){
      await click('view:river');await arrived();
      assert.ok(await page.evaluate(()=>terrain.ctx.view.width<.2));
    }
    for(const [key,label] of items){
      await page.keyboard.press('c');
      await click('inspect:'+key);await arrived();
      assert.deepEqual(await page.evaluate(()=>[sightseeing.index,sightseeing.kind]),[id,key]);
      assert.ok((await page.locator('.at-spot').textContent()).includes(label));
      assert.ok(await page.evaluate(()=>terrain.ctx.view.width<.4));
    }
  }
  await page.keyboard.press('Escape');assert.equal(await read(),initial);
  console.log('旋转、缩放、观景、山川巡游、访古和无界面截图通过');
  await page.goto(address+'#未收录的地名');await page.reload();await ready();
  assert.equal(await read(),initial);
  await page.goto(address+'#长安/城志');await page.waitForSelector('body.scenic #dialog[open] svg.plan');
  assert.match(await page.locator('#dlgTitle').innerText(),/长安/);
  await click('close');await click('sight');
  await page.waitForSelector('body:not(.scenic) #hud:visible');
  assert.equal(await read(),initial);
  assert.deepEqual(await page.evaluate(()=>[localStorage.getItem('shanhe.autosave.v3'),localStorage.getItem('shanhe.archive.v3')]),['untouched','untouched']);
  if(packed){
    // Exercise the map fallback with an expanded canvas, then restore GPU
    // rendering without reloading, losing a save or retaining 2D dimensions.
    await page.keyboard.press('h');await page.waitForSelector('.scenic');
    const canReset=await page.evaluate(()=>{
      window.testContext=terrain.ctx.renderer.getContext().getExtension('WEBGL_lose_context');
      if(!window.testContext)return false;
      window.testContext.loseContext();return true;
    });
    if(canReset){
      await page.waitForSelector('body.no-volume #world:not(.is3d)');
      await live('map');await live('in');
      await page.waitForFunction(()=>world.offsetWidth>atlas.offsetWidth);
      await page.waitForTimeout(280);await page.evaluate(()=>window.testContext.restoreContext());
      await page.waitForSelector('#world.is3d');await arrived();
      await page.waitForFunction(()=>world.offsetWidth===atlas.offsetWidth);
      assert.ok(await page.evaluate(()=>terrain.ctx.stats().triangles>0));
      assert.equal(await read(),initial);
      console.log('离线观景期间切换兼容舆图、恢复三维场景通过');
    }
  }
  assert.deepEqual(errors,[]);
  await page.close();
  console.log(packed?'离线单文件':'本地服务','旧链接、地图书签和存档保护通过');
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    for(const packed of [true,false])await check(browser,packed);
  }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});

