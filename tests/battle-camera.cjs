// SPDX-License-Identifier: MPL-2.0
'use strict';
// Exercise the real renderer, pointer capture and drill. Instrument only
// the test page so we can distinguish a camera gesture from a sent order.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const url=process.env.GAME_URL||'http://127.0.0.1:4173/';
const nearly=(a,b,e=.001)=>assert.ok(Math.abs(a-b)<e,a+' ≠ '+b);

async function check(browser){
  const page=await browser.newPage({viewport:{width:1280,height:800},hasTouch:true});
  page.setDefaultTimeout(20000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/src/main.js',async route=>{
    const response=await route.fetch();
    await route.fulfill({response,body:`
      (()=>{
        const field=createBattlefield,ui=liveBattleUI;
        window.orders=[];
        window.createBattlefield=(...args)=>window.field=field(...args);
        window.liveBattleUI=options=>ui({...options,post(type,order){
          if(type==='battle')orders.push(order);
          return options.post(type,order);
        }});
      })();\n`+await response.text()});
  });
  await page.goto(url+'#演武');
  await page.locator('#battlefield').waitFor();
  const mouse=page.mouse,k=page.keyboard,cmd=id=>page.locator('[data-battle-command="'+id+'"]');
  const frames=(n=2)=>page.evaluate(n=>new Promise(done=>{
    function next(){if(--n<=0)done();else requestAnimationFrame(next)}
    requestAnimationFrame(next);
  }),n);
  const view=async()=>{
    await frames();
    return page.evaluate(()=>({...field.overview,following:field.tracking}));
  };
  const orders=()=>page.evaluate(()=>orders.splice(0));
  const drag=async(x0,y0,x,y,button='left',steps=6)=>{
    await mouse.move(x0,y0);await mouse.down({button});
    await mouse.move(x,y,{steps});await mouse.up({button});
  };
  const position=(x,y)=>page.evaluate(([x,y])=>field.project(x,y,0),[x,y]);
  const centre=async element=>{
    const b=await element.boundingBox();assert.ok(b);
    return [b.x+b.width*.5,b.y+b.height*.5];
  };
  const home=async()=>{await k.press('Home');return view()};
  const near=await view();
  assert.equal(near.following,'a3');
  await cmd('closer').click();await frames(20);
  assert.ok((await view()).dist<near.dist);
  await cmd('farther').click();await frames(20);
  nearly((await view()).dist,near.dist,.01);
  await mouse.move(...await centre(cmd('farther')));await mouse.down();
  await page.waitForFunction(d=>field.distance>d*1.8,near.dist);await mouse.up();
  const pulled=await view();await frames(4);
  nearly((await view()).dist,pulled.dist);
  await cmd('reorient').click();
  await drag(485,425,741,349);
  const turned=await view();
  assert.ok(turned.yaw<near.yaw-1&&turned.pitch>near.pitch+.1);
  assert.equal(turned.following,'a3');
  await cmd('reorient').click();nearly((await view()).yaw,near.yaw);
  const [cx,cy]=await centre(cmd('reorient'));
  await drag(cx,cy,cx-160,cy-40);
  assert.ok((await view()).yaw>near.yaw+.55);
  await cmd('free').click();
  const free=await view();
  assert.equal(free.following,null);nearly(free.dist,near.dist);
  await drag(600,380,712,433);
  const moved=await view();
  assert.ok(Math.hypot(free.x-moved.x,free.y-moved.y)>.03);
  const wide=await home();
  const p=await page.evaluate(()=>field.point(765,513));
  assert.ok(p);
  await drag(765,513,997,582);
  const after=await position(p.x,p.y);
  nearly(after.x,997,2);nearly(after.y,582,2);
  await k.down('Shift');await drag(600,460,798,384);await k.up('Shift');
  const rotated=await view();
  assert.ok(rotated.yaw<wide.yaw-.8&&rotated.pitch>wide.pitch+.1);
  await home();
  // Slow motion, starting exactly on an enemy. No individual sample clears
  // the click threshold, and the pointer ends on the same unit.
  const banner=page.locator('[data-battle-banner=d0]');
  const [bx,by]=await centre(banner);
  await drag(bx,by,bx+12,by,'right',12);
  assert.ok((await view()).yaw<wide.yaw-.04);
  assert.deepEqual(await orders(),[]);
  await home();
  await mouse.click(...await centre(banner),{button:'right'});
  assert.equal((await orders())[0]?.command,'attack');
  await drag(...await centre(banner),780,385);
  assert.deepEqual(await orders(),[]);
  await home();
  await mouse.move(925,525);
  const beforeZoom=await page.evaluate(()=>field.point(925,525));
  await mouse.wheel(0,-96);await frames(22);
  const zoomed=await view();
  assert.ok(zoomed.dist<wide.dist*.9);
  const held=await position(beforeZoom.x,beforeZoom.y);
  nearly(held.x,925,2);nearly(held.y,525,2);
  await mouse.wheel(64,0);
  const horizontal=await view();
  nearly(horizontal.dist,zoomed.dist);assert.ok(horizontal.yaw<zoomed.yaw-.15);
  for(let i=0;i<6;i++)await mouse.wheel(0,-1);
  await frames(22);
  const fine=await view();
  assert.ok(fine.dist<horizontal.dist&&fine.dist>horizontal.dist*.98);
  await page.evaluate(()=>{
    const canvas=document.querySelector('.battle-canvas');
    for(const [type,rotation,scale] of [['gesturestart',0,1],['gesturechange',10,1.25],['gestureend',10,1.25]]){
      const event=new Event(type,{bubbles:true,cancelable:true});
      canvas.dispatchEvent(Object.assign(event,{clientX:640,clientY:400,rotation,scale}));
    }
  });
  const native=await view();
  nearly(native.dist,fine.dist/1.25);nearly(native.yaw,fine.yaw-10*Math.PI/180);
  await home();
  const mini=page.locator('.battle-minimap canvas');
  const rect=await mini.boundingBox();
  await drag(...await centre(mini),rect.x+.65*rect.width,rect.y+.38*rect.height);
  const mapped=await view();nearly(mapped.x,65,1);nearly(mapped.y,38,1);
  const b=await home();
  await k.down('w');await frames(5);
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
  const stopped=await view();assert.ok(stopped.x>b.x);
  await frames(5);nearly((await view()).x,stopped.x);await k.up('w');
  await k.press('e');assert.ok((await view()).yaw<wide.yaw);
  await k.press('PageUp');assert.ok((await view()).pitch>wide.pitch);
  await k.press('=');assert.ok((await view()).dist<wide.dist);
  await k.press('f');await frames(24);
  const focused=await view();
  nearly(focused.x,43);nearly(focused.y,34);assert.ok(focused.dist<wide.dist*.6);
  await k.press('c');await view();
  await drag(412,377,589,409,'middle');
  assert.equal((await view()).following,null);
  assert.ok(await page.locator('.battle-deck .battle-orders').isVisible());
  assert.deepEqual(await orders(),[]);
  console.log('战场拖动、微滚、右击、聚焦、罗盘、小地图与键盘检查通过');
  await home();
  await cmd('box').click();
  const first=await position(43,43),second=await position(43,57);
  await drag(first.x-28,first.y-28,second.x+28,second.y+8);
  assert.equal(await page.locator('.battle-card[aria-pressed=true]').count(),2);
  assert.equal(await cmd('box').getAttribute('aria-pressed'),'false');
  assert.equal((await orders())[0]?.command,'select');
  await cmd('focus').click();await frames(25);
  const group=await view();
  nearly(group.x,43);
  // The two formations have unequal widths. Fit their outer edges.
  nearly(group.y,50,1);
  assert.ok((await position(43,43)).visible&&(await position(43,57)).visible);
  await home();
  await k.press('b');
  await mouse.move(590,319);await mouse.down();await mouse.move(877,488);
  assert.ok(await page.locator('.battle-box').isVisible());
  await k.press('Escape');await mouse.up();
  assert.ok(await page.locator('.battle-box').isHidden());
  await k.down('Meta');await mouse.move(605,316);await mouse.down();
  await mouse.move(888,486);assert.ok(await page.locator('.battle-box').isVisible());
  await k.press('Escape');await k.up('Meta');await mouse.up();
  assert.ok(await page.locator('.battle-box').isHidden());
  assert.deepEqual(await orders(),[]);
  await drag(first.x,first.y,first.x+90,first.y+75);
  const line=await orders();
  assert.equal(line.length,1);assert.ok(line[0].width>0&&Number.isFinite(line[0].heading));
  await mouse.click(807,564);
  const ground=await orders();assert.equal(ground.length,1);
  assert.equal(ground[0].command,'move');assert.equal(ground[0].heading,undefined);
  console.log('战场框选、取消、调阵与点地军令检查通过');
  await page.setViewportSize({width:390,height:844});
  const touch=await page.context().newCDPSession(page);
  const send=(type,coords=[])=>touch.send('Input.dispatchTouchEvent',{
    type,touchPoints:coords.map(([x,y],id)=>({x,y,id})),
  });
  const mobile=await home();
  await cmd('box').tap();
  await send('touchStart',[[102,355]]);
  await send('touchMove',[[173,495]]);
  assert.ok(await page.locator('.battle-box').isVisible());
  await send('touchStart',[[173,495],[269,430]]);
  await send('touchEnd');
  assert.ok(await page.locator('.battle-box').isHidden());
  assert.deepEqual(await orders(),[]);
  await home();
  await send('touchStart',[[125,554]]);
  await send('touchMove',[[214,595]]);
  await send('touchEnd');
  const translated=await view();
  assert.ok(Math.hypot(translated.x-mobile.x,translated.y-mobile.y)>2);
  await home();
  await send('touchStart',[[115,480]]);
  await send('touchStart',[[115,480],[255,480]]);
  await send('touchMove',[[75,384],[295,436]]);
  await send('touchEnd',[[75,384]]);await send('touchEnd');
  const pinched=await view();
  assert.ok(pinched.dist<mobile.dist*.8&&pinched.pitch>mobile.pitch+.07&&pinched.yaw<mobile.yaw-.12);
  await send('touchStart',[[105,484]]);
  await send('touchCancel');await view();
  assert.deepEqual(await orders(),[]);
  await cmd('box').tap();
  await send('touchStart',[[120,500]]);await send('touchMove',[[246,423]]);
  await send('touchCancel');
  assert.equal(await cmd('box').getAttribute('aria-pressed'),'false');
  assert.ok(await page.locator('.battle-box').isHidden());
  await k.press('c');const followed=await view();
  await send('touchStart',[[125,480]]);
  await send('touchMove',[[241,425]]);await send('touchEnd');
  const spin=await view();assert.ok(spin.following&&spin.yaw<followed.yaw-.4);
  await cmd('reorient').tap();
  nearly((await view()).yaw,followed.yaw);
  assert.deepEqual(await orders(),[]);assert.deepEqual(errors,[]);
  console.log('战场触屏转镜、捏合、双指旋转俯仰与取消检查通过');
  await page.close();
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{await check(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
