// SPDX-License-Identifier: MPL-2.0

'use strict';
// Produce the illustrated gazetteer with the same camera anchors, labels,
// plans and season data that the playable version uses.
const {chromium}=require('playwright');
const {gameURL}=require('./game-url.cjs');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),output=path.join(root,'docs','城邑图录.html');
const cache=process.env.ATLAS_CACHE;
async function record(){
  if(cache&&process.argv.includes('--reuse'))return JSON.parse(fs.readFileSync(cache));
  const browser=await chromium.launch({channel:'chrome',headless:true});
  const errors=[],entries=[];
  try{
    const page=await browser.newPage({viewport:{width:1104,height:684},reducedMotion:'reduce'});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,440))});
    await page.goto(gameURL);
    await page.waitForSelector('body.playing #world.is3d');
    const [cities,sites]=await page.evaluate(async()=>{
      sight();await document.fonts.ready;
      const c=terrain.ctx;
      window.picture=(id)=>{
        const town=c.geo.towns[id],o=town||c.geo.vistas[id-c.geo.towns.length];
        const {lon,lat}=HanWorld.coordinates(o.x,o.z);
        const name=o.name;
        const p=town?c.cities.plans[id]:null;
        const named=p?.gates.filter(g=>g.name).map(g=>g.title)||[];
        const area=p?.area.toFixed(2);
        const gates=p?.gates.length;
        const labels=p?.districts.map(a=>a.title)||[];
        const links=p?[...p.ponds,...p.links].map(a=>a.title):[];
        if(name==='邺城')links.push('冰井台','铜雀台','金虎台');
        const special=!!p?.special;
        const detail=town?o.perimeter?'遗址格局推演':special?'专门城图':'推演城图':
          HanSurvey.groups.find(g=>g[1].includes(o.i))[0];
        const pose=town?HanSurvey.pose(c,id,'city'):HanSurvey.landmark(c,o.i);
        const light=town?0:o.i===35||o.i===10?1:0;
        c.lighting.set('春',light);
        terrain.glide(pose,0);c.mirror.invalidate(true);c.render(6);
        const graphic=document.createElement('canvas'),g=graphic.getContext('2d');
        graphic.width=608;graphic.height=376;
        g.imageSmoothingQuality='high';g.drawImage(c.canvas,0,0,graphic.width,graphic.height);
        const pixel=g.getImageData(300,180,1,1).data;
        if(!pixel[3]||c.renderer.getContext().isContextLost())throw Error(name);
        return {name,id,lon:+lon.toFixed(4),lat:+lat.toFixed(4),detail,light,special,
          region:town?.region,modern:town?.modern,alias:town?.alias,area,gates,named,labels,links,
          spot:!town,close:o.heading!=null,water:p?.canals.length*2||0,note:p?.note,
          art:graphic.toDataURL('image/webp',.866)};
      };
      return [c.geo.towns.length,c.geo.vistas.length];
    });
    for(let i=0;i<cities+sites;i++){
      const e=await page.evaluate(i=>window.picture(i),i);
      if(e.art.length<5500||errors.length)throw Error(e.name+' '+errors.join('\n'));
      entries.push(e);
      if((i+1)%40===0)console.log('绘制',i+1,e.name);
    }
    if(cache)fs.writeFileSync(cache,JSON.stringify(entries));
    console.log(cities,'cities',sites,'landmarks');
    return entries;
  }finally{await browser.close()}
}
(async()=>{
  const list=await record();
  const read=(p,encoding='utf8')=>fs.readFileSync(path.join(root,p),encoding);
  const template=read('tools/catalog.html');
  const html=template.replace('__CATALOG__',()=>JSON.stringify(list).replace(/</g,'\\u003c'))
    .replace('<script src="catalog-ui.js"></script>',()=>'<script>'+read('tools/catalog-ui.js')+'</script>')
    .replace('__LICENSE__',()=>read('assets/OFL.txt'))
    .replace('__ICON__',()=>read('assets/seal.svg','base64'))
    .replace('__BRUSH__',()=>read('assets/brush.woff2','base64'))
    .replace('__SKY__',()=>read('docs/screenshots/蜀市薄暮.webp','base64'));
  fs.writeFileSync(output,html);
  console.log(output,Buffer.byteLength(html));
})().catch(err=>{console.error(err);process.exitCode=1});

