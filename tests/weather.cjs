// SPDX-License-Identifier: MPL-2.0
'use strict';
// Run against a local server or the single-file build with GAME_URL.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const base=process.env.GAME_URL||'http://127.0.0.1:4173/';

async function exercise(browser,flat=false){
  const page=await browser.newPage({reducedMotion:'reduce',
    viewport:flat?{width:390,height:844}:{width:1440,height:900}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{
    if(m.type()==='error'||/WebGL: INVALID_|texture units while this GPU/.test(m.text()))errors.push(m.text().slice(0,300));
  });
  if(flat)await page.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      return type==='webgl2'?null:get.call(this,type,...args);
    };
  });
  const ui=sel=>page.locator(sel+':visible').first();
  const live=cmd=>ui('[data-live="'+cmd+'"]').click();
  const act=cmd=>ui('[data-act="'+cmd+'"]').click();
  const ready=async()=>{
    await page.waitForSelector('body.playing #wx-watch');
    await page.waitForSelector(flat?'body.no-volume':'#world.is3d');
  };
  const paint=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  const read=()=>page.evaluate(()=>localStorage.getItem('shanhe.chengdu.1'));
  const snapshot=()=>page.evaluate(()=>[HanWeather.time(s),...[...document.querySelectorAll('#towns .town')].map(t=>t.title)]);
  await page.goto(base);await ready();
  const start=await snapshot();
  assert.equal(start.length,273);
  assert.match(start[9],/成都 · 晴/);
  assert.match(start[11],/江陵 · 大雨/);
  assert.ok(start.some(s=>String(s).includes('风沙')));
  await live('map');await paint();
  await ui('#wx-watch').click();
  assert.equal(await page.locator('#wx-panel time').count(),4);
  assert.match(await ui('#wx-panel').innerText(),/明日08:00/);
  await ui('#wx-layer').click();
  assert.equal(await page.locator('#towns .wx-sign:visible').count(),0);
  await ui('#wx-layer').click();
  assert.ok(await page.locator('#towns .wx-sign:visible').count()>2);
  await page.keyboard.press('Escape');
  assert.equal(await ui('#wx-watch').getAttribute('aria-expanded'),'false');
  assert.equal(await page.locator('dialog[open]').count(),0);
  if(flat){
    assert.ok(await page.evaluate(()=>{
      const c=document.querySelector('.wx-paper');
      return !!c?.clientWidth&&c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3&&v>75);
    }));
    assert.deepEqual(errors,[]);
    console.log('兼容舆图云层、城池图标与天气预报通过');
    await page.close();return;
  }

  const stats=await page.evaluate(()=>{
    const c=terrain.ctx,gl=c.renderer.getContext();
    function read(){
      c.render(0);
      const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,pix=new Uint8Array(w*h*4);
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pix);
      return pix;
    }
    const on=read();
    c.weather.mapVisible=false;
    const off=read();
    c.weather.mapVisible=true;
    const again=read();
    let changed=0,restored=0;
    for(let i=0;i<on.length;i+=4){
      if(Math.abs(on[i]-off[i])>7)changed++;
      if(Math.abs(on[i]-again[i])>2)restored++;
    }
    return {changed,restored,error:gl.getError(),pixels:on.length/4};
  });
  assert.ok(!stats.error&&stats.changed>stats.pixels*.07&&stats.restored<10,JSON.stringify(stats));
  console.log('真实地形天气图层开关与复原通过',stats);
  await live('select:10');
  await ui('#wx-watch').click();
  assert.match(await ui('#wx-watch').innerText(),/江陵/);
  const predicted=await page.locator('.wx-next div').first().evaluate(d=>[d.querySelector('span').textContent,d.querySelector('b').textContent]);
  await page.keyboard.press('Escape');
  const save=await read();
  await page.keyboard.press('h');await page.waitForSelector('body.scenic');
  await act('view:gate');
  for(const kind of ['shower','blizzard','dust','fog','clear','local']){
    await act('weather');await act('sky:'+kind);await paint();
    const data=await page.evaluate(()=>{
      const c=terrain.ctx,gl=c.renderer.getContext(),w=c.weather;
      const particles=c.scene.getObjectByName('雨雪与风沙');
      const image=()=>{
        c.render(3.46);
        const width=gl.drawingBufferWidth,height=gl.drawingBufferHeight;
        const bytes=new Uint8Array(width*height*4);
        gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
        return bytes;
      };
      // The same instant, depth buffer and camera with and without
      // precipitation. This also catches back-face culled billboards.
      let changed=0;
      if(particles?.visible){
        const a=image();
        particles.material.visible=false;
        const b=image();
        particles.material.visible=true;
        for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])>4)changed++;
      }
      return {kind:w.local.kind,frost:c.uniforms.winter.value,near:c.scene.fog.near,
        drops:!!particles?.visible,changed,error:gl.getError()};
    });
    assert.equal(data.error,0);
    assert.equal(data.kind,kind==='local'?'shower':kind);
    if(['shower','blizzard','dust'].includes(kind))assert.ok(data.drops&&data.changed>120,JSON.stringify(data));
    if(kind==='clear')assert.equal(data.drops,false);
    if(kind==='blizzard')assert.ok(data.frost>.65);
    console.log(kind,data.changed,'个降水或风沙像素');
  }
  for(let i=1;i<=4;i++){
    await act('season');await paint();
    assert.equal(await page.evaluate(()=>terrain.ctx.weather.hour),start[0]+(i%4)*90*24);
  }
  await act('weather');await act('sky:snow');
  await page.keyboard.press('h');await paint();
  assert.equal(await page.evaluate(()=>terrain.ctx.weather.preview),null);
  assert.equal(await read(),save);
  assert.deepEqual(await snapshot(),start);

  await live('speed:8');
  await page.waitForFunction(([kind,temperature])=>s.hour===11&&s.campaignDay===0&&
    document.querySelector('#wx-watch span').textContent===kind&&document.querySelector('#wx-watch b').textContent===temperature,
  predicted,{timeout:8000});
  await page.waitForFunction(()=>s.campaignDay>0);
  await live('speed:0');await page.waitForFunction(()=>s.speed===0);await paint();
  const paused=await snapshot();
  assert.ok(paused[0]-start[0]>=16);
  assert.notDeepEqual(paused.slice(1),start.slice(1));
  assert.equal(await page.evaluate(()=>terrain.ctx.weather.hour),paused[0]);
  await page.reload();await ready();
  assert.deepEqual(await snapshot(),paused);

  for(const [width,height] of [[1440,900],[1072,680],[860,710],[768,1024],[540,680],[390,844],[320,660],[740,360]]){
    await page.setViewportSize({width,height});await paint();
    await ui('#wx-watch').click();
    const ok=await page.evaluate(()=>{
      const rect=id=>document.getElementById(id).getBoundingClientRect();
      const watch=rect('wx-watch'),box=rect('wx-panel'),parent=rect('atlas');
      const overlap=id=>{
        const b=rect(id);
        return b.width*b.height>0&&watch.bottom>b.top&&watch.top<b.bottom&&watch.left<b.right&&watch.right>b.left;
      };
      return !overlap('layers')&&!overlap('live-mode')&&box.left>=0&&box.right<=parent.right+1&&
        box.bottom<=parent.bottom+1&&box.height>60&&box.top>watch.bottom;
    });
    assert.ok(ok,'天气控件布局 '+width+'×'+height);
    await page.keyboard.press('Escape');
  }
  await page.setViewportSize({width:1280,height:800});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await live('map');await page.waitForFunction(()=>!terrain.moving&&terrain.ctx.view.width>=280);
  await live('speed:3');
  await page.waitForFunction(()=>{
    const c=terrain.ctx,k=c.uniforms.weatherFrame.value;
    return c.weather.transitioning&&k>.05&&k<.95&&c.weather.hour===HanWeather.time(s);
  });
  await live('speed:0');
  await page.waitForFunction(()=>s.speed===0&&!terrain.ctx.weather.transitioning);
  assert.equal(await page.evaluate(()=>terrain.ctx.uniforms.weatherFrame.value),await page.evaluate(()=>HanWeather.time(s)%2));
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('三小时预报、跨日、暂停、读档、观景隔离、八种宽高与云层过渡通过');
}

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{await exercise(browser);await exercise(browser,true)}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
