// SPDX-License-Identifier: MPL-2.0
'use strict';
// Benchmark campaign movement, including tile changes and camera zoom.
// Count completed render calls. Avoid readPixels stalls during the sample.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const base=process.env.GAME_URL||'http://127.0.0.1:4173/';
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const page=await browser.newPage({
      viewport:{width:1440,height:810},deviceScaleFactor:2,reducedMotion:'no-preference'
    });
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,350))});
    await page.goto(base);
    await page.waitForSelector('body.live.playing #world.is3d');
    const results=await page.evaluate(async()=>{
      const c=terrain.ctx,gl=c.renderer.getContext(),rows=[];
      function road(a,b,d,width,yaw,elevation){
        const path=c.geo.tracks.find(r=>c.geo.towns[r.a].name===a&&c.geo.towns[r.b].name===b);
        const p=path.point(d);
        return {x:p.x,z:p.z,width,yaw:p.angle+yaw,elevation};
      }
      const hill=c.geo.vistas[0],woods=c.geo.vistas[20],field=c.geo.towns[4];
      const poses={
        成都官道:road('成都','雒城',2.064,.097,.25,.146),
        汉中郊外:road('汉中','成固',1.02,.136,-.03,.16),
        许昌草甸:{x:field.x+2.8,z:field.z+3.86,width:.121,yaw:.93,elevation:.154},
        村落:road('成都','雒城',2.43,.42,.66,.268),
        青城林海:{x:woods.x,z:woods.z,width:2.41,yaw:-.38,elevation:.276},
        华山岩壁:{x:hill.x+.95,z:hill.z-.26,width:1.68,yaw:1.1,elevation:.325},
        华山群峰:HanSurvey.landmark(c,0),
        剑门:HanSurvey.landmark(c,2),
        成都:HanSurvey.pose(c,8,'city'),
        河岸:HanSurvey.waterView(c,HanSurvey.waters[4])
      };
      const frame=()=>new Promise(done=>requestAnimationFrame(done));
      for(const [name,pose] of Object.entries(poses)){
        terrain.glide(pose,0);
        const warm=await frame();
        while((await frame())-warm<500){}
        const times=[],render=c.render;
        c.render=function(t){render.call(this,t);times.push(performance.now())};
        try{
          const start=await frame();
          for(;;){
            const u=Math.min(((await frame())-start)/2400,1),a=u*Math.PI*2;
            terrain.glide({...pose,x:pose.x+pose.width*.125*Math.sin(a),z:pose.z+.087*pose.width*Math.sin(2*a),
              yaw:pose.yaw+.178*Math.sin(a),width:pose.width*2.3**(.5-.5*Math.cos(a))},0);
            if(u>=1)break;
          }
          await frame();
        }finally{c.render=render}
        if(times.length<2||gl.getError()||gl.isContextLost())throw Error(name+' 运镜渲染异常');
        const gaps=times.slice(1).map((t,i)=>t-times[i]).sort((a,b)=>a-b);
        rows.push({场景:name,分辨率:gl.drawingBufferWidth+' × '+gl.drawingBufferHeight,
          FPS:+(1000*gaps.length/(times.at(-1)-times[0])).toFixed(1),
          'P95 毫秒':+gaps[Math.ceil(.95*gaps.length)-1].toFixed(1),'最长帧毫秒':+gaps.at(-1).toFixed(1)});
      }
      return rows;
    });
    assert.deepEqual(errors,[]);
    console.table(results);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
