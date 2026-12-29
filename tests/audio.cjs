// SPDX-License-Identifier: MPL-2.0
'use strict';
// Observe the real Web Audio graph in Chrome, including decoded samples,
// regardless of whether the test machine has a physical output device.
const {chromium}=require('playwright');
const {gameURL}=require('../tools/game-url.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const offline=pathToFileURL(path.resolve(__dirname,'../山河志.html')).href;

function listen(){
  const audio=window.probe={music:[],oneShots:[],live:new Set(),decoded:[]};
  const decode=BaseAudioContext.prototype.decodeAudioData;
  BaseAudioContext.prototype.decodeAudioData=function(...args){
    const job=decode.call(this,...args);
    job.then(buffer=>audio.decoded.push(buffer.duration),()=>{});
    return job;
  };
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
    }else audio.oneShots.push({duration,at:this.context.currentTime,offset,span:args[0]});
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
async function marketAudio(browser,url){
  const page=await browser.newPage({viewport:{width:1380,height:828},reducedMotion:'reduce'});
  const errors=[],requests=[];
  await page.addInitScript(listen);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(r.url().includes('/audio/'))requests.push(r.url())});
  const enter=async hash=>{
    await page.goto(url+'#'+hash);
    await page.waitForSelector('body.playing.scenic:not(.launching) #world.is3d');
    await page.waitForFunction(()=>sightseeing&&!terrain.moving);
  };
  // Identify the actual loop sources by decoded length, including leaks
  // from a previous shot. Read the output after the master volume.
  const mix=(...lengths)=>page.waitForFunction(expected=>{
    const live=[...probe.live].map(s=>s.buffer.duration);
    return live.length===expected.length&&expected.every(n=>live.some(d=>Math.abs(d-n)<.08))
      &&(expected.length?probe.peak()>.0001:probe.peak()<.00001);
  },lengths);
  await enter('成都/街市/白昼/晴');
  assert.equal(await page.evaluate(()=>!!probe.context),false);
  assert.ok(!requests.some(path=>/\/(crowd|vendors|market|awning|quay)/.test(path)));
  await page.keyboard.press('Shift');
  await mix(76,34.87,38.3);
  assert.ok(!requests.some(path=>path.endsWith('/market-fx.mp3')));
  await enter('江陵/摊前/夕照/晴');
  await page.waitForFunction(()=>probe.decoded.some(d=>Math.abs(d-11.52)<.04));
  await page.evaluate(()=>{
    for(let i=56;i<=90;i++)terrain.ctx.render(i/20);
  });
  await page.waitForFunction(()=>probe.oneShots.some(s=>Math.abs(s.duration-11.52)<.04&&s.span===.72&&s.offset<2.16));
  const speaker=page.locator('#sight [data-act=sound]');
  const volume=k=>page.locator('#dialog [data-volume='+k+']');
  const mute=page.locator('#dialog [data-mute]');
  await speaker.click();
  assert.equal(await page.locator('#dialog [data-track]').innerText(),'《市井争春》');
  assert.equal(await page.evaluate(()=>probe.music.filter(t=>t.duration>60).length),1);
  await volume('music').press('Home');await mix(34.87,38.3);
  await volume('music').press('End');await mix(76,34.87,38.3);
  await volume('effects').press('Home');await mix(76);
  await volume('effects').press('End');await mix(76,34.87,38.3);
  await mute.click();await mix();
  await mute.click();await mix(76,34.87,38.3);
  await page.keyboard.press('Escape');
  await enter('许昌/街谈/月夜/大雨');await mix(79.13,34.87,38.3,22);
  await enter('港口/江陵港/栈桥/晨曦');await mix(79.13,34.87,38.3,27.68);
  await enter('太湖');await mix(68.6);
  await page.setViewportSize({width:390,height:844});
  await enter('房陵/市井/白昼/晴');await mix(76,34.87,38.3);
  await page.keyboard.press('Escape');await mix(60.06);
  // Campaign zoom can visit another faction's market without entering
  // sightseeing or changing which town the player manages.
  await page.setViewportSize({width:1380,height:820});
  await page.evaluate(()=>{
    const ctx=terrain.ctx,town=ctx.geo.towns.find(t=>t.name==='洛阳');
    terrain.glide({...HanSurvey.pose(ctx,town.id,'street'),width:.115},0);
  });
  await mix(76,34.87,38.3);
  await page.keyboard.press('m');await mix(88.42);
  if(url===offline)assert.deepEqual(requests,[]);
  assert.deepEqual(errors,[]);
  await page.close();
  console.log(url===offline?'离线版':'站点','市集配乐、交易、分轨音量、雨夜、栈桥、他城与返回天下通过');
}
async function delayedMarket(browser){
  const page=await browser.newPage({reducedMotion:'reduce'});
  await page.addInitScript(listen);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  let release;
  const held=new Promise(done=>release=done);
  await page.route(/\/audio\/(market|crowd|vendors)\.mp3$/,async route=>{
    await held;
    await route.continue();
  });
  await page.route('**/audio/street.mp3',route=>route.fulfill({body:'broken'}));
  await page.goto(gameURL+'#成都/街头/白昼/晴');
  await page.waitForSelector('body.playing.scenic:not(.launching) #world.is3d');
  const pending=page.waitForRequest('**/audio/market.mp3');
  await page.keyboard.press('Shift');await pending;
  await page.goto(gameURL+'#太湖');
  await page.waitForFunction(()=>probe.live.size===1&&Math.abs(probe.music.at(-1).duration-68.6)<.08);
  release();
  await page.waitForFunction(()=>[76,34.87,38.3].every(n=>probe.decoded.some(d=>Math.abs(d-n)<.08)));
  assert.equal(await page.evaluate(()=>probe.music.length),1,'已离开市集，迟到的曲目和环境声都不能开播');
  const warning=page.waitForEvent('console',{predicate:m=>m.text().includes('音频暂不可用')});
  await page.goto(gameURL+'#许昌/街谈/月夜/晴');await warning;
  await page.locator('#sight [data-act=sound]').click();
  await page.waitForFunction(()=>probe.live.size===3);
  assert.equal(await page.locator('#dialog [data-track]').innerText(),'《烟水行舟》');
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('快速离开街市丢弃迟到的音轨，配乐损坏时保留观景曲和人声通过');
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
  await page.goto(gameURL);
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
    await check(browser,gameURL);
    await check(browser,offline);
    await marketAudio(browser,gameURL);
    await marketAudio(browser,offline);
    await delayedMarket(browser);
    await delayedAudio(browser);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
