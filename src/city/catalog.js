// SPDX-License-Identifier: MPL-2.0
/* Stable save ids, construction terms and commands. Shared by the UI and
 * the simulation Worker, including when the game is opened via file://. */
function chengduCatalog(place){
  'use strict';
  const {city='成都',suburb='北郊',gateName='北门',secondGate='东侧门',villageName='锦北村',product='蜀锦'}=place||{};
  const groups={
    plan:{name:'规划',art:15,tools:[2,3,4,5],hint:'先选用地，再沿道路拖动划区'},
    road:{name:'道路',art:10,tools:[29,1,30,31],hint:'选路种和线型 · 标价为每 48 米'},
    civil:{name:'民用',art:8,tools:[11,12,13,14],hint:'供水安居，行医、备荒、兴学'},
    farm:{name:'农桑',art:4,tools:[7,15,6,16],hint:'兴修水利、加工粮食、种桑养蚕'},
    trade:{name:'工商',art:5,tools:[17,18,19,20],hint:'织锦通商，增设铺面与转运驿站'},
    military:{name:'军事',art:9,tools:[8,21,22,23,24],hint:'军屯区在「规划」中，这里可筹设军用设施'},
    politics:{name:'政治',art:14,tools:[9,25,26,27,28],hint:'设署治邑，在「政务」中调赋任贤'}
  };
  const tools=[];
  function add(id,name,color,cost,days,hint,detail='',job='',crew=0,upkeep=0,limit=0){
    tools[id]={id,name,color,cost,days,hint,detail:detail||hint,job,crew,upkeep,limit};
  }
  add(0,'查看','#eed494',0,0,'拖动平移，点击查看');
  // Save id 1 remains the standard nine-metre road in every old district.
  function road(id,name,color,cost,width,speed,detail){
    add(id,name,color,cost,0,'路宽 '+width+' 米 · 通行 '+speed+' 倍',detail);
    Object.assign(tools[id],{width,speed});
  }
  road(1,'街道','#e9c690',8,9,1,'夯土铺面，适宜沿街设坊开市。接通'+secondGate+'，每旬可多运 500 份粮。');
  add(2,'里坊','#8dd49a',45,3,'容纳 80 人，有井可再住 16 人','每坊可容纳 80 人。沿街建水井可多住 16 人，居民从'+city+'本地分批安置。');
  add(3,'市肆','#f2a449',65,3,'提供 40 个商贩岗位','每名商贩每旬缴 3 金。市亭增加商税，邸店招揽客商，商贩还可代销'+product+'。');
  add(4,'田庄','#e6cf4f',25,3,'雇用 40 名农民，收成随季节变化','平季每名农民每旬产粮 4 份，灌溉后多产 1 份。粮食须经道路运入仓中。');
  add(5,'营屯','#ee7763',90,3,'提供 100 个营位，按兵役令征集','营位由在训、驻军和外派军籍共同占用。官吏每五日依兵役令招募或复员。');
  add(6,'粮仓','#e5bb73',125,5,'每旬增加 1,000 份粮运能力','集中收粮，每旬增加 1,000 份运力。运力超过收成时，多建仓不会增加粮食。','仓吏',40,4);
  add(7,'陂渠','#77d9e3',160,5,'灌溉 400 人，每人增产 1 份','每座可灌溉 400 名农民的田，平季每人增产 1 份。多处水利不会重复灌溉。','渠工',8,4);
  add(8,'教场','#ee9565',180,5,'每五日多训 40 人，训练期减至 5 日','有教场时训练期从 10 日缩至 5 日。每座另增 40 人的单批训练名额，仍须有营位。','教官',8,4);
  add(9,'乡亭','#b1b0ef',120,5,'派驻 40 名卫兵，治安提高 16 点','乡亭维持治安。人口和住房均达 1,200，存粮充足并有乡亭，连续 30 日可立'+villageName+'。','卫兵',40,4,2);
  // 10 remains demolition in every version. It is never a parcel type.
  add(10,'拆除','#e66a5b',5,0,'标注迁拆后由太守复核，撤回未开工的规划免费');
  add(11,'水井','#6fcbd6',60,4,'就近供水，最多 4 坊各增 16 住位','城外沿路 288 米、城内同区约 350 米内就近供水。一坊只计一井，选址时看蓝色供水范围。','井工',2,2);
  add(12,'医舍','#9bd6b3',145,5,'每五日可多安置 20 人','医工照料新户，每五日多安置 20 名'+city+'居民。需要空房、在册名额和口粮。','医工',6,5,2);
  add(13,'义仓','#d1b473',140,5,'余粮入仓，歉收时自动赈济','每仓可存 600 份粮。丰时每旬从结余存入至多 80 份，歉时最多放出 120 份补足口粮。','仓役',6,4);
  add(14,'学舍','#a8c6ab',135,5,'教习文书，每旬最多省 15 金','每所可为五处其他在用设施培养书吏，每处每旬节省最多 3 金维护费。','学官',4,4);
  add(15,'碓坊','#dca574',115,5,'舂谷减损，每旬增粮至多 80 份','为至多 160 名农民加工稻谷，每两人多得 1 份粮。碓坊所得同样占用运力。','舂工',8,4);
  add(16,'桑园','#b9cb63',90,4,'每旬出 12 束生丝，供锦坊织造','采桑养蚕，每旬产 12 束丝，可供一座锦坊满工。每园可积存 120 束，满仓暂歇。','蚕农',10,3);
  add(17,'市亭','#edb565',130,5,'照管 60 名商贩，'+product+'多销 2 匹','每亭为至多 60 名商贩设秤核价，每人每旬多收 1 金。另增每旬 2 匹'+product+'销路。','市吏',6,5);
  add(18,'邸店','#eb9673',155,5,'增加 20 个商位，'+product+'多销 6 匹','接待往来客商，增加商贩岗位与客源各 20 人。每旬还可多销 6 匹'+product+'。','店伙',6,5);
  add(19,'锦坊','#d988aa',195,6,'每旬用 12 束生丝织 6 匹'+product,'每两束生丝织一匹，常价每匹 14 金。每 20 名商贩可售一匹，市亭、邸店可拓销路。每坊可积存 60 匹。','织工',12,6);
  add(20,'驿站','#e3bc86',105,4,'驿车接力，运力增加 400 份','驿车往返仓场，每旬增加 400 份运力。人手紧张时，可先设驿站疏通粮道。','驿卒',6,4);
  add(21,'军械所','#e18565',185,6,'每五日制械 40 套，入营每套省 1 金','每所可备 120 套军械。新兵优先领用，每人花费从 2 金减至 1 金，余下新兵仍可自购。','军匠',10,6);
  add(22,'马厩','#c89368',175,6,city+'出发，行军缩短 1 日','驿马换乘，'+city+'发兵每座缩短 1 日，最少 1 日抵达。已上路的部队按原行程行军。','圉人',8,6,2);
  add(23,'望楼','#eeaa78',105,4,'治安提高 12 点，保护商路','守卒登楼巡夜，治安每座提高 12 点。治安达到 80 或 90 时，商税分别提高一成或一成半。','守卒',8,4,3);
  add(24,'军仓','#d5665a',165,5,'军输每旬多拨 500，'+city+'发兵省粮两成','颁军输令后，先留两旬民粮且不少于 2,000 份。每仓每旬再增加 500 份转运额度，并节省两成出征军粮。','粮官',8,5,2);
  add(25,'县署','#c9aaef',260,8,'治安提高 12 点，解锁赋税调节','可在政务中改为轻徭或加赋，平衡商税、治安和安置速度。立村所需时日从 30 日缩至 20 日。','县吏',12,8,1);
  add(26,'户曹','#a4acdf',135,5,'户籍上限增加 400，核户收税','每处清查至多 1,200 名居民的户籍，每百人每旬收 2 金户税，并增加 400 个安置名额。','户吏',6,4,2);
  add(27,'工曹','#a8b6cd',190,6,'新工程省一成造价，工期缩短 1 日','统筹工料。新修道路、分区和设施造价九折，向上取整。新工程工期缩短 1 日，已开工项目不变。','工吏',8,6,1);
  add(28,'招贤馆','#d798cd',240,7,'从本城选一人，专理农桑、'+product+'或练兵','在政务面板任用一名本地人才。任职期间享有专长，改任需另付聘金。失去招贤馆时暂停任职。','馆吏',6,6,1);
  road(29,'乡道','#d5b777',4,4,.75,'窄土路，占地少，适合田庄之间的短途往来。');
  road(30,'驿道','#e6b887',14,12,1.3,'加宽的砂石路，适合连接市肆、粮仓和驿站。');
  road(31,'驰道','#e4d9b5',22,16,1.6,'宽阔的双幅石道，通行最快，修筑时要为两侧院落留足空间。');
  for(const [key,g] of Object.entries(groups))for(const k of g.tools)tools[k].group=key;
  const policies=[
    {name:'均赋',rate:100,order:0,settle:0,hint:'照常收税安置'},
    {name:'轻徭',rate:80,order:15,settle:20,hint:'商税八成，治安 +15，安置 +20 人'},
    {name:'加赋',rate:125,order:-15,settle:-20,hint:'商税增二成半，治安 −15，安置 −20 人'}
  ];
  const advisors=[
    {title:'暂不任命',hint:'无专任主事',cost:0},
    {title:'典农掾',hint:'田庄收成提高两成',cost:60},
    {title:'锦官',hint:'每匹'+product+'多售 6 金',cost:60},
    {title:'军司马',hint:'每批多训 20 人，训练缩短 2 日',cost:60}
  ];
  const tactics=[
    {name:'稳进',factor:1,cost:1,loss:.83,desc:'结阵推进，减少伤亡'},
    {name:'强攻',factor:1.19,cost:1.35,loss:1.17,desc:'消耗更多军粮，强行破城'},
    {name:'奇袭',factor:1,cost:1.1,loss:.97,desc:'以双方主将的智略差决定战力'}
  ];
  // A dispatch can only use services operating at its actual point of origin.
  function march(a,b,n,source,tid=0){
    const local=source?.id===a.id,ops=source?.ops;
    const days=Math.max(1,Math.ceil(Math.hypot(a.x-b.x,a.y-b.y)/20)-(local?ops[22]:0));
    const cost=Math.ceil(n*(days+2)*(5-(local?ops[24]:0))*(a.f===b.f?1:tactics[tid].cost)/50);
    return {days,cost};
  }
  function strength(a,b,n,tid,officers,factions){
    const atk=officers[a.hero]||{war:65,wit:60},def=officers[b.hero]||{war:65,wit:60};
    const factor=tid===2?Math.max(.74,Math.min(1.4,1.06+(atk.wit-def.wit)*.009)):tactics[tid].factor;
    const attack=n*(.54+atk.war*.004+a.morale*.0026)*factor;
    const defense=b.troops*(.51+def.war*.003+b.morale*.002+b.wall*.0028)*(factions[b.f].fort?1.12:1);
    return {attack,defense,chance:Math.max(0,Math.min(100,Math.round((1.16-defense/Math.max(1,attack))/.32*100)))};
  }
  return {tools,groups,policies,advisors,march,tactics,strength};
}
if(typeof module!=='undefined')module.exports={chengduCatalog};
