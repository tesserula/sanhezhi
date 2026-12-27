// SPDX-License-Identifier: MPL-2.0

'use strict';
// Optional offline art pipeline. Use the live renderer and the regular
// gliding-camera destinations so a card never promises an unrelated view.
const {chromium}=require('playwright');
const {gameURL}=require('./game-url.cjs');
const fs=require('node:fs'),path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  const errors=[];
  const history=process.argv.includes('--antiquities');
  const water=process.argv.includes('--water'),ports=process.argv.includes('--ports');
  try{
    const page=await browser.newPage({viewport:{width:832,height:468}});
    page.on('pageerror',e=>errors.push(String(e)));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,400))});
    await page.goto(gameURL);
    await page.waitForSelector('body.playing #world.is3d');
    const encoded=await page.evaluate(({water,ports,history})=>{
      sight();
      const atlas=document.createElement('canvas'),ctx=terrain.ctx,g=atlas.getContext('2d');
      const w=304,h=171;
      const columns=ports?10:history?5:water?4:6;
      const count=history?ctx.history.sites.length+2:ports?ctx.ports.sites.length:water?HanSurvey.waters.length:ctx.geo.vistas.length;
      atlas.width=w*columns;atlas.height=h*Math.ceil(count/columns);g.imageSmoothingQuality='high';
      for(let i=0;i<count;i++){
        const point=water?HanSurvey.waters[i]:null;
        if(point)terrain.light('春',point.light);
        if(history){
          // Two extra frames for the early campaigns, before the change
          // at Xu and Tong Pass. No saves are written in scenic mode.
          const early=i>=ctx.history.sites.length;
          ctx.game.year=early?184:219;
          ctx.weather.setPreview('clear');
          terrain.light(['春','夏','秋'][i%3],[0,0,1,0,0,0,1,2,0,0][i]);
          const a=ctx.history.sites[early?0:i];
          terrain.glide(i===9?HanSurvey.landmark(ctx,17):HanAntiquities.pose(a,false,ctx.size().aspect),0);
        }else if(ports){
          const p=ctx.ports.sites[i],mode=p.sailing.length&&i%4===2?'sail':['all','ship','pier'][i%3];
          // Frame the same instant as ctx.render below, even for a moving hull.
          ctx.uniforms.clock.value=7;
          ctx.weather.setPreview(i%4?'clear':'cloud');
          terrain.light(['春','夏','秋'][i%3],i%7===5?2:0);
          terrain.glide(HanHarbors.view(ctx,p,mode),0);
        }else terrain.glide(point?HanSurvey.waterView(ctx,point):HanSurvey.landmark(ctx,i),0);
        ctx.mirror.invalidate(true);ctx.render(7);
        g.drawImage(ctx.canvas,i%columns*w,Math.floor(i/columns)*h,w,h);
      }
      return atlas.toDataURL('image/webp',.895).split(',')[1];
    },{water,ports,history});
    if(errors.length)throw new Error(errors.join('\n'));
    const output=path.resolve(__dirname,history?'../assets/antiquities.webp':ports?'../assets/port-views.webp':water?'../assets/water-views.webp':'../assets/vistas.webp');
    fs.writeFileSync(output,Buffer.from(encoded,'base64'));
    console.log('Saved',output,fs.statSync(output).size,'bytes');
  }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});

