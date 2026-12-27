// SPDX-License-Identifier: MPL-2.0
'use strict';
// Drive the shipped controls and the real campaign Worker. The first run
// uses the ordinary clock. No grants, injected commands or prebuilt districts.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const base=process.env.GAME_URL||'http://127.0.0.1:4173/';
const shots=process.env.GOV_SHOTS;
if(shots)fs.mkdirSync(shots,{recursive:true});
async function exercise(browser,mobile){
  const page=await browser.newPage({hasTouch:mobile,viewport:mobile?{width:390,height:844}:{width:1536,height:960}});
  if(mobile)require('./fast-clock.cjs')(page);
  page.setDefaultTimeout(22000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.stack||e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,250))});
  const dlg=page.locator('#dialog[open].council');
  const button=k=>page.locator((k==='review'?'#dialog[open] ':'')+'[data-live="'+k+'"]').first();
  const click=k=>mobile?button(k).tap():button(k).click();
  const save=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('shanhe.chengdu.1')));
  const pending=async n=>page.waitForFunction(n=>JSON.parse(localStorage.getItem('shanhe.chengdu.1')).civic?.plots.length===n,n);
  const outlook=()=>dlg.locator('.c-outlook strong').first().waitFor();
  const layout=async checkHeight=>{
    const frame=await dlg.evaluate(d=>{
      const b=d.querySelector('.dlg-body'),foot=d.querySelector('.dlg-foot');
      return {extra:b.scrollWidth-b.clientWidth,scroll:b.scrollHeight-b.clientHeight,
        visible:foot.getBoundingClientRect().bottom<=innerHeight&&d.getBoundingClientRect().top>=0};
    });
    assert.ok(frame.extra<=1&&frame.visible,'窗口内容越界 '+JSON.stringify(frame));
    if(checkHeight)assert.ok(frame.scroll<=1,'桌面首屏不完整 '+JSON.stringify(frame));
  };
  const shot=async name=>{
    if(!shots)return;
    if(!mobile)await page.mouse.move(6,8);
    await page.waitForTimeout(260);
    await page.screenshot({path:path.join(shots,(mobile?'mobile-':'')+name+'.png')});
  };
  try{
    await page.goto(base+'#live');
    await page.waitForSelector('body.playing');
    const initial=await save();
    await shot('home');
    if(mobile)await click('council:law');else await page.keyboard.press('v');
    await outlook();await layout(!mobile);
    assert.equal(await button('c-scope:city').getAttribute('aria-pressed'),'true');
    assert.equal(await dlg.locator('.c-aims button').count(),5);
    await click('c-aim:4');await outlook();
    assert.match(await dlg.locator('.c-outlook').innerText(),/军粮.*\+500/);
    await click('c-works:0');await outlook();
    assert.match(await dlg.locator('.c-hold').innerText(),/停新工/);
    await page.keyboard.press('Escape');
    assert.deepEqual(await save(),initial);
    await click('council:law');await click('c-aim:2');await outlook();
    assert.match(await dlg.locator('.c-advice').innerText(),/桑园/);
    assert.match(await dlg.locator('.c-footnote').innerText(),/邻城尚未开市/);
    await click('c-scope:region');
    assert.match(await dlg.locator('.c-footnote').innerText(),/互市可通 6 座邻城/);
    await click('c-scope:city');
    await shot('decree');
    await click('c-tab:land');await click('c-zone:3');
    await button('c-plot:153').waitFor();
    if(mobile){
      await click('c-zoom');
      const size=await button('c-plot:153').boundingBox();
      assert.ok(size.width>28&&size.height>28);
    }
    await click('c-plot:153');await click('c-plot:154');await click('c-plot:155');
    assert.equal(await dlg.locator('.c-cell.chosen').count(),3);
    assert.deepEqual(await save(),initial);
    if(mobile)await click('c-zoom');
    await shot('selection');
    await click('c-submit');await pending(3);
    await click('unzone:155');await pending(2);
    let plan=await save();
    assert.deepEqual(plan.civic.plots,[153,154]);
    assert.equal(plan.civic.signed,false);
    assert.equal(plan.gold,initial.gold);
    assert.equal(plan.builds.length,0);
    await button('c-plot:155').waitFor();
    await dlg.locator('.c-tasks li').filter({hasText:'锦坊'}).waitFor();
    assert.deepEqual(await dlg.locator('.c-tasks li b').allTextContents(),['商贸区 → 桑园','商贸区 → 锦坊']);
    await layout(!mobile);await shot('zoning');
    await click('c-tab:law');await click('c-auto:0');await outlook();
    assert.equal(await button('c-aim:2').getAttribute('aria-pressed'),'true');
    const prediction=await dlg.locator('.c-outlook strong').allInnerTexts();
    const predicted=prediction.map(v=>Number(v.replace(/,/g,'')));
    if(!mobile){
      await page.setViewportSize({width:1280,height:720});
      await layout(true);await shot('laptop');
      await click('c-tab:land');await layout(true);
      await click('c-tab:law');await outlook();
    }
    await click('c-enact:1');
    if(!mobile){
      await page.locator('.c-flags span').filter({hasText:'桑园'}).first().waitFor();
      await page.locator('.c-timer').click();
      await page.waitForSelector('#speeds [data-live="speed:0"].active');
      assert.equal(await page.locator('.c-timer').isVisible(),false);
      const interrupted=await save();
      assert.ok(interrupted.day>=1&&interrupted.day<10);
      assert.equal(interrupted.civic.account.spent,90);
      await page.locator('#city [data-live="review"]').first().click();
    }
    await dlg.locator('.c-history').waitFor();
    const first=await save(),r=first.civic.history[0];
    assert.equal(first.day,10);
    assert.equal(first.hour,0);
    assert.equal(first.civic.law.aim,2);
    assert.equal(first.civic.law.auto,false);
    assert.ok(first.districts.every((d,id)=>first.cities[id].f!==first.player||!d?.civic));
    assert.ok(first.districts.every((d,id)=>first.cities[id].f===first.player||d?.civic?.issuedBy===first.cities[id].f));
    assert.deepEqual([r.cash,r.stores,r.people],predicted);
    assert.deepEqual(r.started,[16,19]);
    assert.equal(r.spent,285);assert.deepEqual(r.done,[16]);
    await layout(!mobile);
    if(!mobile)await page.setViewportSize({width:1536,height:960});
    await click('c-tab:land');
    assert.match(await dlg.locator('.underway').innerText(),/锦坊.*在建/);
    await shot('construction');
    await click('c-tab:report');
    await click('review');
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('shanhe.chengdu.1')).day===20);
    await dlg.locator('.c-history').waitFor();
    await page.locator('[data-live="speed:0"].active').waitFor();
    const second=await save();
    assert.equal(second.civic.history[0].sales,4);
    assert.match(await dlg.locator('.c-remark').innerText(),/售出 4 匹.*56 金/);
    await shot('report');
    await click('c-back:1');
    assert.match(await dlg.locator('.c-completed').innerText(),/落成.*桑园/);
    await page.keyboard.press('Escape');
    await page.reload();await page.waitForSelector('body.playing');
    assert.deepEqual(await save(),second);
    await click('council:report');
    await dlg.locator('.c-history').waitFor();
    assert.match(await dlg.locator('.c-remark').innerText(),/56 金/);
    if(mobile){
      for(const [width,height] of [[320,568],[667,375]]){
        await page.setViewportSize({width,height});
        for(const tab of ['land','law','report','audit']){
          await click('c-tab:'+tab);await layout(false);
          if(tab==='audit'){await dlg.locator('.c-seat').first().waitFor();await layout(false)}
        }
      }
      await page.setViewportSize({width:390,height:844});
    }
    await click('c-tab:audit');
    await dlg.locator('.c-seat').first().waitFor();
    assert.equal(await dlg.locator('.c-seat').count(),44);
    assert.match(await dlg.locator('.c-aggregate').innerText(),/入账 1 \/ 44 城/);
    assert.match(await dlg.locator('.c-net').innerText(),/\+204/);
    await click('c-filter:region');
    assert.equal(await dlg.locator('.c-seat').count(),35);
    await click('c-filter:unsigned');
    assert.equal(await dlg.locator('.c-seat').count(),43);
    await click('c-filter:all');await click('c-visit:8');
    await outlook();assert.deepEqual(await save(),second);
    await click('c-tab:law');
    await click('c-scope:region');
    assert.match(await button('c-scope:region').innerText(),/益州 35 城/);
    await click('c-scope:realm');await click('c-aim:1');await click('c-auto:1');await click('c-enact:0');
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('shanhe.chengdu.1')).civic?.law.aim===1);
    const all=await save();
    assert.equal(all.day,20);
    assert.equal(all.districts.filter((d,id)=>all.cities[id].f===all.player&&d?.civic?.law.aim===1).length,all.cities.filter(c=>c.f===all.player).length-1);
    assert.equal(all.civic.history.length,2);
    await click('council:report');await click('review');
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('shanhe.chengdu.1')).day===30);
    await dlg.locator('.c-history').waitFor();await click('c-tab:audit');
    await dlg.locator('.c-seat').first().waitFor();await layout(!mobile);
    assert.match(await dlg.locator('.c-aggregate').innerText(),/入账 44 \/ 44 城/);
    const last=await save(),books=last.cities.filter(c=>c.f===last.player).map(c=>(c.id===last.cityId?last:last.districts[c.id]).civic.history[0]);
    assert.ok(books.some(h=>h.done.length));
    const shown=await dlg.locator('.c-net b').allInnerTexts();
    assert.deepEqual(shown.map(v=>Number(v.replace(/,/g,''))),['cash','stores','people'].map(k=>books.reduce((a,b)=>a+b[k],0)));
    await shot('audit');
    await click('c-filter:unsigned');assert.equal(await dlg.locator('.c-seat').count(),0);
    await click('c-filter:all');await click('c-visit:128');
    await outlook();
    assert.equal((await save()).cityId,128);
    assert.equal(await button('c-aim:1').getAttribute('aria-pressed'),'true');
    assert.equal(await button('c-scope:city').getAttribute('aria-pressed'),'true');
    assert.deepEqual(errors,[]);
    console.log(mobile?'触控':'键鼠','草案、划区、两旬织锦、存档、全境施令、辖城核账与切城通过');
  }catch(e){
    if(errors.length)console.error(errors);
    await shot('failure');throw e;
  }finally{await page.close()}
}
// A stalled project must remain on the surveyed plot. Raising the public works
// ceiling is the only intervention needed to complete the production chain.
async function funding(browser){
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  require('./fast-clock.cjs')(page);
  page.setDefaultTimeout(20000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const ctl=k=>page.locator('[data-live="'+k+'"]').first();
  const click=k=>ctl(k).click();
  const dlg=page.locator('#dialog[open].council');
  const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('shanhe.chengdu.1')));
  const shot=async name=>{
    if(!shots)return;
    await page.mouse.move(5,8);await page.waitForTimeout(210);
    await page.screenshot({path:path.join(shots,name+'.png')});
  };
  try{
    await page.goto(base+'#live');await page.waitForSelector('body.playing');
    await page.keyboard.press('v');
    for(const key of ['aim:2','auto:0','works:1','tab:land','zone:3','plot:153','plot:154','submit'])
      await click('c-'+key);
    await dlg.locator('.c-tasks li').nth(1).waitFor();
    await click('c-tab:law');await click('c-enact:1');
    await dlg.locator('.c-history').waitFor();
    const first=await read();
    assert.equal(first.civic.history[0].spent,90);
    assert.deepEqual(first.civic.plots,[154]);
    await click('c-tab:audit');await click('c-filter:trouble');
    assert.equal(await dlg.locator('.c-seat').count(),1);
    assert.match(await ctl('c-visit:8').innerText(),/锦坊.*工费上限/);
    await shot('held');
    await click('c-visit:8');
    assert.match(await dlg.locator('.c-advice').innerText(),/锦坊\s*195 金/);
    await click('c-works:2');await click('c-enact:1');
    await dlg.locator('.c-history').waitFor();
    const second=await read();
    assert.equal(second.day,20);
    assert.deepEqual(second.civic.plots,[]);
    assert.equal(second.grid[154],19);
    assert.equal(second.civic.history[0].spent,195);
    assert.equal(second.civic.history[0].revenue,56);
    await shot('recovered');
    assert.deepEqual(errors,[]);
    console.log('节用留地、待解定位、放宽工费后自行投产通过');
  }finally{await page.close()}
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{await funding(browser);await exercise(browser,false);await exercise(browser,true)}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
