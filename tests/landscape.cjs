// SPDX-License-Identifier: MPL-2.0
'use strict';
// Optional WebGL checks for camera-relative masks and streamed ground cover.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const base=process.env.GAME_URL||'http://127.0.0.1:4173/';

async function check(browser,viewport){
  const page=await browser.newPage({viewport,reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{
    if(m.type()==='error'||/WebGL: INVALID_/.test(m.text()))errors.push(m.text().slice(0,400));
  });
  try{
    await page.goto(base+'#华山');
    await page.waitForSelector('body.playing.scenic #world.is3d');
    const report=await page.evaluate(()=>{
      const ctx=terrain.ctx,{geo,uniforms,scene}=ctx;
      const gl=ctx.renderer.getContext(),group=scene.getObjectByName('野草');
      function move(pose){
        terrain.glide(pose,0);ctx.render(4.25);
        if(gl.getError()||gl.isContextLost())throw Error('地貌绘制失败');
      }
      function route(a,b,d){
        const road=geo.tracks.find(r=>geo.towns[r.a].name===a&&geo.towns[r.b].name===b);
        const {x,z,angle}=road.point(d);
        return {x,z,width:.097,yaw:angle+.25,elevation:.146};
      }
      // Reconstruct a cross-section from the actual texture uploaded to
      // WebGL. Crossing tiles must not move the wheel ruts off their road.
      function profile(p){
        const sheet=uniforms.sheet.value.image,w=sheet.width;
        const f=uniforms.frame.value,g=sheet.getContext('2d');
        const a=p.yaw-.25;
        return [-8,-6,-4,-2,0,2,4,6,8].map(m=>{
          const x=p.x+.001*m*Math.cos(a),z=p.z-.001*m*Math.sin(a);
          const i=Math.floor(((x-f.x)*f.z+.5)*w),j=Math.floor(((z-f.y)*f.z+.5)*w);
          return g.getImageData(i,j,1,1).data[1];
        });
      }
      function roots(){
        const grass=group.getObjectByName('grass'),stone=group.getObjectByName('stone');
        const {geometry:g,position:p}=grass,points=g.attributes.clump.array;
        let heightError=0,encroachment=0;
        const signature=[];
        for(let i=0;i<g.instanceCount;i+=17){
          const x=p.x+.001*points[4*i],z=p.z+.001*points[4*i+2];
          const y=p.y*1000+points[4*i+1];
          heightError=Math.max(heightError,Math.abs(y+.035-geo.surface(x,z)*1000));
          if(geo.road(x,z,.0034))encroachment++;
          if(signature.length<24)signature.push(Math.round(x*1e6),Math.round(z*1e6));
        }
        return {heightError,encroachment,signature,tufts:g.instanceCount,rocks:stone.geometry.instanceCount,
          draws:group.children.filter(m=>m.visible).length};
      }
      const home=route('成都','雒城',2.064),west=route('哈特拉','埃德萨',1);
      move(home);
      const initial=roots(),profiles=[profile(home)];
      move({...home,x:home.x+.069,z:home.z+.018,yaw:home.yaw+.51});
      profiles.push(profile(home));
      move(west);profiles.push(profile(west));
      const aridity=[home,west].map(p=>ctx.landscape.aridity(p.x,p.z));
      for(const season of ['夏','秋','冬','春']){
        terrain.light(season,0);move(HanSurvey.landmark(ctx,0));
        if(group.visible)throw Error('远景仍在绘制近处草丛');
      }
      move(home);
      return {initial,after:roots(),profiles,aridity};
    });
    for(const row of report.profiles){
      for(let i=0;i<9;i++){
        const expected=Math.max(0,204-60*Math.abs(4-i));
        assert.ok(Math.abs(row[i]-expected)<19,'路肩距离编码异常 '+JSON.stringify(row));
      }
    }
    assert.ok(report.aridity[1]>report.aridity[0]+.4);
    const {initial,after}=report;
    assert.equal(initial.draws,2);
    assert.ok(initial.tufts>800&&initial.rocks>12);
    assert.ok(initial.heightError<.002,'草根偏离实测高程 '+initial.heightError);
    assert.equal(initial.encroachment,0);
    assert.deepEqual(initial.signature,after.signature);
    assert.equal(initial.tufts,after.tufts);
    assert.deepEqual(errors,[]);
    console.log(viewport.width+'×'+viewport.height+' 官道断面、草根位置、干湿度、季节切换与远近景批次通过');
  }finally{await page.close()}
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    await check(browser,{width:1280,height:750});
    await check(browser,{width:412,height:853});
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
