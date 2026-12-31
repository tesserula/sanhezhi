// SPDX-License-Identifier: MPL-2.0
'use strict';
// Browser smoke test for the battle HUD. Make a deployment save with the
// simulation, then let the real game worker handle all UI commands.
const {chromium}=require('playwright');
const {gameURL}=require('../tools/game-url.cjs');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const G=require('../src/game.js');
const {chengduSimulation}=require('../src/campaign/simulation.js');

function deployment(){
  let state;
  const worker=chengduSimulation(data=>state=data);
  const cities=G.create().cities.map((c,i)=>({...c,x:G.atlas.places[i].x,y:G.atlas.places[i].z}));
  worker.receive({type:'init',cities,links:G.neighbors,player:0,seed:372});
  worker.receive({type:'march',from:7,to:0,n:10000,tid:0,manual:true});
  worker.receive({type:'step',hours:state.armies[0].due*24});
  assert.equal(state.battle.phase,'deployment');
  return state.save;
}

async function check(browser,offline){
  const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true});
  page.setDefaultTimeout(20000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))});
  await page.addInitScript(save=>{
    const key='shanhe.chengdu.1';
    if(!localStorage.getItem(key))localStorage.setItem(key,save);
  },deployment());
  const url=offline?pathToFileURL(path.resolve(__dirname,'../山河志.html')).href:gameURL;
  await page.goto(url);
  const field=page.locator('#battlefield');
  const cmd=name=>field.locator('[data-battle-command="'+name+'"]');
  const speed=value=>field.locator('[data-battle-command=speed][data-value="'+value+'"]');
  const active=button=>button.and(page.locator('[aria-pressed=true]')).waitFor();
  const key=k=>page.keyboard.press(k);
  const dialog=field.locator('dialog');
  await field.waitFor();
  assert.equal(await field.getAttribute('data-formations'),'moonbit');
  assert.equal(await field.locator('.battle-canvas').getAttribute('data-motion'),'moonbit');
  assert.equal(await field.locator('.battle-canvas').getAttribute('data-legs'),'moonbit');
  assert.equal(await cmd('style').count(),0,'战场只使用写实画面');
  assert.equal(await field.locator('.battle-card').count(),4);
  assert.ok(await field.locator('.battle-speed').isHidden());
  assert.match(await cmd('general').innerText(),/张飞/);
  assert.match(await cmd('foe-general').innerText(),/张郃/);
  assert.equal(await cmd('tactic').getAttribute('aria-disabled'),'true');
  await page.waitForFunction(()=>document.querySelectorAll('.battle-banner[style*="translate"]').length===8);
  for(const [width,height] of [[1440,900],[980,660],[390,844],[844,390],[320,568]]){
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
    const errors=await field.evaluate(root=>{
      const errors=[];
      const visible=s=>Array.from(root.querySelectorAll(s)).filter(n=>n.offsetWidth);
      const score=root.querySelector('.battle-score').getBoundingClientRect();
      const tools=root.querySelector('.battle-view').getBoundingClientRect();
      if(tools.left<score.right&&tools.top<score.bottom&&tools.bottom>score.top)errors.push('工具栏遮挡军力');
      const labels=visible('.battle-banner,.battle-command,.battle-camera,#battle-camera-hint').map(n=>n.getBoundingClientRect());
      for(const [i,r] of labels.entries()){
        if(r.left<0||r.right>innerWidth||r.top<0||r.bottom>innerHeight)errors.push('军旗越界 '+i);
        for(const p of labels.slice(0,i))if(p.left<r.right&&p.right>r.left&&p.top<r.bottom&&p.bottom>r.top)errors.push('军旗重叠 '+i);
      }
      for(const el of visible('.battle-card-text,.battle-side,.battle-orders button,.battle-view,.battle-actions,.battle-command button,.battle-general')){
        const r=el.getBoundingClientRect();
        if(el.scrollWidth>el.clientWidth+2||r.left<0||r.right>innerWidth||r.bottom>innerHeight)
          errors.push('控件越界 '+el.className);
      }
      return errors;
    });
    assert.deepEqual(errors,[],width+'×'+height+' '+errors.join(', '));
  }
  const follow=field.locator('[data-battle-ui=follow]');
  await cmd('general').tap();
  assert.match(await follow.innerText(),/张飞/);
  await cmd('next').tap();assert.match(await follow.innerText(),/轻骑兵/);
  await key('g');assert.match(await follow.innerText(),/张飞/);
  await key('Shift+g');assert.match(await follow.innerText(),/张郃/);
  await key('Home');
  await cmd('map').tap();
  await field.locator('.battle-minimap canvas').tap();
  assert.ok(await field.locator('.battle-minimap').isHidden());
  await page.setViewportSize({width:1440,height:900});
  await key('1');await key('Shift+2');
  assert.equal(await field.locator('.battle-card[aria-pressed=true]').count(),2);
  await field.locator('[data-value=column]').click();
  await active(field.locator('[data-value=column]'));
  await cmd('portrait').click();
  await cmd('next').click();
  await field.locator('[data-battle-unit=a2]').click();
  assert.match(await field.locator('[data-battle-ui=follow]').innerText(),/弓兵/);
  await key('h');assert.ok(await field.locator('.battle-deck').isHidden());
  await key('h');await key('Home');
  await cmd('start').click();
  await cmd('tactic').and(page.locator('[aria-disabled=false]')).waitFor();
  await key('v');
  await field.locator('.battle-command.in-effect').waitFor();
  assert.equal(await cmd('tactic').getAttribute('aria-disabled'),'true');
  assert.match(await field.locator('[data-battle-ui=log]').textContent(),/张飞发动「破阵」/);
  await speed(4).click();await active(speed(4));
  await key('Space');await active(speed(0));
  await key('Space');await active(speed(4));
  await key('r');await dialog.waitFor();await active(speed(0));
  await key('Escape');await active(speed(4));
  await key('Space');await active(speed(0));
  await cmd('auto').click();await cmd('cancel').click();await active(speed(0));
  const elapsed=await field.locator('time').innerText();
  await page.reload();
  await active(speed(0));
  assert.equal(await field.locator('time').innerText(),elapsed);
  assert.equal(await cmd('tactic').getAttribute('aria-disabled'),'true');
  await cmd('auto').click();await cmd('confirm').click();
  await field.waitFor({state:'hidden'});
  assert.equal(await page.locator('#game').evaluate(el=>el.inert),false);
  // A standalone drill must never load or replace a real campaign.
  const slots=()=>page.evaluate(()=>['shanhe.chengdu.1','shanhe.realm.archive.2'].map(k=>localStorage.getItem(k)));
  const before=await slots();
  await page.goto(url+'#演武');
  const roster=field.locator('.battle-roster');
  await roster.waitFor();
  await page.setViewportSize({width:390,height:844});
  await roster.selectOption('3');assert.match(await follow.innerText(),/诸葛亮/);
  assert.match(await cmd('tactic').innerText(),/铁壁/);
  await roster.selectOption('91');assert.match(await follow.innerText(),/马岱/);
  assert.match(await cmd('tactic').innerText(),/整军/);
  await cmd('start').tap();await cmd('tactic').tap();
  assert.match(await field.locator('[data-battle-ui=log]').textContent(),/马岱发动「整军」/);
  // Stop the actual mounted engagement, orbit and resume. Comparing
  // rendered frames catches residual shader motion a frozen HUD misses.
  await page.setViewportSize({width:1280,height:720});
  await speed(4).click();await active(speed(4));
  await page.waitForFunction(()=>{
    const [m,s]=document.querySelector('#battlefield time').textContent.split(':').map(Number);
    return 60*m+s>=8;
  });
  await key('Space');await active(speed(0));await key('h');
  await field.locator('.battle-deck').waitFor({state:'hidden'});
  const still=async()=>{
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
    const a=await page.screenshot();
    await page.waitForTimeout(190);
    assert.ok(a.equals(await page.screenshot()),'暂停后画面应保持静止');
    return a;
  };
  const first=await still();
  await key('t');
  assert.ok(first.equals(await still()),'旧画风快捷键应保持暂停画面不变');
  await page.mouse.move(515,360);await page.mouse.down({button:'right'});
  await page.mouse.move(696,419,{steps:6});await page.mouse.up({button:'right'});
  const turned=await still();
  assert.ok(!first.equals(turned),'暂停时仍可旋转镜头');
  await key('Space');await page.waitForTimeout(330);
  assert.ok(!turned.equals(await page.screenshot()),'恢复后动作应继续');
  await key('h');await key('Home');
  await page.setViewportSize({width:390,height:844});
  await cmd('auto').tap();await cmd('confirm').tap();
  await cmd('confirm').and(page.getByText('再演一场')).waitFor();
  await cmd('confirm').tap();await roster.waitFor();
  assert.equal(await field.getAttribute('data-formations'),'moonbit');
  assert.equal(await field.locator('.battle-canvas').getAttribute('data-motion'),'moonbit');
  assert.equal(await field.locator('.battle-canvas').getAttribute('data-legs'),'moonbit');
  assert.deepEqual(await slots(),before);
  assert.deepEqual(errors,[]);
  console.log(offline?'离线版':'本机服务','战场布局、近观、暂停转镜、战法、演武换将、再战和战役存档隔离检查通过');
  await page.close();
}

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{await check(browser,false);await check(browser,true)}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
