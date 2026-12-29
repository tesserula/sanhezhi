// SPDX-License-Identifier: MPL-2.0
'use strict';
// Exercise the actual WebGL pipeline and visit addresses on a cold load,
// hash changes, the in-game controls and the return to a running campaign.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {gameURL}=require('../tools/game-url.cjs');

async function check(browser){
  const page=await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-500))});
  const open=async address=>{
    await page.goto(gameURL+'#'+address);
    await page.waitForSelector('body.playing.scenic #world.is3d');
    await page.waitForFunction(()=>sightseeing&&!terrain.moving);
  };
  const act=async command=>{
    await page.locator('#sight [data-act="'+command+'"]:visible').last().click();
    await page.waitForFunction(()=>!terrain.moving);
  };
  const sample=()=>page.evaluate(()=>{
    const c=terrain.ctx,u=c.uniforms,gl=c.renderer.getContext();
    c.render(7.12);
    const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,pix=new Uint8Array(w*h*4);
    gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pix);
    let warm=0,total=0,count=0;
    for(let i=0;i<pix.length;i+=28){
      const r=pix[i],g=pix[i+1],b=pix[i+2];
      if(r>136&&r>g*1.25&&r>b*1.55)warm++;
      count++;total+=.25*r+.65*g+.1*b;
    }
    return {city:atlasTitle(),view:sightseeing.kind,width:c.view.width,weather:c.weather.preview,
      light:c.lighting.states[c.lighting.light].title,lamps:u.lamps.value,wet:u.localAir.value.y,
      mirror:u.mirrorAmount.value,post:HanFinish.visible(c),warm:warm/count,luma:total/count,
      valid:!gl.getError()&&!gl.isContextLost()&&!u.mirrorPass.value};
  });
  await open('成都/市井/月夜/大雨');
  const wet=await sample();
  assert.ok(wet.valid&&wet.post&&wet.view==='lane'&&wet.width<.06,JSON.stringify(wet));
  assert.ok(wet.weather==='shower'&&wet.wet>.6&&wet.mirror>.5,JSON.stringify(wet));
  assert.ok(wet.lamps>.95&&wet.warm>.001&&wet.luma>10,JSON.stringify(wet));
  // Two consecutive steps with a fixed lens need fresh people, but
  // neither a second street capture nor a re-render on a paused tick.
  const reflections=await page.evaluate(()=>{
    const c=terrain.ctx,r=c.renderer,render=r.render;
    const draws={background:0,live:0};
    c.render(9.11);c.render(9.12);
    r.render=function(scene,cam){
      if(scene===c.scene&&c.uniforms.mirrorPass.value){
        if(cam.layers.isEnabled(0))draws.background++;
        else draws.live++;
      }
      return render.call(this,scene,cam);
    };
    try{c.render(9.14);c.render(9.16);c.render(9.16)}
    finally{r.render=render}
    return draws;
  });
  assert.deepEqual(reflections,{background:0,live:2});
  await act('view:street');
  const wide=await sample();
  assert.ok(wide.valid&&wide.width>wet.width*1.7&&wide.weather===wet.weather);
  await act('view:lane');
  assert.ok(Math.abs((await sample()).width-wet.width)<.0001);
  await open('成都/市井/月夜/晴');
  const dry=await sample();
  assert.ok(dry.valid&&dry.weather==='clear'&&dry.wet===0&&dry.mirror===0,JSON.stringify(dry));
  await act('light');
  const sun=await sample();
  assert.ok(sun.valid&&sun.light==='白昼'&&sun.lamps===0&&sun.luma>dry.luma*1.2,JSON.stringify(sun));
  await open('吴郡/水巷/夕照/晴');
  const canal=await sample();
  assert.ok(canal.valid&&canal.city==='吴郡'&&canal.light==='夕照'&&canal.mirror>.5,JSON.stringify(canal));
  await open('长安/安门/夕照');
  const gate=await sample();
  assert.ok(gate.valid&&gate.city==='长安'&&gate.weather===null&&gate.view.startsWith('entry/'),JSON.stringify(gate));
  await open('太湖归帆/晨曦/晴');
  const lake=await sample();
  assert.ok(lake.valid&&lake.light==='晨曦'&&lake.mirror>.5,JSON.stringify(lake));
  await act('sight');
  const restored=await page.evaluate(()=>{
    const c=terrain.ctx;
    c.render(8);
    const ok=!sightseeing&&!c.scenic&&c.weather.preview===null;
    terrain.glide(HanSurvey.pose(c,8,'region'),0);c.render(8.1);
    return ok&&!HanFinish.visible(c)&&!c.uniforms.mirrorAmount.value&&!c.renderer.getContext().getError();
  });
  assert.ok(restored);
  assert.deepEqual(errors,[]);
  console.log('成都夜雨与晴昼、街市取景、吴郡水巷、长安安门、太湖晨光、返回战役检查通过');
}

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{await check(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
