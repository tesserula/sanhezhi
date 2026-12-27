// SPDX-License-Identifier: MPL-2.0
// Exercise the actual renderer, including shoreline detail unavailable to
// the map-only tests. Run against npm start or an offline build via GAME_URL.
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.stack));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,420))});
    const act=k=>page.locator('[data-act="'+k+'"]:visible').first().click();
    const live=k=>page.locator('[data-live="'+k+'"]:visible').first().click();
    const base=process.env.GAME_URL||'http://127.0.0.1:4173/';
    await page.goto(base);
    await page.waitForSelector('body.playing #world.is3d');
    await live('map');
    const state=()=>page.evaluate(()=>[s.selected,s.campaignDay,s.hour,s.scenarioId,{...terrain.ctx.view}]);
    const start=await state();
    await live('ports');
    assert.equal(await page.locator('.port-view').count(),50);
    await page.locator('[data-filter="naval"]').click();
    assert.equal(await page.locator('.port-view:visible').count(),8);
    await act('port:9');
    assert.equal(await page.locator('#sight .current').innerText(),'建业水寨');
    await act('berth:ship');
    const problems=await page.evaluate(()=>{
      const c=terrain.ctx,{geo,ports,ships}=c,bad=[];
      const gl=c.renderer.getContext(),v=new THREE.Vector3();
      const check=(ok,...why)=>{if(!ok)bad.push(why.join(' '))};
      for(const type of Object.keys(ships.types)){
        for(const moored of [false,true]){
          const model=ships.geometry(type,true,moored),lod=ships.geometry(type,false,moored);
          check(model===ships.geometry(type,true,moored),type,'cache');
          check(lod.index.count<model.index.count*.35,type,'lod');
          check(model.boundingBox.min.y<0&&model.boundingBox.max.y>1,type,'waterline');
          for(const g of [model,lod]){
            for(const key of ['position','normal','surface','color','rig']){
              const attr=g.attributes[key];
              check(attr.count===g.attributes.position.count&&attr.array.every(Number.isFinite),type,key);
            }
            if(moored)check(!g.attributes.rig.array.some((x,i)=>i%4===0&&(x===1||x>=4)),type,'moving oars');
          }
          if(!moored&&['skiff','sampan','fisher','grain','strait'].includes(type)){
            // Full hand weights must pivot around the very same rowlocks
            // as the shafts, including both operators of a two-oared boat.
            const joints=model.attributes.rig,oars=new Set(),hands=new Set();
            for(let i=0;i<joints.count;i++){
              const k=joints.getX(i);
              if(k!==1&&k!==4&&k!==6&&k!==9)continue;
              const key=[k>=5?k-5:k,joints.getY(i),joints.getZ(i),joints.getW(i)].join('/');
              (k>=5?hands:oars).add(key);
            }
            check(oars.size===(type==='grain'||type==='strait'?2:1)&&hands.size===oars.size&&
              [...oars].every(key=>hands.has(key)),type,'handle');
          }
        }
      }
      for(const p of ports.sites){
        terrain.glide(HanHarbors.view(c,p),0);c.render(8);
        const port=ports.cache.get(p.id);
        check(port?.detail&&port.fleet.length===3+p.sailing.length,p.name,'docks');
        if(p.kind==='naval'){
          const flags=[];
          port.group.traverse(o=>{if(o.geometry?.attributes.country)flags.push(o)});
          check(flags.some(o=>o.parent===port.group)&&port.fleet.every(hull=>
            !ships.types[hull.userData.type].ensign||flags.some(o=>o.parent===hull&&o.layers.isEnabled(1))),
            p.name,'standards');
          const town=c.game.cities[p.town],owner=town.f;
          const matches=f=>flags.every(o=>o.geometry.attributes.country.array.every(id=>id===f));
          check(matches(owner),p.name,'garrison');
          try{
            town.f=(owner+1)%c.game.factions.length;port.tick(8,false);
            check(matches(town.f),p.name,'capture');
          }finally{town.f=owner;port.tick(8,false)}
        }
        check(ports.cache.size===1,p.name,'old harbour');
        check(c.water.boatCount>=3,p.name,'no hulls in water');
        for(const [i,m] of port.fleet.entries()){
          const pos=m.getWorldPosition(v);
          const dry=p.sea?c.landscape.coastDistance(v.x,v.z):geo.shore(v.x,v.z);
          check(dry<-.005,p.name,m.name,'shore',dry);
          const stage=p.sea||i<3?HanPorts.level(geo,p):geo.surface(v.x,v.z)-geo.exaggeration*.00188;
          check(Math.abs(pos.y-stage)<.00021,p.name,m.name,'draft');
          check(m.userData.moored===(i<3)&&m.layers.isEnabled(1),p.name,m.name,'mooring/reflection');
          if(i<3){
            const a=p.berths[i],at=HanPorts.point(p,a.x,a.edge+ships.types[a.type].beam*.5+1.09);
            check(Math.hypot(at.x-v.x,at.z-v.z)<1e-7,p.name,m.name,'pontoon');
          }
        }
        if(p.sea)for(let j=0;j<200;j+=1.7){
          const q=HanPorts.passage(p,j);
          for(const end of [-15,0,15]){
            const u=HanPorts.point(p,q.x+Math.sin(q.angle)*end,q.z+Math.cos(q.angle)*end);
            const depth=c.landscape.coastDistance(u.x,u.z);
            check(depth<-.004,p.name,'offshore turn',j,depth);
          }
        }
        check(!gl.getError(),p.name,'WebGL');
      }
      const seen=new Set();
      for(const p of ports.sites)for(const [k,a] of p.berths.entries()){
        if(seen.has(a.type))continue;
        seen.add(a.type);
        terrain.glide(HanHarbors.view(c,p,HanHarbors.shots[k]),0);c.render(12);
        const hull=ports.cache.get(p.id).fleet[k],vertices=hull.geometry.attributes.position;
        let xmin=1,xmax=-1,ymin=1,ymax=-1;
        for(let i=0;i<vertices.count;i++){
          v.fromBufferAttribute(vertices,i);if(v.y<0)continue;
          v.applyMatrix4(hull.matrixWorld).project(c.cam);
          xmin=Math.min(xmin,v.x);xmax=Math.max(xmax,v.x);
          ymin=Math.min(ymin,v.y);ymax=Math.max(ymax,v.y);
        }
        check(xmin>-.985&&xmax<.985&&ymin>-.985&&ymax<.985&&xmax-xmin>.61,
          hull.name,'framing',xmin,xmax,ymin,ymax);
      }
      check(seen.size===10,'ship types');
      return bad;
    });
    assert.deepEqual(problems,[]);
    await act('tour:1');
    assert.equal(await page.locator('#sight .current').innerText(),'京口港');
    await page.keyboard.press('c');
    await act('port:10');
    await act('berth:pier');
    await page.keyboard.press('Escape');
    assert.deepEqual(await state(),start);
    assert.equal(await page.evaluate(()=>terrain.ctx.ports.cache.size),0);
    await page.evaluate(()=>{
      const c=terrain.ctx,p=c.ports.sites[0];
      terrain.glide({...HanHarbors.view(c,p),width:6},0);
    });
    await act('port:0');
    await act('berth:sail');
    await page.emulateMedia({reducedMotion:'no-preference'});
    const follow=()=>page.evaluate(()=>{
      const c=terrain.ctx,ship=c.ports.cache.get(0).fleet[3],v=ship.getWorldPosition(new THREE.Vector3());
      return [v.x,v.z,Math.hypot(v.x-c.view.x,v.z-c.view.z)];
    });
    const a=await follow();
    await page.evaluate(()=>{terrain.rotate(.22,.04);terrain.zoom(.96,400,320)});
    await page.waitForFunction(([x,z])=>Math.hypot(terrain.ctx.view.x-x,terrain.ctx.view.z-z)>.00052,a);
    const b=await follow();
    assert.ok(b[2]<1e-7);
    await page.evaluate(()=>terrain.pan(52,0));
    assert.ok((await follow())[2]>.0001);
    assert.equal(await page.locator('[data-act="berth:sail"].active').count(),0);
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.setViewportSize({width:360,height:780});
    await page.keyboard.press('k');
    await page.locator('[data-filter="sea"]').click();await act('port:46');
    await act('berth:sail');
    const pinch=await page.evaluate(()=>{
      const v=terrain.ctx.view,width=v.width,yaw=v.yaw;
      const touch=(event,id,x,y)=>world.dispatchEvent(new PointerEvent('pointer'+event,
        {pointerType:'touch',pointerId:id,clientX:x,clientY:y,bubbles:true}));
      touch('down',3,130,400);touch('down',4,230,400);
      touch('move',3,105,384);touch('move',4,255,416);
      touch('up',3,105,384);touch('move',4,256,417);touch('up',4,256,417);
      return [terrain.cruising,v.width<width,Math.abs(v.yaw-yaw)>.02];
    });
    assert.deepEqual(pinch,[true,true,true]);
    const within=await page.evaluate(()=>[...document.querySelectorAll('#sight button')].every(button=>{
      const r=button.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth;
    }));
    assert.ok(within);
    await page.goto(base+'#港口/吴郡渔市/船舷');
    await page.waitForFunction(()=>document.querySelector('#sight .current')?.textContent==='吴郡渔市');
    assert.equal(await page.locator('.lookouts button.active').innerText(),'渔舟');
    // Rotate while looking at a moored vessel. The net extends beyond
    // the bow and the two-masted ship must fit above the bottom toolbar.
    async function framed(width,height){
      await page.setViewportSize({width,height});
      await page.waitForFunction(()=>terrain.ctx.size().w===innerWidth&&terrain.ctx.size().h===innerHeight);
      const result=await page.evaluate(()=>{
        const c=terrain.ctx,point=new THREE.Vector3();
        c.render(0);
        const hull=c.ports.cache.get(sightseeing.spot.id).fleet[0];
        const attr=hull.geometry.attributes.position;
        const menu=Math.min(...[...document.querySelectorAll('#sight,#sight .lookouts')]
          .map(el=>el.getBoundingClientRect().top));
        let x=0,y=0,bottom=0;
        for(let i=0;i<attr.count;i++){
          point.fromBufferAttribute(attr,i);
          if(point.y<0)continue;
          point.applyMatrix4(hull.matrixWorld).project(c.cam);
          x=Math.max(x,Math.abs(point.x));y=Math.max(y,point.y);
          bottom=Math.max(bottom,innerHeight*(1-point.y)*.5);
        }
        const tools=[...document.querySelectorAll('#sight button')].every(el=>{
          const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth;
        });
        return {x,y,bottom,menu,tools};
      });
      assert.ok(result.tools&&result.x<.98&&result.y<.98&&result.bottom<result.menu,
        width+'×'+height+' '+JSON.stringify(result));
    }
    await framed(1440,900);
    await framed(390,844);
    await page.goto(base+'#港口/合浦海港/双桅海船');
    await page.waitForFunction(()=>document.querySelector('#sight .current')?.textContent==='合浦海港');
    for(const [w,h] of [[568,320],[812,375],[2240,630],[1280,720],[360,780]])await framed(w,h);
    await act('view:city');await act('ports');await act('close');await act('sight');
    assert.deepEqual(errors,[]);
    console.log('50 处港口、10 种船型、海岸转弯、泊位、视距切换、随船与窄屏导航通过');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
