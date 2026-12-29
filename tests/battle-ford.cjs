// SPDX-License-Identifier: MPL-2.0
'use strict';
// Exercise actual foot contacts, the river shader and pause handling in
// a repeatable drill. Observe the public factories only on the test page.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {gameURL}=require('../tools/game-url.cjs');

async function check(browser){
  const page=await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-420))});
  await page.route('**/src/main.js',async route=>{
    const response=await route.fetch();
    await route.fulfill({response,body:`
      (()=>{
        const make=battleNature,create=createBattlefield;
        const q=window.crossing={hits:[]};
        window.battleNature=(T,ctx)=>{
          const nature=make(T,ctx),ford=nature.ford;
          q.ground=ctx;
          nature.ford=(...args)=>{q.hits.push(args);ford(...args)};
          return nature;
        };
        window.createBattlefield=(...args)=>{
          const f=create(...args),render=f.render;
          q.field=f;
          f.render=function(t,dt,battle,...rest){
            q.battle=battle;
            return render.call(this,t,dt,battle,...rest);
          };
          return f;
        };
      })();\n`+await response.text()});
  });
  await page.goto(gameURL+'#演武');
  await page.waitForFunction(()=>window.crossing?.field?.ready&&crossing.battle&&crossing.ground);
  const result=await page.evaluate(()=>{
    const {field,hits,ground}=crossing;
    const {riverX,riverLevel,heightAt}=ground;
    const b=structuredClone(crossing.battle),selection=new Set();
    const riders=b.groups.find(g=>g.side==='a'&&g.type==='cavalry');
    b.groups=[riders];b.id='crossing';b.phase='battle';b.speed=1;b.elapsed=0;
    riders.y=50;riders.heading=0;
    field.controls.focusAt(riverX(0),0,13);
    hits.length=0;
    for(let i=0;i<64&&hits.length<5;i++){
      b.elapsed+=.06;riders.x=29+i*.131;
      field.sync(b,selection,null);
      field.render(b.elapsed,.06,b);
    }
    const count=hits.length;
    const valid=hits.every(([x,z,t,p])=>Math.abs(x-riverX(z))<19&&
      riverLevel(z)>heightAt(x,z)&&Number.isFinite(t)&&p>0&&p<=1);
    b.speed=0;
    for(let i=0;i<4;i++)field.render(8+i*.04,.04,b);
    const gl=document.querySelector('#battlefield canvas[data-motion]').getContext('webgl2');
    return {count,valid,paused:count===hits.length,ok:!gl.isContextLost()&&!gl.getError()};
  });
  assert.ok(result.ok&&result.paused&&result.valid&&result.count>=5,JSON.stringify(result));
  assert.deepEqual(errors,[]);
  console.log('骑兵涉水落蹄、水面位置、暂停检查通过',result.count);
}

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{await check(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
