// SPDX-License-Identifier: MPL-2.0
/* Viewpoints are in city coordinates. Latitude, longitude and height come
 * from the shared projected terrain rather than screen-space approximations. */
(function(root){
  'use strict';
  const {coordinates,clamp,project}=HanWorld;
  const ranges=[
    ['祁连山',99.83,38.13,109],['阴山',110.3,40.93,121],['贺兰山',105.99,38.83,59],
    ['太行山',113.73,36.18,112],['燕山',118.22,40.47,115],['长白山',128.05,42.01,120],
    ['泰山',117.103,36.256,39],['嵩山',112.94,34.505,30],['华山',110.084,34.48,31],
    ['秦岭',107.77,33.92,130],['大巴山',108.63,32.16,94],['剑门关',105.56,32.22,13],
    ['岷山',103.6,32.64,87],['横断山',99.54,28.03,163],['巫山',109.94,31.08,48],
    ['庐山',115.99,29.57,24],['武当山',111.002,32.40,35],['大别山',115.74,31.13,75],
    ['洞庭湖',112.84,29.30,57],['鄱阳湖',116.32,29.10,65],['太湖',120.15,31.22,43],
    ['南岭',112.85,24.95,127],['武夷山',117.76,27.7,74],['东海',124.84,28.64,320],
    ['黄海',123.9,34.9,235],['渤海',119.91,38.5,134],['南海',114.8,19.83,310]
  ].map(([name,lon,lat,r])=>({name,...project(lon,lat),r}));
  // Geographic labels only. They are independent of the city roster and
  // do not become targets for a march, a siege or a city visit.
  const outerRanges=[
    ['喜马拉雅山',84.3,28.8,365],['塔里木盆地',82.6,39,220],['天山',82.5,42.7,172],
    ['帕米尔高原',73.4,38.3,185],['昆仑山',82,35.7,213],['兴都库什山',69.8,35.8,132],
    ['印度河平原',71.3,29.1,166],['恒河平原',82.5,25.9,230],['德干高原',77.3,17.2,295],
    ['印度洋',76,4,530],['阿拉伯海',65,16.4,365],['孟加拉湾',88.2,15.5,365],
    ['伊朗高原',54.4,32.7,257],['两河流域',44.4,33,183],['波斯湾',51.6,26.1,105],
    ['阿拉伯半岛',44.5,22.6,280],['红海',38.3,21.1,138],['里海',51,41.6,189],
    ['高加索山',44,42.7,115],['小亚细亚',34.1,39.1,207],['黑海',34.6,43.3,207],
    ['地中海',19,35.6,385],['巴尔干半岛',22.1,42.3,165],['亚平宁半岛',12.6,42.4,135],
    ['阿尔卑斯山',10,46.6,164],['伊比利亚半岛',-3.7,40.1,201],['喀尔巴阡山',24.8,47.2,142],
    ['多瑙河平原',19.3,46.3,92],['波罗的海',19.8,57.6,169],['北海',3.5,56.3,178],
    ['东欧平原',34.6,54,330],['乌拉尔山',59.5,58,156],['贝加尔湖',108.2,53.5,108],
    ['蒙古高原',105,47.5,313],['大兴安岭',122.4,49.5,118],['鄂霍次克海',148,53,264],
    ['日本海',134.5,40.1,198],['太平洋',146,28,467],['中南半岛',103.2,14.3,185],
    ['马来半岛',101.4,5.4,108],['苏门答腊岛',101.6,-.7,157],['吕宋岛',121,16.6,116]
  ].map(([name,lon,lat,r])=>({name,...project(lon,lat),r}));
  const regions=[
    ['西域',83.8,40.1,1900,-.23],['中亚',66,37.5,1480,-.39],
    ['印度',78.5,23.7,2420,-.28],['中东',44,33.8,2440,-.57],['欧洲',14.8,43.2,3760,-.86],
    ['朝鲜半岛',127.8,37.5,1140,-.19],['日本',129.92,33.8,267,-.19],
    ['对马海峡',129.45,34.43,462,-.24]
  ].map(([name,lon,lat,width,yaw])=>({name,...project(lon,lat),width,yaw,elevation:1.07}));
  function coordinateLabel(x,z,precision){
    const {lon,lat}=coordinates(x,z);
    const east=(lon+540)%360-180;
    return Math.abs(east).toFixed(precision)+(east<0?'°W':'°E')+'　'+
      Math.abs(lat).toFixed(precision)+(lat<0?'°S':'°N');
  }
  function local(t,x,z,width,yaw=.38,elevation=.37){
    return {x:t.x+x*t.co+z*t.si,z:t.z+z*t.co-x*t.si,width,yaw:t.angle+yaw,elevation};
  }
  // Camera presets correspond to the survey locations in tools/vistas.tsv.
  // Fit portrait devices by preserving the horizontal field of view.
  const scenes=[
    [7.65,2.8,0.314],[13.69,2.31,0.333],[5,0.26,0.294],[7,0.18,0.29],
    [9.27,0.64,0.322],[11.22,1.09,0.353],[10,0.2,0.286],[10,0.28,0.321],
    [92,0.31,0.619],[59,0.52,0.574],[7.46,0.886,0.291],[6.11,0.73,0.314],
    [8,0.91,0.33],[9.6,-0.64,0.287],[11.4,0.38,0.325],[21.4,0.38,0.287],
    [6.3,0.38,0.36],[13.46,-1.63,0.315],[9,0.31,0.31],[6.2,1.42,0.24],
    [9,0.467,0.35],[8.46,1.28,0.319],[12.91,1.4,0.31],[8.91,0.907,0.351],
    [6.83,2.84,0.343],[18.7,0.58,0.393],[8.4,1.05,0.271],[9.8,0.27,0.25],
    [11.4,0.4,0.332],[7.39,1.819,0.344],[12.5,0.48,0.401],[14,0.33,0.302],
    [7.31,0.57,0.428],[3.17,-1.2,.35],[3.23,1.04,.312],[2.06,.78,.36]
  ];
  const groups=[
    ['峡江与湖泊',[11,10,12,19,13,23,24,3,26,9,8]],
    ['关隘与古道',[2,35,18,17,16,33,15,34,14,27]],
    ['群山与高原',[0,1,5,4,6,7,20,21,22,28,29,30,31,25,32]]
  ];
  // Optional water studies use the exact same projected scene as campaign
  // play. Only the initial framing and light change on entering a viewpoint.
  const waters=[
    ['黄海潮滩',2749.53,1197.06,.183,-.762,.168,0],
    ['太湖归帆',2844.4649,1672.3007,.173,-.618,.188,0,true],
    ['长安宫池',1778.6651,1363.619,.222,-.39,.193,2],
    ['黄河峡谷',1923.9168,1161.7633,1.724,.326,.372,0],
    ['成都舟渡',1317.997,1748.26,.206,.373,.177,0],
    ['长白天池',3390.0081,393.6191,1.37,1.373,.136,0],
    ['赤壁夕照',2227.402,1845.124,.524,1.146,.214,2],
    ['长江入海',2980,1633,122,0,.888,0]
  ].map(([name,x,z,width,yaw,elevation,light,boat])=>({name,x,z,width,yaw,elevation,light,boat}));
  function waterView(ctx,point){
    const {width,yaw,elevation}=point;
    const {x,z}=point.boat?HanBanks.fishingFocus(point.x,point.z,ctx.uniforms.clock.value):point;
    return {x,z,width:width*clamp(ctx.size().aspect/(16/9),.86,1.56),yaw,elevation};
  }


  const closePass=[
    [2,.151,.207,.197],[15,.181,-.36,.216],[16,.174,.47,.218],[17,.201,.57,.241],
    [18,.179,-.548,.22],[33,.203,.376,.216],[34,.145,.099,.208],[35,.163,3.622,.21]
  ];
  function landmark(ctx,i,wide=false){
    const a=ctx.geo.vistas[i],[span,yaw,elevation]=scenes[i];
    const gate=closePass.find(v=>v[0]===i);
    if(gate&&!wide){
      return {x:a.x+(i===35?.029:0),z:a.z-(i===35?.0075:0),width:gate[1]*clamp(ctx.size().aspect/1.67,.79,1.63),
        yaw:a.heading+gate[2],elevation:gate[3]};
    }
    const width=span*clamp(ctx.size().aspect/1.7,.79,1.65);
    return {x:a.x,z:a.z,width,yaw,elevation};
  }
  const market=p=>p.districts.find(a=>a.kind==='market')||p.districts[1];
  function detailPose(ctx,id,kind){
    const {geo,cities}=ctx,t=geo.towns[id],p=cities.plans[id];
    const ratio=clamp(ctx.size().aspect/1.62,.81,1.61);
    const [type,number]=kind.split('/'),i=+number;
    if(type==='entry'){
      const a=p.gates[i]||p.gates.find(g=>g.central);
      const width=(a.main||a.name ? .12 : .094)*ratio;
      const look=local(t,a.x*.001,a.z*.001,width,a.angle+(a.side===2?-.35:.357),.173);
      return {look,label:a.title};
    }
    if(type==='canal'&&p.canals[i]){
      const a=p.canals[i],mid=.5*(a.from+a.to);
      const axis=a.axis?'z':'x',across=a.axis?'x':'z';
      const span=p.spans.filter(s=>!s.outer&&s[across]===a.at).sort((u,v)=>Math.abs(u[axis]-mid)-Math.abs(v[axis]-mid))[0];
      const at=((span?.[axis]??mid)+19)*.001;
      const look=local(t,a.axis?a.x*.001:at,a.axis?at:a.z*.001,.124*ratio,1.407-a.axis*Math.PI*.5,.169);
      return {look,label:'水巷 · '+(i+1)};
    }
    if(type==='link'&&p.links[i]){
      const a=p.links[i];
      return {look:local(t,a.x*.001,a.z*.001,.211*ratio,.54,.236),label:a.title};
    }
    if(type==='pool'&&p.ponds[i]){
      const o=p.ponds[i];
      const look=o.built?local(t,o.x*.001,o.z*.001,.257*ratio,-.623,.197):
        local(t,o.x*.001,o.z*.001,clamp(Math.min(o.rx,o.rz)*.00218,.069,.346)*ratio,
          o.rx>117?.646:.232,Math.min(o.rx,o.rz)<60?.374:.259);
      return {look,label:o.title};
    }
    const a=p.districts[i]||p.districts[0];
    const {kind:k,x,z,w,d}=a;
    if(p.western){
      const primary=i===0,scale=Math.min(primary?1.65:1.23,w/75,d/73);
      const span=primary?.105:a.role==='market'?.072:.087;
      return {look:local(t,x*.001,z*.001,span*scale*ratio,.37,primary?.305:.39),label:a.title};
    }
    if(p.eastern){
      const scale=Math.min(1.38,w/54,d/48),hall=a.role==='hall'||a.role==='guest';
      const span=hall?.074:a.role==='tower'?.058:a.role==='store'?.103:.059;
      return {look:local(t,x*.001,(z-(hall?d*.108:0))*.001,span*scale*ratio,.42,hall?.238:.313),label:a.title};
    }
    if(k==='terraces'){
      const name=['冰井台','铜雀台','金虎台'];
      const j=type==='platform'?Math.min(2,+kind.split('/')[2]):1;
      const look=local(t,(x-15)*.001,(z+(j-1)*d*.302)*.001,ratio*(type==='platform'?.269:.527),
        type==='platform'?.857:1.086,type==='platform'?.306:.33);
      return {look,label:type==='platform'?name[j]:a.title};
    }
    const broad=k==='palace'||k==='office'||k==='estate';
    const span=broad?k==='palace'?.181:.126:k==='market'?.099:clamp(Math.max(w,d)*.00127,.088,.188);
    const look=local(t,x*.001,(z-(broad?d*.111:0))*.001,ratio*span,
      broad?.474:k==='market'?.126:.67,broad?.247:k==='market'?.166:.413);
    return {look,label:a.title};
  }
  function pose(ctx,id,kind){
    if(kind.includes('/'))return detailPose(ctx,id,kind).look;
    const {geo,cities}=ctx,t=geo.towns[id],p=cities.plans[id];
    const {aspect}=ctx.size();
    const size=Math.max(t.w,t.d),base=Math.max(t.w*1.53,t.d*1.53,size*.96*aspect,1.08);
    const ratio=clamp(aspect/1.52,.91,1.63);
    switch(kind){
    case 'region':
      return {x:t.x,z:t.z,width:Math.max(330,aspect*292),elevation:1.12,yaw:0};
    case 'gate':{
      const a=p.gates.find(g=>g.central);
      return local(t,a.x*.001,a.z*.001,.164*ratio,t.name==='襄阳'?-.39:.39,.167);
    }
    case 'hall':{
      if(p.builders)return detailPose(ctx,id,'district/0').look;
      const a=p.districts[0];
      return local(t,a.x*.001,(a.z-a.d*.111)*.001,(a.kind==='palace'?.228:.163)*ratio,.59,.268);
    }
    case 'counter':
    case 'talk':
    case 'people':
    case 'lane':
    case 'street':{
      const a=market(p);
      const row=a?.kind==='market'?HanMarket.rows(a,p):null;
      if((kind==='talk'||kind==='counter')&&a?.kind==='market'&&HanMarket.hasCorner(a)){
        // Share the physical corner with the fair, even on a direct link
        // before the city's meshes and residents have finished streaming.
        const trade=kind==='counter';
        const spot=trade?(row||HanMarket.counterView):HanStreet.view(a,id,ctx.uniforms.clock.value,row);
        const x=a.x+spot.x,z=a.z+spot.z;
        const yaw=trade?spot.angle+.981:row?(spot.reverse?Math.PI:0):spot.angle+(spot.reverse?1.473:-1.669);
        const w=.0129*clamp(aspect/1.62,.224,1);
        const distance=w/(.75*Math.min(aspect,1.62));
        const back=distance*Math.cos(.128)-(trade?.00326:.00371)*clamp(.81/aspect,1,2);
        return local(t,x*.001-back*Math.sin(yaw),z*.001-back*Math.cos(yaw),w,yaw,.128);
      }
      if(row&&(kind==='lane'||kind==='people')){
        const close=kind==='people',yaw=-Math.PI*.5;
        const w=close?.0129*clamp(aspect/1.62,.35,1):.043*clamp(aspect/1.78,.76,1.5);
        const distance=w/(.75*Math.min(aspect,1.62));
        return local(t,a.x*.001+distance*Math.cos(.128)-(close?.006:.024),a.z*.001,w,yaw,close?.128:.157);
      }
      if(kind==='people'&&a?.kind==='market'&&!p.builders){
        // Look across both lanes from the edge of the market crossing.
        const w=.0129*clamp(aspect/1.62,.56,1);
        const distance=w*.5/(Math.min(aspect,1.62)*.375);
        const yaw=-.891;
        return local(t,(a.x-5.46)*.001-distance*Math.sin(yaw),
          (a.z+4.57)*.001-distance*Math.cos(yaw),w,yaw,.128);
      }
      if(kind==='lane'&&a?.kind==='market'&&!p.builders){
        // Look between the traders, with the first row of canopies
        // framing the lanterns. Keep the same foreground on narrow glass.
        const w=.043*clamp(aspect/1.78,.76,1.5);
        const distance=w*.5/(Math.min(aspect,1.62)*.375);
        const yaw=-.116;
        return local(t,a.x*.001+.00068,(a.z+49)*.001-distance*Math.cos(yaw),w,yaw,.144);
      }
      return a?detailPose(ctx,id,'district/'+a.id).look:local(t,0,t.d*.237,.121*ratio,.116,.284);
    }
    case 'river':{
      if(t.kind==='chengdu')return local(t,0,.783,.439*ratio,.658,.183);
      if(p.canals.length){
        const a=p.canals.filter(c=>!c.axis).reduce((a,b)=>Math.abs(b.z)<Math.abs(a.z)?b:a);
        const other=p.canals.find(c=>c.axis);
        if(other)return local(t,other.at*.001,a.at*.001,.121*ratio,.677,.273);
        return local(t,.075,a.z*.001,.16*ratio,1.298,.18);
      }
      if(t.name==='江州')return local(t,0,0,5.28*ratio,-.38,.5);
      if(t.name==='襄阳')return local(t,.225,-.98,3.46*ratio,.12,.514);
      if(t.name==='永安')return local(t,.4,.39,4.76*ratio,1.2,.326);
      let spot=null,dist=99;
      for(const o of geo.crossings){
        const d=Math.hypot(o.x-t.x,o.z-t.z);
        if(d<dist){dist=d;spot=o}
      }
      if(spot&&dist<Math.max(3.4,size*2.1)){
        const w=clamp(spot.span*3.72,.43,2.74);
        return {x:spot.x,z:spot.z,width:w*ratio,yaw:Math.atan2(spot.x-t.x,spot.z-t.z)+.57,elevation:.284};
      }
      const water=geo.river(t.x,t.z,4.01);
      if(water&&water.distance<3.96)return {x:water.x,z:water.z,width:Math.max(.98,water.distance*1.1),yaw:Math.atan2(water.x-t.x,water.z-t.z)-.37,elevation:.258};
      return local(t,0,t.d*.48+.19,Math.max(1.2,base*.62),.51,.214);
    }
    case 'ridge':return local(t,0,.16,Math.max(21,aspect*13),.41,.352);
    case 'avenue':{
      const main=p.gates.find(g=>g.central);
      return local(t,main.x*.001,main.z*.001-Math.min(.137,t.d*.23),Math.min(.33,t.d*.56)*ratio,.12,.216);
    }
    default:return local(t,0,.034,base,.722,.548);
    }
  }
  function identify(ctx,x,y){
    const {geo,view}=ctx;
    const p=ctx.unproject(x,y,true);
    if(p.sky)return;
    const height=geo.shore(p.x,p.z)<0?'水面':'约 '+Math.round(geo.elevation(p.x,p.z))+' 米';
    const detail=coordinateLabel(p.x,p.z,3)+'　'+height;
    if(p.x<0||p.z<0||p.x>geo.W||p.z>geo.H){
      const place=outerRanges.find(a=>Math.hypot(p.x-a.x,p.z-a.z)<a.r);
      if(place)return {...p,title:place.name,detail};
      return;
    }
    const t=geo.nearest(p.x,p.z),d=geo.townDistance(t,p.x,p.z);
    const ratio=view.width/ctx.size().w;
    const river=geo.river(p.x,p.z),road=geo.road(p.x,p.z);
    let title='',extra='';
    const site=view.width<95&&ctx.history?.nearest(p.x,p.z,ratio*5);
    if(site)return {...p,title:ctx.history.name(site)+' · '+site.tag,detail};
    const gatepost=geo.vistas.find(o=>o.heading!=null&&Math.hypot(p.x-o.x,p.z-o.z)<Math.max(.108,ratio*5));
    if(gatepost&&view.width<61)return {...p,title:gatepost.name+' · '+(gatepost.i===35?'栈道':gatepost.i===16?'故关':'关道'),detail};
    if(d<Math.max(.083,ratio*6)&&t){
      const u=(p.x-t.x)*t.co-(p.z-t.z)*t.si,v=(p.z-t.z)*t.co+(p.x-t.x)*t.si;
      const plan=ctx.cities.plans[t.id];
      const gate=plan.gates.find(k=>Math.hypot(u*1000-k.x,v*1000-k.z)<32);
      const district=plan.districts.find(a=>Math.abs(u*1000-a.x)<a.w*.5&&Math.abs(v*1000-a.z)<a.d*.5);
      const pool=district?.ponds.find(a=>a.blocked(u*1000-district.x,v*1000-district.z));
      const span=plan.spans.find(a=>{
        const x=u*1000-a.x,z=v*1000-a.z,c=Math.cos(a.angle),s=Math.sin(a.angle);
        return Math.abs(x*c-z*s)<a.width*.5+1&&Math.abs(z*c+x*s)<a.length*.5;
      });
      const channel=plan.canals.find(a=>{
        const along=(a.axis?v:u)*1000;
        return Math.abs((a.axis?u:v)*1000-a.at)<a.width*.5+1&&along>a.from-35&&along<a.to+35;
      });
      const moat=plan.ditches.find(({a,b,c})=>{
        const x=b[0]-a[0],z=b[1]-a[1],dx=u*1000-a[0],dz=v*1000-a[1];
        const f=(x*dx+z*dz)/(x*x+z*z),r=x*dz-z*dx,m=(c[1]-b[1])*x-(c[0]-b[0])*z;
        return f>=0&&f<=1&&r/m>=0&&r/m<=1;
      });
      extra=span?(span.outer?'城濠木桥':'水巷木桥'):channel?'水巷':moat?'城濠':gate?gate.title:
        pool?pool.title:district?district.title:plan.inside(u*1000,v*1000)?'里坊':'城郊';
      title=t.name+(view.width<16?' · '+extra:' · '+t.region);
    }else if(river&&river.distance<=river.width*.55+ratio*5){
      const crossing=geo.crossings.find(o=>o.riverId===river.line.id&&Math.hypot(o.x-p.x,o.z-p.z)<Math.max(.051,ratio*3.5));
      title=river.line.name+(crossing?' · '+(crossing.ferry?'渡口':'木桥'):'');
    }else if(road&&road.distance<.008+ratio*4&&view.width<420){
      const route=ctx.history?.routes.get(road.line);
      const name=route&&road.s>=route.start&&road.s<=route.end&&route.name;
      title=(name?name+' · ':'')+geo.towns[road.line.a].name+' — '+geo.towns[road.line.b].name+(name?'':' 驿道');
      extra='推演路程约 '+Math.round(road.line.total)+' 公里';
    }else{
      const area=geo.lake(p.x,p.z)||ranges.find(a=>Math.hypot(p.x-a.x,p.z-a.z)<a.r);
      if(!area&&view.width>15)return;
      title=area?area.name:t.name+'城郊';
    }
    return {...p,title,detail:extra.includes('公里')?extra:detail};
  }
  root.HanSurvey={pose,detailPose,market,identify,ranges,outerRanges,coordinateLabel,regions,local,groups,landmark,waters,waterView};
})(window);
