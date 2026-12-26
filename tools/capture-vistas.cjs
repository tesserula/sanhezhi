// SPDX-License-Identifier: MPL-2.0

'use strict';
// Optional offline art pipeline. Use the live renderer and the regular
// gliding-camera destinations so a card never promises an unrelated view.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  const errors=[];
  const water=process.argv.includes('--water');
  try{
    const page=await browser.newPage({viewport:{width:832,height:468}});
    page.on('pageerror',e=>errors.push(String(e)));
    await page.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    await page.waitForSelector('body.playing #world.is3d');
    const encoded=await page.evaluate(water=>{
      sight();
      const atlas=document.createElement('canvas'),ctx=terrain.ctx,g=atlas.getContext('2d');
      const w=304,h=171;
      const columns=water?4:6,count=water?HanSurvey.waters.length:ctx.geo.vistas.length;
      atlas.width=w*columns;atlas.height=h*Math.ceil(count/columns);g.imageSmoothingQuality='high';
      for(let i=0;i<count;i++){
        const point=water?HanSurvey.waters[i]:null;
        if(point)terrain.light('春',point.light);
        terrain.glide(point?HanSurvey.waterView(ctx,point):HanSurvey.landmark(ctx,i),0);
        ctx.mirror.invalidate(true);ctx.render(7);
        g.drawImage(ctx.canvas,i%columns*w,Math.floor(i/columns)*h,w,h);
      }
      return atlas.toDataURL('image/webp',.895).split(',')[1];
    },water);
    if(errors.length)throw new Error(errors.join('\n'));
    const output=path.resolve(__dirname,water?'../assets/water-views.webp':'../assets/vistas.webp');
    fs.writeFileSync(output,Buffer.from(encoded,'base64'));
    console.log('Saved',output,fs.statSync(output).size,'bytes');
  }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});

