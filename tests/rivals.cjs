// SPDX-License-Identifier: MPL-2.0
'use strict';
// Use the production Worker and ordinary orders. Only accelerate the wall clock.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const base=process.env.GAME_URL||'http://127.0.0.1:4173/';
const shots=process.env.RIVAL_SHOTS;
if(shots)fs.mkdirSync(shots,{recursive:true});
async function check(browser,mobile){
  const page=await browser.newPage({hasTouch:mobile,viewport:mobile?{width:390,height:844}:{width:1440,height:900}});
  require('./fast-clock.cjs')(page);
  const errors=[];
  page.setDefaultTimeout(14000);
  page.on('pageerror',e=>errors.push(e.stack||e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300))});
  const dlg=page.locator('#dialog[open]');
  const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('shanhe.chengdu.1')));
  const button=(k,scope=dlg)=>scope.locator('[data-live="'+k+'"]:visible').first();
  const click=(k,scope)=>mobile?button(k,scope).tap():button(k,scope).click();
  const close=async()=>{await page.keyboard.press('Escape');await dlg.waitFor({state:'hidden'})};
  const shot=async n=>{
    if(!shots)return;
    if(!mobile)await page.mouse.move(7,4);
    await page.waitForTimeout(320);
    await page.screenshot({path:path.join(shots,(mobile?'mobile-':'')+n+'.png')});
  };
  const layout=async()=>{
    const data=await dlg.evaluate(el=>{
      const rect=el.getBoundingClientRect();
      const nodes=[el,...el.querySelectorAll('.dlg-body,.ri-header,.ri-filter,#ri-cities,.ri-city,.r-factions,.r-faction,.ri-response,.dlg-foot')];
      return {visible:rect.right<=innerWidth&&rect.bottom<=innerHeight+1&&rect.top>=-1,
        overflow:nodes.filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.className+' '+(n.scrollWidth-n.clientWidth))};
    });
    assert.deepEqual(data,{visible:true,overflow:[]});
  };
  try{
    await page.goto(base+'#live');
    await page.waitForSelector('body.playing');
    await click('council:law',page);
    await click('c-aim:1');await dialogReady();
    await click('c-enact:1');
    await dlg.locator('.c-history').first().waitFor();
    await close();
    const now=await read();
    assert.equal(now.day,10);
    const f=now.rivals.findIndex(r=>r?.goal?.enemy===now.player);
    assert.ok(f>=0,'开局应有可识别的对手');
    const g=now.rivals[f].goal;
    const source=now.cities[g.from],target=now.cities[g.to];
    const owned=now.cities.filter(c=>c.f===f);
    assert.equal(now.armies.length,0);
    const warning=page.locator('.l-news');
    assert.equal(await page.locator('.h-actions .h-alarm span').textContent(),'军报');
    assert.ok((await warning.getAttribute('title')).includes(target.name));
    if(!mobile){
      await click('menu',page.locator('.h-actions'));await click('save');
      await dlg.waitFor({state:'hidden'});
    }
    await click('menu',page.locator('.h-actions'));await click('diplomacy');
    await shot('diplomacy');await layout();
    assert.equal(await dlg.locator('.ri-link').count(),now.rivals.filter(Boolean).length);
    assert.equal(await dlg.locator('[data-live="intel:'+now.player+'"]').count(),0);
    await click('intel:'+f);
    await dlg.locator('#ri-owner').waitFor();
    await shot('intent');await layout();
    const text=await dlg.locator('.ri-situation').innerText();
    assert.ok(text.includes(source.name)&&text.includes(target.name)&&text.includes('最早'));
    assert.equal(await dlg.locator('.ri-city').count(),owned.length);
    assert.match(await dlg.locator('.ri-account').innerText(),/新建 [1-9]/);
    await dlg.locator('[data-filter="2"]').click();
    assert.equal(await dlg.locator('.ri-city').count(),owned.filter(c=>now.districts[c.id].builds.length).length);
    await dlg.locator('#ri-owner').selectOption('1');
    assert.equal(await dlg.locator('.ri-city').count(),now.cities.filter(c=>c.f===1).length);
    await shot('works');
    for(const [width,height] of mobile?[[320,568],[375,667],[560,760]]:[[740,640],[800,550],[1280,720]]){
      await page.setViewportSize({width,height});await layout();
      if(width===320||width===1280)await shot('width-'+width);
    }
    if(mobile)await page.setViewportSize({width:390,height:844});
    await dlg.locator('#ri-owner').selectOption(String(f));
    await click('aid:'+g.to);
    assert.equal(await dlg.locator('#to').inputValue(),String(g.to));
    assert.match(await button('march').innerText(),/增援/);
    assert.match(await dlg.locator('.ri-arrival').innerText(),/援军能在对方最早出兵前到达/);
    await shot('relief');
    await close();
    assert.equal((await read()).gold,now.gold);
    await click('log',page);
    await click('journal:war');
    await shot('bulletin');
    assert.ok((await dlg.innerText()).includes(target.name));
    await click('intel:'+f);
    await click('scout:'+g.from);
    await page.waitForFunction(id=>s.selected===id,g.from);
    await page.locator('.ri-local:visible').waitFor();
    await page.waitForFunction(()=>!terrain?.active||!terrain.moving);
    const marker=page.locator('#towns [data-live="select:'+g.from+'"]');
    await marker.waitFor();
    assert.ok(await marker.evaluate(b=>{
      const r=b.getBoundingClientRect(),map=document.querySelector('#atlas').getBoundingClientRect();
      return Math.abs((r.x+r.width/2)-(map.x+map.width/2))<map.width*.23&&r.bottom<map.bottom-46;
    }));
    assert.ok(await page.locator('.ri-local').evaluate(b=>b.getBoundingClientRect().bottom<=innerHeight));
    await shot('front');
    await click('intel:'+f,page);
    await click('truce:'+f);await click('peace:'+f);
    await page.waitForFunction(f=>JSON.parse(localStorage.getItem('shanhe.chengdu.1')).peace[f]>0,f);
    const result=await read();
    assert.equal(result.gold,now.gold-2200);
    assert.equal(result.rivals[f].goal,null);
    assert.equal(result.peace[f],result.day+90);
    assert.equal(await page.locator('.h-actions .h-alarm').count(),0);
    assert.ok(!(await warning.getAttribute('title')).includes('拟取'+target.name));
    if(!mobile){
      // Replay the same tenth-day decision without the treaty, all the
      // way through the enemy march and player deployment.
      await click('menu',page.locator('.h-actions'));await click('load');await click('restore');
      await page.waitForFunction(f=>JSON.parse(localStorage.getItem('shanhe.chengdu.1')).rivals[f].goal,f);
      await click('speed:8',page);
      await page.waitForFunction(({f,to})=>JSON.parse(localStorage.getItem('shanhe.chengdu.1')).armies.some(m=>
        m.purpose==='attack'&&m.f===f&&m.to===to),{f,to:g.to},{timeout:40000});
      await click('speed:0',page);
      await click('menu',page.locator('.h-actions'));await click('diplomacy');await click('intel:'+f);
      await shot('army');
      await click('aid:'+target.id);
      assert.match(await dlg.locator('.ri-arrival').innerText(),/援军早到|援军晚到|同时抵达/);
      await shot('timing');await close();
      await click('log',page);await click('journal:war');
      const route=dlg.locator('.r-alert[data-live^="route:"]').filter({hasText:target.name});
      await route.waitFor();await shot('march-alert');await route.click();
      await page.waitForFunction(()=>!document.querySelector('#atlas').hasAttribute('aria-busy')&&(!terrain?.active||!terrain.moving));
      await shot('march');
      await click('speed:8',page);
      const field=page.locator('#battlefield');
      await field.waitFor({timeout:45000});
      const battle=(await read()).battle;
      assert.equal(battle.playerSide,'d');assert.equal(battle.attacker.f,f);
      assert.equal(battle.defender.cityId,target.id);assert.equal(battle.phase,'deployment');
      await shot('defence');
      for(const key of ['retreat','confirm'])await field.locator('[data-battle-command="'+key+'"]').click();
      await field.waitFor({state:'hidden'});
      await page.waitForFunction(({id,f})=>s.cities[id].f===f,{id:target.id,f});
      const captured=await read();
      assert.equal(captured.cities[target.id].troops,battle.attacker.n);
      assert.equal(captured.districts[target.id].civic,undefined);
      await click('speed:8',page);
      await page.waitForFunction(({id,f})=>JSON.parse(localStorage.getItem('shanhe.chengdu.1')).districts[id].civic?.issuedBy===f,
        {id:target.id,f});
      await click('speed:0',page);
      console.log('恢复议和前存档，敌军出发、行军追踪、进入守城、易主与接管施政通过');
    }
    assert.deepEqual(errors,[]);
    console.log((mobile?'触屏':'桌面')+' · 旬报、势力切换、集结预警、增援预览、定位敌城、停战撤令通过');
  }catch(e){
    await shot('failure');
    console.error(errors,await page.locator('body').innerText().then(t=>t.slice(-410)));
    throw e;
  }finally{await page.close()}
  async function dialogReady(){await dlg.locator('.c-outlook strong').first().waitFor()}
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{await check(browser,false);await check(browser,true)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
