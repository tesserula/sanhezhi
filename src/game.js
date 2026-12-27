// SPDX-License-Identifier: MPL-2.0
/* 山河志 · 三国 — Shared starting positions for the atlas and simulation Worker. */
(function (root) {
  'use strict';
  const legacyFactions = [
    {name:'蜀', lord:'刘备', color:'#227664', home:8},
    {name:'魏', lord:'曹操', color:'#365e99', home:4},
    {name:'吴', lord:'孙权', color:'#ae4034', home:12}
  ];
  // Name, original faction, command, civil affairs, strategy.
  const officers = [
    ['刘备',0,89,84,83],['曹操',1,97,95,94],['孙权',2,85,91,89],['诸葛亮',0,92,98,100],
    ['关羽',0,97,63,79],['张飞',0,94,35,53],['赵云',0,96,71,80],['马超',0,95,44,65],
    ['夏侯惇',1,91,70,65],['司马懿',1,96,93,98],['张辽',1,95,65,81],['荀彧',1,66,99,96],
    ['徐晃',1,89,54,75],['夏侯渊',1,90,61,68],['甘宁',2,93,42,76],['陆逊',2,96,87,97],
    ['吕蒙',2,92,74,90],['张昭',2,56,97,87],['孙韶',2,84,62,71],['鲁肃',2,81,92,93]
  ].map(([name,f,war,gov,wit],id)=>({name,f,war,gov,wit,id}));
  // Scenario statistics are keyed by the historical seat. Geography and
  // regional names always come from the projected gazetteer.
  const preset={
    天水:[7100,45,41,55,63],长安:[12000,66,75,80,76],洛阳:[10600,72,88,81,70],
    邺城:[9100,77,61,57,65],许昌:[16800,78,82,78,87],下邳:[8100,56,58,54,62],
    襄阳:[9700,65,72,67,74],汉中:[13200,61,48,71,82],成都:[18600,82,76,85,88],
    永安:[9200,55,52,63,75],江陵:[12600,69,73,64,80],合肥:[11400,57,59,66,80],
    建业:[16300,74,83,78,84],柴桑:[10800,63,63,70,75],长沙:[7600,66,51,55,72],
    会稽:[8000,71,71,52,60],
    沃沮:[3200,63,45,47,75],不耐:[5500,51,63,57,76],伯济:[6000,72,67,76,78],
    目支:[6700,79,60,56,79],斯卢:[5600,70,65,59,75],狗邪:[5200,49,85,53,77],
    对马:[2400,25,74,49,79],一支:[3000,56,80,54,71],末卢:[3300,51,62,45,74],
    伊都:[5700,65,83,58,78],奴国:[5500,62,80,57,77],吉野里:[4100,76,53,71,76],
    楼兰:[4300,31,79,68,76],交河:[5600,52,71,82,79],龟兹:[8800,65,83,74,82],
    于阗:[6900,58,85,66,76],疏勒:[8100,61,83,78,80],撒马尔罕:[9800,69,93,77,82],
    布哈拉:[5800,64,81,66,76],木鹿:[8300,58,91,79,77],巴克特拉:[9100,72,81,82,81],
    迦毕试:[7700,56,82,79,78],富楼沙:[11800,76,84,79,82],呾叉始罗:[8300,69,87,76,80],
    秣菟罗:[11200,79,89,75,82],曲女城:[6100,84,68,64,75],憍赏弥:[7200,78,76,69,77],
    波罗奈:[7900,81,88,64,78],华氏城:[10500,91,83,79,79],毗提舍:[6500,73,81,66,76],
    乌阇衍那:[8800,70,89,74,78],波坦:[7400,74,85,63,77],百门城:[5800,42,82,71,74],
    拉伽:[8100,63,84,73,78],埃克巴坦那:[9400,67,79,85,82],苏萨:[7700,84,81,70,79],
    泰西封:[13400,81,94,80,84],哈特拉:[8800,38,81,92,86],埃德萨:[7400,68,81,76,78],
    安条克:[12600,77,93,81,83],帕尔米拉:[8600,44,96,73,82],大马士革:[8900,82,88,71,79],
    佩特拉:[5900,34,81,82,78]
  };
  const commanders={
    天水:13,长安:9,洛阳:11,邺城:12,许昌:1,襄阳:10,汉中:5,成都:0,永安:6,江陵:4,
    合肥:8,建业:2,柴桑:15,长沙:14,会稽:17,葭萌:7,阴平:3,京口:18,吴郡:16,夏口:19
  };
  const atlas=typeof module!=='undefined'?require('../data/gazetteer.js'):root.HanRecords;
  const roads=atlas.roads;
  const places=atlas.places.map((k,i)=>{
    const gov=commanders[k.name]??-1;
    const rand=seed=>Math.floor((Math.sin((i+37)*seed)*317.31%1+1)%1*16);
    const pass=['pass','gorge','frontier'].includes(k.kind);
    const stats=preset[k.name]??[(14+12*k.rank+rand(149))*100,23+k.rank*10+rand(19),18+k.rank*10+rand(32),23+k.rank*9+(pass?10:0)+rand(7),52+k.rank*5+rand(5)];
    const [troops,farm,trade,wall,morale]=stats;
    return {id:i,name:k.name,region:k.region,x:k.x*100/atlas.width,y:k.z*100/atlas.height,
      hero:gov,f:k.f,troops,farm,trade,wall,morale};
  });
  const neighbors=places.map((_,i)=>roads.filter(r=>r.includes(i)).map(([a,b])=>i===a?b:a));
  const straits=Object.keys(atlas.ferries).map(id=>roads[id]);
  const crossesSea=(a,b)=>straits.some(([x,y])=>a===x&&b===y||a===y&&b===x);

  const general=c=>officers[c.hero]||{name:'守将',id:-1,war:65,gov:60,wit:60};
  const build=typeof module!=='undefined'?require('../data/campaigns.js'):root.campaignRecords;
  const {palette,scenarios}=build(places,officers);
  const defaultId=219;
  // Older saves use the original three banner IDs, including previously captured territory.
  const base=scenarios.find(e=>e.id===215);
  const legacy={...base,id:0,year:215,title:'荆益旧局',month:3,
    owners:places.map(c=>c.f),heroes:places.map(c=>c.hero),troops:places.map(c=>c.troops),
    factions:legacyFactions.map((f,i)=>({...base.factions[i],...f})),
    loyalty:base.loyalty.map((v,i)=>i<20?officers[i].f:v<3?v:-1)};
  const scenario=id=>id===0?legacy:scenarios.find(e=>e.id===id);
  const current=scenario(defaultId),{factions,counts:startCount}=current;
  function create(player=0,id=defaultId){
    const era=scenario(id);
    return {player,scenarioId:id,factions:era.factions,selected:era.factions[player].home,
      season:'春夏秋冬'[Math.floor(((era.month+9)%12)/3)],campaignDay:0,hour:8,
      cities:places.map((c,i)=>({...c,f:era.owners[i],hero:era.heroes[i],troops:era.troops[i]}))};
  }
  function remaining(game,m){
    const hours=Math.max(0,(m.due-game.campaignDay)*24+(m.startHour||0)-game.hour);
    return (hours>=24?Math.floor(hours/24)+' 日':'')+(hours%24?hours%24+' 时':hours?'':'即刻');
  }
  function progress(game,m,fraction=game.fraction){
    const elapsed=(game.campaignDay-m.start)*24+game.hour-(m.startHour||0)+(fraction||0)-(m.startPhase||0);
    return Math.min(1,Math.max(0,elapsed/Math.max(1,(m.due-m.start)*24-(m.startPhase||0))));
  }
  const api={remaining,progress,atlas,startCount,factions,officers,roads,neighbors,crossesSea,general,create,scenarios,scenario,legacy,defaultId,palette};
  if(typeof module!=='undefined')module.exports=api;
  root.Han=api;
})(globalThis);
