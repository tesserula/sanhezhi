// SPDX-License-Identifier: MPL-2.0
'use strict';
// Use the game's actual camera, pointer handlers and Worker. Each scenario
// starts in its own browser context. No campaign or storage writes via JS.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const base=process.env.GAME_URL||'http://127.0.0.1:4173/';
const shots=process.env.ROAD_SHOTS;

async function play(browser,scenario){
  const touch=scenario==='touch',flat=scenario==='flat';
  const p=await browser.newPage({hasTouch:touch,reducedMotion:'reduce',
    viewport:touch?{width:390,height:844}:flat?{width:1350,height:866}:{width:1440,height:900}});
  require('./fast-clock.cjs')(p);
  const errors=[];
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)});
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180))});
  p.setDefaultTimeout(12000);
  if(flat)await p.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(t,...args){return t==='webgl2'?null:get.call(this,t,...args)};
  });
  const ctl=k=>p.locator('[data-live="'+k+'"]').first();
  const click=k=>touch?ctl(k).tap():ctl(k).click();
  const read=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('shanhe.chengdu.1')));
  const wait=(key,n)=>p.waitForFunction(([key,n])=>JSON.parse(localStorage.getItem('shanhe.chengdu.1'))[key].length===n,[key,n]);
  const advance=async(days)=>{
    const before=await read();
    await click('speed:8');
    await p.waitForFunction(day=>JSON.parse(localStorage.getItem('shanhe.chengdu.1')).day>=day,before.day+days);
    await click('speed:0');
    await p.waitForSelector('[data-live="speed:0"].active');
  };
  const caption=()=>p.locator('#caption').innerText();
  const shot=async name=>{
    if(!shots)return;
    await p.waitForTimeout(260);
    await p.locator('#toasts.show').waitFor({state:'hidden'});
    await p.screenshot({path:path.join(shots,name+'.jpg'),quality:92});
  };
  const camera=async(x,z,width,elevation=1,yaw=0)=>p.evaluate(([x,z,width,elevation,yaw])=>{
    const ctx=terrain.ctx,t=ctx.geo.towns[8];
    terrain.glide({x:t.x+(x*t.co+z*t.si)*.001,z:t.z+(z*t.co-x*t.si)*.001,width,elevation,yaw:t.angle+yaw},0);
    ctx.render(0);
  },[x,z,width,elevation,yaw]);
  const xy=point=>p.evaluate(([x,z])=>{
    const r=atlas.getBoundingClientRect();
    if(!terrain?.active){
      const k=Math.min((r.width-22)/23,(r.height-225)/15);
      return [r.x+r.width/2+(x-11)*k,r.y+r.height/2-32+(z-7)*k];
    }
    const ctx=terrain.ctx,t=ctx.geo.towns[8];
    const u=t.x+(x*t.co+z*t.si)*.001,v=t.z+(z*t.co-x*t.si)*.001;
    const q=ctx.project(u,ctx.geo.surface(u,v),v);return [r.x+q.x,r.y+q.y];
  },point);
  const move=async point=>p.mouse.move(...await xy(point));
  const tap=async point=>{
    const hit=await xy(point);
    assert.ok(await p.evaluate(([x,y])=>world.contains(document.elementFromPoint(x,y)),hit),'落点被遮挡 '+point);
    if(touch)await p.touchscreen.tap(...hit);else await p.mouse.click(...hit);
  };
  const drag=async(a,b,name)=>{
    await move(a);await p.mouse.down();await p.mouse.move(...await xy(b),{steps:9});
    if(name)await shot(name);
    const hint=await caption();await p.mouse.up();return hint;
  };
  const a=[-690,-2020],turn=[-565,-2258],end=[-361,-2052];
  try{
    await p.goto(scenario==='link'?pathToFileURL(path.resolve(__dirname,'../山河志.html')).href:base);
    await p.waitForSelector(flat?'body.playing.no-volume':'body.playing #world.is3d');
    await p.evaluate(()=>document.fonts.ready);
    const initial=await read();
    if(!flat)await camera(touch?-594:-537,-2020,touch?.67:.756);
    if(scenario==='arc'){
      await tap(a);await p.waitForSelector('#dialog[open]');
      assert.match(await p.locator('#dialog').innerText(),/官道.*成都.*汶山/);
      await p.keyboard.press('Escape');
    }
    await click('build');
    assert.equal(await ctl('tool:1').count(),0);
    await click('group:road');
    assert.deepEqual(await p.locator('#build-tools button').evaluateAll(list=>list.map(b=>b.getAttribute('aria-label'))),
      ['乡道','街道','驿道','驰道']);
    for(const [k,w,r] of [[29,4,.75],[1,9,1],[30,12,1.3],[31,16,1.6]]){
      assert.ok((await ctl('tool:'+k).innerText()).includes(w+'米 · '+r+'×'));
    }
    if(scenario==='arc'){
      await p.mouse.move(1,1);await shot('官道与路种');
      await click('tool:10');await tap(a);assert.deepEqual(await read(),initial);
      await click('tool:1');await click('road:arc');await tap(a);await tap(turn);
      await p.keyboard.press('Backspace');await move(turn);
      assert.match(await caption(),/转向点/);
      await tap(turn);await move(end);assert.match(await caption(),/弧线 414 米.*69 金/);
      await shot('弧线修路');await tap(end);await wait('roads',1);
      assert.equal((await read()).gold,initial.gold);
      assert.equal((await read()).roads[0].order,true);
      await click('group:plan');assert.equal(await p.locator('#road-tools').isVisible(),false);
      await click('tool:2');await tap([-465,-1860]);
      assert.equal((await read()).builds.length,0);
      assert.match(await drag([-681,-2091],[-376,-2107],'沿弯道划区'),/安居区 × 8/);await wait('parcels',8);
      await click('normal');await advance(7);
      assert.ok(!(await read()).roads[0].order);
      await click('build');await click('group:civil');await click('tool:11');await move([-540,-2100]);
      await p.waitForFunction(()=>document.querySelector('#caption').textContent.includes('可多供'));
      await shot('沿路供水');
      await click('group:plan');await click('tool:3');
      assert.match(await drag([-633,-2055],[-415,-2061]),/商贸区 × 6/);await wait('parcels',14);
      await click('normal');await advance(10);
      await camera(-531,-2117,.526,.76);await p.mouse.move(1,1);await shot('弧路街景');
      const built=await read();
      await p.reload();await p.waitForSelector('body.playing #world.is3d');
      assert.deepEqual((await read()).roads,built.roads);assert.deepEqual((await read()).parcels,built.parcels);
      await camera(-537,-2020,.756);
      const r=built.roads[0],mid=['x','z'].map(k=>(r.a[k]+r.b[k]+2*r.controls[0][k])/4);
      await tap(mid);await p.waitForSelector('#dialog[open]');
      assert.match(await p.locator('#dialog').innerText(),/414 米/);await p.keyboard.press('Escape');
      await click('build');await click('tool:10');await tap(mid);
      await p.waitForFunction(()=>JSON.parse(localStorage.getItem('shanhe.chengdu.1')).civic.removals.length);
      const planned=await read();
      await p.keyboard.press('v');await click('c-tab:land');
      assert.match(await ctl('c-road:0').getAttribute('aria-label'),/道路 1/);
      await click('c-road:0');await p.waitForSelector('#dialog',{state:'hidden'});
      assert.deepEqual(await read(),planned);
      await click('speed:8');await wait('roads',0);await click('speed:0');
      assert.equal((await read()).parcels.length,14);
    }else if(scenario==='grades'){
      // Build equal-length branches perpendicular to the Chengdu–Wenshan highway.
      const origin=[-689.392,-2020.347],u=[-.4957,-.8685],angle=.519;
      const at=(s,t=0)=>[origin[0]+u[0]*s-u[1]*t,origin[1]+u[1]*s+u[0]*t];
      await camera(...at(-12,137),.554,1.03,angle);
      const kinds=[[29,105,4],[1,35,8],[30,-35,14],[31,-105,22]];
      let n=0,cost=0;
      for(const [k,s,rate] of kinds){
        await click('tool:'+k);
        const hint=await drag(at(s),at(s,270));
        assert.match(hint,/直线 270 米/);
        await wait('roads',++n);
        const save=await read();
        assert.equal(save.roads.at(-1).k,k);
        cost+=Math.round(270*rate/48);
        assert.equal(save.gold,initial.gold);
        assert.equal(save.roads.at(-1).order,true);
      }
      await advance(9);
      const finished=await read();
      assert.equal((finished.civic.history[0]||finished.civic.account).spent,cost);
      assert.ok(finished.roads.every(r=>!r.order));
      await click('normal');await p.mouse.move(1,1);
      await camera(...at(-12,137),.485,1.25,angle+.045);await shot('四种路面');
      await camera(...at(-12,137),.554,1.03,angle);
      await click('build');await click('group:road');await p.mouse.move(1,1);await shot('道路对照');
      await click('normal');await tap(at(-105,155));await p.waitForSelector('#dialog[open]');
      assert.match(await p.locator('#dialog').innerText(),/驰道[\s\S]*16 米[\s\S]*1\.6 倍[\s\S]*270 米/);
      await p.keyboard.press('Escape');
      await click('build');
    }else if(scenario==='chain'){
      // Start on a highway, turn once and finish the chain. The second
      // road must use the exact first endpoint, even across a Worker reply.
      await p.keyboard.press('1');
      assert.equal(await ctl('tool:29').getAttribute('aria-pressed'),'true');
      await click('road:chain');
      await tap(a);await tap([-535,-2020]);await wait('roads',1);
      await tap([-535,-2144]);await wait('roads',2);
      const [first,second]=(await read()).roads;
      assert.deepEqual(second.a,first.b);
      await click('road:undo');
      assert.ok(await ctl('road:undo').isDisabled());
      await click('road:chain');await click('road:magnet');
      // This third road starts inside the snap radius, but leaves a small gap.
      await drag([-614,-2015],[-614,-1910]);await wait('roads',3);
      assert.ok((await read()).roads[2].a.z>-2017);
      const inspect=async message=>{
        await click('tool:0');await tap([-614,-1930]);await p.waitForSelector('#dialog[open]');
        assert.match(await p.locator('#dialog').innerText(),message);
        await p.keyboard.press('Escape');
      };
      await inspect(/尚未开工/);
      await advance(5);
      await inspect(/尚未连通/);
      // A faster street from the existing network crosses that third road.
      await click('tool:30');await click('road:magnet');
      await drag([-535,-2016],[-664,-1918]);await wait('roads',4);
      const bridge=(await read()).roads[3];
      assert.equal(bridge.k,30);assert.deepEqual(bridge.a,first.b);
      await advance(3);
      await inspect(/已接入路网/);
    }else if(scenario==='link'){
      await click('tool:31');await click('road:link');
      await tap([-416,-2030]);assert.deepEqual(await read(),initial);
      assert.match(await drag(a,[-291,-2142],'官道连接线'),/连接线.*米/);
      await wait('roads',1);
      const r=(await read()).roads[0];assert.equal(r.k,31);assert.equal(r.controls.length,2);
    }else if(scenario==='touch'){
      await click('tool:30');await click('road:arc');await tap(a);await tap(turn);await tap(end);await wait('roads',1);
      const r=(await read()).roads[0];assert.equal(r.k,30);assert.equal(r.mode,'arc');
      await shot('手机修路');
    }else if(scenario==='flat'){
      await click('tool:29');await click('road:arc');
      await tap([6,3]);await tap([9,1.5]);await tap([13,3]);await wait('roads',1);
      assert.equal((await read()).roads[0].k,29);
    }else if(scenario==='free'){
      await click('tool:1');await click('road:free');await tap(a);await tap(turn);
      await tap([-479,-2130]);await wait('roads',1);await tap([-462,-1970]);await wait('roads',2);
      await move([-339,-1950]);await shot('连续曲线');await tap([-339,-1950]);await wait('roads',3);
      await p.mouse.click(...await xy([-440,-2100]),{button:'right'});
      assert.equal(await ctl('road:undo').isDisabled(),true);
      for(const r of (await read()).roads)assert.equal(r.mode,'free');
    }
    await click('normal');
    assert.equal(await p.locator('#road-tools').isVisible(),false);
    assert.deepEqual(errors,[]);
    console.log(scenario,'道路、鼠标/触屏操作与存档通过');
  }catch(e){
    console.error(scenario,await caption().catch(()=>''),await p.locator('#toasts').textContent().catch(()=>''));
    await shot('failed-'+scenario);throw e;
  }finally{await p.close()}
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    for(const mode of ['arc','grades','chain','link','free','touch','flat'])if(!process.env.MODE||mode===process.env.MODE)await play(browser,mode);
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
