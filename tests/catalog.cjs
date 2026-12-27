// SPDX-License-Identifier: MPL-2.0

'use strict';
const {chromium}=require('playwright');
const {siteURL}=require('../tools/game-url.cjs');
const path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const root=path.join(__dirname,'..');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  for(const local of [false,true]){
   const p=await browser.newPage({viewport:{width:1490,height:973}});
   const errors=[];
   p.on('pageerror',e=>errors.push(String(e)));
   p.on('response',r=>{if(r.status()>=400)errors.push(r.url().slice(0,170))});
   p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,280))});
   p.on('request',r=>{if(local&&/^http/.test(r.url()))errors.push(r.url())});
   const base=local?pathToFileURL(path.join(root,'docs/城邑图录.html')).href:
     new URL('docs/城邑图录.html',siteURL).href;
   await p.goto(base);await p.waitForSelector('article');
   const cards=p.locator('article'),query=p.locator('#query');
   assert.equal(await cards.count(),272);
   await p.locator('#region').selectOption('司隶');
   assert.ok(await cards.count()>=2&&await cards.count()<100);
   await p.locator('#region').selectOption('');
   await p.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].slice(0,6).map(i=>i.decode()))});
   const photograph=async key=>{if(process.env.QA_IMAGES&&!local)await p.screenshot({path:path.join(process.env.QA_IMAGES,key+'.png')})};
   await photograph('atlasweb');
   await p.locator('button[data-tab=key]').click();
   assert.equal(await cards.count(),73);
   await p.locator('button[data-tab=sites]').click();
   assert.equal(await cards.count(),36);
   await query.fill('巫峡');assert.equal(await cards.count(),1);
   const morning=await cards.first().getByText('晨曦',{exact:true}).getAttribute('href');
   await p.locator('button[data-tab=cities]').click();
   await query.fill('苏州');assert.ok(await cards.count()>0);
   assert.match(await cards.first().textContent(),/吴郡/);
   await query.fill('安门');assert.ok(await cards.count()>0);
   const capital=cards.filter({hasText:'长安'}).first();
   await capital.locator('summary').click();
   await photograph('atlaskey');
   const link=await capital.locator('details').getByText('安门',{exact:true}).getAttribute('href');
   const map=await p.locator('#allMap').getAttribute('href');
   await p.setViewportSize({width:375,height:780});
   await query.fill('');
   assert.ok(await p.evaluate(()=>document.body.scrollWidth<=innerWidth));
   await photograph('atlasmobile');
   await p.setViewportSize({width:1320,height:814});
   await p.goto(link);await p.waitForSelector('body.playing.scenic');
   await p.waitForFunction(()=>!terrain.moving);
   assert.equal(await p.evaluate(()=>sightseeing.kind),'entry/1');
   const campaign=()=>p.evaluate(()=>localStorage.getItem('shanhe.chengdu.1'));
   const start=await campaign();
   await p.goto(morning);await p.waitForFunction(()=>sightseeing.spot===10);
   assert.equal(await p.evaluate(()=>terrain.ctx.lighting.light),1);
   await p.goto(map);await p.waitForFunction(()=>!sightseeing&&terrain.ctx.view.width>2800);
   assert.equal(await p.evaluate(()=>document.querySelector('.minimap').hidden),true);
   assert.equal(await campaign(),start);
   await p.keyboard.press('h');await p.waitForSelector('body.scenic');
   await p.keyboard.press('g');await p.waitForSelector('#cityQuery');
   await p.locator('#cityQuery').fill('安门');
   assert.match(await p.locator('#foundCities').innerText(),/长安/);
   await p.locator('#cityQuery').fill('长安 安门');
   assert.equal(await p.locator('#foundCities button').count(),1);
   await p.locator('#cityQuery').press('Enter');
   await p.waitForFunction(()=>sightseeing?.index===1&&sightseeing.kind==='entry/1');
   await p.keyboard.press('g');await p.waitForSelector('#cityQuery');
   await p.locator('#cityQuery').fill('铜雀台');
   await p.locator('#foundCities button').first().click();
   await p.waitForFunction(()=>sightseeing?.index===3&&sightseeing.kind.startsWith('platform/'));
   await p.keyboard.press('Escape');
   assert.equal(await campaign(),start);
   assert.deepEqual(errors,[]);
   console.log(local?'离线图录':'在线图录','地名、区域、缩略图、跳转、战役状态和移动端宽度检查通过');
   await p.close();
  }
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});

