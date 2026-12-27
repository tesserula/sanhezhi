// SPDX-License-Identifier: MPL-2.0

const {chromium}=require('playwright');
const {gameURL}=require('../tools/game-url.cjs');
const path=require('node:path');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const p=await browser.newPage({viewport:{width:920,height:565}});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180))});
    await p.goto(gameURL);
    await p.waitForFunction(()=>document.body.classList.contains('playing'));
    await p.evaluate(()=>{sight();window.audit=[]});
    const count=await p.evaluate(()=>terrain.ctx.geo.towns.length);
    const cycles=Number(process.env.CYCLES||1);
    for(let i=0;i<count*cycles;i++){
      const r=await p.evaluate(idx=>{
        const {ctx}=terrain,g=ctx.geo,t=g.towns[idx];
        terrain.go(idx,'city',0);ctx.render(0);
        const gl=ctx.renderer.getContext(),px=new Uint8Array(4);
        gl.readPixels((gl.drawingBufferWidth/2)|0,(gl.drawingBufferHeight/2)|0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);
        const {geometries,triangles,textures}=ctx.stats();
        const suburbCount=ctx.cities.plans.filter(q=>q.suburb).length;
        const retained=[...ctx.cities.cache.values()].filter(q=>q.full).length;
        return {name:t.name,geometries,triangles,textures,houses:ctx.cities.houseCount,suburbCount,retained,
          heap:Math.round(performance.memory?.usedJSHeapSize/1048576),gl:gl.getError(),lost:gl.isContextLost(),px:Array.from(px)};
      },i%count);
      if(i%12===0||i%count===count-1)console.log(i,JSON.stringify(r));
      assert.equal(r.suburbCount,r.retained,r.name);
      assert.ok(r.triangles>0&&!r.lost&&!r.gl&&r.px[3],r.name);
      assert.ok(r.geometries<860&&r.textures<120,r.name);
      assert.deepEqual(errors,[]);
    }
    console.log('Rendered',count,'towns ×',cycles);
    const spots=await p.evaluate(()=>terrain.ctx.geo.vistas.length);
    let passCount=0;
    for(let i=0;i<spots;i++){
      const r=await p.evaluate(idx=>{
        const c=terrain.ctx,a=c.geo.vistas[idx],pass=a.heading!=null;
        const frames=[];
        const shot=pose=>{
          terrain.glide(pose,0);c.render(2.6);
          const gl=c.renderer.getContext(),px=new Uint8Array(4);
          gl.readPixels((gl.drawingBufferWidth/2)|0,(gl.drawingBufferHeight/2)|0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);
          const {geometries,triangles,textures}=c.stats();
          frames.push({triangles,geometries,textures,lost:gl.isContextLost(),gl:gl.getError(),px:Array.from(px),pitch:c.pitch});
        };
        const v=HanSurvey.landmark(c,idx);
        shot(v);
        const model=c.passes.cache.get(a)?.group.visible;
        if(pass){
          for(let j=1;j<6;j++)shot({...v,yaw:v.yaw+j*Math.PI/3});
          shot(HanSurvey.landmark(c,idx,true));
        }
        return {name:a.name,pass,model,frames};
      },i);
      if(r.pass){assert.ok(r.model,r.name);passCount++}
      for(const f of r.frames){
        assert.ok(!f.lost&&!f.gl&&f.triangles>0&&f.px[3]&&f.px.slice(0,3).some(i=>i>0),r.name);
        assert.ok(f.geometries<860&&f.textures<120&&Number.isFinite(f.pitch),r.name);
      }
      assert.deepEqual(errors,[]);
    }
    assert.equal(passCount,8);
    console.log('Rendered',spots,'views including',passCount,'passes and roads');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});

