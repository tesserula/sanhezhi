// SPDX-License-Identifier: MPL-2.0
'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const base=process.env.GAME_URL||'http://127.0.0.1:4173/';
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const p=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    require('./fast-clock.cjs')(p);
    p.setDefaultTimeout(10000);
    const errors=[];
    p.on('pageerror',e=>{errors.push(e.stack);console.error(e.message)});
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))});
    const ready=id=>p.waitForFunction(id=>document.body.classList.contains('playing')&&s.liveLand?.cityId===id&&!document.querySelector('#atlas').hasAttribute('aria-busy'),id);
    const press=key=>p.keyboard.press(key);
    const click=(id,scope='')=>p.locator(scope+' [data-live="'+id+'"]:visible').first().click();
    const read=key=>p.evaluate(k=>localStorage.getItem(k||'shanhe.chengdu.1'),key);
    const layout=async tag=>{
      await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      const failures=await p.evaluate(()=>{
        const fail=[];
        const rect=sel=>document.querySelector(sel)?.getBoundingClientRect();
        for(const sel of ['#layers','#live-mode','#realm-bar','#realm-search','#realm-cities','.r-find','.r-sort','.r-houses','.r-factions']){
          const el=document.querySelector(sel);if(!el||!el.clientWidth)continue;
          const r=rect(sel);
          if(el.scrollWidth>el.clientWidth+2||r.left<-.5||r.right>innerWidth+.5||r.top<-.5||r.bottom>innerHeight+.5)
            fail.push([sel,el.scrollWidth,el.clientWidth,r.left,r.right,r.top,r.bottom]);
        }
        for(const [a,b] of [['#layers','#live-mode'],['#realm-bar','#zoom']]){
          const x=rect(a),y=rect(b);
          if(x?.width&&y?.width&&x.right>y.left&&x.bottom>y.top&&x.left<y.right&&x.top<y.bottom)fail.push([a,b,x.right,y.left]);
        }
        return fail;
      });
      assert.deepEqual(failures,[],tag+' '+JSON.stringify(failures));
    };
    await p.goto(base);await ready(8);
    assert.equal(await read('shanhe.autosave.v3'),null);
    await press('m');await p.waitForSelector('#realm-bar:visible');
    await click('select:7','#towns');await p.waitForFunction(()=>s.selected===7);
    assert.equal((JSON.parse(await read())).cityId,8);
    await click('select:7','#towns');await ready(7);
    assert.equal((JSON.parse(await read())).cityId,7);
    await press('b');await click('tool:10');await press('c');
    await p.waitForSelector('body.scenic #dialog[open] .place-plan');
    assert.match(await p.locator('#dlgTitle').innerText(),/汉中/);
    await press('Escape');await p.waitForSelector('#dialog[open]',{state:'hidden'});
    assert.equal(await p.locator('#hud').isVisible(),false);
    await p.locator('#sight [data-act="tour:1"]').click();
    await p.waitForFunction(()=>sightseeing.index===8);
    await press('Escape');await p.waitForSelector('body:not(.scenic) #hud:visible');
    assert.equal(await p.evaluate(()=>s.liveLand.cityId),7);
    assert.equal(await p.locator('#atlas').getAttribute('data-mode'),'normal');
    await press('BracketRight');await ready(8);
    await click('speed:8');await p.waitForFunction(()=>s.campaignDay>1);
    await press('h');await p.waitForSelector('body.scenic');
    await p.waitForTimeout(160);
    const frozen=await read();
    await p.waitForTimeout(510);
    assert.equal(await read(),frozen);
    await press('h');await p.waitForFunction(n=>s.campaignDay>n,JSON.parse(frozen).day);
    await click('speed:0');
    for(const [width,height] of [[320,640],[360,780],[390,844],[430,932],[560,390],[720,375],[768,1024],[920,665],[1024,640],[1280,800],[1600,970]]){
      await p.setViewportSize({width,height});
      await layout(width+' 城郊');
      await press('g');await p.waitForSelector('#realm-search');
      await layout(width+' 城邑簿');
      await press('Escape');await p.waitForSelector('#dialog[open]',{state:'hidden'});
      await press('m');await p.waitForSelector('#realm-bar:visible');
      await layout(width+' 天下');
      await click('local');await p.waitForSelector('#realm-bar',{state:'hidden'});
    }
    const campaign=await read();
    await click('menu','.h-actions');
    assert.equal(await p.locator('[data-live="classic"]').count(),0);
    assert.doesNotMatch(await p.locator('#dialog').innerText(),/经典|回合/);
    await click('new','#dialog');
    assert.doesNotMatch(await p.locator('#dialog').innerText(),/经典|回合/);
    await press('Escape');
    await p.goto(base+'#classic');await p.reload();await ready(8);
    assert.equal(await read('shanhe.autosave.v3'),null);
    assert.equal(await read(),campaign);
    assert.deepEqual(errors,[]);
    console.log('点城进出、观景暂停与回城、11 种宽高、战役菜单和旧书签恢复实时进度通过');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

