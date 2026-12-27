// SPDX-License-Identifier: MPL-2.0

/* Urban survey. All local plan coordinates are metres about the historical
 * centroid. Each keyed plan encodes known relationships, not an assertion
 * that the small-scale parcels or architecture were excavated. */
(function(root){
  'use strict';
  const G=typeof module!=='undefined'?require('../geography.js'):root.HanWorld;
  const D=typeof module!=='undefined'?require('./districts.js'):root.HanDistricts;
  const eastern=typeof module!=='undefined'?require('./eastern.js'):root.HanEastern;
  const western=typeof module!=='undefined'?require('./western.js'):root.HanWestern;
  const {random,clamp}=G;
  const cases={
    // Major precincts are [centre east, centre south, width, depth, type]
    chengdu:{districts:[[.206,-.15,.264,.385,'palace','大城'],[-.251,.103,.276,.31,'market','西市'],[.274,.243,.173,.21,'office','蜀郡府'],[-.325,-.243,.174,.16,'granary','西仓']],
      gates:[[0,-.347,-.218,.158,.329],[0,-.269,.257],[0,-.317,-.177,.193,.317],[0,-.229,.231]],partition:-.043,
      note:'取大城居东、少城接西且共用中垣的格局。郫江与检江从城南东流。外垣取十六门的推定方案，具体位置与城门建筑为场景设计。'},
    // Metres relative to a survey centre. Keep major precinct measurements
    // independent of the surrounding wall's rectangular bounding box.
    changan:{metric:true,districts:[
      [-1912,1730,2250,2150,'palace','未央宫'],[1710,1100,2680,2270,'palace','长乐宫'],
      [-2450,-325,954,1500,'palace','桂宫'],[-295,-388,1072,1565,'palace','北宫'],
      [-2470,-1430,735,498,'market','西市'],[-1160,-1632,1010,587,'market','东市'],
      [-413,1124,644,702,'granary','官仓'],[-191,-2141,725,460,'craft','北坊'],
      [676,-1691,845,786,'garden','北苑'],[-1430,-383,476,1363,'estate','北第']],
      note:'取汉长安城约三十六平方公里的尺度。北临渭水，南北垣曲折，四面各三门、每门三道。西南置未央宫、东南置长乐宫，西北设市。沧池的折岸取勘探记载的四岸长度，池中渐台和各宫院落为推演。各宫在汉末的存废未能确证。'},
    luoyang:{metric:true,districts:[
      [-165,-721,1190,1294,'palace','北宫'],[195,943,965,1560,'palace','南宫'],
      [847,-873,523,1084,'granary','北仓'],[-981,-53,342,1036,'market','金市'],
      [884,295,305,1091,'estate','东里'],[-730,1005,666,792,'office','西署']],
      note:'据汉魏洛阳故城形制安排十二门与南北二宫，城北有凸出的谷门段。南垣受洛水变迁影响，取推定的位置。两宫表现盛时格局，汉末损毁和复建程度未能确证。'},
    ye:{metric:true,districts:[
      [162,-455,717,681,'palace','宫城'],[-1173,-550,132,530,'terraces','三台'],
      [864,-449,459,601,'estate','戚里'],[-432,441,644,462,'market','南市'],
      [-586,-440,689,674,'garden','铜雀园'],[553,199,326,317,'office','官署'],
      [841,588,547,274,'granary','南仓']],
      cross:-.0270588235,note:'按邺北城东西约 2.4 至 2.62 公里、南北约 1.7 公里的尺度规划。中阳门大街贯向宫城，北部依次为三台与苑囿、宫署、戚里，南部布置官署和里坊。'},
    xu:{districts:[[-.114,-.115,.331,.394,'palace'],[.245,-.14,.163,.231,'office'],[-.253,.246,.255,.166,'market']],
      gates:[[0,-.32],[0,.243],[0,.268],[0]],
      note:'以张潘镇汉魏许都故城一带定位。采用内外分区的推演方案。汉末称许县，地图兼用后世熟悉的许昌之名。'},
    jianye:{districts:[[.103,-.115,.308,.364,'palace'],[-.297,.122,.179,.248,'market'],[.29,.223,.174,.178,'granary']],
      gates:[[0,.256],[0,.135],[0],[0,-.217]],note:'按长江东岸、秦淮以北、青溪向南的地貌布置。城内建筑属汉末至孙吴早期意象，未套用后世南京城墙。'},
    wu:{districts:[[.147,-.103,.263,.252,'palace','子城'],[.237,.221,.238,.193,'market','水市'],[-.336,-.157,.134,.21,'craft','西坊'],[-.064,.193,.164,.145,'granary','河仓'],[.331,-.214,.086,.149,'garden','东园'],[-.27,.257,.135,.16,'relay']],
      gates:[[0,-.25],[0,.25],[0,-.25],[0,.25]],note:'取吴县旧城一带，参考吴地文献中水陆各八门、子城居东的记载。水巷、桥市和各门位置为推演，汉末实际城界尚难确证。'}
  };
  // Plans about the local centroid. Controls for inferred moat widths,
  // street alignments and the set of waterside gates use metres or
  // normalised site coordinates. These dimensions are scenic estimates.
  const seats={
    彭城:{moat:19,open:[2],gates:[[0,-.268],[0,.247],[0,.257],[0]],corners:[[.362,.39],[.401,.442],[.464,.369],[.449,.457]],
      districts:[[-.124,-.172,.327,.269,'palace'],[.24,-.211,.201,.196,'office'],[-.257,.204,.216,.169,'market'],[.251,.157,.181,.186,'craft'],[-.321,-.367,.151,.089,'garden']],
      note:'取徐州汉代彭城旧地，北近泗水，郡府和市里之间保留楚王宫旧址的意象。宫垣与坊区均按场景推绘。'},
    宛城:{moat:17,gates:[[0,.234,-.258],[0,-.279],[0,.245],[0,.228]],partition:-.101,
      districts:[[.143,-.185,.304,.308,'palace'],[-.282,-.145,.224,.239,'office'],[-.248,.213,.237,.193,'market'],[.255,.24,.233,.236,'craft'],[.34,-.082,.071,.147,'kiln']],
      note:'以南阳汉宛城旧地为参照。按东汉南都的城市规模推绘宫署、行市及生产院落，以内垣区分两侧街坊。'},
    武威:{gates:[[0],[0,-.221],[0],[0,.247]],corners:[[.488,.464],[.496,.496],[.471,.471],[.452,.479]],
      districts:[[-.14,-.173,.315,.29,'office'],[.235,-.185,.242,.245,'granary'],[-.296,.14,.204,.256,'relay'],[.152,.219,.306,.189,'market'],[.335,.026,.129,.11,'garden']],
      note:'取武威郡姑臧故地，结合河西绿洲和东西通道的地貌布置长街。西部为驿馆，东置仓廪，商旅院落按游戏尺度推演。'},
    晋阳:{gates:[[0,.283],[0,.23],[0,-.269],[0]],moat:16,open:[1],corners:[[.367,.41],[.47,.434],[.456,.467],[.378,.444]],
      districts:[[-.167,-.229,.272,.225,'office'],[.241,-.217,.219,.242,'granary'],[.14,.198,.241,.235,'market'],[-.204,.211,.21,.142,'relay']],
      note:'取晋阳古城遗址一带，西依山麓，东向汾水。汉末城垣尚难复原，图中未套用隋唐时期扩建后的大城。'},
    蓟城:{gates:[[0,-.226],[0],[0,.289],[0,-.261]],moat:14,
      districts:[[.103,-.203,.337,.269,'office'],[-.287,-.199,.191,.192,'kiln'],[.255,.206,.235,.233,'relay'],[-.144,.241,.267,.204,'market']],
      note:'取今北京广安门一带的蓟城地望。借汉代窑址与水井的考古线索表现作坊和院落，城门与街道为艺术复原。'},
    襄平:{gates:[[0,.213],[0],[0],[0,.249]],corners:[[.416,.475],[.467,.394],[.423,.471],[.461,.459]],
      districts:[[-.211,-.194,.297,.274,'office'],[.252,-.249,.223,.196,'granary'],[-.211,.22,.185,.213,'relay'],[.144,.196,.258,.179,'market'],[.293,-.007,.124,.176,'garden']],
      note:'取辽东郡治襄平所在的今辽阳一带。参考沿河冲积平原上汉代聚落和通路的关系，城郭方位与院落均为推演。'},
    天水:{corners:[[.40,.44],[.49,.37],[.36,.44],[.47,.412]],
      districts:[[-.157,-.138,.255,.31,'office'],[.213,-.22,.206,.17,'granary'],[.08,.198,.279,.176,'market']],
      note:'取汉阳郡冀县旧址一带，北临渭水，依狭长河谷安排行市和仓廪。城墙顺地形收分。'},
    下邳:{moat:24,canals:[.065],gates:[[0,.267],[0],[0,-.226],[0,-.227]],
      corners:[[.362,.462],[.479,.461],[.473,.453],[.403,.395]],
      districts:[[-.067,-.197,.314,.308,'office'],[.252,.251,.197,.222,'granary'],[-.275,.228,.21,.157,'market']],
      note:'取古邳镇附近地望，参考《水经注》关于泗水过故城西的记载。低地城濠向南折，仓市近水；汉城边界采用推定范围。'},
    襄阳:{moat:32,open:[2],gates:[[0,-.27],[0],[0,.266],[0]],
      corners:[[.391,.421],[.463,.439],[.412,.491],[.476,.471]],
      districts:[[-.144,-.194,.318,.281,'office','郡府'],[.261,-.255,.188,.219,'market','北市'],[-.238,.21,.177,.194,'granary'],[.253,.169,.193,.147,'office','县署']],
      note:'取汉水南岸、岘山以北的城址。借后世方志所述旧城北临断岸、东南西三面有池的关系推绘，北向樊城。城门数量、城濠宽度为场景设定。'},
    汉中:{gates:[[0,.222],[0,-.219],[0],[0]],cross:-.043,
      corners:[[.391,.453],[.427,.393],[.449,.468],[.448,.414]],
      districts:[[.134,-.241,.312,.271,'office'],[-.241,.235,.199,.229,'granary'],[.125,.256,.269,.187,'market']],
      note:'取南郑旧治、汉水北岸的盆地地貌。汉代故城位置尚有讨论，城署、南市与内垣按地势推绘。'},
    永安:{gates:[[0],[0],[0],[0]],corners:[[.304,.375],[.414,.279],[.317,.393],[.408,.274]],
      districts:[[-.106,-.136,.272,.281,'office'],[.228,.037,.141,.219,'granary'],[-.091,.194,.298,.158,'market']],
      note:'本图将鱼复县与白帝城一带合并为一处，取瞿塘峡口北岸的山水关系。取东汉已有筑城的线索，山城轮廓与台阁均为推演。'},
    江陵:{moat:29,canals:[-.077],gates:[[0,.29,-.277],[0,-.29],[0,.278],[0]],
      corners:[[.467,.377],[.404,.394],[.473,.488],[.389,.475]],
      districts:[[-.194,-.282,.319,.238,'office'],[.207,-.263,.176,.163,'granary'],[.274,.201,.183,.213,'market','东市'],[-.183,.227,.197,.179,'market','西市']],
      note:'以长江北岸的南郡治为中心。汉魏江陵城址与后世城界关系仍有不同意见，取临江堤岸、水市、仓城与排水渠的推演方案。'},
    合肥:{moat:19,open:[2],gates:[[0],[0,.224],[0,.274],[0]],
      corners:[[.413,.395],[.456,.474],[.409,.356],[.471,.42]],
      districts:[[.13,-.146,.284,.318,'office'],[-.251,-.269,.214,.147,'granary'],[-.203,.186,.255,.177,'market']],
      note:'定位汉末合肥旧城一带，北近淝水。以津渡、道路和水陆转运为布局线索，未采用后来满宠所筑合肥新城的格局。'},
    柴桑:{open:[2],corners:[[.427,.382],[.351,.42],[.454,.346],[.48,.43]],
      districts:[[-.134,-.127,.257,.288,'office'],[.211,-.172,.173,.191,'granary'],[-.168,.21,.228,.185,'market']],
      note:'以今九江市柴桑区附近为地望。按江湖转运场景布置北部仓廪和南市，城墙轮廓依地貌推演。'},
    长沙:{moat:16,open:[3],gates:[[0,-.228],[0],[0],[0,-.254,.251]],
      districts:[[.089,-.194,.319,.288,'palace'],[-.302,.159,.201,.232,'market'],[.23,.212,.192,.226,'office'],[-.279,-.265,.128,.168,'granary']],
      note:'取湘水东岸、汉长沙国临湘故地。城西临江，以西市、里坊和宫署表现长沙国旧治的层次。后世城垣形状未直接沿用。'},
    会稽:{moat:16,canals:[-.155,.27],gates:[[0],[0,-.308],[0,.256],[0,.132]],
      districts:[[-.191,.039,.273,.283,'office'],[.233,.104,.255,.181,'market'],[.137,-.319,.202,.176,'granary']],
      note:'取山阴旧城地望，参考《越绝书》记载的东郭古水陆通道。城内东西二渠、岸巷与桥市为场景推演。'},
    樊城:{moat:13,open:[0],corners:[[.46,.338],[.471,.456],[.36,.43],[.475,.384]],
      districts:[[-.133,-.158,.243,.282,'office'],[.278,.146,.172,.215,'market'],[-.216,.264,.209,.128,'granary']],
      note:'隔汉水与襄阳相望，南门通向津渡。小城沿河岸展开，仓廪与行市临近南侧。'},
    江州:{corners:[[.409,.31],[.191,.373],[.253,.185],[.411,.486]],
      districts:[[-.196,-.143,.239,.224,'office'],[.149,-.088,.169,.139,'granary'],[.036,.196,.212,.182,'market']],
      note:'取长江、嘉陵江汇流处的巴郡治。按江岸与山嘴收束城垣，南北有路通往两江，墙体与台地未按后世重庆府城仿建。'},
    寿春:{moat:26,canals:[.109],gates:[[0,.257],[0,-.279],[0,-.31],[0,-.223]],
      districts:[[-.106,-.189,.336,.336,'palace'],[.266,.266,.211,.215,'market'],[.279,-.241,.162,.214,'granary'],[-.228,.259,.21,.183,'office']],
      note:'以淮水南岸的寿春旧治为中心，参考古水道与多期城址叠压关系。汉末部分建筑尚难定位，场景采用分院、城濠和渠桥。'},
    临淄:{moat:14,gates:[[0,-.216],[0,.214],[0,-.21,.279],[0,-.273]],canals:[-.095],
      districts:[[-.249,.234,.343,.34,'palace'],[.201,-.293,.283,.195,'market'],[.251,.148,.173,.221,'granary'],[-.17,-.253,.237,.221,'office']],
      note:'以齐故城大城西南附小城的关系为线索，用西南宫垣及东北市里表现旧都格局。汉末使用范围按游戏比例缩小。'},
    广陵:{moat:17,canals:[.058],gates:[[0],[0,-.259],[0],[0]],
      districts:[[-.117,-.187,.262,.317,'office'],[.24,.184,.239,.163,'market'],[.298,-.21,.158,.208,'granary']],
      note:'取广陵旧治与邗沟水运的关系，水门、桥市与仓廪沿东西渠铺开。'},
    葭萌:{corners:[[.291,.351],[.464,.264],[.339,.447],[.35,.298]],
      districts:[[-.097,-.136,.269,.25,'office'],[.141,.2,.221,.174,'granary']],
      note:'取嘉陵江谷地的葭萌故地。顺山脚与河谷走向收束城垣，南侧设转运仓院。'},
    剑阁:{corners:[[.279,.309],[.448,.24],[.277,.404],[.431,.334]],
      districts:[[.001,-.109,.236,.325,'office'],[-.261,.04,.166,.215,'granary']],
      note:'取大小剑山之间古蜀道上的关口地望，示意为小型关城。汉末的关防设施与后世关楼有别。'}
  };
  cases.wu.moat=21;cases.wu.canals=[-.319,.074,.371];cases.wu.laterals=[-.181];
  cases.chengdu.moat=15;
  cases.changan.moat=18;
  cases.luoyang.moat=21;
  cases.xu.moat=16;
  cases.ye.moat=15;
  cases.jianye.moat=15;cases.jianye.open=[1];
  const variant=t=>cases[t.kind]||seats[t.name]||eastern.plan(t)||western.plan(t);
  function parallel(nodes,distance){
    const N=nodes.length;
    const normals=nodes.map(([x,z],i)=>{
      const [u,v]=nodes[(i+1)%N],length=Math.hypot(u-x,v-z);
      return [(z-v)/length,(u-x)/length];
    });
    return nodes.map(([x,z],i)=>{
      const [a,b]=normals[(i+N-1)%N],[c,d]=normals[i];
      const factor=distance/Math.max(.82,1+a*c+b*d);
      return [x+factor*(a+c),z+factor*(b+d)];
    });
  }
  // Palace pools, local metres from the precinct centre. Only Cangchi uses
  // published shore dimensions. Other garden layouts are interpretations.
  const basinSites={
    长安:[[0,'沧池与渐台',-560,793,530,230],[1,'鱼池',-534,-733,296,147],[1,'酒池',752,-762,126,91],
      [2,'桂宫池苑',249,-407,109,187],[3,'北宫池苑',-242,-476,113,83]],
    洛阳:[[0,'北宫池苑',-346,-389,143,169],[1,'南宫池苑',278,-517,116,164]],
    邺城:[[4,'西园池苑',-93,4,173,193]],
    许昌:[[0,'后苑',-223,-229,82,66]],
    成都:[[0,'西北池苑',-149,-153,41,36]],
    建业:[[0,'后苑',232,-220,83,61]],
    彭城:[[0,'府池',174,-144,54,38]],
    吴郡:[[0,'子城池苑',-221,-319,104,96],[4,'东园池',-35,-75,60,115]],
    临淄:[[0,'府池',-168,-135,57,43]],
    寿春:[[0,'北园',199,-165,77,55]],
    长沙:[[0,'西园',-147,-162,36,53]],
    宛城:[[0,'东园',148,-150,48,30]],
    下邳:[[0,'府池',-165,-137,59,37]],
    会稽:[[0,'府池',149,-147,55,35]]
  };
  function basins(t,districts){
    for(const area of districts)area.ponds=[];
    return (basinSites[t.name]||[]).map(([index,title,ox,oz,rx,rz],id)=>{
      const a=districts[index],x=a.x+ox,z=a.z+oz;
      const built=t.kind==='changan'&&index===0;
      const phase=t.id*2.23+id*.937;
      const rim=built?[[-530,-230],[-404,-230],[-404,-143],[530,-143],[530,230],[-530,230]]:
        Array.from({length:72},(_,i)=>{
          const theta=i*Math.PI/36;
          const r=.92+.076*Math.sin(theta*3+phase)+.064*Math.cos(theta*5-2*phase)+.024*Math.sin(theta*9+phase);
          return [rx*r*Math.cos(theta),rz*r*Math.sin(theta)];
        });
      const blocked=(u,v,w=0,d=0)=>{
        u=Math.abs(u-ox)-w;v=Math.abs(v-oz)-d;
        if(built)return u<rx&&v<rz;
        return (Math.max(0,u)/rx)**2+(Math.max(0,v)/rz)**2<1.14;
      };
      const pond={x,z,ox,oz,rx,rz,built,rim,title,id,blocked,index};
      a.ponds.push(pond);
      return pond;
    });
  }
  function plan(t){
    const rng=random(6341+17017*t.id),w=t.w*1000,d=t.d*1000;
    const custom=variant(t),form=custom||D.sketch(t),mountain=['gorge','pass'].includes(t.kind);
    const water=['port','canal','dyke','bank','gorge','wu','jianye','chengdu'].includes(t.kind);
    const shrink=t.kind==='gorge'?.196:mountain?.108:water?.057:t.kind==='frontier'?.027:.041;
    const corners=[];
    for(let i=0;i<4;i++){
      const defaults=[.50-shrink*rng(),.50-shrink*rng()];
      corners.push(form?.corners?.[i]||defaults);
    }
    if(t.kind==='chengdu'){corners[0]=[.443,.385];corners[1]=[.459,.461];corners[2]=[.42,.48];corners[3]=[.446,.382]}
    const vertices=corners.map(([x,z],i)=>[(i===1||i===2?1:-1)*w*x,(i<2?1:-1)*d*z]);
    const walls=[],gates=[],nodes=[];
    const gateLists=form?.gates||[t.rank>3?[0,rng()<.5?-.286:.277]:[0],[0],[0],[0]];
    for(let side=0;side<4;side++){
      if(t.perimeter){
        const path=t.perimeter[side];
        path.forEach(([u,v,name,main],index)=>{
          const [m,n]=path[index+1]||t.perimeter[(side+1)%4][0];
          const x=u*1000,z=v*1000;
          const a=[x,z],b=[m*1000,n*1000];
          nodes.push(a);walls.push({a,b,side});
          if(name)gates.push({x,z,name,side,angle:side*Math.PI*.5,main:!!main,central:!!main&&side===0});
        });
        continue;
      }
      const start=vertices[side],end=vertices[(side+1)%4],axis=side%2,across=1-axis;
      const span=axis?d:w,deep=axis?w:d;
      const dir=Math.sign(end[axis]-start[axis]),normal=side<2?1:-1;
      const inputs=gateLists[side].map(q=>[q,0,true]);
      if(mountain||water||t.kind==='frontier'){
        const limit=t.kind==='chengdu'?.029:shrink*.56;
        for(const k of [-.38,-.166,.102,.366])inputs.push([k,(rng()+.01)*limit,false]);
      }
      const points=[start];
      for(const [q,indent,entry] of inputs.sort((a,b)=>dir*(a[0]-b[0]))){
        const u=q*span;
        if((u-start[axis])*dir<10||(end[axis]-u)*dir<10)continue;
        const pt=[];
        pt[axis]=u;pt[across]=normal*deep*(.5-indent);
        if(entry)gates.push({side,x:pt[0],z:pt[1],angle:side*Math.PI*.5,main:q===0,central:q===0&&side===0});
        points.push(pt);
      }
      points.push(end);
      for(let j=1;j<points.length;j++){
        const a=points[j-1],b=points[j];
        nodes.push(a);
        walls.push({a,b,side});
      }
    }
    const districts=(form?.districts||[
      [rng()*.23-.15,-.136-rng()*.105,.243+rng()*.112,.207+rng()*.13,t.rank>=4?'palace':'office'],
      [rng()<.5?-.227:.224,.161,.217,.183,t.kind==='frontier'?'granary':'market']
    ]).map(([a,b,x,z,kind,title,role],i)=>({x:a*(form?.metric?1:w),z:b*(form?.metric?1:d),w:x*(form?.metric?1:w),d:z*(form?.metric?1:d),kind,title:title||D.labels[kind],role,id:i}));
    if(w<325)districts.splice(1);
    const ponds=basins(t,districts);
    const divider=form?.partition!=null?w*form.partition:null;
    const cross=form?.cross!=null?d*form.cross:null;
    function inside(x,z){
      let result=false;
      for(const {a,b} of walls){
        if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])result=!result;
      }
      return result;
    }
    const note=form?.note||'按郡县治所或遗址附近定位。城廓、尺度与建筑综合当地地貌和汉代城制推演。';
    const moat=form?.moat||0,open=form?.open||[];
    const canals=[];
    for(const axis of [0,1]){
      for(const v of (axis?form?.laterals:form?.canals)||[]){
        const at=(axis?w:d)*v,i=1-axis;
        const points=walls.filter(({a,b})=>(a[i]>at)!==(b[i]>at))
          .map(({a,b})=>a[axis]+(b[axis]-a[axis])*(at-a[i])/(b[i]-a[i])).sort((a,b)=>a-b);
        canals.push({axis,at,x:axis?at:null,z:axis?null:at,from:points[0],to:points.at(-1),
          width:t.kind==='wu'?axis?16.12:12.3:9.6});
      }
    }
    const ditches=[],spans=[];
    if(moat){
      const inner=parallel(nodes,24),outer=parallel(nodes,24+moat);
      for(let i=0;i<nodes.length;i++){
        if(open.includes(walls[i].side))continue;
        const j=(i+1)%nodes.length;
        ditches.push({a:inner[i],b:inner[j],c:outer[j],d:outer[i],side:walls[i].side});
      }
      for(const g of gates)if(!open.includes(g.side)){
        const center=24+moat*.5;
        spans.push({x:g.x+center*Math.sin(g.angle),z:g.z+center*Math.cos(g.angle),
          length:moat+12,width:g.main?t.rank>=5?11.4:8.26:6.3,angle:g.angle,outer:true});
      }
    }
    for(const c of canals){
      const span=c.axis?d:w,step=Math.max(105,span*.063);
      const xs=[...new Set(gates.filter(g=>g.side%2===c.axis).map(g=>c.axis?g.z:g.x))];
      for(let i=1;i<Math.ceil(span/step);i++){
        const x=-span*.5+i*step;
        if(xs.every(u=>Math.abs(x-u)>step*.69)&&x>c.from+40&&x<c.to-40)xs.push(x);
      }
      for(const pos of xs){
        if(canals.some(o=>o.axis!==c.axis&&Math.abs(o.at-pos)<o.width*.5+12))continue;
        spans.push({x:c.axis?c.at:pos,z:c.axis?pos:c.at,length:c.width+10,
          width:pos===0?7.5:4.6,angle:c.axis*Math.PI*.5,outer:false});
      }
    }
    const links=t.kind==='luoyang'?[{x:218,z:44.5,w:16.84,d:237,title:'南北宫复道'}]:[];
    const area=Math.abs(walls.reduce((sum,{a,b})=>sum+a[0]*b[1]-a[1]*b[0],0))*.0000005;
    for(const gate of gates){
      gate.id=gates.indexOf(gate);
      const same=gates.filter(v=>v.side===gate.side),mark=gate.side%2?'z':'x';
      const dir='南东北西'.charAt(gate.side);
      const index=same.slice().sort((a,b)=>a[mark]-b[mark]).indexOf(gate);
      const part=gate.main?'':gate[mark]<0?(gate.side%2?'北':'西'):(gate.side%2?'南':'东');
      gate.title=gate.name||(same.length>3?dir+'门 · '+'一二三四五六'[index]:dir+'门'+(part?' · '+part+'侧':''));
    }
    return {w,d,area,gates,walls,nodes,districts,links,ponds,divider,cross,inside,water,mountain,note,moat,open,canals,ditches,spans,special:!!custom,assigned:!!form,eastern:!!form?.eastern,western:!!form?.western,builders:form?.western?western:form?.eastern?eastern:null};
  }
  const api={plan,cases,seats,variant,parallel};
  if(typeof module!=='undefined')module.exports=api;
  root.HanPlans=api;
})(globalThis);

