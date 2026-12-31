// SPDX-License-Identifier: MPL-2.0
'use strict';
// Play the real drill, then resume a running exchange in the campaign
// worker. The browser context has its own private storage for both.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {gameURL}=require('../tools/game-url.cjs');
const G=require('../src/game.js');
const {chengduSimulation}=require('../src/campaign/simulation.js');
const slot='shanhe.chengdu.1';

function deployment(){
  let state;
  const worker=chengduSimulation(data=>state=data);
  const cities=G.create().cities.map((c,i)=>({...c,x:G.atlas.places[i].x,y:G.atlas.places[i].z}));
  worker.receive({type:'init',cities,links:G.neighbors,player:0,seed:372});
  worker.receive({type:'march',from:7,to:0,n:10000,tid:0,manual:true});
  worker.receive({type:'step',hours:state.armies[0].due*24});
  return state.save;
}
async function run(browser,flat){
  const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true});
  page.setDefaultTimeout(30000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.stack));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))});
  const save=deployment();
  await page.addInitScript(({slot,save})=>{
    if(!localStorage.getItem(slot))localStorage.setItem(slot,save);
  },{slot,save});
  const field=page.locator('#battlefield'),view=field.locator('.battle-duel');
  const cmd=id=>field.locator('[data-battle-command="'+id+'"]');
  const button=id=>view.locator('[data-duel="'+id+'"]');
  const stage=id=>field.locator('.battle-duel[data-phase="'+id+'"]:visible').waitFor();
  // Poll on the display clock. The default locator retry interval can
  // consume almost the entire half-second window before the tap starts.
  const cue=cls=>page.waitForFunction(k=>!!document.querySelector('.battle-duel[data-phase=clash].'+k),
    cls,{polling:'raf',timeout:5000});
  const ready=()=>page.locator('#battlefield:visible:not([inert])').waitFor();
  const key=k=>page.keyboard.press(k);
  const read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),slot);
  const shot=async name=>{
    if(!process.env.DUEL_SHOTS)return;
    await page.screenshot({path:path.join(process.env.DUEL_SHOTS,(flat?'flat-':'')+name+'.png')});
  };
  async function layout(){
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    const issues=await view.evaluate(el=>{
      const out=[];
      const nodes=[...el.querySelectorAll('button,.duel-name,.duel-round,.duel-read,.duel-note,.duel-foot p')].filter(n=>n.offsetWidth);
      for(const [i,n] of nodes.entries()){
        const a=n.getBoundingClientRect();
        if(a.left<-.1||a.top<-.1||a.right>innerWidth+.1||a.bottom>innerHeight+.1||n.scrollWidth>n.clientWidth+2)
          out.push('越界 '+n.textContent.trim());
        for(const other of nodes.slice(i+1)){
          const b=other.getBoundingClientRect();
          if(a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top)out.push('重叠 '+n.textContent+' '+other.textContent);
        }
      }
      return out;
    });
    assert.deepEqual(issues,[],JSON.stringify(page.viewportSize())+' '+issues.join(', '));
  }
  const trial=new URL(gameURL);
  trial.searchParams.set('duel','1');trial.hash='演武';
  await page.goto(trial.href);
  await ready();await stage('offer');
  assert.match(await view.innerText(),/张飞/);
  assert.match(await view.innerText(),/张郃/);
  assert.match(await view.innerText(),/蛇矛/);
  assert.match(await view.innerText(),/长戟/);
  await page.evaluate(()=>{
    const play=HanAudio.play;
    window.cues=[];
    HanAudio.play=(name,...args)=>{window.cues.push(name);return play(name,...args)};
  });
  assert.equal(await field.locator('.battle-deck').isVisible(),false);
  await page.waitForTimeout(750);await layout();await shot('offer');
  await key('Escape');await cmd('duel').waitFor();
  assert.equal(await cmd('duel').isEnabled(),true);
  await cmd('duel').tap();await stage('offer');await key('Enter');await stage('ready');
  await page.waitForTimeout(520);await shot('read');
  await key('/');await stage('guide');await layout();await page.waitForTimeout(270);await shot('guide');await key('Escape');await stage('ready');
  for(const [width,height] of [[1440,900],[1024,768],[980,660],[790,580],[640,360],[390,844],[320,568],[844,390],[568,320],[1280,800]]){
    await page.setViewportSize({width,height});await layout();
    if(width===390)await shot('portrait');
    if(width===320||width===568){
      await button('Guide').tap();await stage('guide');await layout();await button('Back').tap();await stage('ready');
    }
    if(width===844)await shot('landscape');
  }
  await key('1');await stage('clash');
  await cue('on-beat');
  await key('f');await cue('focused');
  await key('Space');await page.locator('.battle-duel.stopped').waitFor();
  await layout();await shot('pause');
  const bar=()=>view.locator('.duel-meter b').getAttribute('style');
  const at=await bar();
  await page.waitForTimeout(280);
  const frozen=await page.screenshot();
  await key('v');await key('2');await key('h');await key('Home');await page.waitForTimeout(280);
  assert.equal(await bar(),at);assert.equal(await view.isVisible(),true);
  assert.ok(frozen.equals(await page.screenshot()),'暂停后骑手、镜头与发力指示必须同时静止');
  await key('Space');await cue('impact');await shot('impact');
  await stage('ready');
  const cues=await page.evaluate(()=>window.cues);
  assert.equal(cues.filter(c=>c==='steel').length,1);
  assert.equal(cues.filter(c=>c==='thrust'||c==='sweep').length,1);
  assert.equal(cues.filter(c=>c==='whinny').length,1);
  assert.ok(cues.includes('clop')&&cues.includes('drums'));
  assert.ok(!cues.includes('hooves'),'单挑按落脚播放单蹄音，不叠加整队骑兵长音');
  assert.match(await view.innerText(),/第二合/);
  assert.equal(await view.locator('.us .duel-energy .full').count(),2);
  await key('Escape');await stage('quit');await button('Cancel').tap();
  for(let round=2;round<=5;round++){
    const recommended=view.locator('.duel-moves button.suggested');
    const pick=await recommended.count()?recommended:view.locator('[data-move="1"]');
    await pick.tap();await stage('clash');
    await cue('on-beat');await button('Focus').tap();await cue('focused');
    await field.locator('.battle-duel:is([data-phase=ready],[data-phase=verdict])').waitFor();
    if(await view.getAttribute('data-phase')==='verdict')break;
  }
  await stage('verdict');await page.waitForTimeout(1100);await layout();await shot('verdict');
  assert.match(await view.innerText(),/士气/);
  await button('Rematch').click();await stage('ready');
  assert.equal(await view.locator('.us .duel-energy .full').count(),3);
  assert.match(await view.innerText(),/第一合/);
  assert.match(await view.innerText(),/战意 100/);
  await key('Escape');await button('Yield').click();await stage('verdict');
  if(process.env.DUEL_SHOTS){await page.waitForTimeout(1100);await shot('defeat')}
  await button('Leave').tap();await cmd('duel').waitFor();await key('j');
  assert.equal(await view.isVisible(),false);
  assert.equal(await cmd('duel').isDisabled(),true);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),slot),save);
  if(!flat)assert.match(await field.locator('[data-battle-ui=follow]').innerText(),/张飞/);
  // Start a fresh battle and allow the two companies to close naturally.
  // A challenge must leave the clock running until the player responds.
  await field.locator('.battle-roster').selectOption('4');
  await cmd('start').click();
  await field.locator('.battle-speed [data-value="2"]').click();
  await field.locator('.battle-command .challenged').waitFor();
  assert.match(await cmd('duel').innerText(),/应战/);
  const elapsed=field.locator('[data-battle-ui=elapsed]');
  const calledAt=await elapsed.innerText();
  await page.waitForFunction(t=>document.querySelector('[data-battle-ui=elapsed]').innerText!==t,calledAt);
  await key('j');await stage('offer');
  assert.match(await view.innerText(),/张郃邀战/);
  assert.match(await view.innerText(),/关羽/);
  assert.match(await view.innerText(),/偃月刀/);
  await shot('invitation');await key('Escape');await cmd('duel').waitFor();
  assert.equal(await field.locator('.battle-command .challenged').count(),0);
  assert.equal(await field.locator('.battle-speed [data-value="2"]').getAttribute('aria-pressed'),'true');
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),slot),save);
  console.log('天水演武通过。邀战与拒战、触屏选招、暂停发力、五合结算、换将、镜头返回和存档隔离均正常。');
  await page.goto(gameURL);await ready();await cmd('start').click();
  await field.locator('[data-battle-command=tactic][aria-disabled=false]').waitFor();
  await key('v');await field.locator('.battle-command.in-effect').waitFor();
  await key('Space');await field.locator('.battle-speed [aria-pressed=true][data-value="0"]').waitFor();
  const start=(await read()).battle;
  await key('j');await stage('offer');await key('Enter');await stage('ready');
  await key('3');await stage('clash');
  await cue('impact');
  await key('Space');await page.locator('.battle-duel.stopped').waitFor();
  const before=(await read()).battle;
  assert.equal(before.duel.history.length,1);assert.equal(before.duel.paused,true);
  await page.reload();await ready();await stage('clash');await page.waitForTimeout(350);
  const latest=(await read()).battle;
  assert.deepEqual(latest.duel,before.duel);assert.deepEqual(latest.groups,before.groups);
  await button('Pause').click();await stage('ready');
  await button('Quit').tap();await button('Yield').tap();await stage('verdict');
  assert.equal(await button('Rematch').isVisible(),false);
  assert.equal(await button('Change').count(),0);
  const locked=(await read()).battle;
  await key('p');await stage('replay');await key('r');await key('g');await key('Space');
  await view.locator('.replay-controls [data-duel=Play]').getByText('继续').waitFor();
  await key('c');
  const study=view.locator('.duel-study');
  await study.getByText('精准',{exact:true}).click();
  await study.getByText('返回回放',{exact:true}).click();
  await study.waitFor({state:'hidden'});
  await key('Escape');await stage('verdict');
  assert.deepEqual((await read()).battle,locked,'看回放不能更改战役记录或重复结算');
  await key('Enter');await cmd('duel').waitFor();
  const end=(await read()).battle;
  assert.equal(end.speed,0);assert.equal(end.elapsed,start.elapsed);
  assert.equal(end.commanders.a.readyAt,start.commanders.a.readyAt);
  assert.equal(end.duel.history.length,1);assert.equal(end.duel.conceded,true);
  assert.equal(end.groups[0].morale,start.groups[0].morale-3);
  assert.equal(end.groups[0].count,start.groups[0].count);
  await cmd('journal').click();await field.locator('.battle-duel-log summary').click();
  assert.equal(await field.locator('.battle-duel-log tbody tr').count(),1);
  assert.match(await field.locator('.battle-duel-log td:nth-child(2)').innerText(),/虚晃/);
  await shot('report');await cmd('journal').click();
  await cmd('auto').click();await cmd('confirm').click();
  await field.waitFor({state:'hidden'});
  const campaign=await read();
  assert.equal(campaign.battle,null);
  assert.equal(campaign.log.filter(row=>row.msg.includes('阵前单挑')).length,1);
  assert.deepEqual(errors,[]);
  console.log('战役通过。战中单挑、交锋后读档、认负、战法与时钟恢复、自动结算和纪事均正常。');
  await page.close();
}
(async()=>{
  const flat=process.argv.includes('--flat');
  const browser=await chromium.launch({channel:'chrome',headless:true,args:flat?['--disable-webgl']:[]});
  try{await run(browser,flat)}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
