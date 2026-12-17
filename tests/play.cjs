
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
  // Keep the monthly AI replay test independent of the time of the run.
  await page.addInitScript(()=>{Date.now=()=>1797422400000});
  const click=async action=>page.locator(`[data-act="${action}"]:visible`).last().click();
  const read=async()=>page.evaluate(()=>JSON.stringify(s));
  const ready=async()=>page.waitForSelector('#world.is3d .town.selected:visible');
  const address=packed?pathToFileURL(path.resolve(__dirname,'../山河志.html')).href:base.href;
  await page.goto(address);await ready();
  const initial=await read();assert.equal(JSON.parse(initial).selected,8);
  const old=await page.evaluate(()=>terrain.ctx.view.width);
  const arrived=async()=>page.waitForFunction(()=>!terrain.moving);
  const pass=await page.evaluate(()=>{
    const ctx=terrain.ctx,p=ctx.geo.towns[8],a=ctx.cities.plans[8].districts[0];
    const x=p.x+(a.x*p.co+a.z*p.si)/1000,z=p.z+(a.z*p.co-a.x*p.si)/1000;
    const pos=ctx.project(x,ctx.geo.surface(x,z),z),r=world.getBoundingClientRect();
    return {x:r.left+pos.x,y:r.top+pos.y,marker:x};
  });
  await page.mouse.move(pass.x,pass.y);
  await page.waitForSelector('#survey:not([hidden])');
  assert.equal(await page.locator('#survey strong').textContent(),'成都 · 大城');
  await page.mouse.dblclick(pass.x,pass.y);
  await page.waitForFunction(x=>Math.abs(terrain.ctx.view.x-x)<.015&&!terrain.moving,pass.marker);
  assert.equal(await read(),initial);
  await click('gazetteer');await page.waitForSelector('svg.plan');
  await click('sources');await click('gazetteer');await click('close');
  for(const [name,id] of [['鱼复县',9],['成都',8]]){
    await page.keyboard.press('g');await page.locator('#cityQuery').fill(name);
    await click('goto:'+id);await arrived();
    assert.equal(await page.evaluate(()=>s.selected),id);
  }
  assert.equal(await read(),initial);
  await page.locator('.town.selected').dblclick();
  await page.waitForFunction(w=>terrain.ctx.view.width<w*.7,old);
  await arrived();
  const zoomed=await page.evaluate(()=>({...terrain.ctx.view}));
  await page.mouse.move(225,356);await page.mouse.down({button:'right'});
  await page.mouse.move(297,396,{steps:6});await page.mouse.up({button:'right'});
  assert.ok(Math.abs(await page.evaluate(()=>terrain.ctx.view.yaw)-zoomed.yaw)>.2);
  await click('layer:political');assert.equal(await page.evaluate(()=>terrain.ctx.uniforms.political.value),1);
  await click('layer:flat');await arrived();
  assert.ok(await page.evaluate(()=>terrain.ctx.view.elevation>1.48));
  await click('look');await page.waitForFunction(()=>!terrain.moving);
  assert.equal(await page.locator('#layers .active').textContent(),'山河');
  await click('layer:flat');await arrived();
  await click('layer:terrain');await click('zoom:0');await arrived();
  assert.equal(await page.locator('.town').count(),229);
  const n=await page.locator('.town:not([hidden]):not(.silent)').count();
  assert.ok(n>=25&&n<=110,'国图地名 '+n);
  await click('home');await arrived();
  await page.keyboard.press('h');await page.waitForSelector('.scenic');
  await click('season');await click('light');await click('tour:1');
  await arrived();
  assert.deepEqual(await page.evaluate(()=>[terrain.ctx.lighting.season,terrain.ctx.lighting.light,sightseeing.index]),['夏',1,9]);
  const [download]=await Promise.all([page.waitForEvent('download'),click('photo')]);
  const fs=require('node:fs');
  const png=fs.readFileSync(await download.path());
  assert.equal(png.toString('ascii',1,4),'PNG');assert.ok(png.length>200000);
  await page.keyboard.press('Escape');assert.equal(await read(),initial);
  await page.keyboard.press('j');
  assert.equal(await page.locator('dialog .vista').count(),36);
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
  console.log('地图、双击、旋转、缩放、观景、山川巡游、访古和无界面截图通过');
  await click('order:recruit');await click('do:recruit');
  assert.equal(await page.evaluate(()=>s.ap),2);
  await click('transfer');await page.locator('#force').fill('3000');await click('march');
  await page.waitForSelector('.marching');await page.waitForTimeout(700);
  assert.equal(await page.evaluate(()=>s.ap),1);
  const transfer=await read();
  await page.keyboard.press('Space');await page.waitForSelector('#journey',{state:'hidden'});
  assert.equal(await read(),transfer);
  await click('attack');await click('tactic:1');await click('march');
  await page.waitForSelector('.marching');
  const battle=await read();assert.equal(JSON.parse(battle).ap,0);
  if(packed)await click('skip');
  await page.waitForSelector('dialog[open]');
  assert.equal(await read(),battle);
  await click('close');
  let replayed=false;
  for(let i=0;i<8;i++){
    await click('next');
    if(await page.locator('[data-act^="replay:"]').count()){
      const monthly=await read();await click('replay:0');
      await page.waitForSelector('.marching');await page.keyboard.press('Escape');
      await page.waitForSelector('dialog[open]');assert.equal(await read(),monthly);replayed=true;
    }
    await click('close');if(replayed)break;
  }
  assert.equal(replayed,true);
  await click('menu');await click('save');const saved=await read();
  await click('menu');await click('new');await click('pick:2');await click('start');
  assert.equal(await page.evaluate(()=>s.player),2);
  await click('menu');await click('load');await click('restore');
  assert.equal(await read(),saved);
  await page.reload();await ready();assert.equal(await read(),saved);
  assert.equal(await page.evaluate(()=>Han.validate(s)),true);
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
      await page.waitForSelector('#world:not(.is3d)');await click('zoom:1');
      assert.ok(await page.evaluate(()=>world.offsetWidth>atlas.offsetWidth));
      await page.waitForTimeout(280);await page.evaluate(()=>window.testContext.restoreContext());
      await page.waitForSelector('#world.is3d');await arrived();
      await page.waitForFunction(()=>world.offsetWidth===atlas.offsetWidth);
      assert.ok(await page.evaluate(()=>terrain.ctx.stats().triangles>0));
      assert.equal(await page.locator('#layers button').count(),4);
      assert.equal(await read(),saved);
      console.log('离线观景期间切换兼容舆图、恢复三维场景通过');
    }
  }
  assert.deepEqual(errors,[]);
  await page.close();
  console.log(packed?'离线单文件':'本地服务','调兵、出征、跳过、回放、换势力、手动存档和刷新通过');
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    for(const packed of [true,false])await check(browser,packed);
  }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});

