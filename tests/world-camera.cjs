// SPDX-License-Identifier: MPL-2.0
'use strict';
const {chromium}=require('playwright');
const {gameURL}=require('../tools/game-url.cjs');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const assert=require('node:assert/strict');

async function check(browser,url,offline){
  const page=await browser.newPage({viewport:{width:1920,height:958},reducedMotion:'reduce'});
  const errors=[],requests=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{
    if(m.type()==='error'||/WebGL: INVALID_/.test(m.text()))errors.push(m.text().slice(0,320));
  });
  page.on('request',r=>{if(/\/eurasia\.bin/.test(r.url()))requests.push(r.url())});
  const ready=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  const pose=()=>page.evaluate(()=>({...terrain.ctx.view}));
  async function frame(){
    await ready();
    const report=await page.evaluate(()=>{
      const c=terrain.ctx,{w,h,aspect}=c.size(),a=c.geo.outer;
      const corners=[[0,0],[0,h],[w,0],[w,h]].map(([x,y])=>c.unproject(x,y,false,0));
      const inside=corners.every(p=>!p.sky&&p.x>a.west&&p.z>a.north&&p.x<a.east&&p.z<a.south);
      // Sample the actual WebGL perimeter, before any UI, panels or labels.
      c.render(0);
      const gl=c.renderer.getContext(),x=gl.drawingBufferWidth,y=gl.drawingBufferHeight;
      const row=new Uint8Array(4*x);
      let gray=0,total=0;
      for(const z of [6,Math.floor(y/2),y-7]){
        gl.readPixels(0,z,x,1,gl.RGBA,gl.UNSIGNED_BYTE,row);
        for(let i=4;i<x-4;i+=15){
          if(z===Math.floor(y/2)&&i>30&&i<x-30)continue;
          const r=row[i*4],g=row[i*4+1],b=row[i*4+2];
          if(Math.min(r,g,b)>166&&Math.max(r,g,b)-Math.min(r,g,b)<21)gray++;
          total++;
        }
      }
      return {inside,span:Math.max(c.view.width,c.view.width/aspect),gray:gray/total,
        error:gl.getError(),lost:gl.isContextLost(),view:{...c.view}};
    });
    assert.ok(report.inside&&report.span<=3840.001&&!report.error&&!report.lost,JSON.stringify(report));
    assert.ok(report.gray<.69,'屏幕边缘异常露白 '+JSON.stringify(report));
    assert.deepEqual(errors,[]);
  }
  for(const name of ['欧洲','中东','印度']){
    await page.goto(url+'#天下/'+name);
    await page.waitForSelector('body.playing #world.is3d');
    assert.equal(await page.evaluate(()=>terrain.ctx.canvas.dataset.map),'moonbit');
    await page.waitForFunction(name=>{
      const v=terrain.ctx.view,p=HanSurvey.regions.find(r=>r.name===name);
      return Math.hypot(v.x-p.x,v.z-p.z)<.01;
    },name);
    await frame();
  }
  assert.equal(requests.length,offline?0:1);
  await page.keyboard.press('m');await ready();
  assert.ok((await pose()).x>0);
  if(!offline){
    await page.mouse.move(820,410);
    await page.mouse.wheel(0,1420);
    await page.waitForFunction(()=>terrain.ctx.view.width===3840);
    await frame();
    const max=await pose();
    await page.mouse.move(255,315);
    await page.mouse.wheel(0,1260);await ready();
    assert.deepEqual(await pose(),max,'达到上限后不应继续推移光标下方的地图');
    for(const [width,height] of [[1920,958],[2190,650],[412,880]]){
      await page.setViewportSize({width,height});await ready();
      for(const [dx,dy,turn] of [[8,8,.77],[-8,8,2.14],[-8,-8,-.29],[8,-8,1.51]]){
        await page.evaluate(([dx,dy,turn])=>{
          const {w,h}=terrain.ctx.size();
          terrain.zoom(50);
          terrain.rotate(turn,3);
          terrain.pan(dx*w,dy*h);
        },[dx,dy,turn]);
        await frame();
      }
    }
    await page.setViewportSize({width:1280,height:720});await ready();
    assert.equal((await pose()).width,3840,'旋转到横屏后保持最远视距');
    await page.keyboard.press('m');await ready();
    await page.evaluate(()=>terrain.go(s.selected,'city',0));await ready();
    assert.ok((await pose()).width<20);
    let attempts=0;
    await page.route('**/atlas.wasm',route=>{attempts++;return route.fulfill({body:'invalid wasm'})});
    for(const query of ['?engine=js','']){
      await page.goto(new URL(query+'#天下',url).href);
      await page.waitForSelector('body.playing #world.is3d');
      assert.equal(await page.evaluate(()=>terrain.ctx.canvas.dataset.map),'js');
      assert.equal(attempts,query?0:1);
      await frame();
    }
  }
  assert.deepEqual(errors,[]);
  await page.close();
  console.log(offline?'离线版三个外围地区及返回天下通过':'天下远景、滚轮上限、旋转、边角拖移、宽屏与竖屏通过');
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    await check(browser,gameURL,false);
    await check(browser,pathToFileURL(path.resolve(__dirname,'../山河志.html')).href,true);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
