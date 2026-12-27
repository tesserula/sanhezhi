// SPDX-License-Identifier: MPL-2.0
// Optional Playwright test. GAME_URL may point to the Pages subdirectory.
'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const base=process.env.GAME_URL||'http://127.0.0.1:4173/';

async function monitor(browser,options={}){
  const page=await browser.newPage({viewport:{width:1280,height:720},...options});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  page.setDefaultTimeout(20000);
  await page.addInitScript(()=>{
    const trace=window.openingTrace={progress:[],stages:[]};
    addEventListener('mapready',()=>trace.rendered=true,true);
    addEventListener('animationstart',e=>{
      if(e.animationName==='launch-reveal')trace.transition=true;
    });
    const watch=new MutationObserver(()=>{
      const cover=document.querySelector('#loading.launch'),bar=cover?.querySelector('[role=progressbar]');
      if(!bar||!cover.querySelector('output')){
        if(trace.progress.length){
          trace.removed=true;
          watch.disconnect();
        }
        return;
      }
      const n=+bar.getAttribute('aria-valuenow');
      if(n!==trace.progress.at(-1))trace.progress.push(n);
      const stage=cover.querySelector('p').textContent;
      if(stage!==trace.stages.at(-1))trace.stages.push(stage);
      if(cover.querySelector('output').textContent!==n+'%')trace.mismatch=true;
      if(n===100&&!trace.full){
        trace.full={rendered:!!trace.rendered,covered:document.getElementById('game').inert,
          scenic:document.body.classList.contains('scenic'),flat:document.body.classList.contains('no-volume')};
      }
    });
    watch.observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['aria-valuenow']});
  });
  async function done(){
    await page.waitForSelector('body.playing:not(.launching) #game:not([inert])');
    const trace=await page.evaluate(()=>openingTrace);
    const {progress,full}=trace;
    assert.ok(trace.removed&&!trace.mismatch,JSON.stringify(trace));
    assert.equal(progress[0],0);
    assert.equal(progress.at(-1),100);
    assert.ok(progress.every((v,i)=>v>=0&&v<=100&&(!i||v>progress[i-1])),progress.join(','));
    assert.ok(full.covered);
    assert.ok(full.flat||full.rendered);
    assert.equal(await page.locator('#loading').count(),0);
    assert.deepEqual(errors,[]);
    return trace;
  }
  return {page,done};
}

async function gated(browser){
  const {page,done}=await monitor(browser);
  // Hold a streamed file without a Content-Length, then delay the GPU.
  // Both gates are released explicitly, independent of the machine's speed.
  await page.addInitScript(()=>{
    const request=window.fetch;
    window.fetch=async function(path,...args){
      const res=await request.call(this,path,...args);
      if(path!=='data/detail.bin')return res;
      const data=new Uint8Array(await res.arrayBuffer()),mid=data.length>>1;
      return new Response(new ReadableStream({
        start(c){
          c.enqueue(data.subarray(0,mid));
          window.finishSurvey=()=>{c.enqueue(data.subarray(mid));c.close()};
        }
      }));
    };
    const proto=WebGL2RenderingContext.prototype,wait=proto.clientWaitSync;
    proto.clientWaitSync=function(...args){
      if(window.holdFrame!==false){window.fencePending=true;return this.TIMEOUT_EXPIRED}
      return wait.apply(this,args);
    };
  });
  const transfers=[];
  page.on('request',r=>transfers.push(new URL(r.url()).pathname.split('/').pop()));
  await page.goto(base+'#港口/巴丘水寨/随船',{waitUntil:'domcontentloaded'});
  const bar=page.getByRole('progressbar',{name:'游戏加载进度'});
  await bar.waitFor();
  await page.waitForFunction(()=>window.finishSurvey&&openingTrace.progress.at(-1)>23);
  assert.equal(await page.locator('#game').evaluate(n=>n.inert),true);
  assert.ok(+(await bar.getAttribute('aria-valuenow'))<100);
  assert.match(await page.locator('#loading p').innerText(),/舆图/);
  await page.keyboard.press('b');
  assert.equal(await page.locator('#world.painting').count(),0);
  await page.evaluate(()=>finishSurvey());
  await page.waitForFunction(()=>window.fencePending);
  await page.waitForFunction(()=>openingTrace.progress.at(-1)>=95);
  assert.ok(+(await bar.getAttribute('aria-valuenow'))<100);
  assert.equal(await page.locator('body.playing,.launch.leaving').count(),0);
  await page.evaluate(()=>window.holdFrame=false);
  await page.waitForFunction(()=>openingTrace.transition);
  const trace=await done();
  assert.ok(trace.progress.length>10);
  assert.ok(trace.full.scenic);
  assert.equal(await page.locator('#sight .current').innerText(),'巴丘水寨');
  assert.ok(await page.evaluate(()=>terrain.cruising));
  for(const name of ['terrain.bin','detail.bin','eurasia.bin','biome.webp','slope.webp','meadow.webp'])
    assert.equal(transfers.filter(k=>k===name).length,1,name);
  await page.keyboard.press('Escape');
  await page.waitForSelector('body:not(.scenic) #hud');
  await page.close();
  console.log('分段下载、进度单调、GPU 首帧、随船书签及动画交接通过');
}

async function retry(browser){
  const {page,done}=await monitor(browser,{reducedMotion:'reduce',viewport:{width:390,height:844}});
  await page.route('**/terrain.bin',r=>r.abort(),{times:1});
  await page.goto(base,{waitUntil:'domcontentloaded'});
  const retry=page.getByRole('button',{name:'重新加载'});
  await retry.waitFor();
  assert.match(await page.locator('#loading p').innerText(),/失败/);
  assert.equal(await page.locator('body.playing').count(),0);
  assert.ok(await page.evaluate(()=>!openingTrace.full));
  await retry.click();
  const trace=await done();
  assert.ok(trace.full.rendered&&!trace.transition);
  await page.locator('[data-live="menu"]:visible').first().click();
  await page.waitForSelector('dialog[open]');
  await page.close();
  console.log('载入失败可重试、竖屏、减少动态效果及进入后立即打开菜单通过');
}

async function fallback(browser){
  const {page,done}=await monitor(browser,{viewport:{width:844,height:390}});
  await page.addInitScript(()=>{
    const old=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      return type==='webgl2'?null:old.call(this,type,...args);
    };
  });
  await page.goto(base,{waitUntil:'domcontentloaded'});
  const trace=await done();
  assert.ok(trace.full.flat&&trace.transition);
  assert.ok(await page.evaluate(()=>!!localStorage.getItem('shanhe.chengdu.1')));
  await page.close();
  console.log('无 WebGL 时兼容舆图等待城邑就绪后平滑进入');
}

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{await gated(browser);await retry(browser);await fallback(browser)}
  finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
