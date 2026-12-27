// SPDX-License-Identifier: MPL-2.0
// Check an actual sea crossing from the campaign controls, then visit both shores.
'use strict';
const {chromium}=require('playwright');
const {gameURL}=require('../tools/game-url.cjs');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const p=await browser.newPage({viewport:{width:1280,height:760},reducedMotion:'reduce'});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.stack));
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))});
    const click=k=>p.locator('[data-live="'+k+'"]:visible').first().click();
    await p.goto(gameURL);
    await p.waitForSelector('body.playing #world.is3d');
    const [home,from,to]=await p.evaluate(()=>['伊都','一支','对马'].map(name=>s.cities.find(c=>c.name===name).id));
    await click('menu');await click('new');
    await click('faction:'+await p.evaluate(()=>F.findIndex(f=>f.name==='倭')));
    assert.match(await p.locator('.r-story').innerText(),/倭地推演/);
    await click('begin');
    const arrive=id=>p.waitForFunction(id=>s.liveLand?.cityId===id&&!atlas.hasAttribute('aria-busy'),id);
    await arrive(home);
    await click('roster');
    await p.locator('#realm-search').fill('日本');
    assert.equal(await p.locator('#realm-cities button').count(),6);
    await click('enter:'+from);await arrive(from);
    await click('tab:war');await click('send');
    await p.selectOption('#to',String(to));
    assert.match(await p.locator('#estimate').innerText(),/渡海/);
    await click('march');
    await p.waitForFunction(()=>s.tracked&&!terrain.moving&&terrain.ctx.columns.active.size===1);
    await click('speed:8');
    await p.waitForFunction(()=>Han.progress(s,s.routes[0])>.35);
    await click('speed:0');await p.waitForFunction(()=>!s.speed);
    await click('follow');
    await p.waitForFunction(()=>s.follow&&terrain.ctx.view.width<.2&&!terrain.moving);
    const sailing=await p.evaluate(()=>{
      const c=terrain.ctx,u=c.columns.active.get(s.routes[0].mid),q=u.group.position;
      return [u.ferry.visible,u.group.visible,u.men.count,q.y,c.geo.shore(q.x,q.z)];
    });
    assert.deepEqual(sailing,[true,true,8,0,-1]);
    if(process.env.CAMPAIGN_SHOTS)await p.screenshot({path:process.env.CAMPAIGN_SHOTS+'/海上行军.jpg'});
    await click('follow');await p.waitForFunction(()=>!s.follow&&!terrain.moving);
    await click('speed:8');
    await p.waitForFunction(()=>!s.routes.length&&!terrain.ctx.columns.active.size);
    await click('speed:0');
    for(const url of ['狗邪/冶铁场','吉野里/北内郭祭殿','沃沮/鱼盐场']){
      await p.evaluate(name=>location.hash=name,url);
      await p.waitForFunction(name=>document.querySelector('#sight')?.innerText.includes(name)&&terrain.ctx.view.width<.18,url.split('/')[1]);
      const ok=await p.evaluate(()=>{
        const c=terrain.ctx;
        c.render(0);
        const gl=c.renderer.getContext();
        return c.cities.plans[sightseeing.index].eastern&&gl.getError()===0&&c.stats().triangles>0;
      });
      assert.ok(ok,url);
    }
    assert.deepEqual(errors,[]);
    console.log('倭地选局、城邑检索、跨海增援、随船镜头与三处城内观景通过');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
