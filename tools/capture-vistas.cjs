
'use strict';
// Optional offline art pipeline. Use the live renderer and the regular
// gliding-camera destinations so a card never promises an unrelated view.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  const errors=[];
  try{
    const page=await browser.newPage({viewport:{width:832,height:468}});
    page.on('pageerror',e=>errors.push(String(e)));
    await page.goto(process.env.GAME_URL||'http://127.0.0.1:4173/');
    await page.waitForSelector('body.playing #world.is3d');
    const encoded=await page.evaluate(()=>{
      sight();
      const atlas=document.createElement('canvas'),ctx=terrain.ctx,g=atlas.getContext('2d');
      const w=304,h=171;
      atlas.width=w*6;atlas.height=h*6;g.imageSmoothingQuality='high';
      for(let i=0;i<ctx.geo.vistas.length;i++){
        terrain.glide(HanSurvey.landmark(ctx,i),0);ctx.render(7);
        g.drawImage(ctx.canvas,i%6*w,Math.floor(i/6)*h,w,h);
      }
      return atlas.toDataURL('image/webp',.895).split(',')[1];
    });
    if(errors.length)throw new Error(errors.join('\n'));
    const output=path.resolve(__dirname,'../assets/vistas.webp');
    fs.writeFileSync(output,Buffer.from(encoded,'base64'));
    console.log('Saved',output,fs.statSync(output).size,'bytes');
  }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});

