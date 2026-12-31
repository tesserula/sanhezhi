// SPDX-License-Identifier: MPL-2.0
/* Each ruler can use a city's ordinances, appoint an officer or ask the
 * army office to move a column. All payments, occupation, production and
 * combat stay in the same simulation as the player's. No view dependencies. */
function campaignRivals(world,links,book,rules,officers,districts,army,report,factions,saved){
  'use strict';
  const {cities,player}=world;
  const level=[0,1,2].includes(world.difficulty)?world.difficulty:1;
  const enemy=(f,c)=>c.f!==f&&!army.treaty(f,c.f);
  const fort=c=>['pass','gorge','frontier'].includes(c.kind);
  const port=c=>['port','canal','bank','wu','jianye','samhan','yayoi'].includes(c.kind);
  const rank=(c)=>c.rank||1;
  const round=n=>Math.max(0,Math.floor(n/100)*100);
  const general=c=>officers[book.combat.leader(c)]||book.combat.deputy;
  const fresh=c=>c.taken!=null&&world.day-c.taken<30;
  const fronts=c=>links[c.id].filter(i=>enemy(c.f,cities[i]));
  const activeGoal=(f,g)=>g&&Number.isInteger(g.from)&&Number.isInteger(g.to)&&Number.isInteger(g.enemy)&&
    cities[g.from]?.f===f&&cities[g.to]?.f===g.enemy&&links[g.from].includes(g.to)&&enemy(f,cities[g.to]);
  // Save intentions, never a copy of a garrison, projected odds or map data.
  // A plan is invalidated if any of its parties changes before departure.
  const councils=world.rivals=factions.map((_,f)=>{
    if(f===player)return null;
    const prev=saved?.[f],g=prev?.goal;
    const safe=n=>Number.isSafeInteger(n)&&n>=0&&n<=world.day+360?n:0;
    const goal=activeGoal(f,g)&&
      safe(g.since)&&g.since<=world.day&&safe(g.ready)&&g.ready>=g.since?
      {from:g.from,to:g.to,enemy:g.enemy,since:g.since,ready:g.ready}:null;
    return {goal,rest:safe(prev?.rest),last:safe(prev?.last),support:safe(prev?.support)};
  });
  function reconsider(){
    for(const [f,state] of councils.entries())if(state?.goal&&!activeGoal(f,state.goal)){
      state.goal=null;
    }
  }

  // Prefer food security to net income, especially with an autumn export
  // commitment. A campaign city may not mobilise its last farmers.
  function administer(c,staging,threatened){
    const d=districts[c.id],{s,stats:st}=d;
    const old=s.civic?.law;
    const neighbors=fronts(c),border=neighbors.length>0;
    const exposed=neighbors.some(i=>cities[i].troops>c.troops*1.25);
    const main=c.id===factions[c.f].home;
    const short=s.food<st.need*2+st.winterReserve;
    const surplus=s.food>=st.need*3+st.winterReserve;
    // A negative winter harvest is expected. The remaining winter deficit
    // is already in the reserve. Avoid firing all recruits every December.
    const hungry=short||st.net<0&&s.food<st.need*4+st.winterReserve;
    const calm=!border&&!threatened&&!staging;
    const crisis=threatened||fresh(c);
    const congested=st.gross>st.cap&&!st.second;
    const lacksHands=st.short.length||st.homes<=s.pop&&st.builders+st.free<28;
    const merchant=port(c)||c.trade>c.farm+7||links[c.id].length>=6;
    const breadbasket=!port(c)&&(c.kind==='plain'||c.kind==='dyke'||c.farm>=c.trade+7);
    const frontier=border&&(fort(c)||exposed||staging||c.troops<4300);
    const target=main?1440:680+rank(c)*130;
    const growing=s.pop<target&&surplus&&st.net>=0;
    let aim;
    if(hungry)aim=1;
    else if(crisis||staging)aim=4;
    else if(lacksHands&&growing)aim=3;
    else if(frontier&&(!st.ops[8]||!st.ops[21]||!st.ops[24]))aim=4;
    else if(breadbasket&&(st.farmers>st.wet||st.net<230||!st.ops[13]))aim=1;
    else if(merchant&&(!st.ops[19]||!st.ops[17]||!st.ops[18]))aim=2;
    else if(growing)aim=3;
    else if(!st.ops[25]||!st.ops[27]||main&&!st.ops[28])aim=0;
    else aim=frontier?4:merchant?2:breadbasket?1:0;
    // Keep a productive plan long enough to finish its first supply chain.
    if(old&&world.day-s.civic.since<20&&!crisis&&!hungry&&!staging)aim=old.aim;
    const draft=hungry||s.gold<430?0:
      staging||threatened||frontier||main&&border?2:calm&&breadbasket&&!main?0:1;
    const nearby=links[c.id].some(i=>{
      if(cities[i].f!==c.f)return false;
      const {s,stats}=districts[i];
      return s.food<2*stats.need+stats.winterReserve;
    });
    const ship=staging||threatened||c.stock<Math.max(2500,c.troops*(border?2:1));
    const grain=short&&st.merchants||surplus&&nearby&&st.merchants?1:
      ship&&!hungry?2:aim===2&&st.merchants?1:0;
    const works=s.gold<rules.floor+25?0:s.gold<650?1:
      (crisis||staging||main)&&s.gold>1900&&st.free+st.builders>=24?3:2;
    const law={aim,works,grain,draft,auto:true};
    if(!old||Object.keys(law).some(k=>law[k]!==old[k]))d.decree(law);
    if(congested&&works&&s.gold>=rules.floor+24)d.connectGate();
    if(st.ops[25]){
      // Do not revoke tax relief solely because the relief itself restored order.
      const order=st.order-book.policies[s.policy].order;
      const tax=order<70||aim===3&&s.gold>620?1:s.gold<690&&order>=88?2:0;
      if(tax!==s.policy)d.govern('policy',tax);
    }
    const advisor=aim===4?3:aim===2?2:1;
    if(st.ops[28]&&!s.advisor&&s.gold>=rules.floor+book.advisors[advisor].cost)d.govern('advisor',advisor);
  }
  // Estimate the real cost and strength for each legal tactic, with a
  // home guard and some supplies left behind. An assignment is re-priced
  // at departure after reinforcements, harvests and casualties are known.
  function reserve(c,excluded=-1){
    let danger=0;
    for(const j of links[c.id])if(j!==excluded&&enemy(c.f,cities[j]))danger=Math.max(danger,cities[j].troops);
    const hold=c.id===factions[c.f].home?2800:fort(c)?1600:1100;
    return Math.max(500,hold,Math.ceil(c.troops*(danger ? .29 : .21)),Math.min(5400,Math.ceil(danger*.39)));
  }
  function affordable(a,b,tid,limit){
    const st=districts[a.id].stats;
    const {days,cost}=book.march(a,b,1000,st,tid);
    let n=round(Math.min(limit,1000*(a.stock-650)/cost));
    while(n>0&&book.march(a,b,n,st,tid).cost>a.stock-650)n-=100;
    return {days,n};
  }
  function strength(a,b,n,tid){
    const {attack,defense}=book.strength(a,b,n,tid,officers,factions);
    return attack/Math.max(1,defense);
  }
  // The support column must actually get there. An enemy already on the
  // road cannot be intercepted by a slower force leaving this morning.
  function availableBy(c,day,hour=0,before=Infinity){
    let troops=0;
    for(const m of world.armies){
      if(m.to!==c.id||m.f!==c.f||m.due>day)continue;
      const time=m.startHour||0;
      if(m.due===day&&(time>hour||time===hour&&m.mid>=before))continue;
      troops+=m.n;
    }
    return troops;
  }
  const readyDate=()=>Math.max(level===0?40:30,world.day+[20,15,10][level]);
  function donor(c,needed,by,traffic,depth){
    let best;
    for(const i of links[c.id]){
      const a=cities[i];
      if(a.f!==c.f||fresh(a)||traffic.under[i]||a.troops<2100)continue;
      if(depth&&depth[i]<=depth[c.id])continue;
      const slack=a.troops-reserve(a);
      const limit=Math.min(needed,slack,Math.floor(a.troops*(fronts(a).length ? .26 : .47)));
      const {days,n}=affordable(a,c,0,limit);
      if(n<400||world.day+days>by)continue;
      const score=n/(days+4)*(fronts(a).length ? .67 : 1);
      if(!best||score>best.score)best={from:i,to:c.id,days,n,score};
    }
    return best;
  }
  function evaluate(a,b,traffic,planning){
    if(!enemy(a.f,b)||traffic.under[a.id]||fresh(a)||a.morale<45||traffic.invaded.has(b.id))return;
    const d=districts[a.id];
    if(d.s.food<d.stats.need||d.s.gold<rules.floor)return;
    const garrison=reserve(a,b.id),available=round(a.troops-garrison);
    const enroute=planning?availableBy(a,readyDate()):0;
    const extra=planning&&!enroute?donor(a,3700,world.day+22,traffic):null;
    const room=planning?enroute+(extra?.n||0):0;
    if(available+room<1200)return;
    let best;
    const style=factions[a.f],officer=general(a);
    const cautious=style.fort ? .036 : 0;
    const minimum=[1.18,1.055,.964][level]+cautious;
    for(const tid of [0,1,2]){
      const {days,n}=affordable(a,b,tid,available+room);
      if(n<1200)continue;
      const support=availableBy(b,(planning?readyDate():world.day)+days);
      const guarded=support?{...b,troops:b.troops+support}:b;
      const ratio=strength(a,guarded,n,tid);
      if(ratio<minimum)continue;
      const desired=Math.max(1200,Math.ceil(n*(minimum+.27)/ratio/100)*100);
      const send=Math.min(n,desired);
      const cost=book.march(a,b,send,d.stats,tid).cost;
      const power=ratio*send/n;
      const value=(b.id===factions[b.f].home ? .23 : 0)+b.trade/700+b.farm/930+(fort(b) ? .08 : 0);
      const penalty=tid===1 ? .135 : tid===2 ? .04 : 0;
      const score=Math.min(2,ratio)*.48+power*.52+value-penalty-days*.011-
        cost/a.stock*.21-(send>available ? .16 : 0)+(officer.war-65)*.002;
      if(!best||score>best.score)best={from:a.id,to:b.id,n:send,tid,score,days,need:Math.max(0,send-available)};
    }
    return best;
  }
  function dispatch(order,f,purpose){
    const before=world.sequence;
    army.dispatch(order.from,order.to,order.n,order.tid||0,f,false,purpose);
    return before!==world.sequence;
  }
  function frontsByArmy(){
    const under=Array(cities.length).fill(0),friendly=under.slice(),invaded=new Set();
    const raids=new Set(),inbound=[];
    for(const m of world.armies){
      const c=cities[m.to];
      if(c.f===m.f)friendly[c.id]+=m.n;
      else if(!army.supporting(m)&&enemy(m.f,c)){
        under[c.id]+=m.n;invaded.add(c.id);raids.add(m.f);inbound.push(m);
      }
    }
    return {under,friendly,raids,invaded,inbound};
  }
  function defend(f,state,traffic){
    if(state.support>world.day)return;
    let best;
    for(const m of traffic.inbound){
      const c=cities[m.to];
      if(c.f!==f)continue;
      const guard=c.troops+availableBy(c,m.due,m.startHour||0,m.mid);
      const need=Math.ceil((traffic.under[c.id]*1.22-guard)/100)*100;
      if(need<400)continue;
      const by=m.due-((m.startHour||0)?0:1);
      const help=donor(c,need,by,traffic);
      if(!help)continue;
      const urgency=need/(by-world.day+1)*(c.id===factions[f].home?2:1);
      if(!best||urgency>best.urgency)best={...help,urgency};
    }
    if(best&&dispatch(best,f,'rescue')){
      state.support=world.day+5;
      traffic.friendly[best.to]+=best.n;
    }
  }
  // Refill a quiet but exposed frontier before the next invasion.
  // Reserves travel one real link at a time. Distance to the frontier
  // must strictly decrease, so two towns cannot repeatedly trade troops.
  function reinforce(f,land,state,traffic){
    if(land.length<2||state.goal||state.support>world.day)return;
    const depth=new Int16Array(cities.length).fill(-1),queue=[];
    for(const c of land)if(fronts(c).length){depth[c.id]=0;queue.push(c)}
    for(const c of queue)for(const i of links[c.id])if(cities[i].f===f&&depth[i]<0){
      depth[i]=depth[c.id]+1;queue.push(cities[i]);
    }
    let order;
    for(const c of queue){
      if(traffic.under[c.id]||traffic.friendly[c.id])continue;
      const distance=depth[c.id];
      const enemyForce=Math.max(0,...fronts(c).map(i=>cities[i].troops));
      const desired=distance?Math.max(1900,4200-distance*800):
        Math.min(9400,Math.max(fort(c)?3100:2200,enemyForce*.8));
      const deficit=round(desired-c.troops);
      if(deficit<900)continue;
      const help=donor(c,Math.min(3000,deficit),world.day+32,traffic,depth);
      if(!help||help.n<700)continue;
      const priority=(deficit+help.n)/(1+distance*2);
      if(!order||priority>order.priority)order={...help,priority};
    }
    if(order&&dispatch(order,f,'guard')){
      state.support=world.day+5;
      traffic.friendly[order.to]+=order.n;
    }
  }
  function choose(f,land,state,traffic){
    if(state.rest>world.day||traffic.raids.has(f))return;
    let best;
    for(const a of land){
      for(const j of links[a.id]){
        const order=evaluate(a,cities[j],traffic,true);
        if(order&&(!best||order.score>best.score))best=order;
      }
    }
    if(!best)return;
    const {from,to}=best;
    const ready=readyDate();
    state.goal={from,to,enemy:cities[to].f,since:world.day,ready};
    if(cities[to].f===player){
      report(factions[f].name+'军在'+cities[from].name+'集结，疑将进攻'+cities[to].name+'。',to,'报');
    }
  }
  function mobilize(f,state,traffic){
    const g=state.goal;
    if(!g)return;
    const a=cities[g.from],b=cities[g.to];
    if(traffic.under[a.id]||traffic.invaded.has(b.id)){
      state.goal=null;state.rest=world.day+10;return;
    }
    const attack=evaluate(a,b,traffic,false);
    if(attack&&world.day>=g.ready){
      if(dispatch(attack,f,'attack')){
        state.last=world.day;
        state.rest=world.day+attack.days+[65,40,25][level];
        state.goal=null;traffic.invaded.add(b.id);traffic.under[b.id]+=attack.n;
        return;
      }
    }
    if(world.day<30)return;
    if(!attack&&!traffic.friendly[a.id]&&state.support<=world.day){
      const aim=evaluate(a,b,traffic,true);
      const help=aim&&donor(a,Math.min(4100,Math.max(700,aim.need+400)),g.ready+20,traffic);
      if(help&&dispatch(help,f,'rally')){
        traffic.friendly[a.id]+=help.n;state.support=world.day+10;
        g.ready=Math.max(g.ready,world.day+help.days);
      }
    }
    if(world.day>=g.ready+10||world.day-g.since>50){
      if(b.f===player)report(factions[f].name+'军暂缓进攻'+b.name+'，边营已散。',b.id,'报');
      state.goal=null;state.rest=world.day+15;
    }
  }
  function staff(f,land,state,traffic){
    const idle=[];
    for(const [id,owner] of world.loyalty.entries())if(owner===f&&officers[id]&&!traffic.busy.has(id))idle.push(id);
    if(!idle.length)return;
    const rank=c=>(traffic.under[c.id]?20:0)+(state.goal?.from===c.id?18:0)+(fresh(c)?10:0)+
      (fronts(c).length?5:0)+c.rank;
    const vacancy=land.filter(c=>c.hero<0&&c.appointed<=world.day).sort((a,b)=>rank(b)-rank(a)||a.id-b.id)[0];
    if(!vacancy)return;
    const martial=fronts(vacancy).length>0;
    const score=g=>martial?g.war*2+g.wit:g.gov*2+g.wit;
    idle.sort((a,b)=>score(officers[b])-score(officers[a])||a-b);
    army.governor(vacancy.id,idle[0],f);
  }
  function advance(){
    reconsider();
    const day=world.day;
    const traffic=frontsByArmy();
    // Emergency relief is time-sensitive. A column sent one council
    // meeting later may already miss the defence of a neighbouring town.
    if(day>=10&&traffic.inbound.length){
      const attacked=new Set(traffic.inbound.map(m=>cities[m.to].f));
      for(const f of attacked)if(councils[f])defend(f,councils[f],traffic);
    }
    if(day%5===0){
      const land=factions.map(()=>[]);
      for(const c of cities)land[c.f].push(c);
      traffic.busy=new Set(cities.map(c=>c.hero).concat(world.armies.map(m=>m.hero)));
      // Rotate the order of equal-day councils, independent of the chosen side.
      for(let i=0;i<factions.length;i++){
        const f=(i+day/5)%factions.length,state=councils[f];
        if(!state||!land[f].length)continue;
        if(day%10===0&&!state.goal)choose(f,land[f],state,traffic);
        if(state.goal)mobilize(f,state,traffic);
        if(day>=45&&day%30===15)reinforce(f,land[f],state,traffic);
        if(day%10===0)staff(f,land[f],state,traffic);
      }
    }
    // Spread surveys over the first week, then review each district once
    // per period. A newly captured city gets a day to transfer its registers.
    for(const c of cities){
      if(c.f===player||c.taken===day)continue;
      const hasLaw=!!districts[c.id].s.civic;
      if(!hasLaw&&day<1+c.id%6)continue;
      const staging=councils[c.f].goal?.from===c.id,threatened=traffic.under[c.id]>0;
      if(!hasLaw||(day+c.id)%10===0||(staging||threatened)&&day%5===0)administer(c,staging,threatened);
    }
  }
  function summary(){
    const result=councils.map(state=>state&&{
      goal:state.goal&&{...state.goal},rest:state.rest,last:state.last,
      returns:0,done:0,people:0,trained:0,sent:0
    });
    const closed=world.day-world.day%10;
    for(const c of cities){
      if(c.f===player)continue;
      const h=districts[c.id].s.civic?.history[0];
      if(h?.day!==closed)continue;
      const entry=result[c.f];
      entry.returns++;entry.done+=h.done.length;entry.people+=h.people;
      entry.trained+=h.trained;entry.sent+=h.sent;
    }
    return result;
  }
  return {advance,reconsider,summary};
}
if(typeof module!=='undefined')module.exports={campaignRivals};
