// SPDX-License-Identifier: MPL-2.0
'use strict';
// Optional WebGL sweep through the same live city switcher used by the player.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {gameURL}=require('../tools/game-url.cjs');
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const p=await browser.newPage({viewport:{width:1080,height:680},reducedMotion:'reduce'});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.stack||e.message));
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180))});
    await p.goto(gameURL);
    await p.waitForSelector('body.playing #world.is3d');
    const all=await p.evaluate(()=>s.cities.map(c=>[c.name,c.f]));
    const seen=new Set();
    for(const faction of new Set(all.map(([,f])=>f).sort((a,b)=>a-b))){
      if(faction){
        for(const cmd of ['menu','new','faction:'+faction,'begin']){
          await p.locator('[data-live="'+cmd+'"]:visible').first().click();
        }
        await p.waitForFunction(f=>s.player===f,faction);
      }
      const count=all.filter(([,f])=>f===faction).length;
      for(let i=0;i<count;i++){
        if(i){
          const before=await p.evaluate(()=>s.selected);
          await p.keyboard.press('BracketRight');
          await p.waitForFunction(id=>s.selected!==id&&!document.querySelector('#atlas').hasAttribute('aria-busy'),before);
        }
        const r=await p.evaluate(()=>{
          const ctx=terrain.ctx,id=s.liveLand.cityId,city=s.cities[id];
          const press=key=>document.querySelector('[data-live="'+key+'"]').click();
          const gl=ctx.renderer.getContext(),px=new Uint8Array(4);
          const check=()=>{
            ctx.render(0);
            gl.readPixels(gl.drawingBufferWidth>>1,gl.drawingBufferHeight>>1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);
            return !!px[3]&&!gl.getError()&&!gl.isContextLost()&&ctx.stats().triangles>0;
          };
          const local=check();
          press('build');press('overview');
          const overview=check();
          const plots=!document.querySelector('#plots').hidden&&document.querySelector('#atlas').dataset.mode==='build';
          const free=+document.querySelector('.l-vacant b').textContent;
          press('vacant');const site=check();press('normal');
          const {geometries,textures}=ctx.stats();
          const groups=ctx.scene.children.filter(g=>g.name.endsWith('营造'));
          const held=[...ctx.cities.cache.values()].filter(c=>c.full).length;
          const plans=ctx.cities.plans.filter(q=>q.wards||q.streets).length;
          return {id,name:city.name,geometries,textures,held,plans,plots,free,local,overview,site,
            expected:s.liveLand.vacant.length,active:groups.map(g=>g.name),heap:Math.floor(performance.memory?.usedJSHeapSize/1048576)};
        });
        const tag=JSON.stringify(r);
        if(i%10===0||i===count-1)console.log(seen.size,tag);
        assert.deepEqual(errors,[]);
        assert.ok(!seen.has(r.id)&&all[r.id][1]===faction,tag);
        assert.ok(r.plots&&r.local&&r.site&&r.overview,tag);
        assert.equal(r.free,r.expected,tag);
        assert.deepEqual(r.active,[r.name+'营造']);
        assert.equal(r.plans,r.held,tag);
        assert.ok(r.geometries<880&&r.textures<125,tag);
        seen.add(r.id);
      }
    }
    assert.equal(seen.size,272);
    console.log('实测 272 座城关，城郊、城郭和补建定位渲染通过');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

