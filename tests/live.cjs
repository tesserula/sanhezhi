// SPDX-License-Identifier: MPL-2.0
'use strict';
// Exercise the real Worker and pointer handling in the served and offline game.
const {chromium}=require('playwright');
const {gameURL}=require('../tools/game-url.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');

async function check(browser,{packed=false,touch=false,flat=false}={}){
  const base=packed?pathToFileURL(path.resolve(__dirname,'../山河志.html')).href:gameURL;
  const page=await browser.newPage({hasTouch:touch,viewport:touch?{width:390,height:844}:{width:1350,height:866}});
  require('./fast-clock.cjs')(page);
  page.setDefaultTimeout(20000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.stack||e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300))});
  if(flat)await page.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      return type==='webgl2'?null:get.call(this,type,...args);
    };
  });
  const control=k=>page.locator('[data-live="'+k+'"]').first();
  const click=k=>touch?control(k).tap():control(k).click();
  const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('shanhe.chengdu.1')));
  const toolsets={plan:[2,3,4,5],road:[29,1,30,31],civil:[11,12,13,14],farm:[7,15,6,16],trade:[17,18,19,20],military:[8,21,22,23,24],politics:[9,25,26,27,28]};
  const palette=async group=>{
    const view=await page.evaluate(()=>{
      const tabs=document.querySelector('#build-tabs'),panel=document.querySelector('#build-tools');
      const selected=tabs.querySelector('[aria-selected="true"]');
      const box=document.querySelector('#blueprint');
      return {
        labels:Array.from(tabs.children,t=>t.textContent),
        active:selected.id,controlled:selected.getAttribute('aria-controls')===panel.id&&panel.getAttribute('aria-labelledby')===selected.id,
        ids:Array.from(box.querySelectorAll('button'),b=>b.dataset.live),
        picked:Array.from(box.querySelectorAll('[aria-pressed="true"]'),b=>b.dataset.live),
        fits:box.scrollWidth<=box.clientWidth&&tabs.getBoundingClientRect().bottom<=panel.getBoundingClientRect().top
      };
    });
    assert.deepEqual(view,{labels:['规划','道路','民用','农桑','工商','军事','政治'],active:'build-'+group,controlled:true,
      ids:[0,...toolsets[group],10].map(i=>'tool:'+i),picked:['tool:0'],fits:true});
    assert.equal(await page.locator('#world.painting').count(),0);
  };
  const mode=async build=>{
    await page.waitForSelector('#atlas[data-mode="'+(build?'build':'normal')+'"]');
    assert.equal(await control('build').getAttribute('aria-pressed'),String(build));
    assert.equal(await control('normal').getAttribute('aria-pressed'),String(!build));
    assert.equal(await page.locator('#plots').isVisible(),build);
    assert.equal(await page.locator('#bottom').isVisible(),build);
    assert.equal(await control('vacant').isVisible(),build);
    assert.equal(await page.getByRole('tablist',{name:'建造分组'}).isVisible(),build);
    if(build)await palette('plan');
    else assert.equal(await page.locator('#blueprint button').count(),0);
    assert.equal(await page.locator('#world.painting').count(),0);
  };
  const xy=(x,y)=>page.evaluate(({x,y})=>{
    const r=document.querySelector('#atlas').getBoundingClientRect();
    if(!terrain?.active){
      const k=Math.min((r.width-22)/23,Math.max(75,r.height-225)/15);
      return [r.left+r.width/2+(x-11)*k,r.top+r.height/2-32+(y-7)*k];
    }
    const ctx=terrain.ctx,t=ctx.geo.towns[8],p=s.liveLand.point(x,y),a=p.x*.001,b=p.z*.001;
    const v=ctx.project(t.x+a*t.co+b*t.si,ctx.geo.surface(t.x,t.z)+s.liveLand.grade(x,y)*.001,t.z+b*t.co-a*t.si);
    return [r.left+v.x,r.top+v.y];
  },{x,y});
  const point=async(x,y)=>touch?page.touchscreen.tap(...await xy(x,y)):page.mouse.click(...await xy(x,y));
  const inner=async(site=false)=>{
    const coords=await page.evaluate(site=>{
      const r=document.querySelector('#atlas').getBoundingClientRect();
      const {x,z}=site?s.liveLand.vacant[site===2?1:0]:{x:-470.6,z:126.07};
      if(!terrain?.active){
        const k=Math.min((r.width-20)/1920,Math.max(75,r.height-225)/1240);
        return [r.left+r.width/2+(site?0:x*k),r.top+r.height/2-32+(site?0:z*k)];
      }
      const ctx=terrain.ctx,t=ctx.geo.towns[8];
      const p=ctx.project(t.x+.001*(x*t.co+z*t.si),ctx.geo.surface(t.x,t.z)+.00028,t.z+.001*(z*t.co-x*t.si));
      return [r.left+p.x,r.top+p.y];
    },site);
    if(touch)await page.touchscreen.tap(...coords);
    else await page.mouse.click(...coords);
  };
  const road=async()=>{
    await page.mouse.move(...await xy(11,11));
    await page.mouse.down();
    await page.mouse.move(...await xy(11,14),{steps:7});
  };
  const placed=(i,k)=>page.waitForFunction(([i,k])=>JSON.parse(localStorage.getItem('shanhe.chengdu.1')).grid[i]===k,[i,k]);
  await page.goto(base+'#live');
  await page.waitForSelector('body.playing');
  await mode(false);
  assert.equal(await page.evaluate(()=>!!terrain?.active),!flat);
  const initial=await read();
  await point(8,8);
  await page.waitForSelector('#dialog[open] .l-row');
  assert.equal(await page.locator('#dialog .l-row').count(),80);
  await page.keyboard.press('Escape');
  await page.waitForSelector('#dialog:not([open])',{state:'attached'});
  // Changing the construction group must not carry a demolition or cause a
  // purchase. The common actions stay put even with fewer items in the row.
  await click('build');await mode(true);
  const removeBox=await control('tool:10').boundingBox();
  await click('tool:10');await click('group:civil');await palette('civil');
  assert.match(await control('tool:11').innerText(),/60 金/);
  await click('tool:11');await click('group:trade');await palette('trade');
  await click('tool:19');await click('group:politics');await palette('politics');
  await click('tool:28');await click('group:farm');await palette('farm');
  assert.match(await control('tool:7').innerText(),/160 金/);
  await click('tool:7');await click('group:military');await palette('military');
  assert.deepEqual(await control('tool:10').boundingBox(),removeBox);
  assert.match(await control('tool:8').innerText(),/180 金/);
  await click('tool:8');
  assert.equal(await control('tool:8').getAttribute('aria-pressed'),'true');
  await click('group:plan');await palette('plan');
  if(!touch){
    await click('group:road');await click('tool:1');await road();
    await control('group:road').focus();
    await page.keyboard.press('ArrowRight');await page.mouse.up();
    await palette('civil');
    await page.keyboard.press('End');await palette('politics');
    await page.keyboard.press('ArrowRight');await palette('plan');
    await page.keyboard.press('ArrowLeft');await palette('politics');
    await page.keyboard.press('Home');await palette('plan');
  }
  await click('normal');await mode(false);
  assert.deepEqual(await read(),initial);
  if(touch){
    await point(7,12);
    await click('build');await mode(true);
    assert.equal(await page.locator('#blueprint').evaluate(el=>el.scrollWidth<=el.clientWidth),true);
    assert.deepEqual(await read(),initial);
    await click('tool:4');await point(7,12);await placed(283,4);
    await click('normal');await mode(false);
    await point(8,12);
    await click('build');await mode(true);
    assert.equal((await read()).gold,initial.gold);
    assert.deepEqual((await read()).civic.plots,[283]);
    await click('tool:10');await click('normal');await mode(false);
    await point(7,12);
    await page.waitForSelector('#dialog[open]');
    assert.equal((await read()).grid[283],4);
  }else{
    if(!flat){
      await road();await page.mouse.up();
      await click('local');
    }
    await page.keyboard.press('b');await mode(true);
    await click('group:road');await click('tool:1');await road();
    assert.match(await page.locator('#caption').innerText(),/144 米.*24 金/);
    await page.keyboard.press('Escape');await page.mouse.up();await mode(false);
    await click('build');await mode(true);
    await click('group:road');await click('tool:1');await road();
    await page.mouse.move(2,2);await page.mouse.up();
    await click('normal');await mode(false);
    assert.deepEqual(await read(),initial);
    await click('build');await click('group:road');await click('tool:1');await road();await page.mouse.up();
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('shanhe.chengdu.1')).roads.length===1);
    let branch=(await read()).roads[0];
    assert.equal(Math.round(Math.hypot(branch.b.x-branch.a.x,branch.b.z-branch.a.z)),144);
    assert.equal((await read()).gold,initial.gold);
    assert.equal(branch.order,true);
    await click('group:farm');await palette('farm');
    await click('tool:7');await point(10,12);await placed(286,7);
    await page.keyboard.press('b');await mode(false);
    await click('speed:8');
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('shanhe.chengdu.1')).day>=7);
    await click('speed:0');
    const complete=await read();
    assert.equal(complete.builds.length,0);
    assert.equal(complete.civic.plots.length,0);
    assert.equal((complete.civic.history[0]||complete.civic.account).spent,24+160);
    branch=complete.roads[0];
    assert.ok(!branch.order);
    await click('build');await click('tool:10');await click('tab:war');await mode(false);
    assert.equal((await read()).grid[286],7);
    if(!flat){
      await click('local');await click('build');await click('group:road');await click('tool:1');
      await page.keyboard.press('m');await mode(false);
      await page.waitForSelector('#atlas.faraway');
      assert.equal(await control('build').isVisible(),false);
      await page.keyboard.press('b');await mode(false);
      await click('local');await page.waitForSelector('#live-mode');await mode(false);
      await click('build');await mode(true);
      for(let i=0;i<4;i++)await click('out');
      await page.waitForSelector('#atlas.faraway');await mode(false);
      await click('local');await page.waitForSelector('#live-mode');
    }
    await click('build');await mode(true);await click('tool:10');
    await page.reload();await page.waitForSelector('body.playing');await mode(false);
    assert.deepEqual((await read()).roads,[branch]);
    if(packed){
      await click('build');await click('tool:10');
      await page.mouse.move(...await xy(11,14));await page.mouse.down();
      const supported=await page.evaluate(()=>{
        window.resetGPU=terrain.ctx.renderer.getContext().getExtension('WEBGL_lose_context');
        window.resetGPU?.loseContext();return !!window.resetGPU;
      });
      if(supported){
        await page.waitForSelector('body.no-volume');await mode(false);
        await page.mouse.up();await click('build');await mode(true);
        await page.evaluate(()=>window.resetGPU.restoreContext());
        await page.waitForSelector('body:not(.no-volume) #world.is3d');await mode(false);
        assert.deepEqual((await read()).roads,[branch]);
        console.log('切换兼容视图并恢复三维时，未完成的拆除已取消');
      }else{
        await page.keyboard.press('Escape');await page.mouse.up();
      }
    }
  }
  if(await page.locator('#dialog[open]').count())await page.keyboard.press('Escape');
  await click('local');await click('build');await mode(true);
  const startCamp=await read();
  await click('tool:5');await point(8,12);await placed(284,5);
  const camp=await read();
  assert.equal(camp.gold,startCamp.gold);
  assert.ok(camp.civic.plots.includes(284));
  assert.ok(!camp.builds.some(b=>b.i===284));
  await click('normal');
  await click('overview');await mode(false);
  const survey=await page.evaluate(()=>{
    const t=terrain?.active?terrain.ctx.geo.towns[8]:G.atlas.places[8];
    const recorded=HanCities.streetPlan(t,s.liveLand);
    const plan=terrain?.active?terrain.ctx.cities.plans[8]:recorded;
    const map=chengduPlanning(plan,s.liveLand);
    const houses=recorded.homes.map(h=>{
      const u=Math.abs(Math.sin(h.angle)),v=Math.abs(Math.cos(h.angle));
      return {x:h.x,z:h.z,w:h.w*v+h.d*u+2,d:h.d*v+h.w*u+2};
    });
    const obstacles=[...houses,...map.streets,...map.districts,...map.lots];
    const ok=map.lots.every(o=>{
      const x=o.x+Math.sin(o.side*Math.PI/2)*o.front,z=o.z+Math.cos(o.side*Math.PI/2)*o.front;
      const onStreet=map.streets.some(r=>Math.abs(x-r.x)<r.w*.5&&Math.abs(z-r.z)<r.d*.5);
      const empty=obstacles.every(r=>r===o||Math.abs(r.x-o.x)>=(r.w+o.w)/2||Math.abs(r.z-o.z)>=(r.d+o.d)/2);
      return empty&&onStreet&&map.pick(o.x,o.z)===o.id&&
        [1,-1].every(a=>[1,-1].every(b=>plan.inside(o.x+a*o.w/2,o.z+b*o.d/2)));
    });
    return {ok,equal:JSON.stringify(recorded.wards)===JSON.stringify(plan.wards),count:map.wards.length,streets:map.streets.length};
  });
  assert.deepEqual(survey,{ok:true,equal:true,count:211,streets:45});
  const before=await read();
  await click('build');await mode(true);
  assert.match(await control('vacant').innerText(),/12/);
  await click('tool:10');await inner();
  await page.waitForFunction(()=>document.querySelector('#toasts').innerText.includes('不能拆除'));
  assert.deepEqual(await read(),before);
  await click('tool:0');await inner();
  await page.waitForSelector('#dialog[open]');
  assert.match(await page.locator('#dialog').innerText(),/西市/);
  await page.keyboard.press('Escape');
  await click('tool:2');await click('vacant');await inner(true);
  await page.waitForSelector('#dialog[open] .warn');
  assert.match(await page.locator('#dialog .warn').innerText(),/开工前可免费撤回.*不可拆改/);
  await page.keyboard.press('Escape');
  assert.deepEqual(await read(),before);
  await inner(true);await click('infill:345');
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('shanhe.chengdu.1')).infill[0]===2);
  const built=await read();
  assert.equal(built.gold,before.gold);
  assert.ok(built.civic.plots.includes(345));
  assert.deepEqual(built.grid,before.grid);
  assert.match(await control('vacant').innerText(),/11/);
  await click('tool:10');await inner(true);
  assert.deepEqual(await read(),built);
  await click('normal');await mode(false);
  await page.reload();await page.waitForSelector('body.playing');await mode(false);
  assert.deepEqual(await read(),built);
  if(touch){
    // On short landscape screens the second toolbar row must leave the
    // east gate accessible for the road endpoint.
    await page.setViewportSize({width:720,height:375});
    await page.waitForFunction(()=>document.querySelector('#atlas').clientHeight<375);
    await click('local');await click('build');await mode(true);
    await click('group:road');await click('tool:1');
    assert.equal(await page.evaluate(([x,y])=>document.querySelector('#world').contains(
      document.elementFromPoint(x,y)),await xy(11,14)),true);
    await click('group:civil');await palette('civil');
    await click('group:military');await palette('military');
    await click('normal');await mode(false);
    assert.deepEqual(await read(),built);
  }else{
    await click('help');
    assert.deepEqual(await page.locator('#dialog[open] .l-row strong').allTextContents(),
      ['安居区、商贸区、农桑区、军屯区','乡道、街道、驿道、驰道','水井、医舍、义仓、学舍','陂渠、碓坊、粮仓、桑园',
       '市亭、邸店、锦坊、驿站','教场、军械所、马厩、望楼、军仓','乡亭、县署、户曹、工曹、招贤馆']);
    await page.keyboard.press('Escape');
    await click('build');await click('group:military');
    await control('group:military').focus();
    for(const speed of [1,0]){
      await page.keyboard.press('Space');
      await page.waitForSelector('[data-live="speed:'+speed+'"].active');
      await palette('military');
    }
  }
  // Use ordinary construction clicks, including a protected urban county
  // office. No privileged Worker commands or save editing in this scenario.
  if(touch){
    await page.setViewportSize({width:390,height:844});
    await page.waitForFunction(()=>document.querySelector('#atlas').clientHeight>480);
  }
  await click('normal');await click('local');await click('tab:affairs');
  assert.equal(await control('policy:1').isDisabled(),true);
  await click('build');
  const buildAt=async(group,k,x,y)=>{
    await click('group:'+group);await click('tool:'+k);
    assert.equal(await control('tool:'+k).getAttribute('aria-pressed'),'true');
    assert.ok(await page.locator('.l-profile .model').isVisible());
    await point(x,y);await placed(x+23*y,k);
  };
  await buildAt('civil',11,9,12);
  await buildAt('farm',16,15,6);
  await buildAt('trade',17,17,6);
  await buildAt('trade',19,16,6);
  await buildAt('military',22,18,6);
  await buildAt('politics',27,13,12);
  await buildAt('politics',28,12,12);
  await click('tool:25');await click('vacant');await inner(2);
  await page.waitForSelector('#dialog[open] .warn');
  assert.match(await page.locator('#dialog').innerText(),/县署/);
  assert.match(await page.locator('#dialog').innerText(),/8 日/);
  await click('infill:346');
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('shanhe.chengdu.1')).infill[1]===25);
  assert.match(await control('tool:25').innerText(),/已达上限/);
  await click('normal');await click('local');
  // A larger budget and two crews can finish the district before the
  // first campaign battle interrupts the strategic clock.
  await page.keyboard.press('v');await click('c-auto:0');await click('c-works:3');
  await click('c-enact:0');await click('speed:8');
  // A zone may wait indefinitely for a need. Wait for the eight named
  // public projects to be funded and completed, across several budgets.
  await page.waitForFunction(()=>{
    const save=JSON.parse(localStorage.getItem('shanhe.chengdu.1'));
    return !save.builds.length&&save.civic.plots.every(i=>[283,284,345].includes(i));
  },null,{timeout:40000});
  await click('speed:0');
  await page.waitForSelector('[data-live="speed:0"].active');
  await click('build');await click('group:trade');
  assert.match(await control('tool:19').innerText(),/176 金/);
  await click('normal');await click('tab:affairs');
  await click('policy:1');
  await page.waitForSelector('[data-live="policy:1"][aria-pressed="true"]');
  const treasury=(await read()).gold;
  await click('appoint');await page.waitForSelector('#dialog[open] .l-officer');
  assert.equal(await page.locator('.l-officer').count(),3);
  await click('advisor:2');
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('shanhe.chengdu.1')).advisor===2);
  const officials=await read();
  assert.equal(officials.policy,1);
  assert.equal(officials.gold,treasury-60);
  await click('ledger');await page.waitForSelector('#dialog[open] .l-accounts');
  assert.match(await page.locator('.l-accounts').innerText(),/20 金 \/ 匹/);
  await click('record:25');
  assert.match(await page.locator('#dialog').innerText(),/政治 · 县署/);
  await click('affairs');
  await page.reload();await page.waitForSelector('body.playing');await mode(false);
  assert.deepEqual(await read(),officials);
  await click('tab:affairs');
  assert.equal(await control('policy:1').getAttribute('aria-pressed'),'true');
  assert.match(await page.locator('#city').innerText(),/锦官/);
  assert.deepEqual(errors,[]);
  console.log(packed?'离线版':'本机服务',flat?'兼容视图':'三维地图',touch?'触屏':'键鼠','七组营造、城内补建禁拆、调赋任贤及读档检查通过');
  await page.close();
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    await check(browser);
    await check(browser,{packed:true});
    await check(browser,{touch:true});
    await check(browser,{flat:true});
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
