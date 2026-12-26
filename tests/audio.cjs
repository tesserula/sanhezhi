// SPDX-License-Identifier: MPL-2.0
'use strict';
// Observe the real Web Audio graph in Chrome, including decoded samples,
// regardless of whether the test machine has a physical output device.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const base=process.env.GAME_URL||'http://127.0.0.1:4173/';
const offline=pathToFileURL(path.resolve(__dirname,'../山河志.html')).href;

function listen(){
  const audio=window.probe={music:[],oneShots:[],live:new Set()};
  const start=AudioBufferSourceNode.prototype.start,connect=AudioNode.prototype.connect;
  AudioNode.prototype.connect=function(target,...args){
    if(target===this.context.destination&&this.context instanceof AudioContext){
      audio.context=this.context;
      const analyser=audio.analyser=this.context.createAnalyser();
      connect.call(this,analyser);
      audio.peak=()=>{
        const v=new Float32Array(analyser.fftSize);
        analyser.getFloatTimeDomainData(v);
        return Math.max(...v.map(Math.abs));
      };
    }
    return connect.call(this,target,...args);
  };
  AudioBufferSourceNode.prototype.start=function(at,offset,...args){
    const duration=this.buffer.duration;
    if(this.loop){
      audio.music.push({duration,offset});
      audio.live.add(this);
      this.addEventListener('ended',()=>audio.live.delete(this));
    }else audio.oneShots.push({duration,at:this.context.currentTime});
    return start.call(this,at,offset,...args);
  };
}
async function check(browser,url){
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  const errors=[],requests=[];
  await page.addInitScript(listen);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(r.url().includes('/audio/'))requests.push(r.url())});
  page.on('console',m=>{if(m.text().includes('音频暂不可用'))errors.push(m.text().slice(0,130))});
  const playing=length=>page.waitForFunction(n=>probe.live.size===1&&
    Math.abs(probe.music.at(-1)?.duration-n)<.1&&probe.peak()>.0003,length);
  const open=()=>page.locator('.h-actions [data-live=menu]').click();
  const close=()=>page.locator('#dialog [data-live=resume]').click();
  const slider=page.locator('#dialog [data-volume=music]');
  await page.goto(url);
  await page.waitForSelector('body.playing #world.is3d');
  assert.equal(await page.evaluate(()=>!!probe.context),false);
  await open();await playing(60.06);
  await slider.focus();await slider.press('ArrowLeft');
  assert.equal(await slider.inputValue(),'43');
  await page.locator('#dialog [data-mute]').click();
  await page.waitForFunction(()=>!probe.live.size&&probe.peak()<.00001);
  await page.reload();
  await page.waitForSelector('body.playing #world.is3d');
  await open();
  assert.equal(await slider.inputValue(),'43');
  assert.equal(await page.locator('#dialog [data-mute]').getAttribute('aria-pressed'),'true');
  assert.equal(await page.evaluate(()=>!!probe.context),false);
  await page.locator('#dialog [data-mute]').click();
  await playing(60.06);
  await close();
  await page.keyboard.press('m');await playing(88.42);
  await page.keyboard.press('h');await playing(68.6);
  await page.keyboard.press('h');await playing(88.42);
  assert.ok(await page.evaluate(()=>probe.music.at(-1).offset>0));
  // Simulate a visibility event as headless tabs may all stay visible.
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:true});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForFunction(()=>probe.context.state==='suspended');
  await page.evaluate(()=>{
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForFunction(()=>probe.context.state==='running');
  await playing(88.42);
  assert.equal(await page.evaluate(()=>probe.music.length),4);
  assert.ok(await page.evaluate(()=>probe.oneShots.some(v=>v.duration<.4)));
  if(url===offline)assert.deepEqual(requests,[]);
  assert.deepEqual(errors,[]);
  console.log(url===offline?'离线版':'站点','首次交互、曲目切换与续播、独立音量和静音持久化通过');
  await page.goto(url+'#演武');
  await page.waitForSelector('#battlefield:visible');
  const before=requests.length;
  const tool=name=>page.locator('[data-battle-command="'+name+'"]');
  await tool('audio').click();await playing(66.21);
  const panel=page.locator('[data-battle-ui=audio]');
  assert.ok(await panel.isVisible());
  assert.equal(await panel.locator('[data-volume=music]').inputValue(),'43');
  await panel.locator('[data-volume=effects]').press('ArrowLeft');
  assert.equal(await panel.locator('[data-volume=effects]').inputValue(),'64');
  await page.keyboard.press('Escape');
  assert.ok(await panel.isHidden());
  await tool('start').click();
  await page.waitForFunction(()=>probe.oneShots.some(s=>Math.abs(s.duration-1.6)<.06));
  await page.locator('[data-battle-command=speed][data-value="4"]').click();
  await page.waitForFunction(()=>probe.oneShots.some(s=>s.duration>3));
  await page.waitForFunction(()=>probe.oneShots.some(s=>Math.abs(s.duration-1.04)<.07));
  await page.locator('[data-battle-command=speed][data-value="0"]').click();
  assert.equal(await page.evaluate(()=>probe.music.length),1);
  assert.equal(requests.length,before);
  if(url===offline)assert.deepEqual(requests,[]);
  assert.deepEqual(errors,[]);
  console.log(url===offline?'离线版':'站点','战场音量、战鼓、骑兵、齐射和入场后无音频请求通过');
  await page.close();
}
async function delayedAudio(browser){
  const page=await browser.newPage({reducedMotion:'reduce'});
  await page.addInitScript(listen);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  let release;
  const held=new Promise(done=>release=done);
  await page.route('**/audio/realm.mp3',async route=>{await held;await route.continue()});
  await page.route('**/audio/scenic.mp3',route=>route.fulfill({body:'broken'}));
  await page.goto(base);
  await page.waitForSelector('body.playing #world.is3d');
  await page.keyboard.press('Shift');
  await page.waitForFunction(()=>probe.music.length===1);
  const requested=page.waitForRequest('**/audio/realm.mp3');
  await page.keyboard.press('m');await requested;
  const failed=page.waitForEvent('console',{predicate:m=>m.text().includes('音频暂不可用')});
  await page.keyboard.press('h');await failed;
  const received=page.waitForResponse('**/audio/realm.mp3');
  release();await received;
  await page.waitForFunction(()=>probe.live.size===0);
  assert.equal(await page.evaluate(()=>probe.music.length),1,'迟到的天下配乐不能覆盖当前场景');
  await page.keyboard.press('h');
  await page.waitForFunction(()=>probe.live.size===1&&probe.peak()>.0003);
  assert.equal(await page.evaluate(()=>probe.music.length),2);
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('音频损坏、场景切换中请求迟到、恢复播放通过');
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    await check(browser,base);
    await check(browser,offline);
    await delayedAudio(browser);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
