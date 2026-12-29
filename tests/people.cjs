// SPDX-License-Identifier: MPL-2.0
// Inspect the meshes submitted by the live street, not a stand-alone viewer.
'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {gameURL}=require('../tools/game-url.cjs');

async function check(browser,touch){
  const page=await browser.newPage({viewport:touch?{width:390,height:844}:{width:1440,height:810},
    isMobile:touch,hasTouch:touch,deviceScaleFactor:touch?2:1,reducedMotion:'reduce'});
  const errors=[],loads=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,560))});
  page.on('response',r=>{
    if(r.status()>=400)errors.push([r.status(),r.url()]);
    if(/^https?:.*\/assets\/town_/.test(r.url()))loads.push(r.url().split('/').pop());
  });
  async function visit(hash){
    await page.goto(gameURL+'#'+hash);
    await page.waitForSelector('body.playing.scenic:not(.launching) #world.is3d');
    await page.waitForFunction(()=>sightseeing&&!terrain.moving);
    return page.evaluate(()=>{
      const c=terrain.ctx,gl=c.renderer.getContext();
      const times=[7.12,7.31],cast=new Set(),detail=new Set();
      let people=0,umbrellas=0,shadows=0,gear=0,changing=0;
      const scans=new Map();
      for(const t of times){
        c.render(t);
        c.scene.traverseVisible(o=>{
          if(!o.isInstancedMesh||!o.name.startsWith('行人 · ')||!o.count)return;
          const old=scans.get(o);
          if(old&&old!==o.instanceMatrix.array[12])changing++;
          scans.set(o,o.instanceMatrix.array[12]);
          if(o.geometry.name==='足影'){shadows+=o.count;return}
          if(o.material.name==='市井 · prop'){
            if(o.geometry.name.startsWith('竹伞'))umbrellas+=o.count;
            else gear+=o.count;
            return;
          }
          const owner=c.models.find(a=>a.meshes.includes(o.geometry));
          if(!owner)throw Error('未注册的角色网格 '+o.name);
          const level=owner.meshes.indexOf(o.geometry);
          if(level<2){
            if(o.material.map!==c.tex['town_'+owner.key]||o.material.normalMap!==c.tex['town_'+owner.key+'_surface'])
              throw Error('近景贴图与人物不符 '+o.name);
          }else if(!o.geometry.attributes.pigment)throw Error('远景缺少顶点色 '+o.name);
          cast.add(owner.key);detail.add(level);people+=o.count;
          if(!o.instanceMatrix.array.subarray(0,o.count*16).every(Number.isFinite))throw Error('无效姿态');
        });
      }
      const sizes=HanTownsfolk.maps.map(name=>{
        const t=c.tex[name],isNormal=name.endsWith('_surface');
        if(!t.image||t.flipY||t.colorSpace!==(isNormal?THREE.NoColorSpace:THREE.SRGBColorSpace))throw Error('材质解码错误 '+name);
        return t.image.width;
      });
      return {cast:cast.size,people,shadows,gear,umbrellas,detail:[...detail],changing,sizes,
        valid:!gl.isContextLost()&&!gl.getError()&&!c.uniforms.mirrorPass.value,
        coarse:matchMedia('(pointer: coarse)').matches,wet:c.uniforms.localAir.value.y};
    });
  }
  try{
    const first=await visit('成都/街头/白昼/晴');
    assert.deepEqual(errors,[]);
    assert.ok(first.valid&&first.people>8&&first.shadows>0&&first.gear>0&&first.changing>0,JSON.stringify(first));
    assert.equal(first.umbrellas,0);
    assert.ok(first.detail.includes(0)&&first.detail.length>=2);
    if(!touch)assert.equal(first.cast,8);
    if(touch)assert.ok(first.coarse&&first.sizes.every((n,i)=>n===(i%2?512:1024)));
    if(gameURL.startsWith('file:'))assert.equal(loads.length,0);
    else{
      assert.equal(loads.length,18);
      assert.equal(new Set(loads).size,18);
      assert.ok(loads.includes('town_mesh.bin')&&!loads.includes('town_faces.webp'));
    }
    const received=loads.length;
    const change=async kind=>{
      await page.locator('#sight .street-views [data-act="view:'+kind+'"]').click();
      await page.waitForFunction(k=>sightseeing.kind===k&&!terrain.moving,kind);
    };
    // Return from the walking probes to the actual reduced-motion clock
    // before choosing which conversation the camera will frame.
    await page.evaluate(()=>terrain.ctx.render(0));
    await change('talk');
    const speaking=await page.evaluate(()=>{
      const c=terrain.ctx;
      for(const t of [0,.58,1.37,2.28]){
        c.render(t);
        let active=false;
        c.scene.traverseVisible(m=>{
          if(!m.isInstancedMesh||!c.models.some(o=>o.meshes[0]===m.geometry))return;
          for(let i=0;i<m.count;i++)if(m.instanceColor.getZ(i)%1>.02)active=true;
        });
        if(active)return true;
      }
      return false;
    });
    assert.ok(speaking,'街谈近景应有开口说话的行人');
    await change('counter');
    const checkout=()=>page.evaluate(()=>{
      const c=terrain.ctx;
      return [3.1,7.3].map(time=>{
        c.render(time);
        const rows={};
        c.scene.traverseVisible(m=>{
          if(!m.isInstancedMesh||m.material.name!=='市井 · prop'||!m.geometry.name.endsWith(' · 0'))return;
          const name=m.geometry.name.split(' · ')[0];
          for(let i=0;i<m.count;i++)(rows[name]??=[]).push(m.instanceColor.getX(i));
        });
        return rows;
      });
    });
    async function trade(item){
      const [pay,collect]=await checkout();
      assert.ok(pay['钱串']?.some(row=>pay['提篮']?.includes(row)),JSON.stringify(pay));
      assert.ok(collect[item]?.some(row=>collect['提篮']?.includes(row)),JSON.stringify(collect));
    }
    await trade('布囊');
    await change('street');
    for(const [town,item] of [['吉野里','布囊'],['楼兰','陶壶'],['秣菟罗','绢卷']]){
      const bazaar=await visit(town+'/街谈/白昼/晴');
      assert.ok(bazaar.valid&&bazaar.people>2&&bazaar.changing,JSON.stringify(bazaar));
      await change('counter');
      await trade(item);
      await change('people');
    }
    const rain=await visit('成都/街头/白昼/大雨');
    assert.ok(rain.valid&&rain.wet>.6&&rain.umbrellas>0,JSON.stringify(rain));
    const quay=await visit('港口/江陵港/栈桥/晨曦');
    assert.ok(quay.valid&&quay.gear>0&&quay.people>0,JSON.stringify(quay));
    const again=await visit('成都/街头/白昼/晴');
    assert.equal(again.cast,first.cast);
    assert.equal(received,loads.length);
    assert.deepEqual(errors,[]);
    console.log(touch?'触屏':'桌面','街头 '+first.cast+' 种人物，贴图 '+first.sizes.slice(0,2).join(' / ')+
      '，街谈、四地摊前钱货交接、晴雨切换、码头持物与返回时资源复用通过');
  }finally{await page.close()}
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{await check(browser,false);await check(browser,true)}
  finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
