// SPDX-License-Identifier: MPL-2.0
/* Distances in the atlas are projected kilometres. The dimensions of a
 * compound and offsets within a view are in metres. None of these records
 * are campaign towns, graph vertices or save IDs. See docs/历史地理.md. */
(function(root){
  'use strict';
  const {project,clamp}=typeof module==='undefined'?root.HanWorld:require('./geography.js');
  const shaanxi='https://dfz.shaanxi.gov.cn/zslm/fzzlk/xbsxsz/szdylpdf/201404/P020240923623109161543.pdf';
  const wall='https://www.silkroads.org.cn/portal.php?aid=1344&mod=topic&topicid=26';
  const farm='https://mzj.xuchang.gov.cn/decqgdmpc/20230511/51edb2c4-ea74-4bd6-b741-fdf10b41bf2f.html';
  // Surveyed points, not a continuous, conjectural wall. Present-day
  // inventory names are retained where the name used in Han times is lost.
  const posts=[
    ['显明燧',93.591167,40.307028],['二十里大墩',93.619,40.313111],
    ['牛头墩西南墩',93.642,40.313083],['牛头墩',93.674583,40.329694],
    ['临要燧',93.718194,40.341833],['马圈湾',93.73775,40.342306],
    ['广汉燧',93.758028,40.351528],['止奸燧',93.778639,40.345278],
    ['当谷燧',93.809139,40.355167],['盐池墩',93.846667,40.378972],
    ['贼娃子泉东北墩',93.878333,40.392167],['北苦沟南墩',93.897722,40.401056],
    ['西泉西墩',93.919111,40.407556],['西泉墩',93.93525,40.410389],
    ['西泉东北墩',93.955167,40.412944],['仓亭燧',93.969889,40.405444]
  ].map(([name,lon,lat])=>({name,...project(lon,lat)}));
  const records=[
    {id:'farm',name:'许下屯田',tag:'颍川',city:'许昌',lon:114.035,lat:33.942,
      radius:.145,pad:96,study:['牛耕',.039,.83,.24,-8,23],close:[.124,.46,.367,0,6],wide:[.525,-.6,.69],
      note:'建安元年（196），曹操采纳枣祗、韩浩等人的建议，在许都周边推行屯田。田间两头牛共挽一犁，收粮的院落就在田头。',
      inference:'取许城东南平原为代表。田界、屋舍和粮囤为推演，牛耕参照汉画像石。',source:['许昌市民政局《许下屯田》',farm]},
    {id:'water',name:'湔堋',tag:'都江堰',city:'成都',radius:.22,
      note:'古堰把岷江水分向成都平原。《华阳国志》追述李冰分水治蜀。堰区出土的东汉石人刻有建宁元年（168）的铭文。',
      inference:'取都江堰一带的游戏河段。堰线历代移改，竹笼护堤、堰工和石人陈设据传统工法与遗物推演。',source:['四川博物院 · 李冰石像','https://artsandculture.google.com/asset/the-statue-of-libing/hwEt0mXEBB0_mw?hl=zh-cn']},
    {id:'relay',name:'悬泉置',tag:'敦煌',city:'敦煌',lon:95.32944,lat:40.26472,
      radius:.074,pad:67,study:['传厩',.038,.32,.248,-5,32],close:[.145,.91,.52,6,11],wide:[.57,1.27,.35],
      note:'敦煌以东的驿置供使者歇宿、换马和传递文书。方坞边长约五十米，门朝东开，东北、西南两角筑墩，坞南另设马厩。',
      inference:'沿用遗址通名。据两汉遗迹复原传舍，驿道走向、屋顶和行旅为推演，汉末的站名与存废未定。',source:['丝路遗产 · 悬泉置遗址','https://www.silkroads.org.cn/portal.php?aid=1275&mod=topic&topicid=25']},
    {id:'depot',name:'河仓城',tag:'敦煌',city:'玉门',lon:93.969025,lat:40.408472,
      radius:.117,pad:97,study:['仓门',.044,.598,.207,-3,11],close:[.179,.54,.303],wide:[1.86,.31,.4,0,-170],
      note:'大方盘城是边地存放粮秣的仓城。夯土长仓坐北朝南，东西长约一百三十二米，内分三室，南北墙上留有上下两排三角形通风孔。',
      inference:'仓体取遗存尺度。屋盖、院墙、卸粮场与驮运器具据仓储用途推演，远处的河线仅为示意。',source:['丝路遗产 · 玉门关遗址','https://www.silkroads.org.cn/portal.php?aid=1342&mod=topic&topicid=26']},
    {id:'mound',name:'长陵',tag:'咸阳原',city:'长安',lon:108.87663,lat:34.43476,
      radius:.47,close:[.674,.24,.369,117,0],wide:[1.85,.05,.69,190,0],
      hills:[[0,0,165,145,32,40.5,15.3],[250,0,152,131,31.8,17.5,17.5]],
      note:'汉高祖与吕后同茔异穴，两座覆斗形封土东西并列。西侧为高祖陵，东侧为吕后陵，两陵相距约二百五十米。',
      inference:'取现存封土比例，陵园外围仅表现夯土残迹。地表植被、残垣缺口与陪葬墓分布为推演。',source:['《陕西省志·建设志》长陵',shaanxi+'#page=125']},
    {id:'mound',name:'阳陵',tag:'咸阳原',city:'长安',lon:108.94225,lat:34.44331,
      radius:.30,close:[.468,1.11,.32,81,16],wide:[1.33,1.21,.58,193,0],
      hills:[[0,0,166.5,155.4,31.6,39,36]],
      note:'汉景帝陵坐西向东。方形陵园的东阙外有神道向东延伸，通往司马道与阳陵邑。封土四周的外藏坑埋在地下。',
      inference:'镜头聚焦帝陵。底边和高度取遗存尺度，陵顶、门阙残基、神道与土色为推演。',source:['陕西日报 · 汉景帝阳陵遗址','https://www.sxdaily.com.cn/2024-08/30/content_10834690.html']},
    {id:'mound',name:'茂陵',tag:'咸阳原',city:'长安',lon:108.56944,lat:34.33813,
      radius:.40,close:[.62,.68,.335,56,79],wide:[1.58,.49,.57],
      hills:[[0,0,231,234,46.5,39.5,35.5]],
      note:'汉武帝茂陵的封土全以夯土筑成，底边超过二百三十米，顶部只剩约四十米宽的平地。沿坡向上看，封土四壁逐渐收窄。',
      inference:'以现存封土的底边、顶面和高度为参照。残墙、植被和冲沟为推演，未复原整座陵区。',source:['《陕西省志·建设志》茂陵',shaanxi+'#page=128']},
    {id:'beacon',name:'马圈湾',tag:'玉门汉塞',city:'玉门',radius:.053,
      close:[.094,.66,.312,0,6],wide:[.46,1.13,.367],
      note:'玉门以西，马圈湾的土坯燧台紧靠塞墙。堡院曾经焚毁重建，晚期堡门向南。沿线用砂砾夹芦苇或红柳筑墙。',
      inference:'各墩据调查点定位，采用遗址名。按废墩表现马圈湾，局部墙段、残高与坍塌程度为推演，各燧未必同时使用。',source:['丝路遗产 · 塞墙与烽燧',wall]}
  ];
  function create(weir){
    const sites=records.map((a,i)=>{
      if(a.id==='water')return {...a,historic:true,i,x:weir.x,z:weir.z,
        study:weir.study,close:[weir.width,weir.yaw,weir.elevation??weir.pitch],wide:[Math.max(1.45,weir.width*4),weir.yaw+.44,.63]};
      return {...a,historic:true,i,...(a.id==='beacon'?posts.find(p=>p.name===a.name):project(a.lon,a.lat))};
    });
    const base=sites.find(a=>a.id==='beacon');
    const chain=posts.map((post,j)=>{
      const left=posts[Math.max(0,j-1)],right=posts[Math.min(posts.length-1,j+1)];
      const a={...base,...post,j,angle:Math.atan2(left.z-right.z,right.x-left.x)};
      a.study=['燧台',.037,.54+a.angle,.281,0,0];
      if(a.name!==base.name){
        a.note=a.name==='仓亭燧'?'此段砂砾塞墙间夹芦苇或红柳。墙外留出一带细沙，称为「天田」，巡边者可从沙上察看足迹。':
          '敦煌西北的边塞沿疏勒水一带展开。烽燧既可瞭望，也用于传递警报。此处沿用调查记录中的遗址名称。';
        a.inference='墩址取自文物调查。墩体、局部墙线和保存状态参照邻近遗迹推演，各燧未必同时使用。';
      }
      return a;
    });
    sites[base.i]=chain.find(p=>p.name===base.name);
    return {sites,chain,all:[...sites.filter(a=>a.id!=='beacon'),...chain]};
  }
  function describe(a,year){
    if(a.id==='farm'&&year<196)return {...a,name:'颍川田庄',
      note:'许城东南的汉代田庄。两牛共挽一犁，农户沿田垄耕作。建安元年（196）以后，这里将增设屯田仓院。'};
    return a;
  }
  function pose(a,wide,aspect,study=false){
    const [span,yaw,elevation,dx=0,dz=0]=study&&a.study?a.study.slice(1):wide?a.wide:a.close;
    return {x:a.x+dx*.001,z:a.z+dz*.001,width:span*clamp(aspect/1.69,.9,1.75),yaw,elevation};
  }
  // Corridor names follow the cities linked by each road rather than a
  // modern road ID. Gaps are intentional, e.g. west of Tong Pass.
  const itineraries=[
    ['崤函道','洛阳 弘农'],['武关道','长安 宛城'],['褒斜道','汉中 郿县'],
    ['金牛道','汉中 沔阳 葭萌 剑阁 梓潼 涪城 雒城 成都'],
    ['陇蜀道','天水 武都 沔阳'],['河西驿路','武威 张掖 酒泉 渊泉 敦煌'],
    ['阳关道','敦煌 阳关 楼兰'],
    ['荆襄古道','襄阳 宜城 江陵'],['西域北道','交河 龟兹'],
    ['井陉道','真定 晋阳',.06,.32],['太行陉','河内 上党',.14,.46]
  ];
  function routes(geo){
    const ids=new Map(geo.towns.map(a=>[a.name,a.id])),names=new Map();
    for(const [name,route,begin=0,end=1] of itineraries){
      const towns=route.split(' ');
      for(let i=1;i<towns.length;i++){
        const link=geo.track(ids.get(towns[i-1]),ids.get(towns[i]));
        if(!link)continue;
        const reverse=link.a!==ids.get(towns[i-1]);
        names.set(link,{name,start:(reverse?1-end:begin)*link.total,end:(reverse?1-begin:end)*link.total});
      }
    }
    return names;
  }
  const api={create,describe,pose,routes};
  if(typeof module!=='undefined')module.exports=api;
  else root.HanAntiquities=api;
})(globalThis);
