// SPDX-License-Identifier: MPL-2.0
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const game=require('../src/game.js');
const id=name=>game.atlas.places.find(c=>c.name===name).id;
const url=process.env.GAME_URL||'http://127.0.0.1:4173/';
async function check(browser,flat){
  const p=await browser.newPage({viewport:{width:1360,height:814},reducedMotion:'reduce'});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.stack));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,400))});
  p.setDefaultTimeout(15000);
  if(flat)await p.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(name,...rest){
      return name==='webgl2'?null:get.call(this,name,...rest);
    };
  });
  try{
    const click=key=>p.locator('[data-live="'+key+'"]:visible').first().click();
    const arrive=name=>p.waitForFunction(i=>s.liveLand?.cityId===i&&!atlas.hasAttribute('aria-busy')&&
      document.body.classList.contains('playing'),id(name));
    const start=async name=>{
      await click('menu');await click('new');
      await click('faction:'+game.factions.findIndex(f=>f.home===id(name)));
      assert.ok(await p.evaluate(()=>{
        const c=document.querySelector('#r-preview'),g=c.getContext('2d');
        const a=g.getImageData(0,0,c.width,c.height).data;
        let n=0;
        for(let i=0;i<a.length;i+=4)if(a[i]===255&&a[i+1]===222&&a[i+2]===129)n++;
        return n>50;
      }),name+' 首府标记');
      await click('begin');await arrive(name);
    };
    await p.goto(url);await arrive('成都');
    await click('roster');
    for(const [key,count] of [['西域与中亚',9],['印度及周边',11],['中东',11]]){
      await p.selectOption('#realm-filter select',key);
      assert.equal(await p.locator('#realm-cities button').count(),count,key);
    }
    await p.fill('#realm-search','伊拉克');
    assert.equal(await p.locator('#realm-cities button').count(),2);
    await click('select:'+id('泰西封'));
    await p.waitForSelector('#realm-bar:visible');
    if(flat){
      const mark=await p.locator('#towns .town').nth(id('泰西封')).evaluate(e=>[parseFloat(e.style.left),parseFloat(e.style.top)]);
      assert.ok(mark.every(x=>x>0&&x<100));
    }else{
      await p.waitForFunction(()=>terrain.ctx.view.x<-3200);
    }
    await start('泰西封');
    await click('tab:war');await click('send');
    await p.selectOption('#to',String(id('哈特拉')));
    await click('march');
    await p.waitForFunction(()=>s.routes?.length===1);
    await click('menu');await click('save');
    await p.waitForSelector('#dialog[open]',{state:'hidden'});
    await start('秣菟罗');
    await click('roster');await click('enter:'+id('华氏城'));await arrive('华氏城');
    await click('menu');await click('load');await click('restore');await arrive('泰西封');
    assert.deepEqual(await p.evaluate(()=>s.routes.map(m=>[m.from,m.to])),[[id('泰西封'),id('哈特拉')]]);
    if(!flat)for(const key of ['交河/河洲台堡','毗提舍/桑奇式塔门','泰西封/安息王庭','帕尔米拉/绿洲大柱廊','秣菟罗/锦棉市']){
      await p.evaluate(value=>location.hash=value,key);
      await p.waitForFunction(label=>document.querySelector('#sight')?.innerText.includes(label)&&terrain.ctx.view.width<.25,key.split('/')[1]);
      const report=await p.evaluate(()=>{
        const c=terrain.ctx;
        c.render(0);
        return [c.geo.station.name,c.renderer.getContext().getError(),c.stats().triangles>0];
      });
      assert.deepEqual(report,[key.split('/')[0],0,true]);
    }
    assert.deepEqual(errors,[]);
    console.log((flat?'二维':'三维')+'西域、印度、中东区域筛选，安息调兵、天竺换城和跨局恢复通过');
  }finally{await p.close()}
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{await check(browser,false);await check(browser,true)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
