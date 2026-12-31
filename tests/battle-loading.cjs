// SPDX-License-Identifier: MPL-2.0
'use strict';
// Hold a real response until every other pack is ready. The first camera
// follows the commander, so even the off-camera archers must block entry.
const {chromium}=require('playwright');
const {gameURL,siteURL}=require('../tools/game-url.cjs');
const assert=require('node:assert/strict');
async function restore(browser){
  const G=require('../src/game.js');
  const {chengduSimulation}=require('../src/campaign/simulation.js');
  let state;
  const worker=chengduSimulation(data=>state=data);
  const cities=G.create().cities.map((c,i)=>({...c,x:G.atlas.places[i].x,y:G.atlas.places[i].z}));
  worker.receive({type:'init',cities,links:G.neighbors,player:0,seed:372});
  worker.receive({type:'march',from:7,to:0,n:10000,tid:0,manual:true});
  worker.receive({type:'step',hours:state.armies[0].due*24});
  worker.receive({type:'battle',command:'start'});
  worker.receive({type:'battle',command:'speed',value:2});
  worker.tick(performance.now()+280);
  const elapsed=state.battle.elapsed;
  const page=await browser.newPage();
  const saveKey='shanhe.chengdu.1';
  await page.addInitScript(([key,save])=>{
    localStorage.setItem(key,save);
    const values=window.launchValues=[];
    const observer=new MutationObserver(()=>{
      const bar=document.querySelector('#loading [role=progressbar]');
      if(bar)values.push(Number(bar.getAttribute('aria-valuenow')));
    });
    observer.observe(document,{subtree:true,attributes:true,attributeFilter:['aria-valuenow']});
  },[saveKey,state.save]);
  let release;
  const held=new Promise(resolve=>release=resolve);
  await page.route('**/battle_arms_mesh.bin',async r=>{await held;await r.continue()});
  await page.goto(gameURL,{waitUntil:'domcontentloaded'});
  await page.getByText('正在载入兵器').waitFor();
  assert.ok(await page.locator('#battlefield').isHidden());
  assert.equal(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).battle.elapsed,saveKey),elapsed);
  release();
  await page.locator('#battlefield').waitFor();
  assert.equal(await page.locator('#battlefield').getAttribute('data-formations'),'moonbit');
  assert.equal(await page.locator('.battle-canvas').getAttribute('data-motion'),'moonbit');
  assert.equal(await page.locator('.battle-canvas').getAttribute('data-legs'),'moonbit');
  assert.equal(await page.locator('#loading,.battle-loading').count(),0);
  const values=await page.evaluate(()=>launchValues);
  assert.equal(values.at(-1),100);
  assert.ok(values.length>5&&values.every((n,i)=>!i||n>=values[i-1]),'读档进入战场时进度不能重新归零');
  await page.waitForFunction(([k,t])=>JSON.parse(localStorage.getItem(k)).battle.elapsed>t,[saveKey,elapsed]);
  assert.equal(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).battle.speed,saveKey),2);
  await page.close();
  console.log('交战读档等待资源、首帧后恢复倍速检查通过');
}
async function check(browser){
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  page.setDefaultTimeout(20000);
  const assets=siteURL+'assets/';
  const requests=[],errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{
    if(/WebGLProgram|INVALID_OPERATION|GL_INVALID/.test(m.text()))errors.push(m.text().slice(0,200));
  });
  page.on('request',r=>{
    if(/^https?:/.test(r.url())&&!r.url().startsWith(siteURL))errors.push('请求超出了站点目录 '+r.url());
    if(r.url().startsWith(assets))requests.push(r.url().slice(assets.length));
  });
  await page.addInitScript(()=>{
    window.atEntry={names:[],progress:[]};
    const watch=new MutationObserver(()=>{
      const node=document.querySelector('#battlefield');
      const bar=document.querySelector('.battle-loading [role=progressbar]');
      if(bar)atEntry.progress.push(+bar.getAttribute('aria-valuenow'));
      if(!node||node.hidden||atEntry.first)return;
      atEntry.first={names:[...atEntry.names],screen:!!bar};
    });
    watch.observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','aria-valuenow']});
    const timer=setInterval(()=>{
      if(!window.THREE?.InstancedMesh)return;
      clearInterval(timer);
      const mesh=THREE.InstancedMesh.prototype,before=mesh.onBeforeRender;
      mesh.onBeforeRender=function(...args){
        if(this.name.startsWith('Meshy')&&this.count&&!atEntry.names.includes(this.name))atEntry.names.push(this.name);
        return before.apply(this,args);
      };
    },5);
  });
  let release;
  const gate=new Promise(resolve=>release=resolve);
  await page.route('**/battle_archer_mesh.bin',async r=>{await gate;await r.continue()},{times:1});
  const go=()=>page.goto(new URL('?view=horse#演武',gameURL).href,{waitUntil:'domcontentloaded'});
  const cover=page.locator('.battle-loading'),field=page.locator('#battlefield');
  let continueKernel;
  const waitKernel=new Promise(resolve=>continueKernel=resolve);
  await page.route('**/assets/field.wasm',async route=>{await waitKernel;await route.continue()},{times:1});
  await go();
  await cover.getByText('正在准备战场模拟').waitFor();
  assert.ok(await field.isHidden());
  continueKernel();
  await cover.getByText('正在载入弓兵').waitFor();
  assert.ok(await field.isHidden());
  assert.ok(await cover.getByRole('button').isHidden());
  const percent=Number(await cover.getByRole('progressbar').getAttribute('aria-valuenow'));
  assert.ok(percent>0&&percent<100);
  await page.keyboard.press('Space');
  await page.keyboard.press('1');
  assert.deepEqual(await page.evaluate(()=>atEntry.names),[]);
  release();
  await field.waitFor();
  assert.equal(await field.getAttribute('data-formations'),'moonbit');
  assert.equal(await field.locator('.battle-canvas').getAttribute('data-motion'),'moonbit');
  assert.equal(await field.locator('.battle-canvas').getAttribute('data-legs'),'moonbit');
  assert.equal(requests.filter(k=>k==='field.wasm').length,1);
  assert.ok(await cover.count()===0);
  const stats=await page.evaluate(()=>atEntry);
  assert.equal(stats.first.screen,false);
  assert.ok(stats.first.names.includes('Meshy horse / close'));
  assert.ok(stats.first.names.includes('Meshy arms / rider'));
  assert.ok(stats.progress.includes(100));
  assert.ok(stats.progress.every((v,i,a)=>!i||v>=a[i-1]));
  assert.ok(await field.locator('[data-battle-command=start]').isVisible());
  for(const name of ['sentinel','sentinel_mid','sentinel_far','archer','archer_mid','archer_far','arms','horse'])
    assert.equal(requests.filter(k=>k==='battle_'+name+'_mesh.bin').length,1,name);
  assert.ok(!requests.some(k=>k.includes('battle_infantry')));
  for(const name of ['battle','drums','gong','piece','hooves','steel','volley','duel-fx']){
    assert.equal(requests.filter(k=>k==='audio/'+name+'.mp3').length,1,name);
  }
  const initial=requests.length;
  for(const [key,kind] of [['1','spear'],['2','sword'],['3','archer']]){
    await page.keyboard.press(key);
    await page.waitForFunction(k=>atEntry.names.includes('Meshy GLB / '+k),kind);
  }
  await page.keyboard.press('4');
  await field.locator('.battle-roster').selectOption('3');
  await field.getByText(/我将 · 诸葛亮/).waitFor();
  assert.equal(await field.locator('.battle-canvas').getAttribute('data-motion'),'moonbit');
  assert.equal(await field.locator('.battle-canvas').getAttribute('data-legs'),'moonbit');
  assert.deepEqual(requests.slice(initial),[],'进入后或切换近景不应再发起资源请求');
  console.log('慢速加载、首帧、进度、切换近景和换将检查通过');

  // One failed pack must never cause an old horse to be substituted.
  await page.route('**/battle_horse_mesh.bin',r=>r.abort(),{times:1});
  await page.reload({waitUntil:'domcontentloaded'});
  const retry=cover.getByRole('button',{name:'重新加载'});
  await retry.waitFor();
  assert.match(await cover.innerText(),/战马加载失败/);
  assert.ok(await field.isHidden());
  assert.deepEqual(await page.evaluate(()=>atEntry.names),[]);
  await retry.click();
  await field.waitFor();
  assert.ok(await page.evaluate(()=>atEntry.first.names.includes('Meshy horse / close')));
  assert.deepEqual(errors,[]);
  console.log('战马加载失败、原地重试和新模型首帧检查通过');
  await page.route('**/assets/field.wasm',r=>r.abort(),{times:1});
  await page.reload({waitUntil:'domcontentloaded'});
  await field.waitFor();
  assert.equal(await field.getAttribute('data-formations'),'js');
  assert.equal(await field.locator('.battle-canvas').getAttribute('data-motion'),'js');
  assert.equal(await field.locator('.battle-canvas').getAttribute('data-legs'),'js');
  assert.ok(await field.locator('[data-battle-command=start]').isVisible());
  assert.deepEqual(errors,[]);
  console.log('Wasm 请求失败时战场可使用 JavaScript 开局');
  const before=requests.length;
  await page.goto(new URL('?engine=js#演武',gameURL).href,{waitUntil:'domcontentloaded'});
  await field.waitFor();
  assert.equal(await field.getAttribute('data-formations'),'js');
  assert.equal(await field.locator('.battle-canvas').getAttribute('data-motion'),'js');
  assert.equal(await field.locator('.battle-canvas').getAttribute('data-legs'),'js');
  assert.ok(!requests.slice(before).includes('field.wasm'));
  await field.locator('[data-battle-command=start]').click();
  assert.deepEqual(errors,[]);
  console.log('强制 JavaScript 演武跳过 Wasm 请求并成功开战');
  await page.close();
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{await check(browser);await restore(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
