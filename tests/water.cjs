// SPDX-License-Identifier: MPL-2.0
'use strict';
// Optional WebGL checks. Use a separate Playwright installation as in play.cjs.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const base=process.env.GAME_URL||'http://127.0.0.1:4173/';

async function check(browser,fallback){
  const viewport=fallback?{width:412,height:853}:{width:1104,height:621};
  const page=await browser.newPage({viewport,reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  page.on('console',m=>{
    if(m.type()==='error'||/WebGL: INVALID_/.test(m.text()))errors.push(m.text().slice(-660));
  });
  if(fallback)await page.addInitScript(()=>{
    const original=WebGL2RenderingContext.prototype.getExtension;
    WebGL2RenderingContext.prototype.getExtension=function(name){
      if(name==='EXT_color_buffer_float'||name==='EXT_color_buffer_half_float')return null;
      return original.call(this,name);
    };
  });
  await page.goto(base+'#黄海潮滩');
  await page.waitForSelector('body.playing.scenic #world.is3d');
  assert.equal(await page.evaluate(()=>atlasTitle()),'黄海潮滩');
  await page.mouse.move(viewport.width*.5,viewport.height*.54);
  const beforeWheel=await page.evaluate(()=>({...terrain.ctx.view}));
  await page.mouse.wheel(18,0);
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  assert.deepEqual(await page.evaluate(()=>({...terrain.ctx.view})),beforeWheel,'横向滚动不应触发全图重置');
  const reports=await page.evaluate(()=>{
    const c=terrain.ctx,gl=c.renderer.getContext(),u=c.uniforms;
    const results=[];
    function pixels(t){
      c.render(t);
      const w=128,h=96,bytes=new Uint8Array(w*h*4);
      gl.readPixels((gl.drawingBufferWidth-w)>>1,(gl.drawingBufferHeight-h)>>1,w,h,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
      return bytes;
    }
    for(const point of HanSurvey.waters){
      terrain.light('春',point.light);
      c.render(6);
      terrain.glide(HanSurvey.waterView(c,point),0);
      const a=pixels(6),b=pixels(6.48),d=pixels(6.48);
      let motion=0,same=0,brightness=0;
      for(let i=0;i<a.length;i+=4){
        brightness+=a[i+1];
        motion+=Math.abs(a[i+1]-b[i+1]);
        same+=Math.abs(d[i+1]-b[i+1]);
      }
      results.push({name:point.name,brightness,motion,same,analytic:u.analyticTime.value>=0,
        reflection:u.mirrorAmount.value,flow:u.waterFlowCount.value,boats:u.waterBoatCount.value,
        error:gl.getError(),lost:gl.isContextLost()});
    }
    return results;
  });
  for(const r of reports){
    assert.ok(!r.lost&&!r.error&&r.brightness>0,JSON.stringify(r));
    assert.ok(r.same<100,JSON.stringify(r));
    if(fallback)assert.ok(r.analytic);
  }
  const at=name=>reports.find(o=>o.name===name);
  assert.ok(at('黄海潮滩').motion>6000);
  assert.ok(at('黄河峡谷').flow>0);
  assert.ok(at('太湖归帆').boats>0);
  assert.ok(at('长安宫池').reflection>0);
  assert.equal(at('长江入海').reflection,0);
  // A stale reflection can still put the water plane in the right place.
  // Check a point *above* it against the actual reflected camera on every
  // frame, including consecutive moves while the clock is stopped.
  const travel=await page.evaluate(()=>{
    const c=terrain.ctx,r=c.renderer,draw=r.render,u=c.uniforms,gl=r.getContext();
    const {w,h}=c.size(),cam=c.cam;
    const stats={frames:0,banks:0,stale:0,repeat:0,projection:0,tilt:0,drift:0,clipped:0,pixelError:0};
    const waterCrop=()=>{
      const sw=216,sh=128,pixels=new Uint8Array(sw*sh*4);
      gl.readPixels((gl.drawingBufferWidth-sw)>>1,gl.drawingBufferHeight>>3,sw,sh,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      return pixels;
    };
    let eye;
    r.render=function(scene,lens){
      if(scene===c.scene&&lens!==cam&&u.mirrorPass.value&&lens.layers.isEnabled(0)){
        stats.banks++;eye=lens;
      }
      return draw.apply(this,arguments);
    };
    try{
      for(const scenic of [true,false]){
        c.scenic=scenic;
        const dest=HanSurvey.waters.find(o=>o.name===(scenic?'长安宫池':'太湖归帆'));
        terrain.light('春',dest.light);
        terrain.glide(HanSurvey.waterView(c,dest),0);
        c.render(9);
        const pitch=c.pitch,x=w*.58,y=h*.6;
        const pin=c.mirror.anchor(x,y);
        if(!pin)throw Error('测试点没有落在水面上');
        terrain.zoom(1.003,x,y);
        const projected=c.project(pin.x,pin.y,pin.z);
        stats.drift=Math.max(stats.drift,Math.hypot(x-projected.x,y-projected.y));
        stats.tilt=Math.max(stats.tilt,Math.abs(c.pitch-pitch));
        c.render(9);
        for(let i=0;i<18;i++){
          // One independent input per frame catches missed lens/pose changes.
          const t=i<12?9+(i+1)/60:9.2;
          if(i%3===0)terrain.zoom(i<9?.964:1/.964,x,y);
          else if(i%3===1)terrain.pan(4,-1);
          else terrain.rotate(.016,.002);
          eye=null;
          const n=stats.banks;
          c.render(t);
          stats.frames++;
          if(!eye||stats.banks!==n+1){stats.stale++;continue}
          if(eye.projectionMatrix.elements[0]>=cam.projectionMatrix.elements[0]||
             eye.projectionMatrix.elements[5]>=cam.projectionMatrix.elements[5])stats.clipped++;
          const height=u.mirrorHeight.value,level=cam.position.y-height;
          const rise=c.view.width*.084;
          const top=new THREE.Vector3(c.view.x,level+rise,c.view.z);
          const hit=top.clone().lerp(eye.position,rise/(height+rise));
          const virtual=top.clone();virtual.y=level-rise;
          const a=hit.clone().project(cam),b=virtual.project(cam);
          const coord=hit.clone().applyMatrix4(cam.matrixWorldInverse).applyMatrix4(u.mirrorView.value);
          const reflected=top.clone().project(eye);
          const ray=top.clone().sub(eye.position).applyMatrix3(u.mirrorRays.value);
          stats.projection=Math.max(stats.projection,
            Math.hypot((a.x-b.x)*w,(a.y-b.y)*h)*.5,
            Math.hypot((coord.x-reflected.x)*w,(coord.y-reflected.y)*h)*.5,
            Math.hypot((ray.x/ray.z-reflected.x)*w,(ray.y/ray.z-reflected.y)*h)*.5);
          // An unchanged, paused frame should cost no new bank capture.
          c.compose();c.render(t);
          if(stats.banks!==n+1)stats.repeat++;
          if(i%6===2){
            // Switching to cached banks must produce the same picture
            // as a fresh capture from this pose, including live hulls.
            const frame=waterCrop();
            c.mirror.invalidate(true);c.render(t);
            const fresh=waterCrop();
            let diff=0;
            for(let j=0;j<frame.length;j++)diff+=Math.abs(frame[j]-fresh[j]);
            stats.pixelError=Math.max(stats.pixelError,diff/frame.length);
          }
        }
      }
    }finally{r.render=draw;c.scenic=true}
    return {...stats,error:gl.getError()};
  });
  assert.ok(!travel.error&&!travel.stale&&!travel.repeat&&!travel.clipped&&travel.frames===36&&
    travel.projection<.05&&travel.tilt<.001&&travel.drift<.3&&travel.pixelError<.1,JSON.stringify(travel));
  const returnTilt=await page.evaluate(()=>{
    const c=terrain.ctx,point=HanSurvey.waters.find(o=>o.name==='长白天池');
    terrain.glide(HanSurvey.waterView(c,point),0);c.render(11);
    const low=c.view.elevation;
    const {w,h}=c.size();
    // Check the local plane intersection independently of the UI's
    // projection helper, including rays well away from the centre.
    const y=c.cam.position.y-c.uniforms.mirrorHeight.value;
    let inverse=0;
    for(const [u,v] of [[.11,.49],[.68,.74],[.95,.94]]){
      const p=c.unproject(w*u,h*v,false,y);
      const clip=new THREE.Vector3(p.x,y,p.z).project(c.cam);
      inverse=Math.max(inverse,Math.hypot((clip.x+1-2*u)*w,(clip.y-1+2*v)*h)*.5);
    }
    for(let i=0;i<3;i++){
      terrain.zoom(1.3);terrain.zoom(1.2);
      terrain.zoom(1/1.2);terrain.zoom(1/1.3);
    }
    const auto=Math.abs(c.view.elevation-low);
    terrain.rotate(.01,-.03);
    terrain.zoom(1.25);terrain.zoom(.8);
    return {tilt:Math.max(auto,Math.abs(c.view.elevation-low-.03)),inverse};
  });
  assert.ok(returnTilt.tilt<1e-6,'往返缩放应保留玩家选择的俯角');
  assert.ok(returnTilt.inverse<.01,JSON.stringify(returnTilt));
  // The CPU wake can move correctly while the Float32 instance uploaded
  // to WebGL is stuck for several frames. Inspect the rendered transform
  // and the actual draw calls in both the main and reflected cameras.
  const tracking=await page.evaluate(()=>{
    const c=terrain.ctx,u=c.uniforms,gl=c.renderer.getContext();
    const point=HanSurvey.waters.find(p=>p.name==='太湖归帆');
    c.render(5);terrain.glide(HanSurvey.waterView(c,point),0);c.render(5);
    const boats=c.scene.children.filter(m=>m.name==='湖上渔舟');
    const matrix=new THREE.Matrix4(),position=new THREE.Vector3();
    const previous=boats.map(m=>m.onBeforeRender);
    const start={...c.view},count=36;
    let drawn,reflected,missed=0,stalled=0,maxError=0,maxWakeError=0,last;
    for(const mesh of boats)mesh.onBeforeRender=(renderer,scene,cam)=>{
      if(cam===c.cam)drawn=true;
      else if(u.mirrorPass.value)reflected=true;
    };
    try{
      for(let i=0;i<count;i++){
        const time=5+(i+1)/60;
        if(i>=count/2){
          const k=i-count/2+1;
          Object.assign(c.view,{x:start.x+.00004*k,z:start.z-.00002*k,yaw:start.yaw+.002*k});
          c.compose();
        }
        drawn=reflected=false;
        c.render(time);
        if(!drawn||!reflected)missed++;
        const ideal=HanBanks.fishingFocus(point.x,point.z,time);
        let best=Infinity,nearest;
        for(const mesh of boats)if(mesh.visible)for(let j=0;j<mesh.count;j++){
          mesh.getMatrixAt(j,matrix);
          position.setFromMatrixPosition(matrix.premultiply(mesh.matrixWorld));
          const error=Math.hypot(position.x-ideal.x,position.z-ideal.z)*1000;
          if(error<best){best=error;nearest=position.clone()}
        }
        if(!nearest)throw Error('太湖镜头未绘制渔舟');
        if(last&&last.x===nearest.x&&last.z===nearest.z)stalled++;
        last=nearest;maxError=Math.max(maxError,best);
        const wakeError=u.waterBoatData.value.slice(0,u.waterBoatCount.value).map(b=>
          Math.hypot((nearest.x-c.view.x)*1000-b.x,(nearest.z-c.view.z)*1000-b.y));
        maxWakeError=Math.max(maxWakeError,Math.min(...wakeError));
      }
    }finally{
      boats.forEach((mesh,i)=>mesh.onBeforeRender=previous[i]);
    }
    return {stalled,missed,maxError,maxWakeError,error:gl.getError()};
  });
  assert.ok(!tracking.error&&!tracking.stalled&&!tracking.missed&&
    tracking.maxError<.001&&tracking.maxWakeError<.001,JSON.stringify(tracking));
  const audit=await page.evaluate(()=>{
    const c=terrain.ctx,u=c.uniforms,gl=c.renderer.getContext();
    const point=name=>HanSurvey.waters.find(p=>p.name===name);
    const go=name=>terrain.glide(HanSurvey.waterView(c,point(name)),0);
    const boats=()=>u.waterBoatData.value.slice(0,u.waterBoatCount.value);
    const offsets=[];
    for(const t of [0,129,436,1050]){
      c.render(t);go('太湖归帆');c.render(t);
      offsets.push(Math.min(...boats().map(o=>Math.hypot(o.x,o.y))));
    }
    go('黄河峡谷');
    c.render(126.98);
    const before=boats().map(o=>o.clone());
    c.render(127.02);
    const displacements=before.map(a=>Math.min(...boats().map(b=>Math.hypot(a.x-b.x,a.y-b.y))));
    c.scenic=false;
    go('成都舟渡');c.render(132);
    const reflection=u.mirrorAmount.value;
    c.scenic=true;
    return {offsets,displacements,reflection,error:gl.getError()};
  });
  assert.ok(audit.offsets.every(d=>d<.25),JSON.stringify(audit.offsets));
  assert.ok(audit.displacements.length>0&&audit.displacements.every(d=>d<2),JSON.stringify(audit.displacements));
  assert.ok(audit.reflection>.5&&!audit.error);
  await page.locator('#sight [data-act="landmarks"]:visible').last().click();
  await page.locator('[data-act="water:1"]').click();
  await page.locator('#sight [data-act="tour:1"]').click();
  assert.equal(await page.evaluate(()=>atlasTitle()),'长安宫池');
  // Lose the context with the live reflection target allocated, then
  // stream into a different view to exercise disposal of the old buffers.
  if(!fallback&&await page.evaluate(()=>{
    const c=terrain.ctx;
    terrain.glide(HanSurvey.waterView(c,HanSurvey.waters.find(p=>p.name==='长安宫池')),0);
    c.render(7);
    window.gpuReset=c.renderer.getContext().getExtension('WEBGL_lose_context');
    if(!window.gpuReset)return false;
    window.gpuReset.loseContext();return true;
  })){
    await page.waitForSelector('body.no-volume #world:not(.is3d)');
    await page.waitForTimeout(250);await page.evaluate(()=>window.gpuReset.restoreContext());
    await page.waitForSelector('#world.is3d');
    const restored=await page.evaluate(()=>{
      const c=terrain.ctx,gl=c.renderer.getContext();
      if(!c.scenic)sight();
      terrain.glide(HanSurvey.waterView(c,HanSurvey.waters.find(p=>p.name==='太湖归帆')),0);
      c.render(8);c.render(8.02);
      return !gl.isContextLost()&&!gl.getError()&&c.water.boatCount>0&&c.uniforms.mirrorAmount.value>.5;
    });
    assert.ok(restored,'显卡重置后应能继续绘制船体和倒影');
  }
  assert.deepEqual(errors,[]);
  await page.close();
  console.log(fallback?'竖屏兼容水面':'横屏水面',reports.length,'个水景、缩放锚点、'+travel.frames+' 帧倒影投影、暂停、船身同步、尾流连续性与机位切换通过');
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{for(const fallback of [false,true])await check(browser,fallback)}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
