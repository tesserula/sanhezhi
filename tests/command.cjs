// SPDX-License-Identifier: MPL-2.0
'use strict';
// Real orders, campaign Worker and reloads. Use throwaway browser contexts.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {gameURL}=require('../tools/game-url.cjs');
const G=require('../src/game.js');
const shots=process.env.COMMAND_SHOTS;
if(shots)fs.mkdirSync(shots,{recursive:true});
const fei=G.create().cities[7].hero;
async function campaign(browser,mobile){
  const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:900},
    hasTouch:mobile,reducedMotion:'reduce'});
  require('./fast-clock.cjs')(p);
  p.setDefaultTimeout(30000);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  const read=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('shanhe.chengdu.1')));
  const press=el=>mobile?el.tap():el.click();
  const click=(key,scope='')=>press(p.locator((scope?scope+' ':'')+'[data-live="'+key+'"]:visible').first());
  const cmd=k=>press(p.locator('#battlefield [data-battle-command="'+k+'"]'));
  const shot=async k=>{
    if(!shots)return;
    await p.waitForTimeout(300);
    await p.screenshot({path:path.join(shots,(mobile?'mobile-':'')+k+'.png')});
  };
  const layout=async()=>{
    const wide=await p.evaluate(()=>[...document.querySelectorAll(
      '#dialog[open],#dialog .dlg-body,#dialog .dlg-foot,#r-guard,#estimate,.r-command,.r-officers .l-candidates,.battle-phase,.battle-intel,.battle-end,.battle-confirm[open]'
    )].filter(el=>el.offsetWidth&&el.scrollWidth>el.clientWidth+2).map(el=>el.className||el.id));
    assert.deepEqual(wide,[]);
  };
  async function attack(name,n){
    const target=G.create().cities.find(c=>c.name===name).id;
    await click('roster','#layers');await p.selectOption('#realm-filter select','1');
    await p.fill('#realm-search',name);await click('select:'+target,'#dialog');
    await click('attack:'+target);await p.selectOption('#from','7');
    await p.locator('#force').evaluate((el,n)=>{el.value=n;el.dispatchEvent(new Event('input'))},n);
    await layout();
  }
  try{
    await p.goto(gameURL);await p.waitForSelector('body.playing #world.is3d');
    await attack('天水',mobile?6000:8000);
    assert.equal(await p.inputValue('#commander'),String(fei));
    assert.match(await p.innerText('#estimate'),/98（突刺）对 90（架枪）/);
    assert.match(await p.innerText('#estimate'),/断喝 对 巧变/);
    assert.match(await p.innerText('#r-guard'),/守城校尉/);
    await p.selectOption('#commander','-1');
    assert.match(await p.innerText('#estimate'),/65（架枪）对 90（架枪）/);
    assert.match(await p.innerText('#estimate'),/回马刀 对 巧变/);
    assert.match(await p.innerText('#r-guard'),/张飞/);
    const deputy=await p.innerText('.r-odds b');
    await p.selectOption('#commander',String(fei));
    assert.notEqual(await p.innerText('.r-odds b'),deputy);
    await click('tactic:'+(mobile?2:0));
    assert.equal(await p.innerText('.r-odds b'),mobile?'0%':'100%');
    if(mobile){
      await p.setViewportSize({width:320,height:568});
      await layout();
      assert.equal(await p.innerText('.r-quick-odds b'),'0%');
      await click('tactic:1');
      assert.equal(await p.innerText('.r-quick-odds b'),'68%');
      await click('tactic:2');await shot('short');
      await p.setViewportSize({width:390,height:844});
    }
    await shot('order');
    await click('march');await p.waitForFunction(()=>s.routes.length===1);
    const save=await read();
    assert.equal(save.armies[0].hero,fei);assert.equal(save.cities[7].hero,-1);
    await p.reload();await p.waitForSelector('body.playing #world.is3d');
    await click('menu','.h-actions');await click('governors','#dialog');
    await p.selectOption('#r-order','duel');
    const ratings=await p.locator('.r-officers .l-candidates small').allTextContents();
    const values=ratings.map(t=>Number(t.match(/武 (\d+)/)[1]));
    assert.ok(values.length>1&&values.every((n,i)=>!i||values[i-1]>=n));
    await p.fill('#r-officer','蛇矛');
    assert.match(await p.innerText('.r-officers .l-candidates'),/蛇矛 · 断喝 · 擅长突刺/);
    await layout();
    await p.fill('#r-officer','');
    await p.selectOption('#r-order','marching');
    const button=p.locator('[data-live="governor:'+fei+'"]');
    assert.equal(await button.isDisabled(),true);assert.match(await button.innerText(),/汉中.*天水/);
    await layout();await shot('travelling');
    await p.selectOption('#r-order','idle');assert.equal(await button.count(),0);
    await p.keyboard.press('Escape');await attack('郿县',4000);
    assert.equal(await p.inputValue('#commander'),'-1');
    assert.equal(await p.locator('#commander option[value="'+fei+'"]').count(),0);
    await p.keyboard.press('Escape');
    await click('speed:8');
    const hud=p.locator('#battlefield');
    await hud.locator('[data-battle-command="start"]').waitFor();
    const header=await hud.locator('[data-battle-ui="outlook"]').innerText();
    assert.match(header,mobile?/奇袭.* 0%/:/稳进.*100% → 28%/);
    await layout();await shot('deploy');
    await cmd('journal');await hud.locator('[data-battle-ui="journal"]').waitFor();
    assert.match(await hud.locator('[data-battle-ui="intel"]').innerText(),mobile?/7,100/:/7,100 → 9,000/);
    await shot('intel');await cmd('journal');
    await cmd('auto');
    const summary=hud.locator('[data-battle-ui="summary"]');
    assert.match(await summary.innerText(),/我军自动胜算/);
    assert.equal(await summary.locator('dd').last().innerText(),mobile?'0%':'100% → 28%');
    if(mobile)assert.match(await hud.locator('dialog p').innerText(),/判我军战败/);
    await layout();await shot('settlement');
    await cmd('cancel');await cmd('retreat');
    assert.ok(await summary.isHidden());
    await cmd('cancel');
    if(mobile)await cmd('start');
    await cmd('auto');
    assert.match(await summary.locator('dd').last().innerText(),mobile?/0%$/:/28%$/);
    if(mobile)assert.match(await hud.locator('dialog p').innerText(),/溃兵/);
    await cmd('confirm');await hud.waitFor({state:'hidden'});
    const end=await read();
    assert.equal(end.cities[0].f,1);
    assert.equal(end.cities[7].hero,fei);
    assert.deepEqual(errors,[]);
    console.log((mobile?'触控':'桌面')+' · 领兵与留守、行军中读档、任职限制、临阵重估与战后归位通过');
  }catch(e){
    await shot('failed');console.error(errors);throw e;
  }finally{await p.close()}
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{await campaign(browser,false);await campaign(browser,true)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
