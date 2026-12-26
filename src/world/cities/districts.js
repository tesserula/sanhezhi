// SPDX-License-Identifier: MPL-2.0
/* Individual scenario sketches for secondary seats. Numbers use a
 * north-up 3x3 compass, 1 at NW and 9 at SE. The first parcel is always
 * the public hall. Trailing directions add a secondary gate on that side.
 * These are art-directed assignments, not archaeological field records. */
(function(root){
  'use strict';
  const symbols={府:'office',宫:'palace',市:'market',仓:'granary',园:'garden',坊:'craft',窑:'kiln',驿:'relay'};
  const labels={estate:'宅第',office:'府署',palace:'宫署',market:'市集',granary:'仓廪',terraces:'台地',garden:'园圃',craft:'作坊',kiln:'陶窑',relay:'驿馆'};
  const source=`
# 凉州
陇西 2府4市9驿3仓 西
武都 3府7市1仓6驿 南
金城 1府3市6仓7驿 北
安定 5府3驿7仓8市 东
北地 2府4驿9仓
张掖 3府4市1驿9仓 西
酒泉 1府8市6驿7园 东
敦煌 2府6仓4驿9市 西
居延 5府3仓
候官 2府7驿
西平 3府1仓8市
陇县 4府3驿9市
街亭 2府6驿
榆中 1府4驿9仓
上邽 2府9市4窑
玉门 5府
阳关 5府
渊泉 3府7驿
# 司隶
怀县 1府8市6仓
安邑 2府4市7坊9仓 东南
弘农 3府4驿8市
高陵 2府7仓9市
槐里 5府1坊6市
荥阳 4府2仓9驿
河内 2府3园7市9仓 东
陈仓 1府3驿4仓9市 西
郿县 3府7坊8市
官渡 3府4仓
汧县 1府9驿
平阳 1府6市9窑
# 冀州
高邑 1府8市
巨鹿 2府6仓7市
常山 3府7驿8市
中山 1府3园6坊8市 南
信都 2府7园9市3仓 南
河间 4府2市9仓
甘陵 3府8市
邯郸 4宫2府6市9坊7园 西南
南皮 3府1仓4市9驿 东
真定 1府6仓8市
黎阳 2府7仓9驿
# 豫州
阳翟 5府1园3坊7市 东
汝南 2府4园7市9仓 南
下邑 1府9市
相县 4府6窑8市
陈县 1府7园6市
鲁县 2府4园6坊8市 西
谯县 1府3园6仓8市 北
小沛 3府4市7仓9驿 西
睢阳 1府3仓6市7坊 东南
颍阴 3府7园
汝阴 3府8市1仓
# 徐州
郯县 1府3坊8市
琅琊 2府4坊6仓9市 东
淮阴 4府7市9仓
盱眙 3府4市9驿
# 荆州
江夏 2府4仓6市9坊 南
零陵 1府3园6坊9市 南
桂阳 3府4市7窑9仓 东
武陵 4府2园6市9仓 西
新野 2府4驿7仓9市 北
上庸 1府3仓6驿8市 东
房陵 2府7市
宜城 1府6市8仓
当阳 3府4驿7市
夷陵 2府4仓6坊9市 西
秭归 4府8仓
公安 3府1仓9市
枝江 2府8市
汉寿 1府6园9市7仓
巴丘 3府4市7仓
夏口 1府2仓7坊9市 北
武昌 2府4市1坊9仓 西
陆口 3府7市1仓
作唐 1府9仓
酃县 2府6市7窑
临武 5府7坊
舞阴 2府9仓
义阳 1府6驿8市
随县 4府2窑9市
曲江 2府4仓9市
# 益州
雒城 2府4市7园9仓 北
犍为 3府8市7坊
牂牁 1府6园9市
越巂 2府7仓6市
建宁 3府1园4坊8市 东
永昌 5府4驿6市9坊 西
阴平 2府4仓9驿
汉嘉 2府7市9园
朱提 1府6市9坊
梓潼 2府4驿6仓7市 北
涪城 3府4市9仓
阆中 2府7市9仓4园 南
巴西 3府4仓7市
宕渠 2府9市6窑
广都 1府6市
临邛 2府7坊9市3窑 西
汶山 4府2驿8市
南安 2府4园9市
僰道 3府4市9仓
江阳 1府6仓7市
涪陵 2府4仓8市
临江 3府7仓9市
南广 1府8仓
沔阳 4府6仓8驿
成固 2府7园
西城 3府4驿7仓
味县 5府3园7市
云南 1府4园9市
叶榆 4府2市9园
兴古 3府7市9坊
# 扬州
阴陵 2府9驿
宛陵 1府4坊6园8市 西
庐江 2府4仓6市9窑 东
豫章 3府1园4市7仓9坊 西南
六安 5府1园9市
皖城 1府4仓6坊9市 南
居巢 3府4仓8市
濡须 1府9仓
历阳 1府6市7仓
牛渚 4府6仓
芜湖 3府4市8坊
丹阳 2府4窑9坊7市
京口 2府1仓4市9坊 北
毗陵 1府6市9坊
钱唐 2府6市7园9坊 东
富春 1府4园8市
乌程 3府7坊9市
乌伤 1府6驿
鄮县 1府3仓9市
章安 2府7仓
永宁 3府8市
建安 1府3园4驿9市 南
东冶 2府6坊9市
鄱阳 1府4仓8市
新都 2府4园9窑
歙县 4府6坊
庐陵 3府6仓7市
赣县 2府4市9驿
宜春 4府9园
蕲春 1府7仓9市
# 兖州
陈留 2府3仓4市7坊 东
濮阳 1府3园4仓9市 北
东平 1府6仓9市
任城 5府1坊9市
泰山 3府1窑7市
卢县 2府4仓
昌邑 3府6坊7市9园
定陶 2府3仓4坊8市 西
# 青州
济南 2府3园4市9坊 南
平原 1府4仓6驿8市 东
临济 3府8仓
北海 2府4坊6市7窑 西
东莱 4府6市9仓
都昌 5府1园8市
即墨 1府3坊7窑9市
# 并州
上党 3府1仓4驿8市 南
上郡 4府3仓8驿
西河 3府4仓9市
五原 1府6驿7市
云中 2府7驿9仓
定襄 3府6仓7驿
雁门 2府4仓6驿9市 北
朔方 1府7驿9仓
壶关 3府4驿
界休 2府4窑9市
稒阳 2府4驿
# 幽州
涿县 3府1园6坊8市 南
代郡 2府1仓9市
上谷 3府4驿8仓
渔阳 4府3仓8市
北平 1府3驿4市9仓 西
辽西 3府7驿6市
玄菟 2府4市9仓
乐浪 1府3坊6仓8市 西
昌辽 5府3驿9市
柳城 4府3仓6驿
平郭 1府8市
辽队 2府9仓
安市 4府9驿
带方 3府7市9仓
无终 1府4市6窑
易京 2府4仓9驿
代城 1府6驿9仓
临渝 3府4驿8市
# 交州
南海 2府4坊6市7仓9园 南东
苍梧 3府4市7仓9坊 西
郁林 1府4园6市
合浦 1府3仓7坊9市 南
交趾 2府4市7园9仓 东
九真 3府4仓8市
日南 2府4园6市9坊
封阳 4府9仓
揭阳 2府7市
四会 3府6市
临尘 2府4园
高要 1府9市
徐闻 1府8仓
羸楼 5府7市
`;
  const sites={};
  for(const line of source.split('\n')){
    if(!line||line.startsWith('#'))continue;
    const [name,parcels,extra='']=line.split(' ');
    sites[name]={parcels,extra};
  }


  function sketch(t){
    const spec=sites[t.name];
    if(!spec)return null;
    const G=typeof module!=='undefined'?require('../geography.js'):root.HanWorld;
    const rand=G.random(4655781+t.id*71519);
    const gates=[[0],[0],[0],[0]];
    for(const c of spec.extra){
      const side='南东北西'.indexOf(c);
      gates[side].push((rand()<.5?1:-1)*(.197+rand()*.104));
    }
    const districts=[];
    for(let k=0;k<spec.parcels.length;k+=2){
      const index=+spec.parcels[k]-1,kind=symbols[spec.parcels[k+1]];
      const dx=index%3-1,dz=Math.floor(index/3)-1;
      const mountain=['gorge','pass'].includes(t.kind);
      const scale=mountain?.204:.248;
      const off=.012+rand()*.019;
      let x=dx*scale+(rand()-.5)*off,z=dz*scale+(rand()-.5)*off;
      let w=(k===0?.282:kind==='market'?.216:.188)*(.83+rand()*.28);
      let d=(k===0?.266:kind==='garden'?.231:.182)*(.86+rand()*.29);
      if(t.w<.36&&k===0){w=.291;d=.349}
      if(mountain&&dx*dz){w*=.88;d*=.86}
      // Preserve an alley between any two neighbouring precincts.
      for(const q of districts){
        const u=2*Math.abs(q[0]-x)-q[2]-.021,v=2*Math.abs(q[1]-z)-q[3]-.021;
        if(w>u&&d>v){
          if(u/w>v/d)w=Math.max(.074,u);else d=Math.max(.074,v);
        }
      }
      districts.push([x,z,w,d,kind]);
    }
    const setting=({
      frontier:'取边地驿路和河谷绿洲聚落为参照，院墙厚重，建筑偏低。',
      pass:'山麓的官署与街市随坡脚布置，城垣在山口收窄。',
      gorge:'取峡谷狭长的地形为界，收束墙角并保留穿城道路。',
      port:'按沿岸转运聚落推演，城门外的道路连接水岸与乡里。',
      canal:'结合平原水网安排院落与街巷，城廓略随地势折转。',
      bank:'以河谷阶地为背景，城廓随岸形与地势折转。',
      dyke:'按低地堤岸聚落推演，街道与院落围绕官署布置。',
      court:'取旧治格局，沿官道布置里坊，官署另有院垣。',
      plain:'取平原郡县城格局，在郭内沿纵横道路分置里坊。'
    })[t.kind];
    const positions=['西北','北部','东北','西部','中部','东部','西南','南部','东南'];
    const note=setting+'本图将'+districts.map((a,i)=>labels[a[4]]+'设于'+positions[+spec.parcels[i*2]-1]).join('，')+'。';
    const ret={districts,gates,note,sketch:true};
    if(['dyke','canal'].includes(t.kind)&&t.rank>=2&&t.elev<280)ret.moat=10+t.rank*1.7;
    return ret;
  }
  const api={sketch,sites,labels};
  if(typeof module!=='undefined')module.exports=api;
  root.HanDistricts=api;

})(globalThis);
