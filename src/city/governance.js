// SPDX-License-Identifier: MPL-2.0
/* Shared by the council chamber and the campaign Worker. A decree sets
 * limits, never a list of guaranteed purchases. The Worker resolves demand
 * again at dawn, against that day's operating businesses and street access. */
function cityGovernance(book){
  'use strict';
  const {tools}=book;
  const aims=[
    {name:'均衡兴城',art:9,brief:'先解民生之急，再补商路与政务。',goal:'安居足食，旬有余钱'},
    {name:'重农积谷',art:4,brief:'先保农时，再通粮道、修渠备荒。',goal:'增加入仓，留粮过冬'},
    {name:'通商织造',art:19,brief:'种桑、织锦、拓销路，优先安置商贩。',goal:'每旬售锦，扩大商税'},
    {name:'招民安居',art:2,brief:'扩坊、掘井、行医。每五日多安置 20 人。',goal:'备足口粮，广纳新户'},
    {name:'屯兵备战',art:8,brief:'军械、教场与转运优先，民粮告急则缓征。',goal:'营有兵，军有粮'}
  ];
  const bands=[
    {name:'停新工',limit:0,teams:0},
    {name:'节用',limit:160,teams:1},
    {name:'常度',limit:300,teams:1},
    {name:'兴工',limit:500,teams:2}
  ];
  const grain=[
    {name:'备荒',brief:'留粮于民，义仓丰时多收一倍，歉时多赈一倍。'},
    {name:'互市',brief:'与同令邻城互市，低于两旬买，高于三旬卖。每百份 10 金。'},
    {name:'军输',brief:'留足两旬民粮，至少 2,000 份。每旬拨 500 份，每座军仓再增 500。'}
  ];
  const enlist=[
    {name:'休兵',brief:'停止招募，每五日最多复员 40 人。'},
    {name:'守备',brief:'按人口约八分征集，余粮不够一旬则缓征。'},
    {name:'募勇',brief:'按人口约一成六征集，营位、口粮和人手不足则缓征。'}
  ];
  const uses={
    2:{name:'安居区',types:[2,11,12,14,9,25,26,27,28]},
    3:{name:'商贸区',types:[3,16,17,18,19,20]},
    4:{name:'农桑区',types:[4,6,7,13,15,16,20]},
    5:{name:'军屯区',types:[5,8,21,22,23,24]}
  };
  // Map designations alone grant no authority to occupy other land.
  const standard={aim:0,works:2,grain:0,draft:1,auto:false};
  const limits={aim:aims.length,works:bands.length,grain:grain.length,draft:enlist.length};
  function validate(law){
    if(!law||typeof law.auto!=='boolean')return null;
    for(const [k,max] of Object.entries(limits))if(!Number.isInteger(law[k])||law[k]<0||law[k]>=max)return null;
    const {aim,works,grain,draft,auto}=law;
    return {aim,works,grain,draft,auto};
  }
  function template(i){
    return {...standard,aim:i,auto:true,grain:[0,0,1,0,2][i],draft:[1,0,1,0,2][i]};
  }
  const floor=300;
  const target=(law,pop)=>Math.min(1200,20*Math.round(pop*[0,.08,.16][law.draft]/20));
  const labor=k=>k===10?4:tools[k].width?8:k<=5?10:16;
  const title=k=>uses[k]?.name||tools[k].name;
  function jurisdiction(cities,player,seat,scope='city'){
    const town=cities[seat];
    if(!town||town.f!==player||!['city','region','realm'].includes(scope))return [];
    if(scope==='city')return [seat];
    return cities.filter(c=>c.f===player&&(scope==='realm'||c.region===town.region)).map(c=>c.id);
  }
  // Keep enough to cover the projected winter shortfall in addition to
  // ordinary rations. As winter passes this ring-fenced stock is released.
  const winterReserve=(deficit,season,daysLeft)=>Math.ceil(deficit*(season===2?90:season===3?daysLeft:0)/10);
  function open(s,day){
    return {from:day,gold:s.gold,food:s.food,pop:s.pop,spent:0,started:[],done:[],removed:[],departed:0,
      arrivals:0,rations:0,relief:0,sent:0,trained:0,wages:0,settled:0,tax:0,
      silk:0,woven:0,sales:0,revenue:0,imports:0,exports:0,shortage:0};
  }
  function create(s,day,law){
    return {law:{...(law||standard)},signed:!!law,since:day,plots:[],removals:[],kept:[],carry:0,account:open(s,day),history:[]};
  }
  // Do not treat strings, derived forecasts or arbitrary keys in an archive
  // as actions. Old cities with no signed charter keep their existing works.
  function restore(s,day,old,occupied){
    const law=validate(old?.law);
    if(!law)return null;
    const good=n=>Number.isSafeInteger(n)&&n>=0;
    const civic=create(s,day,law);
    civic.signed=old.signed!==false;
    if(good(old.since)&&old.since<=day)civic.since=old.since;
    if(good(old.carry)&&old.carry<10)civic.carry=old.carry;
    const seen=new Set(s.builds.map(b=>b.i));
    if(Array.isArray(old.plots))for(const i of old.plots){
      if(good(i)&&occupied(i)>1&&!seen.has(i)){civic.plots.push(i);seen.add(i)}
    }
    if(Array.isArray(old.kept))civic.kept=[...new Set(old.kept.filter(i=>good(i)&&i<s.grid.length&&!s.grid[i]))];
    const roads=new Set();
    if(Array.isArray(old.removals))for(const order of old.removals){
      if(!order||!good(order.k)||!tools[order.k]?.group)continue;
      const {k,road,i}=order;
      if(good(road)){
        const target=s.roads[road];
        if(target&&!target.order&&(target.k||1)===k&&!roads.has(road)){
          civic.removals.push({road,k});roads.add(road);
        }
      }else if(good(i)&&(i<s.grid.length||i>=s.grid.length+s.infill.length)&&!seen.has(i)&&occupied(i)===k){
        civic.removals.push({i,k});seen.add(i);
      }
    }
    function read(data){
      const a=open(s,day);
      if(!data||!good(data.from)||data.from>day)return a;
      for(const key of Object.keys(a)){
        const v=data[key];
        if(Array.isArray(a[key])){
          if(Array.isArray(v))a[key]=v.filter(k=>good(k)&&tools[k]?.group).slice(0,64);
        }else if(Number.isSafeInteger(v)&&(v>=0||key==='tax'||key==='relief'))a[key]=v;
      }
      return a;
    }
    civic.account=read(old.account);
    if(Array.isArray(old.history))for(const item of old.history.slice(0,3)){
      if(!good(item?.day)||item.day>day||!Number.isInteger(item.aim)||!aims[item.aim])continue;
      const summary=read(item);
      for(const k of ['day','aim','cash','stores','people','other'])summary[k]=Number.isSafeInteger(item[k])?item[k]:0;
      summary.signed=item.signed!==false;
      civic.history.push(summary);
    }
    return civic;
  }
  function summarize(s,day){
    const {account:a,law}=s.civic;
    const cash=s.gold-a.gold,stores=s.food-a.food,people=s.pop-a.pop;
    const other=cash-(a.tax-a.spent-a.wages+(a.exports-a.imports)/10);
    return {...a,day,aim:law.aim,cash,stores,people,other,signed:s.civic.signed};
  }
  function close(s,day){
    const c=s.civic;
    c.history.unshift(summarize(s,day));
    if(c.history.length>3)c.history.length=3;
    c.account=open(s,day);
  }

  // A need is a possible use, not an order. Pending capacity is counted
  // before another yard can be funded. A service that lacks staff or a
  // road cannot justify a second identical building.
  function demand(s,st,law){
    const {aim}=law,a=st.ops,p=st.pending,needs=[];
    const add=(k,rank,why,cap=1)=>{
      if(tools[k].limit&&st.placed[k]>=tools[k].limit)return;
      if(p[k]||a[k]>=cap||st.counts[k]>a[k]||st.placed[k]>st.counts[k]+st.planned[k])return;
      needs.push({k,rank,why});
    };
    const exposed=st.winterReserve>0&&s.food<st.winterReserve+2*st.need;
    const shortage=st.net<0||exposed,poor=s.food<st.need,full=st.homes-s.pop<40;
    const hungry=shortage&&poor,load=st.gross-st.cap;
    const ready=s.food>=st.need&&st.net>=-Math.ceil(s.food/10);
    const farming=aim===1,commerce=aim===2,resettle=aim===3,military=aim===4;
    const recruits=target(law,s.pop);
    const workers=st.free+st.builders;
    if(!a[9])add(9,135,'恢复治安，安置新户');
    if(!a[6])add(6,190,'恢复粮运，每旬多运千份粮');
    if(load>0&&!p[6]&&!p[20]){
      const heavy=load>620&&workers>=55;
      add(heavy?6:20,hungry?260:shortage?180:farming?159:aim===0?135:77,
        '每旬有 '+load+' 份收成运不进仓',heavy?3:6);
    }
    if(st.homes<s.pop||st.short.length||!st.homes)
      add(2,222,st.homes<s.pop?'尚缺 '+(s.pop-st.homes)+' 个住位':'增设住位，补充人手',32);
    const slack=st.cap-st.gross;
    if(slack>0&&st.farmers>0){
      if(st.farmers>st.wet)add(7,hungry?254:shortage?171:farming?155:63,
        '尚有 '+(st.farmers-st.wet)+' 名农民未受灌溉',3);
      if(st.farmers>2*st.milled)add(15,shortage?133:farming?125:42,'舂谷减损，提高每旬入仓量',farming?2:1);
    }
    if(slack>0&&(workers>=16||!a[4])&&(shortage||farming||st.net<160)&&st.farmers>=a[4]*40-12)
      add(4,hungry?251:shortage?165:farming?130:69,exposed?'冬粮不足，趁有余力增垦':'有余力可垦，增备冬粮',farming?16:12);
    if(farming||st.net>80)add(13,farming?119:55,'收余粮以备歉年',farming?2:1);
    if(ready&&s.pop<st.registry){
      const goal=resettle?1680:military?1440:commerce?1360:1200;
      const mayGrow=s.pop<goal||workers<35||st.planned[2]>0&&st.homes-s.pop<80;
      if(full&&mayGrow)add(2,resettle?155:workers<35?141:83,'住位将满，新户无处安置',28);
      if(st.watered.length<a[2]&&mayGrow)add(11,resettle?146:68,'给现有里坊供水，每坊增住 16 人',resettle?4:1);
      if(resettle&&s.pop<goal)add(12,134,'行医安民，每五日多安置 20 人');
    }
    if(s.pop+120>st.registry)add(26,126,'户籍将满，增开四百个名额',2);
    if(!a[3])add(3,147,'开市征税，维持府库',3);
    else if(Math.floor(s.pop/12)>40*a[3]&&workers>=12)
      add(3,st.trade<=0?154:commerce?112:73,'沿街商位已满，还有客源',4);
    if(commerce||aim===0||a[16]||a[19]){
      if((commerce||a[19])&&a[16]<=a[19])add(16,commerce?157:97,'采桑养蚕，为锦坊备丝',commerce?2:1);
      if(a[16]>a[19])add(19,commerce?158:98,'生丝已有着落，可织锦出售',commerce?2:1);
      if(st.merchants>0)add(17,commerce?141:71,'设秤核价，增加商税和销路',commerce?2:1);
      if(st.woven>st.demand||s.brocade>0||commerce&&a[17])
        add(18,commerce?128:90,'接待行商，拓宽织锦销路',2);
    }
    if(recruits>st.beds)add(5,148,'营位不足，无法落实兵役令',12);
    if(military||law.draft===2||st.planned[5]&&recruits){
      add(8,158,'缩短训练期，扩充每批名额');
      add(21,156,'打造军械，降低招募开支');
      add(22,108,'备驿马，缩短行军路程');
      add(23,112,'守夜巡防，保护商路');
    }
    if(law.grain===2)add(24,120,'设军仓，提高转输能力');
    if(st.order<65)add(23,137,'治安低迷，须巡夜护市',2);
    if(aim===0||resettle){
      add(25,resettle?100:80,'设署理政，缩短立村时日');
      add(27,76,'统筹工料，节省后续工期与造价');
      add(26,71,'清查户籍，稳定户税');
      add(14,resettle?112:54,'培养书吏，减少维护支出');
      add(28,52,'招贤任能，可选任专职主事');
    }
    return needs.sort((a,b)=>b.rank-a.rank||a.k-b.k).filter((v,i,a)=>a.findIndex(x=>x.k===v.k)===i);
  }

  // The chamber previews the very same decision as the Worker. Only the
  // Worker supplies buildable land, route lengths, staffing and prices.
  function propose(s,st,civic,survey,law=civic?.law||standard){
    const band=bands[law.works],spent=civic?.account.spent||0;
    const available=Math.max(0,Math.min(band.limit-spent,s.gold-floor));
    const queue=[],blocked=[],needs=demand(s,st,law),planned=new Set();
    const teams=s.builds.length+survey.roads.filter(r=>r.due).length;
    const hands=st.free+st.merchants+Math.max(0,st.farmers-32);
    function candidate(k,i,why,rank,reason='',road=null){
      const t=tools[k],price=road?road.cost:st.prices[k];
      const days=road?road.days:k===10?1:st.days[k];
      const crew=labor(k);
      if(!reason){
        if(!band.teams)reason='已令停新工';
        else if(teams>=band.teams)reason='等工队完工';
        else if(hands<crew)reason='缺 '+(crew-hands)+' 名民夫';
        else if(t.crew>hands&&!([6,7,11,15,20].includes(k)))reason='建成后人手不足';
        else if(price>band.limit)reason='超出每旬工费上限';
        else if(price>band.limit-spent)reason='待下旬工费';
        else if(price>s.gold-floor)reason='留库 '+floor+' 金，尚缺 '+(price+floor-s.gold)+' 金';
      }
      const entry={k,i,why,rank,reason,price,days,crew};
      if(road)entry.road=road.j;
      (reason?blocked:queue).push(entry);
      return entry;
    }
    for(const [j,r] of (survey.removals||[]).entries()){
      const entry=candidate(10,r.i??-1,'腾退'+tools[r.k].name+'，复核营位后迁拆',510,r.reason);
      entry.remove=j;entry.target=r.k;
    }
    for(const road of survey.roads)if(!road.due)
      candidate(road.k,-1,'依图修筑 '+road.length+' 米，接通沿线院落',400,'',road);
    for(const {i,k,linked} of survey.plots){
      const use=uses[k],job=use&&needs.find(n=>use.types.includes(n.k));
      const task=job?.k||k;
      const reason=!linked?'等道路接通':use&&!job?'暂不缺此用地':'';
      const entry=candidate(task,i,job?job.why:use?'需求变化时重新审办，留地不计开支。':'依照指定位置筹建'+tools[k].name,
        use?200+(job?.rank||0):395,reason);
      if(use&&!job)entry.idle=true;
      if(linked)planned.add(task);
    }
    if(law.auto)for(const {k,why,rank} of needs){
      if(planned.has(k)||tools[k].limit&&st.placed[k]>=tools[k].limit)continue;
      const i=survey.sites[k];
      candidate(k,i??-1,why,rank,i==null?'缺临街空地':'');
    }
    const sort=(a,b)=>b.rank-a.rank;
    queue.sort(sort);blocked.sort(sort);
    const next=queue[0],deferred=blocked[0];
    return {available,limit:band.limit,spent,teams,capacity:band.teams,next,queue,blocked,
      reason:next?'':deferred?.reason||(!band.limit?'已令停新工':!law.auto?'待划用地':'目前供需平稳')};
  }

  // Read on demand. Only the latest closed period is comparable across cities.
  // A city without a ledger yet still reports its current operating conditions.
  function inspect({s,stats:st,surveyLand},day){
    const c=s.civic,last=c?.history[0],r=last?.day===day-day%10?last:null;
    const settled=r?{cash:r.cash,stores:r.stores,people:r.people,spent:r.spent,
      done:r.done.length,imports:r.imports,exports:r.exports,sent:r.sent}:null;
    const row={id:st.id,signed:!!c?.signed,charted:!!c,settled};
    const result=(priority,status)=>({...row,priority,status});
    if(!s.food)return result(6,'民粮已尽');
    if(s.food<st.need&&st.net<0)return result(5,'口粮不足一旬');
    if(st.builders<st.assigned)return result(4,'民夫不足，工期顺延');
    if(st.offline)return result(4,st.offline+' 处断路');
    if(st.short.length)return result(3,st.short.length+' 处缺人手');
    if(s.pop-st.homes>=80)return result(3,'缺 '+(s.pop-st.homes)+' 个住位');
    if(s.gold<floor&&st.trade<=0)return result(3,'府库不足 300 金');
    if(!c)return result(0,'沿用旧制');
    const survey=surveyLand(c.law.auto);
    const due=s.builds.map(b=>b.due).concat(survey.roads.filter(x=>x.due).map(x=>x.due));
    if(due.length)return result(0,due.length+' 项在建 · '+(Math.min(...due)-day)+' 日后落成');
    if(!c.law.works)return result(0,'停新工');
    const d=propose(s,st,c,survey);
    const stalled=d.blocked.find(b=>!b.idle&&b.reason!=='待下旬工费'&&b.reason!=='等工队完工');
    if(stalled&&!d.next)return result(2,tools[stalled.k].name+' · '+stalled.reason);
    if(d.next)return result(0,'拟办 '+(d.next.target?'迁拆'+tools[d.next.target].name:tools[d.next.k].name));
    return result(0,d.reason);
  }

  // Neighbouring markets settle on the same date. Only surplus above
  // three periods can leave a city. A newly acquired load never makes a
  // second hop. The two ledgers are updated together in whole cartloads.
  function exchange(districts,cities,links){
    const trading=i=>districts[i].s.civic?.signed&&districts[i].s.civic.law.grain===1&&districts[i].stats.merchants>0;
    const reserve=(st,periods)=>st.winterReserve+periods*st.need;
    const spare=i=>districts[i].s.food-reserve(districts[i].stats,3);
    const buyers=[];
    for(const {id} of cities)if(trading(id)){
      const {s,stats}=districts[id];
      if(s.food<reserve(stats,2))buyers.push(id);
    }
    buyers.sort((a,b)=>districts[a].s.food/Math.max(1,districts[a].stats.need)-
      districts[b].s.food/Math.max(1,districts[b].stats.need)||a-b);
    for(const id of buyers){
      const buyer=districts[id],{s,stats}=buyer;
      const sellers=links[id].filter(i=>cities[i].f===cities[id].f&&trading(i)&&spare(i)>=100)
        .sort((a,b)=>spare(b)-spare(a)||a-b);
      for(const i of sellers){
        const seller=districts[i],stock=seller.s;
        const qty=100*Math.min(Math.floor((s.gold-floor)/10),Math.ceil((reserve(stats,2)-s.food)/100),
          Math.floor(spare(i)/100),Math.floor((600-s.civic.account.imports)/100),
          Math.floor((600-stock.civic.account.exports)/100));
        if(qty<=0)continue;
        const oldFood=s.food;
        s.food+=qty;stock.food-=qty;
        s.gold-=qty/10;stock.gold+=qty/10;
        s.civic.account.imports+=qty;stock.civic.account.exports+=qty;
        if(oldFood===0||oldFood<s.pop&&s.food>=s.pop)buyer.economy();
      }
    }
  }
  return {aims,bands,grain,enlist,uses,standard,floor,template,validate,target,title,jurisdiction,winterReserve,create,restore,
    summarize,close,propose,inspect,exchange};
}
if(typeof module!=='undefined')module.exports={cityGovernance};
