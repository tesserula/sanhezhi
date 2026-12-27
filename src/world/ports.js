// SPDX-License-Identifier: MPL-2.0
/* Landing sites for the campaign and sightseeing cameras. A wharf's local
 * +X follows the quay and +Z points into the water. Distances on the chart
 * are kilometres, dimensions in the boatyard and on the wharf are metres.
 * These are game locations chosen on the terrain, not historical surveys. */
(function(root){
  'use strict';
  const {clamp,smooth}=typeof module==='undefined'?root.HanWorld:require('./geography.js');
  const kinds={
    trade:{name:'商港',fleet:['trader','grain','sampan']},
    naval:{name:'水寨',fleet:['tower','patrol','transport']},
    grain:{name:'漕港',fleet:['grain','skiff','trader']},
    fish:{name:'渔埠',fleet:['fisher','sampan','skiff']},
    strait:{name:'渡港',fleet:['strait','fisher','sampan']},
    sea:{name:'海港',fleet:['seagoing','trader','fisher']}
  };
  // Town, landing name suffix, use, river id, station, side of the channel.
  const inland=[
    ['江陵','港','trade',184,1206.1802,1], // 长江
    ['夏口','水寨','naval',178,6.4143,1], // 长江
    ['武昌','港','trade',179,91.4207,-1], // 长江
    ['巴丘','水寨','naval',217,28.8161,-1], // 湘水
    ['长沙','粮津','grain',98,652.1416,-1], // 湘水
    ['武陵','渔市','fish',215,6.6882,1], // 沅水
    ['公安','渡','fish',184,1245.0795,1], // 长江
    ['夷陵','港','grain',184,1065.2791,1], // 长江
    ['襄阳','水寨','naval',134,103.3895,-1], // 汉水
    ['建业','水寨','naval',221,23.025,-1], // 长江东汊
    ['京口','港','trade',179,754.5278,-1], // 长江
    ['柴桑','船坞','naval',179,224.3969,-1], // 长江
    ['牛渚','津','grain',179,616.8976,-1], // 长江
    ['濡须','水寨','naval',226,20.5133,-1], // 巢水
    ['芜湖','渔市','fish',213,177.4986,-1], // 清弋水
    ['豫章','港','grain',137,621.0961,-1], // 赣水
    ['吴郡','渔市','fish',222,23.5935,1], // 胥江
    ['钱唐','港','trade',214,260.3643,1], // 钱塘江
    ['会稽','津','fish',224,25.8643,-1], // 越水
    ['成都','锦津','trade',206,0.209,-1], // 锦江
    ['江州','港','trade',184,433.861,1], // 长江
    ['永安','水寨','naval',184,867.5859,1], // 长江
    ['汉中','粮津','grain',133,65.5107,1], // 汉水
    ['涪城','津','fish',202,190.7208,1], // 涪水
    ['江阳','港','grain',184,215.5309,1], // 长江
    ['西城','渡','fish',133,378.349,-1], // 汉水
    ['长安','渭津','grain',42,508.9367,-1], // 渭水
    ['洛阳','港','grain',194,262.1785,1], // 洛水
    ['邺城','津','fish',51,207.5375,-1], // 漳水
    ['寿春','水寨','naval',188,28.2506,-1], // 淮水
    ['合肥','津','fish',227,15.1037,-1], // 淝水
    ['彭城','港','trade',189,226.1919,-1], // 泗水
    ['下邳','港','grain',189,303.1145,1], // 泗水
    ['淮阴','港','grain',188,286.1989,-1], // 淮水
    ['南海','港','trade',146,15.2935,-1], // 西江
    ['苍梧','港','trade',149,0.7675,-1], // 西江
  ];
  // Shoreline in projected kilometres, heading out to sea in radians.
  const coast=[
    ['狗邪','渡口','strait',3586.826893,1137.540261,-0.386079,564],
    ['对马','北津','strait',3640.500746,1221.801921,1.775939,564],
    ['对马','南津','strait',3640.13782,1223.554783,2.353047,565],
    ['一支','北津','strait',3690.977472,1267.573623,1.087037,565],
    ['一支','南津','strait',3690.168581,1272.463482,0.029415,566],
    ['末卢','渡口','strait',3715.436056,1299.458229,-2.997049,566],
    ['东莱','海港','sea',2808.411265,943.492293,3.072503],
    ['章安','海港','sea',2984.557411,1928.466499,-3.115533],
    ['东冶','海港','sea',2804.095575,2236.698603,-0.082792],
    ['平郭','海港','sea',2927.437298,632.598898,-1.7523],
    ['合浦','海港','sea',1788.27949,2763.360314,-1.421938],
    ['日南','海港','sea',1568.649431,3288.419353,2.992179],
    ['徐闻','海港','sea',1889.820265,2914.258776,-0.456709],
    ['伊都','海港','sea',3738.54389,1279.77775,1.422804],
  ];
  function chart(geo){
    const sites=[];
    function add(city,suffix,kind,location){
      const town=geo.towns.find(t=>t.name===city);
      const id=sites.length,{yaw,width}=location;
      const small=kind==='fish',open=location.sea;
      const radius=small?41:kind==='strait'?54:66;
      const reach=open?48:clamp(width*165,12,small?19:32);
      // Clearance from the shore to the first passing lane, in metres.
      // Two-masted ships need more room beyond the long coastal piers.
      const nearLane=kind==='sea'?102:open?91:80;
      const spacing=radius*.61,swap=id%2?-1:1;
      const access=small?0:radius*.188*swap;
      const berths=kinds[kind].fleet.map((type,k)=>({
        type,x:k?(k===1?-1:1)*(spacing+Math.sin(id*1.31+k)*2.73):swap*(small?2:4),
        edge:k?Math.max(open?29:9,reach*(.54+((id*3+k*2)%7)*.063)):reach,
        dir:k===1?-1:1
      }));
      const sailing=open||width>=.37?kinds[kind].fleet.slice(0,open?2:1):[];
      sites.push({id,name:city+suffix,city,town:town.id,kind,radius,reach,nearLane,berths,access,sailing,
        co:Math.cos(yaw),si:Math.sin(yaw),...location});
    }
    for(const [city,suffix,kind,river,s,side] of inland){
      add(city,suffix,kind,bank(geo.rivers[river],s,side));
    }
    for(const [city,suffix,kind,x,z,yaw,route] of coast){
      const link=geo.tracks[route];
      const water=link?geo.towns[link.a].name+'—'+geo.towns[link.b].name:
        ['东莱','平郭'].includes(city)?'渤海':z>2450?'南海':'东海';
      add(city,suffix,kind,{x,z,yaw,sea:true,route,water});
    }
    return sites;
  }
  function bank(r,s,side){
    const p=r.sample(s),yaw=p.angle-side*Math.PI/2,si=Math.sin(yaw),co=Math.cos(yaw);
    return {river:r.id,s:p.s,side,yaw,si,co,width:p.width,sea:false,water:r.name,
      x:p.x-si*p.width*.5,z:p.z-co*p.width*.5};
  }
  // At an oblique road crossing, align small ferry piers with the actual
  // bank, leaving the middle of the road clear for the military transport.
  function ferry(geo,o,direction){
    const r=geo.rivers[o.riverId],angle=o.angle-o.bearing;
    const sign=direction*Math.sign(Math.sin(angle));
    const shift=Math.cos(angle)*direction*o.span*.5;
    const s=o.at+shift;
    for(const dx of [-sign*.024,sign*.024,0,-.051,.051,-.11,.11,-.18,.18]){
      const p=bank(r,s+dx,sign);
      const clear=(u,d)=>{
        const a=point(p,u,d),v=geo.river(a.x,a.z);
        return v?v.width*.5-v.distance:-1;
      };
      if(clear(0,-8)>0||clear(-9,29)<.006||clear(9,29)<.006)continue;
      return p;
    }
    return null;
  }
  function point(p,x,z){
    return {x:p.x+(x*p.co+z*p.si)*.001,z:p.z+(z*p.co-x*p.si)*.001};
  }
  // A short cart track from the slipway, through the yard behind the
  // warehouses and, when it stays on dry ground, to a nearby highway.
  function approach(geo,p,coast){
    const start=point(p,p.access,-21),yard=point(p,p.access,-62);
    const path=[start,yard];
    const target=geo.road(yard.x,yard.z,.57);
    if(!target||target.line.sea&&target.s>target.line.sea.start&&target.s<target.line.sea.end)return path;
    const n=Math.ceil(target.distance/.012);
    if(n<1)return path;
    const bend=point(p,p.access,-67);
    for(let i=1;i<=n;i++){
      const t=i/n,k=1-t;
      const x=k*k*yard.x+2*t*k*bend.x+t*t*target.x;
      const z=k*k*yard.z+2*t*k*bend.z+t*t*target.z;
      if((p.sea?coast(x,z):geo.shore(x,z))<.009||geo.townDistance(geo.nearest(x,z),x,z)<.05)return [start,yard];
      path.push({x,z});
    }
    return path;
  }
  function level(geo,p){
    if(p.sea)return 0;
    const q=point(p,0,p.reach);
    return geo.surface(q.x,q.z)-geo.exaggeration*.00188;
  }
  // Keep room for sheds, moored hulls, their rigging and the landing steps.
  function occupies(p,x,z,margin=0){
    const u=(x-p.x)*1000,v=(z-p.z)*1000;
    const side=u*p.co-v*p.si,out=u*p.si+v*p.co;
    return Math.abs(side)<p.radius+margin&&out>-76-margin&&out<p.reach+10+margin;
  }
  // Two straight reaches and two turning basins, in metres. The tangent
  // joins continuously at both ends. The camera uses the same ship clock.
  const half=53,turn=31,leg=2*half+Math.PI*turn;
  function passage(p,time,slot=0){
    const d=(time*2.13+p.id*19+leg*slot)%(2*leg),side=d<leg?1:-1,u=d%leg;
    const a=Math.max(0,u-2*half)/turn;
    return {x:side*(Math.min(u,2*half)-half+turn*Math.sin(a)),
      z:p.nearLane+turn*(1-side*Math.cos(a)),angle:Math.PI*.5-a+(side<0?Math.PI:0)};
  }
  // Ease traffic away from the moored craft without shifting the opposite
  // lane or changing the route clock as the camera moves between tiles.
  function channel(sites,s,width,offset){
    if(!sites)return offset;
    for(const p of sites){
      if(p.side*offset<=0)continue;
      const d=Math.abs(s-p.s);
      if(d>.28)continue;
      const safe=Math.max(.046,.5-(p.sailing.length?166:p.reach+19)/(1000*width));
      const inward=Math.max(0,Math.abs(offset)-safe);
      offset-=p.side*inward*(1-smooth(.092,.28,d));
    }
    return offset;
  }
  const api={kinds,chart,point,level,occupies,channel,approach,passage,ferry};
  if(typeof module!=='undefined')module.exports=api;
  else root.HanPorts=api;
})(typeof window==='undefined'?globalThis:window);
