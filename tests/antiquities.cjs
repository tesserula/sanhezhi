// SPDX-License-Identifier: MPL-2.0
// Run with npm start or point GAME_URL at the Pages / offline build.
'use strict';
const {chromium}=require('playwright');
const {gameURL}=require('../tools/game-url.cjs');
const assert=require('node:assert/strict');

async function check(browser,mobile){
  const viewport=mobile?{width:390,height:844}:{width:1440,height:900};
  const page=await browser.newPage({hasTouch:mobile,viewport,reducedMotion:'reduce'});
  const errors=[],year=mobile?184:219;
  page.setDefaultTimeout(20000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'||/WebGL: INVALID_/.test(m.text()))errors.push(m.text().slice(0,300))});
  const click=el=>mobile?el.tap():el.click();
  const live=k=>click(page.locator('[data-live="'+k+'"]:visible').first());
  const act=k=>click(page.locator('#sight [data-act="'+k+'"]:not(.current)'));
  const dialog=page.locator('#dialog[open]');
  const card=name=>click(dialog.locator('.relic-view').filter({hasText:name}));
  const esc=()=>page.keyboard.press('Escape');
  const state=()=>page.evaluate(()=>[s.scenarioId,s.year,s.selected,s.campaignDay,s.hour,{...terrain.ctx.view}]);
  async function scene(name){
    await page.waitForFunction(n=>{
      const group=terrain.ctx.scene.getObjectByName(n);
      return document.querySelector('#sight .current')?.textContent===n&&!terrain.moving&&
        group?.visible&&group.children.length>0;
    },name);
    return page.evaluate(()=>{
      const gl=terrain.ctx.renderer.getContext();
      if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('WebGL 绘制失败');
      for(const el of document.querySelectorAll('#sight button')){
        const r=el.getBoundingClientRect();
        if(r.left<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5||r.top<-.5)
          throw Error('观景栏越界 '+el.outerHTML);
      }
      return terrain.ctx.view.width;
    });
  }
  try{
    await page.goto(gameURL+'#战役/'+year);
    await live('begin');
    await page.waitForSelector('body.playing #world.is3d');
    await page.waitForFunction(y=>s.scenarioId===y&&!atlas.hasAttribute('aria-busy'),year);
    await live('menu');await live('save');
    await dialog.waitFor({state:'hidden'});
    const slots=await page.evaluateHandle(()=>['shanhe.chengdu.1','shanhe.realm.archive.2'].map(k=>[k,localStorage.getItem(k)]));
    assert.ok(await slots.evaluate(rows=>rows.every(([,v])=>v)));
    await live('map');await page.waitForSelector('#realm-bar:visible');
    const start=await state();
    if(mobile)await live('vistas');else await page.keyboard.press('j');
    const farm=year<196?'颍川田庄':'许下屯田';
    await dialog.locator('.relic-view').first().waitFor();
    const itinerary=await page.evaluate(()=>terrain.ctx.history.sites.map(terrain.ctx.history.name));
    assert.equal(await dialog.locator('.relic-view').count(),itinerary.length);
    await card(farm);
    const width=await scene(farm);
    // The post-196 granaries must actually be built, not just relabelled.
    const model=await page.evaluate(name=>{
      const group=terrain.ctx.scene.getObjectByName(name);
      return ['田舍','屯田与粮囤'].map(k=>group.getObjectByName(k)?.geometry.index.count||0);
    },farm);
    assert.deepEqual(model.map(Boolean),[year<196,year>=196]);
    await act('historicNotes');
    assert.match(await dialog.locator('.historic-text').innerText(),/复原范围/);
    assert.match(await dialog.locator('.historic-text a').getAttribute('href'),/^https:\/\//);
    await esc();await dialog.waitFor({state:'hidden'});
    await act('relicStudy');assert.ok(await scene(farm)<width*.6);
    await act('relicStudy');assert.equal(await scene(farm),width);
    await act('passView');assert.ok(await scene(farm)>width);
    await act('passView');assert.equal(await scene(farm),width);
    if(!mobile){
      // The arrows should visit every card in order and wrap around.
      const i=itinerary.indexOf(farm);
      for(let j=1;j<=itinerary.length;j++){
        await act('tour:1');await scene(itinerary[(i+j)%itinerary.length]);
      }
    }
    await act('landmarks');await card('马圈湾');await scene('马圈湾');
    await act('beacons');
    assert.equal(await dialog.locator('.beacon-list .here').innerText(),'马圈湾');
    await click(dialog.getByRole('button',{name:'仓亭燧',exact:true}));await scene('仓亭燧');
    await esc();await page.waitForSelector('body:not(.scenic) #realm-bar:visible');
    assert.deepEqual(await state(),start);

    // Only position the strategy camera. The actual marker must be clickable.
    await page.evaluate(()=>{
      const {x,z}=terrain.ctx.history.sites.find(a=>a.id==='relay');
      terrain.glide({x,z,width:16,elevation:.8,yaw:0},0);
    });
    const pin=page.locator('.relic-pin').filter({hasText:'悬泉置'});
    await pin.waitFor();
    const map=await state();
    await click(pin);await scene('悬泉置');
    await act('sight');await pin.waitFor();
    assert.deepEqual(await state(),map);
    await page.goto(gameURL+'#都江堰');const weir=await scene('湔堋');
    await page.goto(gameURL+'#湔堋/堰头');assert.ok(await scene('湔堋')<weir*.6);
    await page.goto(gameURL+'#悬泉置/地势');await scene('悬泉置');
    assert.equal(await page.locator('#sight [data-act="passView"]').innerText(),'近看细节');
    await esc();await pin.waitFor();
    assert.deepEqual(await state(),map);
    assert.ok(await slots.evaluate(rows=>rows.every(([k,v])=>localStorage.getItem(k)===v)),'观景不应改变存档');
    assert.deepEqual(errors,[]);
    return Math.max(...model);
  }finally{await page.close()}
}

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const later=await check(browser,false),early=await check(browser,true);
    assert.ok(later>early,'许下屯田应有额外的仓场几何');
    console.log('桌面和手机城外遗迹导航、地势、史料、汉塞、书签、跨年代田庄与存档回归通过');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
