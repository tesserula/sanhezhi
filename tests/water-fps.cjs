// SPDX-License-Identifier: MPL-2.0
'use strict';
// Optional real-time benchmark. Count completed game draws rather than
// animation callbacks, and keep synchronous pixel reads out of the sample.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const base=process.env.GAME_URL||'http://127.0.0.1:4173/';
const campaign=process.argv.includes('--play');

async function check(browser){
  const page=await browser.newPage({
    viewport:{width:1440,height:810},deviceScaleFactor:2,reducedMotion:'no-preference'
  });
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-400))});
  await page.goto(base+(campaign?'':'#太湖归帆'));
  await page.waitForSelector(campaign?'body.live.playing #world.is3d':'body.playing.scenic #world.is3d');
  const scenes=await page.evaluate(()=>HanSurvey.waters.filter(o=>o.width<12).map(o=>o.name));
  const rows=[];
  for(const name of scenes){
    const result=await page.evaluate(async name=>{
      const c=terrain.ctx,gl=c.renderer.getContext(),dest=HanSurvey.waters.find(o=>o.name===name);
      if(c.scenic)terrain.light('春',dest.light);
      terrain.glide(HanSurvey.waterView(c,dest),0);
      const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
      const ready=await frame();
      while((await frame())-ready<800){} // Warm up the shaders and scene cache.
      const render=c.render,{w,h}=c.size();
      const {left,top}=document.querySelector('#atlas').getBoundingClientRect();
      const times=[];
      c.render=function(t){render.call(this,t);times.push(t*1000)};
      async function sample(moving,ms){
        const start=await frame(),initial=c.view.width;
        let ticks=0,lastX=0,lastY=0;
        times.length=0;
        while(true){
          const now=await frame();
          ticks++;
          const u=Math.min(1,(now-start)/ms);
          if(moving){
            // Widen by 3.1x, then come back along the same zoom curve.
            const angle=u*2*Math.PI;
            const width=initial*3.1**(.5-.5*Math.cos(angle));
            const deltaY=Math.log(width/c.view.width)/.002;
            if(deltaY)c.canvas.dispatchEvent(new WheelEvent('wheel',{
              clientX:left+.54*w,clientY:top+.583*h,deltaY,bubbles:true,cancelable:true
            }));
            const x=.057*w*Math.sin(2*angle),y=.0154*h*(1-Math.cos(2*angle));
            terrain.pan(x-lastX,y-lastY);lastX=x;lastY=y;
          }
          if(u>=1)break;
        }
        if(times.length<2)throw Error('没有足够的水面帧');
        const gaps=times.slice(1).map((v,i)=>v-times[i]).sort((a,b)=>a-b);
        const fps=gaps.length*1000/(times.at(-1)-times[0]);
        return {fps:+fps.toFixed(1),p95:+gaps[Math.ceil(gaps.length*.95)-1].toFixed(1),
          ticks,draws:times.length};
      }
      try{
        const idle=await sample(false,2000),motion=await sample(true,3300);
        return {idle,motion,size:gl.drawingBufferWidth+' × '+gl.drawingBufferHeight,
          error:gl.getError(),lost:gl.isContextLost()};
      }finally{c.render=render}
    },name);
    const {idle,motion,size}=result;
    assert.ok(!result.error&&!result.lost,JSON.stringify(result));
    rows.push({水景:name,分辨率:size,'停镜 FPS':idle.fps,'运镜 FPS':motion.fps,
      '运镜 P95 毫秒':motion.p95,'停镜绘制帧 / 刷新次数':idle.draws+' / '+idle.ticks});
  }
  console.table(rows);
  assert.deepEqual(errors,[]);
}

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{await check(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
