// SPDX-License-Identifier: MPL-2.0
'use strict';
// Optional art build. Photograph the same batched models used in Chengdu
// once, so opening a tool group never builds previews on the game thread.
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const {gameURL}=require('./game-url.cjs');

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const page=await browser.newPage({viewport:{width:1200,height:800}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300))});
    await page.goto(gameURL+'#live');
    await page.waitForSelector('body.playing #world.is3d');
    const atlas=await page.evaluate(async()=>{
      const ctx=terrain.ctx,T=THREE,land=chengduWorks(),catalog=chengduCatalog();
      await ctx.ready;
      const scene=new T.Scene(),renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
      const side=180,n=6;
      scene.fog=new T.Fog(0xc4c9bb,350,450);
      renderer.setSize(side*2,side*2);
      renderer.setClearColor(0x000000,0);
      renderer.shadowMap.enabled=true;
      renderer.shadowMap.type=T.PCFSoftShadowMap;
      const key=new T.DirectionalLight(0xffe6b9,4.5);
      key.position.set(-28,51,34);key.castShadow=true;
      Object.assign(key.shadow.camera,{left:-40,right:40,top:40,bottom:-40,far:140});
      key.shadow.camera.updateProjectionMatrix();
      key.shadow.mapSize.set(1024,1024);key.shadow.normalBias=.06;
      const rim=new T.DirectionalLight(0xffe1ac,2.92);
      rim.position.set(22,16,-36);
      scene.add(key,rim,new T.HemisphereLight(0xe4edff,0xe2a982,1.67));
      const camera=new T.OrthographicCamera(-37,37,37,-37,.1,210);
      camera.position.set(40,70,70);camera.lookAt(0,1,0);
      const uniforms={...ctx.uniforms,mirrorAmount:{value:0},mirrorImage:{value:null}};
      const isolated={...ctx,scene,renderer,mat:HanArt.crafts(ctx.tex,uniforms),view:{...ctx.view,width:.15}};
      const render=chengduRenderer(isolated,land);
      const sheet=document.createElement('canvas');
      // Roads now have width-specific swatches. Keep the 6 x 5 atlas and
      // the saved ids of the original building models intact.
      const ids=Object.values(catalog.groups).flatMap(o=>o.tools).filter(k=>!catalog.tools[k].width||k===1);
      sheet.width=n*side;sheet.height=Math.ceil((Math.max(...ids)+1)/n)*side;
      const g=sheet.getContext('2d');
      g.imageSmoothingQuality='high';
      for(const k of ids){
        const grid=Array(land.size).fill(0),x=11,y=7,id=y*land.width+x;
        grid[id]=k;
        const data=land.bake(grid,[]);
        const o=land.point(x,y);
        if(k===1){
          // A short crossroads cut from the same carriageway.
          const {positions:p,indices,colors:c,surfaces:uv,normals:n}=data;
          const pos=[],colors=[],tex=[],norm=[],ix=[];
          for(const along of [true,false]){
            const base=pos.length/3;
            for(let j=0;j<4;j++){
              const u=j===0||j===3?1:-1,v=j<2?-1:1;
              pos.push(o.x+(along?u*5.2:v*24),along?.35:.31,o.z+(along?v*24:-u*5.2));
              colors.push(...c.slice(0,3));tex.push((1-u)/2,v*24,14);norm.push(0,1,0);
            }
            ix.push(base,base+1,base+2,base,base+2,base+3);
          }
          for(let j=0;j<12;j++){
            pos.push(...p.slice(j*3,j*3+3));colors.push(...c.slice(j*3,j*3+3));
            tex.push(...uv.slice(j*3,j*3+3));norm.push(...n.slice(j*3,j*3+3));
          }
          ix.push(...indices.slice(0,18).map(i=>i+8));
          Object.assign(data,{positions:new Float32Array(pos),colors:new Float32Array(colors),surfaces:new Float32Array(tex),
            normals:new Float32Array(norm),indices:new Uint32Array(ix)});
          data.pieces.post=[[o.x+6,0,o.z+6,0,2,1],[o.x-6,0,o.z-6,0,2,1]];
        }
        data.agents=new Float32Array();
        render.replace(data);
        const group=scene.getObjectByName('成都营造');
        group.position.set(-o.x,0,-o.z);group.rotation.y=0;group.scale.setScalar(1);
        renderer.render(scene,camera);
        g.drawImage(renderer.domElement,k%n*side,Math.floor(k/n)*side,side,side);
      }
      return sheet.toDataURL('image/webp',.94);
    });
    if(errors.length)throw Error(errors.join('\n'));
    const out=process.argv[2]||path.resolve(__dirname,'../assets/facilities.webp');
    fs.writeFileSync(out,Buffer.from(atlas.split(',')[1],'base64'));
    console.log('已从成都三维模型生成设施图标',out);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
