// SPDX-License-Identifier: MPL-2.0
/* Cartographic overlay shared by the navigator and the WebGL recovery
 * chart. All anchors, boundaries, distances and roads use one projection. */
(function(root){
  'use strict';
  const {W,H,clamp,mix}=HanWorld;
  const realm=Han.palette.map(c=>'#'+c.slice(1).match(/../g).map(v=>Math.round(68+parseInt(v,16)*.73).toString(16)).join(''));
  const east={x:0,z:0,w:W,h:H},central={x:-2770,z:-820,w:4000,h:3600};
  const west={x:-5210,z:-1800,w:3500,h:3150};
  const atlas={x:-5200,z:-1320,w:W+5200,h:H+1320};
  const sheet=p=>p.x<-2450?west:p.x<330||p.z<0?central:east;
  function relief(geo,width,rect=east){
    const canvas=document.createElement('canvas'),height=Math.round(width*rect.h/rect.w);
    canvas.width=width;canvas.height=height;
    const g=canvas.getContext('2d'),pixels=g.createImageData(width,height);
    const {earth,coast}=geo.raw;
    const ocean=[30,63,76],water=[54,103,119],valley=[124,139,83],forest=[72,105,72],hill=[114,121,87],plateau=[146,129,105],ice=[213,218,206],loess=[175,151,103];
    const step=rect.w/width;
    for(let j=0,k=0;j<height;j++)for(let i=0;i<width;i++,k+=4){
      const x=Math.round(rect.x+step*i),z=Math.round(rect.z+step*j);
      let y,sea,dx,dz;
      if(x<3||z<3||x>W-3||z>H-3){
        y=geo.base(x,z);sea=geo.shore(x,z)<0?35:0;
        dx=(geo.base(x+3,z)-geo.base(x-3,z))/3;
        dz=(geo.base(x,z+3)-geo.base(x,z-3))/3;
      }else{
        const ix=z*(W+1)+x,s=(W+1)*2;
        y=earth[ix];sea=coast[ix];dx=(earth[ix+2]-earth[ix-2])*.5;dz=(earth[ix+s]-earth[ix-s])*.5;
      }
      const normal=[-dx*.004,1,-dz*.004],length=Math.hypot(...normal);
      const light=(normal[1]/length*.82+normal[0]/length*-.34+normal[2]/length*.41);
      const shade=sea?.91+Math.min(.19,26/(sea+31)):clamp(.88+light*.24,.42,1.48);
      const color=sea?(sea<19?water:ocean):z<1020-.26*(x-1320)&&y<2800?loess:y<200?valley:y<1000?forest:y<2100?hill:y<4500?plateau:ice;
      for(let l=0;l<3;l++)pixels.data[k+l]=color[l]*shade;
      pixels.data[k+3]=255;
    }
    g.putImageData(pixels,0,0);g.lineCap=g.lineJoin='round';
    g.scale(1/step,1/step);
    g.translate(-rect.x,-rect.z);
    if(rect!==east)for(const r of geo.outer.streams){
      if(r.rank>5)continue;
      g.strokeStyle='#80afba';g.lineWidth=step*.72;g.beginPath();
      for(const p of r.pts)g.lineTo(p.x,p.z);
      g.stroke();
    }
    for(const r of geo.rivers){
      if(r.width<.19&&width<900)continue;
      g.strokeStyle=width<900?'#83b2bccc':'#729fac';g.lineWidth=Math.max(r.width*(width<900?12:5),step*.67);
      g.beginPath();
      for(const p of r.pts)g.lineTo(p.x,p.z);
      g.stroke();
    }
    return canvas;
  }
  function measure(ctx,host){
    const el=host.querySelector('#scale-readout');if(!el)return;
    const {width,x,z}=ctx.view,{w,scale}=ctx.size();
    const span=(w<560?68:107)/scale;
    const order=10**Math.floor(Math.log10(span));
    const km=order*(span/order<2?1:span/order<5?2:5);
    const e=Math.round(ctx.geo.elevation(x,z));
    const bar=el.firstElementChild,read=el.lastElementChild;
    bar.style.width=(scale*km).toFixed(1)+'px';
    bar.textContent=km<1?Math.round(km*1000)+' 米':Math.round(km)+' 公里';
    read.textContent=HanSurvey.coordinateLabel(x,z,2)+'　'+(ctx.geo.shore(x,z)<0?'水域':e.toLocaleString('zh-CN')+' m');
    const key=width>1160?'all':width>18?'region':width>1.1?'city':'gate';
    for(const b of host.querySelectorAll('#ranges [data-scope]'))b.classList.toggle('active',b.dataset.scope===key);
  }
  function mapInk(ctx,container){
    const {view,geo}=ctx;
    const page=document.createElement('canvas'),g=page.getContext('2d');
    page.className='inscriptions';page.setAttribute('aria-hidden','true');
    container.insertBefore(page,container.querySelector('#towns'));
    const tracks=geo.towns.map(a=>geo.tracks.filter(t=>t.a===a.id||t.b===a.id));
    const seaLanes=geo.tracks.filter(t=>t.sea);
    const strategic=geo.tracks.filter(line=>{
      const a=geo.towns[line.a],b=geo.towns[line.b];
      return a.x<330||b.x<330||Math.max(a?.rank||0,b?.rank||0)>=4;
    });
    const priority=['长江','黄河','汉水','渭水','淮水','嘉陵江','湘水','赣水','泗水','辽水','岷江','钱塘江','汾水','沅水','金沙江','西江','洛水','郫江'];
    const order=r=>priority.includes(r.name)?priority.indexOf(r.name):70;
    const lines=[...geo.rivers].sort((a,b)=>order(a)-order(b)||b.total-a.total);
    const main=geo.rivers.filter(r=>r.width>=.34&&r.total>145);
    const outer=geo.outer.streams.filter(r=>r.rank<=4);
    const tributaries=geo.outer.streams.filter(r=>r.rank>4);
    const font='"STKaiti","Kaiti SC","Songti SC","SimSun",serif';
    const marks=HanSurvey.ranges.concat(HanSurvey.outerRanges).sort((a,b)=>b.r-a.r);
    const pins=geo.vistas.filter(v=>!marks.some(a=>a.name===v.name));
    function draw(selected,kept,overlap){
      const width=view.width;
      page.hidden=width<.84;
      if(page.hidden)return;
      const {w,h,scale}=ctx.size(),dpi=Math.min(devicePixelRatio||1,2),reach=width*Math.max(1.37,h/w*1.8);
      const gw=Math.round(w*dpi),gh=Math.round(h*dpi);
      if(page.width!==gw||page.height!==gh){page.width=gw;page.height=gh}
      g.setTransform(dpi,0,0,dpi,0,0);
      g.clearRect(0,0,w,h);
      g.lineCap=g.lineJoin='round';
      const inSight=(o,r)=>Math.abs(o.x-view.x)<r&&Math.abs(o.z-view.z)<r;
      const project=a=>ctx.project(a.x,geo.surface(a.x,a.z),a.z);
      const visible=p=>p.distance>ctx.cam.near&&p.distance<ctx.distance+reach&&p.x>14&&p.x<w-14&&p.y>12&&p.y<h-14;
      // The terrain road mask intentionally fades out once individual lanes
      // are smaller than a pixel. Retain the strategic network as a quiet
      // cartographic layer so a country view still communicates the passes
      // and corridors between capitals without drawing every county track.
      if(width>420){
        const fade=clamp((width-420)/760,0,1)*(.82-.18*clamp((width-2480)/1340,0,1));
        g.save();g.beginPath();
        for(const line of strategic){
          if(!line.contains(view.x,view.z,reach*1.08))continue;
          let started=false,last=null;
          for(const v of line.pts){
            if(!inSight(v,reach*1.08)){started=false;continue}
            const p=project(v);
            if(p.distance<ctx.cam.near||p.distance>ctx.distance+reach||
              p.x<-24||p.x>w+24||p.y<-24||p.y>h+24){started=false;continue}
            if(!started){g.moveTo(p.x,p.y);started=true}
            else if(!last||Math.abs(last.x-p.x)+Math.abs(last.y-p.y)>1.5)g.lineTo(p.x,p.y);
            last=p;
          }
        }
        g.globalAlpha=.27*fade;g.lineWidth=2.1;g.strokeStyle='#211b16';g.stroke();
        g.globalAlpha=.62*fade;g.lineWidth=.78;g.strokeStyle='#d4ad70';g.setLineDash([3.2,4.8]);g.stroke();
        g.restore();
      }
      // Major watercourses remain legible after the physical channel has
      // dropped below a pixel. Draw a restrained blue-grey cartographic
      // stroke under the place names; close views continue to use the actual
      // dynamic water surface and never receive this overlay.
      function rivers(paths,fade){
        if(fade<=0)return;
        g.save();g.beginPath();
        for(const line of paths){
          if(!line.contains(view.x,view.z,reach*1.08))continue;
          let started=false,last=null;
          for(const v of line.pts){
            if(!inSight(v,reach*1.08)){started=false;continue}
            const p=project(v);
            if(p.distance<ctx.cam.near||p.distance>ctx.distance+reach||
              p.x<-24||p.x>w+24||p.y<-24||p.y>h+24){started=false;continue}
            if(!started){g.moveTo(p.x,p.y);started=true}
            else if(!last||Math.abs(last.x-p.x)+Math.abs(last.y-p.y)>1.5)g.lineTo(p.x,p.y);
            last=p;
          }
        }
        g.globalAlpha=.24*fade;g.lineWidth=2.8;g.strokeStyle='#173b4b';g.stroke();
        g.globalAlpha=.62*fade;g.lineWidth=1.05;g.strokeStyle='#82b8c5';g.stroke();
        g.restore();
      }
      rivers(main,clamp((width-760)/920,0,1)*(.86-.24*clamp((width-2500)/1320,0,1)));
      rivers(outer,clamp((width-90)/320,0,1)*.93);
      rivers(tributaries,clamp((width-90)/320,0,1)*(.73-.34*clamp((width-900)/2170,0,1)));
      // Water crossings remain discoverable even with an inland city selected.
      if(width>22&&width<1550){
        g.save();g.beginPath();
        for(const line of seaLanes){
          if(!line.contains(view.x,view.z,reach))continue;
          let start=true;
          for(let i=line.sea.first;i<=line.sea.last;i++){
            const v=line.pts[i],p=ctx.project(v.x,0,v.z);
            if(p.distance<=ctx.cam.near||p.distance>ctx.distance+reach){start=true;continue}
            if(start)g.moveTo(p.x,p.y);else g.lineTo(p.x,p.y);
            start=false;
          }
        }
        g.globalAlpha=Math.min(.83,(width-22)/76,(1550-width)/500);
        g.lineWidth=2.8;g.strokeStyle='#254c56';g.stroke();
        g.setLineDash([3.5,5]);g.lineWidth=1.42;g.strokeStyle='#b3efeb';g.stroke();g.restore();
      }
      // The road and its inscription use the same projected polyline.
      // Sample either side of the anchor to keep the text steady on bends.
      const roadLabels=[];
      if(width>18&&width<1440){
        const strength=Math.min(1,(width-18)/36,(1440-width)/510);
        g.save();g.beginPath();
        for(const [line,{name,start,end}] of ctx.history.routes){
          if(!line.contains(view.x,view.z,reach))continue;
          let prev=null,anchor,dist=Infinity;
          const margin=Math.min(14,(end-start)*.19);
          for(const v of line.pts){
            if(v.s<start||v.s>end||!inSight(v,reach)){prev=null;continue}
            const p=project(v);
            if(p.distance<ctx.cam.near||p.distance>ctx.distance+reach){prev=null;continue}
            if(!prev){g.moveTo(p.x,p.y);prev=p}
            else if(Math.abs(prev.x-p.x)+Math.abs(prev.y-p.y)>1.7){g.lineTo(p.x,p.y);prev=p}
            if(v.s<start+margin||v.s>end-margin||!visible(p))continue;
            const d=Math.hypot((p.x-w*.5)/w,(p.y-h*.5)/h);
            if(d<dist){anchor={...p,s:v.s};dist=d}
          }
          if(anchor&&strength>.34&&(end-start)*scale>78){
            const pad=23/scale,s=anchor.s;
            const a=project(line.sample(s-pad)),b=project(line.sample(s+pad));
            let angle=Math.atan2(b.y-a.y,b.x-a.x);
            if(Math.abs(angle)>Math.PI/2)angle-=Math.sign(angle)*Math.PI;
            roadLabels.push({name,anchor,angle:clamp(angle,-.62,.62),dist});
          }
        }
        g.globalAlpha=.49*strength;g.lineWidth=2.75;g.strokeStyle='#3c2917';g.stroke();
        g.globalAlpha=.87*strength;g.lineWidth=1.22;g.setLineDash([6,3.5]);g.strokeStyle='#f4c077';g.stroke();
        g.restore();
      }
      if(width>14&&width<1390){
        const brightness=Math.min(1,(width-14)/47,(1390-width)/570);
        g.beginPath();
        for(const line of tracks[selected]){
          if(!line.contains(view.x,view.z,reach))continue;
          let gap=true,old=null;
          for(const v of line.pts){
            if(!inSight(v,reach)){gap=true;continue}
            const p=project(v);
            if(p.distance<ctx.cam.near||p.distance>ctx.distance+reach){gap=true;continue}
            if(gap){g.moveTo(p.x,p.y);old=p;gap=false}
            else if(Math.abs(old.x-p.x)+Math.abs(old.y-p.y)>1.25){g.lineTo(p.x,p.y);old=p}
          }
        }
        g.globalAlpha=brightness;g.lineWidth=2.65;g.strokeStyle='rgba(56,37,19,.6)';g.stroke();
        g.lineWidth=1.45;g.strokeStyle='#ffe9ab';g.setLineDash([5.1,4.35]);g.stroke();
        g.setLineDash([]);g.globalAlpha=1;
      }
      // Campaign armies follow the surveyed road, including bends and passes.
      // The moving column and its standard have their own projection in columns.js.
      if(width>5&&ctx.game.routes?.length){
        g.save();
        for(const army of ctx.game.routes){
          const line=geo.track(army.from,army.to);
          if(!line||!line.contains(view.x,view.z,reach))continue;
          g.beginPath();
          let started=false;
          for(const p of line.pts){
            if(!inSight(p,reach)){started=false;continue}
            const q=project(p);
            if(q.distance<ctx.cam.near){started=false;continue}
            if(started)g.lineTo(q.x,q.y);else g.moveTo(q.x,q.y);
            started=true;
          }
          g.lineWidth=4.6;g.strokeStyle='#191511bf';g.stroke();
          g.lineWidth=2.2;g.strokeStyle=realm[army.f];g.stroke();
        }
        g.restore();
      }
      const used=new Set();
      function caption(name,p,kind,angle=0,size=14,spread=4){
        if(used.has(name)||!visible(p))return false;
        const textWidth=(size+spread)*name.length-spread;
        const hh=8+size*.43+.5*textWidth*Math.abs(Math.sin(angle));
        const half=5+textWidth*.5;
        if(p.x<half+8||p.x>w-half-8||p.y<hh+5||p.y>h-hh-7||overlap(p.x,p.y,half,hh))return false;
        kept.push([p.x-half-12,p.y-hh-5,p.x+half+12,p.y+hh+5]);used.add(name);
        g.save();g.translate(p.x,p.y);g.rotate(angle);
        g.textAlign='center';g.textBaseline='middle';
        g.font='600 '+size+'px '+font;
        g.lineWidth=kind===1?3.05:3.35;
        g.strokeStyle=kind===1?'rgba(29,55,65,.82)':'rgba(37,32,19,.66)';
        g.fillStyle=kind===1?'#c8e7e8':kind===3?'#ffdc93':'#f0dfba';
        g.shadowColor='rgba(10,16,12,.58)';g.shadowBlur=3.2;g.shadowOffsetY=1;
        for(let i=0;i<name.length;i++){
          const x=(size+spread)*(i-.5*(name.length-1));
          g.strokeText(name[i],x,0);g.fillText(name[i],x,0);
        }
        g.restore();return true;
      }
      for(const {name,anchor,angle} of roadLabels.sort((a,b)=>a.dist-b.dist)){
        for(const sign of [-1,1]){
          const p={...anchor,x:anchor.x-sign*Math.sin(angle)*16,y:anchor.y+sign*Math.cos(angle)*16};
          if(caption(name,p,3,angle,w<620?12:14,3))break;
        }
      }
      const max=Math.floor(clamp((w*h)/98400,3,11));
       const features=width>132?marks:marks.concat(pins);
      let count=0;
      for(const a of features){
        if(!inSight(a,reach)||count>=max)continue;
        if(a.r&&(width>a.r*42||width<Math.min(a.r*.31,14)))continue;
        const water=/[湖海水江洋湾]$/.test(a.name);
         const size=width>1000?17:width<30?14:15;
         if(caption(a.name,project(a),water?1:2,0,w<620?size-2:size,width>720?9:4))count++;
      }
      if(width<33)for(const lake of geo.lakes){
        if(lake.w>view.x+reach||lake.e<view.x-reach||lake.n>view.z+reach||lake.s<view.z-reach)continue;
        caption(lake.name,project({x:(lake.w+lake.e)/2,z:(lake.n+lake.s)/2}),1,0,15,7);
      }
      let painted=0;
       for(const line of lines){
         if(painted>=max||used.has(line.name)||!line.contains(view.x,view.z,reach))continue;
         if(width>1920&&order(line)>5||width>460&&order(line)>16||line.total*scale<96||line.name.length>6)continue;
        const pts=line.pts;
        let best=null,cost=Infinity;
        for(let i=1;i<pts.length;i++){
          const a=pts[i-1],b=pts[i],dx=b.x-a.x,dz=b.z-a.z;
          const length=b.s-a.s;if(length<.0001)continue;
          if(Math.min(a.x,b.x)>view.x+reach||Math.max(a.x,b.x)<view.x-reach||Math.min(a.z,b.z)>view.z+reach||Math.max(a.z,b.z)<view.z-reach)continue;
          const t=clamp(((view.x-a.x)*dx+(view.z-a.z)*dz)/(length*length),0,1);
          const x=mix(a.x,b.x,t),z=mix(a.z,b.z,t);
          if(Math.abs(x-view.x)+Math.abs(z-view.z)>reach*1.15)continue;
          const p=project({x,z});
          if(!visible(p)||p.x<64||p.x>w-64||p.y<40||p.y>h-30||overlap(p.x,p.y,31,24))continue;
          const penalty=Math.hypot((p.x-w*.485)/w,(p.y-h*.565)/h);
          const score=Math.abs(penalty-.28)+.11*Math.abs(dz/length);
          if(score<cost){
            best={p,s:a.s+length*t};cost=score;
          }
        }
        if(!best)continue;
        const offset=25/scale;
        const a=project(line.sample(best.s-offset)),b=project(line.sample(best.s+offset));
        let angle=Math.atan2(b.y-a.y,b.x-a.x);
        if(Math.abs(angle)>Math.PI/2)angle-=Math.sign(angle)*Math.PI;
         if(caption(line.name,best.p,1,clamp(angle,-.55,.55),width>1180?16:13,width>1180?10:5))painted++;
      }
    }
    return draw;
  }
  function install(ctx,container,host,glide){
    const {geo,view}=ctx,thumbnails=new Map();
    const ink=mapInk(ctx,container);
    const pins=new Map();
    function landmarks(w,h,kept,overlap){
      const range=Math.min(545,w*.389);
      const sites=view.width>.28&&view.width<range;
      const ports=view.width>.25&&view.width<Math.min(186,w*.116);
      if(!sites&&!ports&&!pins.size)return;
      const seen=new Set();
      function mark(site,kind,label,action){
        if(Math.hypot(site.x-view.x,site.z-view.z)>view.width*Math.max(2,h/w*3))return;
        const level=kind==='ship'?HanPorts.level(geo,site):geo.surface(site.x,site.z);
        const p=ctx.project(site.x,level,site.z),half=20+label.length*7;
        const x=p.x;
        if(p.distance<ctx.cam.near||p.distance>ctx.distance+view.width*Math.max(1.5,h/w*2)||x<half+4||x>w-half-4)return;
        const fits=y=>y>=16&&y<=h-26&&!overlap(x,y,half,17);
        const lower=kind!=='ship'&&!fits(p.y-19);
        const y=p.y+(lower?21:-19);
        if(!fits(y))return;
        kept.push([x-half,y-15,x+half,y+21]);seen.add(action);
        let pin=pins.get(action);
        if(!pin){
          pin=document.createElement('button');
          pin.className=kind==='ship'?'site-pin port-pin':'site-pin relic-pin';
          pin.dataset.act=action;
          pin.innerHTML='<svg class="ico" aria-hidden="true"><use href="#'+kind+'"/></svg><span></span>';
          pins.set(action,pin);container.append(pin);
        }
        if(pin.lastElementChild.textContent!==label){
          pin.lastElementChild.textContent=label;
          pin.title=(site.water||site.tag)+' · 观赏'+label;
        }
        pin.classList.toggle('below-site',lower);
        pin.style.left=x.toFixed(1)+'px';pin.style.top=y.toFixed(1)+'px';
      }
      if(ports)for(const a of ctx.ports.sites)mark(a,'ship',a.name,'port:'+a.id);
      if(sites)for(const a of ctx.history.all){
        if(a.id==='beacon'&&a.name!=='马圈湾'&&view.width>40)continue;
        const action=a.id==='beacon'?'beacon:'+a.j:'relic:'+a.i;
        mark(a,'book',ctx.history.name(a),action);
      }
      for(const [id,pin] of pins)if(!seen.has(id)){pin.remove();pins.delete(id)}
    }
    let mini,nodes=[],blocked=[],selection=ctx.game.selected;
    function navigator(){
      if(!mini||!mini.isConnected||!mini.offsetWidth)return;
      const rect=sheet(view);
      if(!thumbnails.has(rect))thumbnails.set(rect,relief(geo,560,rect));
      const g=mini.getContext('2d'),{w,h}=ctx.size(),sx=mini.width/rect.w,sz=mini.height/rect.h;
      g.drawImage(thumbnails.get(rect),0,0,mini.width,mini.height);
      g.fillStyle='#15150826';g.fillRect(0,0,mini.width,mini.height);
      g.save();g.translate(-rect.x*sx,-rect.z*sz);
      if(view.width>=145){
        g.beginPath();
        for(const [x,y] of [[0,0],[w,0],[w,h],[0,h]]){
          const p=ctx.unproject(x,y),dx=clamp(p.x-view.x,-view.width*2,view.width*2),dz=clamp(p.z-view.z,-view.width*2,view.width*2);
          g.lineTo((view.x+dx)*sx,(view.z+dz)*sz);
        }
        g.closePath();g.fillStyle='rgba(255,241,172,.16)';g.fill();g.lineWidth=3;g.strokeStyle='#ffedb3';g.stroke();
      }
      g.lineWidth=1.75;g.strokeStyle='#1b1b13b9';
      for(const t of geo.towns){
        const x=t.x*sx,y=t.z*sz;
        const r=t.rank===5?5:t.rank>2?3.3:2.44;
        g.fillStyle=realm[ctx.game.cities[t.id].f];
        g.fillRect(x-r,y-r,2*r,2*r);g.strokeRect(x-r,y-r,2*r,2*r);
      }
      const a=geo.towns[selection];
      g.strokeStyle='#fff0a2';g.lineWidth=3;g.beginPath();g.arc(a.x*sx,a.z*sz,12,0,2*Math.PI);g.stroke();
      if(view.width<145){
        const x=view.x*sx,y=view.z*sz;
        g.strokeStyle='#fff2c2';g.lineWidth=3;
        g.beginPath();g.moveTo(x-20,y);g.lineTo(x+20,y);g.moveTo(x,y-20);g.lineTo(x,y+20);g.stroke();
      }
      g.restore();
    }
    function panels(){
      const base=host.getBoundingClientRect();
      blocked=[...host.querySelectorAll('#layers,#wx-watch,#orient,.minimap,#zoom,#bottom,#realm-bar,#ranges,#scale-readout')].map(el=>{
        const p=el.getBoundingClientRect();
        return [p.left-base.left,p.top-base.top,p.right-base.left,p.bottom-base.top];
      }).filter(b=>b[2]>b[0]);
    }
    function sync(){
      selection=ctx.game.selected;
      nodes=[...container.querySelectorAll('.town')];
      panels();
      mini=host.querySelector('.minimap canvas');
      if(!mini)return;
      mini.onpointerdown=e=>{
        e.stopPropagation();e.preventDefault();
        const box=mini.getBoundingClientRect(),rect=sheet(view);
        const x=rect.x+(e.clientX-box.left)*rect.w/box.width,z=rect.z+(e.clientY-box.top)*rect.h/box.height;
        const target=geo.nearest(x,z);
        const pick=Math.hypot(target.x-x,target.z-z)<45;
        if(pick)root.liveSelect(target.id);
        glide({x:pick?target.x:x,z:pick?target.z:z,width:Math.max(320,Math.min(view.width,680)),elevation:1.06,yaw:0},540);
      };
    }

    function labels(){
      if(document.body.classList.contains('scenic'))return;
      host.style.setProperty('--north',view.yaw+'rad');
      const {w,h}=ctx.size(),wide=view.width>490||(view.x>3520&&view.width>183),small=w<720;
      container.classList.toggle('distant',wide);
      container.classList.toggle('county',view.width>=17);
      container.classList.toggle('intimate',view.width<1.06);
      // In the whole-country view the navigator would obscure Liaodong.
      // Re-measure collision rectangles only when entering or leaving it.
      if(mini&&mini.parentElement.hidden!==(view.width>=2350)){
        mini.parentElement.hidden=view.width>=2350;
        panels();
      }
      const kept=blocked.slice();
      const overlap=(x,y,half,hh)=>kept.some(([x0,y0,x1,y1])=>x+half+3>x0&&x-half-3<x1&&y+hh>y0&&y-hh<y1);
      const visible=[];
      for(const t of geo.towns){
        const el=nodes[t.id];if(!el)continue;
        const p=ctx.project(t.x,geo.surface(t.x,t.z),t.z);
        if(p.distance<ctx.cam.near||p.distance>ctx.distance+view.width*Math.max(1.1,h/w*1.8)||
          p.x<-3||p.y<2||p.x>w+3||p.y>h-3||view.width<Math.min(.77,t.w*.68)){
          if(!el.hidden)el.hidden=true;continue;
        }
        const priority=t.id===selection?99:(el.classList.contains('capital')?9:t.rank+(el.classList.contains('near')?2:0));
        visible.push({t,p,el,priority});
      }
      visible.sort((a,b)=>b.priority-a.priority||a.t.id-b.t.id);
      for(const {t,p,el,priority} of visible){
        const compact=wide&&t.id!==selection;
        const badge=ctx.weather.mapVisible&&view.width>=17?(small?8:10):0;
        const half=(compact?(t.name.length*7+(small?6:10)):small?57:72)+badge,hh=compact?(small?11:13):18;
        const x=clamp(p.x,half+6,w-half-6);
        let offset=compact?16:25;
        if(view.width<34){
          for(const a of [-1,1])for(const b of [-1,1]){
            const dx=a*t.w*.5,dz=b*t.d*.5;
            const u=t.x+dx*t.co+dz*t.si,v=t.z+dz*t.co-dx*t.si;
            const corner=ctx.project(u,geo.surface(t.x,t.z)+.025,v);
            if(corner.distance>ctx.cam.near)offset=Math.max(offset,p.y-corner.y+24);
          }
        }
        const gap=Math.min(offset,Math.max(29,h*.391)),above=p.y-gap,below=p.y+(compact?16:gap);
        const okay=y=>y>hh+3&&y<h-hh-5&&!overlap(x,y,half,hh);
        const lower=!okay(above),y=lower?below:above;
        // At country scale the map is a strategic atlas, not a county index.
        // Keep capitals, commanderies and the selected/nearby seats in the
        // label layer; the remaining settlements stay as coloured diamond
        // markers and return when the camera moves into the regional scale.
        const minor=view.width>1430&&t.x>330&&priority<4&&!['敦煌','玉门','乐浪','交趾','日南'].includes(t.name);
        const hide=minor||lower&&!okay(y)||Math.abs(p.x-x)>half-.5||(!wide&&view.width<1.16);
        if(!hide)kept.push([x-half,y-hh,x+half,y+hh]);
        if(hide&&view.width<17){el.hidden=true;continue}
        const dot=hide&&view.width>=17;
        el.hidden=false;
        el.style.left=p.x.toFixed(1)+'px';el.style.top=p.y.toFixed(1)+'px';
        el.style.setProperty('--tag-x',(x-p.x).toFixed(1)+'px');el.style.setProperty('--tag-y',(y-p.y).toFixed(1)+'px');
        el.classList.toggle('silent',dot);el.classList.toggle('below',lower);
        el.classList.toggle('principal',priority>=4);
        el.tabIndex=dot?-1:0;
      }
      landmarks(w,h,kept,overlap);
      ink(selection,kept,overlap);
      navigator();measure(ctx,host);
    }
    return {sync,labels,panels};
  }
  function fallback(container,geo,game){
    const canvas=container.querySelector('.terrain');
    if(!canvas.width||canvas.width<1000){
      const background=relief(geo,2700,atlas);
      canvas.width=background.width;canvas.height=background.height;
      canvas.getContext('2d').drawImage(background,0,0);
    }
    return geo.tracks.map(t=>{
      const d=t.pts.map(p=>[((p.x-atlas.x)*1000/atlas.w).toFixed(2),((p.z-atlas.z)*650/atlas.h).toFixed(2)].join(',')).join(' ');
      return '<polyline class="route '+([t.a,t.b].includes(game.selected)?'adj':'')+'" points="'+d+'"'+
        (t.sea?' stroke-dasharray="2 2"':'')+'/>';
    }).join('');
  }
  root.HanAtlas={install,fallback,relief,sheet,atlas};
})(window);

