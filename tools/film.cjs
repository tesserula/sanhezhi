// SPDX-License-Identifier: MPL-2.0

'use strict';
/*
 * In-engine location survey. Run with "draft" for three frames from each
 * camera, or "stills" for the uncaptioned documentation photographs.
 * All distances in the shot list are kilometres, angles are radians.
 */
const {chromium}=require('playwright');
const {gameURL}=require('./game-url.cjs');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const path=require('node:path'),fs=require('node:fs');
const root=path.resolve(__dirname,'..');
const dest=path.resolve(process.env.FILM_DIR||path.join(root,'docs'));
const draft=process.argv.includes('draft'),stills=process.argv.includes('stills');
const W=1920,H=1080,fps=30;
const shots=[
  // title, location, duration, season, light, origin, starting and ending pose
  ['山河志 · 三国','山河巡游    3,840 × 3,456 公里',3.5,'春',0,'map',
    [1884,1789,3490,0,.758],[1584,1749,2130,.076,.687]],
  ['蜀郡 · 成都','郫江与双城',5,'春',0,8,
    [0,.114,4.13,.887,.59],[0,.152,2.34,.43,.41]],
  ['成都 · 西市','市井人家',3.5,'春',0,8,
    [-.47,.123,.121,.227,.229],[-.471,.107,.093,.049,.139]],
  ['成都 · 郫江','城南舟渡',3.5,'春',2,8,
    [-.079,.755,.652,.76,.244],[-.013,.763,.423,.552,.173]],
  ['剑门','金牛道',3.5,'春',0,'v2',
    [0,.01,.184,.81,.226],[0,0,.126,.488,.157]],
  ['褒斜道','褒水西岸',4,'春',1,'v35',
    [.036,.026,.187,.899,.283],[.027,-.022,.138,.551,.182]],
  ['京兆 · 长安','汉长安城十二门',3.5,'春',0,1,
    [0,.37,11.95,.73,.693],[-.08,.85,8.93,.34,.517]],
  ['长安 · 安门','一门三道',3.5,'春',0,1,
    [0,3.197,.132,.504,.222],[0,3.189,.098,.192,.159]],
  ['长安 · 未央宫','沧池与渐台',4,'春',2,1,
    [-2.496,2.521,.39,-.94,.257],[-2.47,2.522,.261,-.488,.168]],
  ['河南尹 · 洛阳','南北宫复道',3,'春',0,2,
    [.23,.078,.256,.786,.321],[.218,.032,.176,.422,.229]],
  ['魏郡 · 邺城','冰井台、铜雀台与金虎台',4,'春',0,3,
    [-1.133,-.554,.431,1.18,.335],[-1.173,-.552,.236,.787,.264]],
  ['汉水 · 襄樊','一水隔双城',3.5,'夏',0,6,
    [.48,-1.032,3.89,.83,.556],[.34,-.988,2.72,.366,.52]],
  ['吴郡 · 吴县','水巷舟行',4,'春',0,99,
    [-.589,.291,.146,.948,.349],[-.598,.281,.101,.57,.223]],
  ['长江 · 瞿塘峡','溯江望白帝',3.5,'春',0,'v11',
    [.318,.211,7.31,.813,.366],[-.163,-.132,5.723,.655,.287]],
  ['长江 · 巫峡','巫山两岸',4,'夏',1,'v10',
    [.163,.314,8.42,1.058,.344],[-.284,-.329,6.81,.741,.256]],
  ['祁连山','河西雪岭',4,'春',0,'v25',
    [.72,.58,20.87,.763,.427],[-.734,-.3,15.78,.468,.312]]
];
const extra=[
  ['成都北郊','',0,'春',0,8,[0,-.772,.741,-2.78,.374]],
  ['襄阳南门','',0,'春',0,6,[0,.556,.122,-.375,.191]],
  ['蜀都冬夜','',0,'冬',3,8,[.397,-.218,.223,.456,.258]],
  ['许昌夕照','',0,'秋',2,4,[-.16,.062,2.97,.52,.351]],
  ['建业渡江','',0,'夏',1,12,'river'],
  ['蜀中山河','',0,'春',0,8,[0,0,313,.401,.656]],
  ['剑门远眺','',0,'春',0,'v2',[0,0,5,.26,.294]],
  ['天池','',0,'春',0,'v32',[0,0,7.31,.57,.428]],
  ['洛阳城郭','',0,'春',0,2,[0,0,5.76,.62,.541]],
  ['太行山','',0,'秋',0,'v5',[0,0,10.65,1.14,.321]],
  ['蜀市薄暮','',0,'春',2,8,'street'],
  ['大城宫署','',0,'春',0,8,'hall'],
  ['永安','',0,'春',0,9,'river']
];
const photos=[
  '天下山河','成都春日','成都市集','成都郫江夕照','剑门','褒斜道','汉长安城','长安安门',
  '未央宫沧池','洛阳复道','邺城三台','襄樊','吴郡水巷','瞿塘峡','巫峡','祁连山'
];
const pictureDir=path.join(dest,'screenshots');
const output=path.join(dest,'山河志-三维实机.mp4');
async function capture(){
  fs.mkdirSync(stills?pictureDir:dest,{recursive:true});
  const browser=await chromium.launch({channel:'chrome',headless:true});
  let encoder,done;
  try{
    const page=await browser.newPage({viewport:{width:W,height:H},deviceScaleFactor:1,reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,330))});
    await page.goto(gameURL);
    await page.waitForSelector('body.playing #world.is3d');
    await page.evaluate(async()=>{
      sight();terrain.resize();await document.fonts.ready;
      window.screenplate=document.createElement('canvas');
      const plate=window.screenplate,c=terrain.ctx;
      plate.width=c.canvas.width;plate.height=c.canvas.height;
      if(plate.width!==innerWidth||plate.height!==innerHeight)throw Error('观景区尺寸不符 '+plate.width+' × '+plate.height);
      window.take=({shot,t,n,elapsed,mode,idx})=>{
        const [name,subtitle,seconds,season,lighting,anchor,A,B]=shot;
        const u=t/(n-1),v=u*.52+u*u*(3-2*u)*.48;
        c.lighting.set(season,lighting);
        let p;
        if(typeof A==='string')p=HanSurvey.pose(c,anchor,A);
        else{
          const [x,z,width,yaw,elevation]=A.map((a,j)=>!B?a:j===2?a*(B[j]/a)**v:a+(B[j]-a)*v);
          if(anchor==='map')p={x,z,width,yaw,elevation};
          else if(typeof anchor==='number')p=HanSurvey.local(c.geo.towns[anchor],x,z,width,yaw,elevation);
          else{
            const spot=c.geo.vistas[+anchor.slice(1)];
            p={x:spot.x+x,z:spot.z+z,width,yaw,elevation};
          }
        }
        Object.assign(c.view,p);
        c.compose();c.mirror.invalidate(true);c.render(8+elapsed);
        if(c.renderer.getContext().isContextLost())throw Error('场景丢失 '+name);
        if(mode==='stills')return c.canvas.toDataURL('image/webp',.957).split(',')[1];
        if(mode==='png')return c.canvas.toDataURL().split(',')[1];
        const g=plate.getContext('2d'),W=plate.width,H=plate.height;
        g.drawImage(c.canvas,0,0);
        const shade=g.createLinearGradient(0,H*.748,0,H);
        shade.addColorStop(0,'rgba(7,11,10,0)');shade.addColorStop(1,'rgba(5,10,9,.63)');
        g.fillStyle=shade;g.fillRect(0,H*.748,W,H*.252);
        g.save();g.globalAlpha=Math.min(1,u*9+.11,(1-u)*11+.06);
        g.translate(82,H-143+(1-Math.min(1,u*7))*8);
        g.fillStyle='#daba7b';g.fillRect(0,-21,4,98);
        g.shadowColor='rgba(0,0,0,.84)';g.shadowBlur=6;g.shadowOffsetY=2;
        g.fillStyle='#fff7dc';g.font='54px "Kaiti SC", "Songti SC", serif';
        g.fillText(name,26,17);
        g.fillStyle='#efd499';g.font='25px "Songti SC", serif';
        g.fillText(subtitle,29,66);
        g.restore();
        const fade=idx===0?Math.max(0,1-u*11):idx===15?Math.max(0,1-(1-u)*6.1):0;
        if(fade){g.fillStyle='rgba(9,11,10,'+fade+')';g.fillRect(0,0,W,H)}
        return plate.toDataURL('image/jpeg',.968).split(',')[1];
      };
    });
    if(!draft&&!stills){
      encoder=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-vcodec','mjpeg','-r',String(fps),
        '-i','pipe:0','-an','-vcodec','libx264','-pix_fmt','yuv420p','-preset','medium','-crf','19',
        '-maxrate','12500k','-bufsize','20000k',
        '-metadata','title=山河志 · 三国　山河巡游','-movflags','+faststart',output],{stdio:['pipe','inherit','inherit']});
      done=once(encoder,'close');
    }
    let elapsed=0;
    const schedule=stills?[...shots,...extra]:shots;
    for(const [idx,shot] of schedule.entries()){
      const n=Math.max(3,Math.round(shot[2]*fps));
      const key=photos[idx]||shot[0];
      const time=stills?[Math.round((n-1)*([0,.633,.772,.675,.62,.65,.58,.87,.797,.6,.655,.713,.54,.608,.542,.453][idx]??.5))]:
        draft?[Math.floor(n*.123),Math.floor(n*.5),Math.floor(n*.873)]:Array.from({length:n},(_,i)=>i);
      for(const t of time){
        const png=key==='成都郫江夕照'||key==='天下山河';
        const mode=stills?(png?'png':'stills'):'frame';
        const payload=await page.evaluate(params=>window.take(params),{shot,idx,n,t,elapsed:elapsed+t/fps,mode});
        if(errors.length||payload.length<5000)throw Error(errors.join('\n')+' '+key);
        const bytes=Buffer.from(payload,'base64');
        if(stills)fs.writeFileSync(path.join(pictureDir,key+(png?'.png':'.webp')),bytes);
        else if(draft)fs.writeFileSync(path.join(dest,'draft'+idx+'-'+time.indexOf(t)+'.jpg'),bytes);
        else if(!encoder.stdin.write(bytes))await once(encoder.stdin,'drain');
      }
      elapsed+=n/fps;
      console.log(key,Math.round(elapsed*fps),'frames',elapsed.toFixed(1),'seconds');
    }
    if(encoder){
      encoder.stdin.end();
      const [code]=await done;
      if(code)throw Error('ffmpeg '+code);
    }
  }finally{
    if(encoder&&!encoder.stdin.writableEnded)encoder.stdin.end();
    await browser.close();
  }
}
capture().catch(e=>{console.error(e);process.exitCode=1});

