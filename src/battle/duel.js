// SPDX-License-Identifier: MPL-2.0
// The same exchange runs in the campaign worker and the practice field.
// Only plain data lives in battle.duel. The camera never decides a hit.
function battleDuel(log,estimate,difficulty){
  'use strict';
  log??=()=>{};
  const level=[0,1,2].includes(difficulty)?difficulty:1;
  // Both sides move. Three points each already shifts the auto-resolve
  // odds by about 25 percentage points for evenly matched fresh armies.
  const maxRounds=5,morale=3,capacity=4;
  const timing={impact:1.43,reply:2.01,end:2.78};
  const moves=[
    {name:'突刺',beats:2,energy:-2,power:28,sign:'压低枪锋',beat:.88},
    {name:'架枪',beats:0,energy:2,power:19,sign:'横枪护身',beat:1.03},
    {name:'虚晃',beats:1,energy:-1,power:24,sign:'侧身勒马',beat:1.09}
  ];
  // Move windows share the contact instant. A feint has a late beat,
  // whereas a thrust commits early. All clocks are in simulation seconds.
  const windows=moves.map(({beat})=>({
    open:beat-.26,close:beat+.26,early:beat-.09,late:beat+.09,beat
  }));
  const windowFor=i=>windows[i]||windows[1];
  // A controlled recovery opens exactly one continuation on the next
  // pass. Index by the move to play, not the move that set it up.
  const links=[
    {from:1,name:'反刺',full:'格挡反刺',brief:'胜招追击 6',text:'拨开来招后直取中路，胜招再刺 6 点战意。'},
    {from:2,name:'卸力',full:'借势卸力',brief:'败招减伤 6',text:'顺着侧身的余势收枪，败招少损 6 点战意。'},
    {from:0,name:'佯退',full:'佯退诱敌',brief:'胜招破气 1',text:'收锋卖出空隙，胜招再消耗对手 1 格气力。'}
  ];
  // These are literary fighting styles. Only their keys go into saves.
  const arts={
    roar:{name:'断喝',brief:'不败破势',text:'胜招或同招，额外削减对手 7 战意和 1 格气力。'},
    blade:{name:'拖刀',brief:'同招反制',text:'同招时自己免伤，回身反斩再破 12 战意。胜招多破 5 点。'},
    return:{name:'回马枪',brief:'败招反击',text:'被克制时少损 12 战意，守住战意后回身反击 8 点。'},
    force:{name:'无双',brief:'以攻为守',text:'胜招多破 14 点，被克制则自己多损 5 点。'},
    shift:{name:'巧变',brief:'出招免耗',text:'本合突刺和虚晃不耗气，气力不足也能出招。胜招多破 7 点。'},
    gallop:{name:'追风',brief:'借力进击',text:'发力成功时，胜招追击 10 点，败招少损 9 点。'}
  };
  const namedArts={
    张飞:'roar',许褚:'roar',孙策:'roar',甘宁:'roar',
    关羽:'blade',黄忠:'blade',徐晃:'blade',张辽:'blade',
    赵云:'return',太史慈:'return',姜维:'return',夏侯惇:'return',
    吕布:'force',典韦:'force',颜良:'force',文丑:'force',
    张郃:'shift',诸葛亮:'shift',陆逊:'shift',曹操:'shift',周瑜:'shift',
    马超:'gallop',马岱:'gallop',庞德:'gallop',夏侯渊:'gallop'
  };
  function style(f){
    return namedArts[f.name]||(f.specialty===2?'shift':f.specialty===0?
      (f.skill>=88?'roar':'gallop'):f.wit>=80?'blade':'return');
  }
  const artReady=(d,s)=>d.round>=2&&!d[s].spent;
  const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
  const other=s=>s==='a'?'d':'a';
  const sides=['a','d'];
  const active=b=>!!b?.duel&&b.duel.stage!=='done';
  const available=b=>!!b&&!b.duel&&sides.every(s=>b.commanders?.[s]?.present);
  // Game balance ratings, separate from the army command attribute.
  const prowess={
    吕布:100,张飞:98,关羽:97,赵云:97,马超:96,典韦:96,许褚:96,黄忠:95,庞德:94,
    孙策:94,颜良:94,文丑:93,太史慈:93,甘宁:93,张辽:92,魏延:92,孙坚:92,
    夏侯惇:91,徐晃:91,张郃:90,夏侯渊:90,姜维:90,马岱:84,吕蒙:82,周瑜:75,
    刘备:76,曹操:71,孙权:67,陆逊:65,司马懿:59,诸葛亮:47,荀彧:39
  };
  function profile(c){
    const skill=prowess[c.name]??clamp(Math.round(c.war*.9+6),40,93);
    const specialty=skill>=93||skill-c.wit>14?0:c.wit-skill>6?2:1;
    return {skill,specialty};
  }
  function fighter(c){
    return {hero:c.hero,name:c.name,...profile(c),wit:c.wit,energy:3,spirit:100};
  }
  // A bold opponent can call the player out as the mounted guards meet.
  // The invitation itself never interrupts a charge or changes the speed.
  function invite(b){
    if(b.challenge||b.phase!=='battle'||!available(b))return;
    const home=b.commanders[b.playerSide],foe=b.commanders[other(b.playerSide)];
    const a=b.groups.find(u=>u.id===home.unit),z=b.groups.find(u=>u.id===foe.unit);
    if(!a||!z||Math.hypot(a.x-z.x,a.y-z.y)>17)return;
    const skill=profile(foe).skill;
    if(skill<85&&skill<profile(home).skill+6)return;
    b.challenge='open';
    log(foe.name+'阵前叫战！点「应战」可令'+home.name+'出阵，也可继续指挥大军。');
  }
  // Advance a separate stream. Accepting, declining or playing a duel
  // cannot change the random draw for the battle or a later campaign.
  function random(d){
    d.seed=(Math.imul(d.seed,22695477)+1)>>>0;
    return d.seed/4294967296;
  }
  function pick(d,list){
    let r=random(d)*list.reduce((sum,item)=>sum+item.weight,0);
    for(const item of list)if((r-=item.weight)<0)return item.i;
    return list[list.length-1].i;
  }
  function cost(f,i,armed=false){
    const change=moves[i].energy;
    return change<0&&armed&&style(f)==='shift'?0:change;
  }
  function can(f,i,armed=false){
    return Number.isInteger(i)&&!!moves[i]&&f.energy+cost(f,i,armed)>=0;
  }
  function commitArt(d,s,enemy){
    if(!artReady(d,s))return false;
    const f=d[s],kind=style(f);
    // Save a counter for a bad position, or press a depleted opponent.
    // The fifth exchange is the last chance to commit it.
    if(d.round===maxRounds||f.spirit<=35)return true;
    if(kind==='shift'&&f.energy<2||kind==='return'&&f.energy===0)return true;
    if((kind==='roar'||kind==='force')&&enemy.energy<2)return true;
    const behind=f.spirit<enemy.spirit-12;
    return random(d)<.16+.12*(d.round-2)+(behind?.23:0);
  }
  // Commit to the opposing action BEFORE accepting the player's move.
  // The tell is a probability, not a guaranteed counter. The opponent
  // can anticipate repeated attacks but only sees completed rounds.
  function plan(d){
    const player=d.player,enemy=other(player),us=d[player],them=d[enemy];
    const enemyArt=commitArt(d,enemy,us);
    const prior=d.history.at(-1),older=d.history.at(-2);
    const open={};
    if(prior)for(const s of sides){
      if(s===player?prior.focus==='hit':prior.rival)
        open[s]=links.findIndex(l=>l.from===prior.moves[s]);
    }
    const last=prior?.moves[player],again=last!=null&&older?.moves[player]===last;
    const follows=h=>h?.hint!=null&&moves[h.moves[player]].beats===h.hint;
    const bait=level>0&&follows(prior)&&follows(older);
    const pool=[];
    moves.forEach((m,i)=>{
      if(!can(them,i,enemyArt))return;
      let weight=i===them.specialty?5:3;
      if(i===open[enemy])weight+=level+1;
      if(m.beats===last)weight+=again?[4,12,20][level]:3;
      if(i===1)weight+=them.energy<2&&!(enemyArt&&style(them)==='shift')?3:them.energy===capacity?-2:0;
      if(us.energy<2&&i===2&&!(style(us)==='shift'&&artReady(d,player)))weight+=us.energy===0?8:3;
      pool.push({i,weight});
    });
    const hint=pick(d,pool),others=pool.filter(o=>o.i!==hint);
    // After two consecutive counters to a tell, the opponent can bait
    // the expected response with a false opening. The counter to that
    // response is precisely the move beaten by the advertised attack.
    const trap=bait&&others.find(o=>o.i===moves[hint].beats);
    if(trap)trap.weight*=level===2?4:2.6;
    const read=[62,48,42][level]+Math.round((us.wit-them.wit)*.12+(us.skill-them.skill)*.09);
    const adjusted=read+(others.length===1?10:0)-(trap?level*4:0);
    const confidence=others.length?clamp(adjusted,others.length===1?51:trap?32:38,80):100;
    // Publish the actual distribution before sampling it. Rounding the
    // last alternative by subtraction keeps all three readings at 100%.
    const odds=[0,0,0];odds[hint]=confidence;
    const alternative=others.reduce((n,o)=>n+o.weight,0);
    if(others.length){
      const share=Math.round((100-confidence)*others[0].weight/alternative);
      odds[others[0].i]=share;
      if(others[1])odds[others[1].i]=100-confidence-share;
    }
    const habit=trap?'bait':again&&pool.some(o=>moves[o.i].beats===last)?'repeat':'';
    const choice=random(d)*100<confidence?hint:pick(d,others);
    // Both riders recover energy with a well-timed action. Without this
    // the opponent is forced to guard over and over against a feint.
    const skillRoll=random(d),rival=skillRoll<[.3,.6,.85][level];
    return {hint,confidence,odds,habit,choice,rival,precise:skillRoll<[.06,.17,.31][level],enemyArt,armed:false,links:open};
  }
  function next(d){
    d.round=d.history.length+1;d.time=0;d.paused=false;
    d.stage='ready';d.turn=plan(d);
  }
  function damage(d,s,i){
    const f=d[s],m=moves[i];
    const stat=i===2?.58*f.wit+.42*f.skill:i===1?.32*f.wit+.68*f.skill:f.skill;
    const advantage=(f.skill-d[other(s)].skill)*.28;
    return clamp(m.power+Math.round((stat-76)*.24+advantage)+(i===f.specialty?4:0),10,45);
  }
  function impact(d){
    const p=d.player,e=other(p),t=d.turn;
    const pair={[p]:t.move,[e]:t.choice};
    const lost={a:0,d:0};
    const winner=pair.a===pair.d?'draw':moves[pair.a].beats===pair.d?'a':'d';
    if(winner==='draw'){
      for(const s of sides)lost[other(s)]=pair[s]===1?0:Math.round(damage(d,s,pair[s])*.34);
    }else lost[other(winner)]=damage(d,winner,pair[winner]);
    for(const s of sides){
      if(s===p?t.focus!=='hit':!t.rival)continue;
      const extra=(s===p?t.perfect:t.precise)?2:0;
      if(winner===other(s))lost[s]=Math.max(0,lost[s]-4-extra);
      else if(winner===s||pair[s]!==1)lost[other(s)]+=3+extra;
      d[s].energy=Math.min(capacity,d[s].energy+1);
    }
    // Resolve both riders against the same original outcome. No action
    // can cancel the opponent's technique by being processed first.
    const played={},bonus={a:0,d:0},drain={a:0,d:0};
    // Only one rider can take the second beat. A reversal takes priority
    // over pursuit. A second bonus on the same side travels on that blow.
    let riposte,pursuit;
    for(const s of sides){
      if(t.links?.[s]!==pair[s])continue;
      const foe=other(s);
      if(pair[s]===0&&winner===s)pursuit={by:s,kind:'counter',amount:6};
      if(pair[s]===1&&winner===foe)bonus[s]-=6;
      if(pair[s]===2&&winner===s)drain[foe]++;
    }
    for(const s of sides){
      if(!(s===p?t.armed:t.enemyArt))continue;
      const foe=other(s),kind=played[s]=style(d[s]);
      const win=winner===s,loss=winner===foe;
      switch(kind){
        case 'roar':
          if(!loss){bonus[foe]+=7;drain[foe]++}
          break;
        case 'blade':
          if(winner==='draw')riposte={by:s,kind,amount:12};
          if(win)bonus[foe]+=5;
          break;
        case 'return':
          if(loss){bonus[s]-=12;riposte={by:s,kind,amount:8}}
          break;
        case 'force':
          if(win)bonus[foe]+=14;
          if(loss)bonus[s]+=5;
          break;
        case 'shift':
          if(win)bonus[foe]+=7;
          break;
        case 'gallop':
          if(s===p?t.focus==='hit':t.rival){
            if(win)pursuit={by:s,kind,amount:10+(pursuit?.amount||0)};
            if(loss)bonus[s]-=9;
          }
          break;
      }
    }
    if(riposte&&pursuit)bonus[other(pursuit.by)]+=pursuit.amount;
    for(const s of sides){
      lost[s]=winner==='draw'&&played[s]==='blade'?0:clamp(lost[s]+bonus[s],0,d[s].spirit);
      d[s].spirit-=lost[s];
      drain[s]=Math.min(d[s].energy,drain[s]);
      d[s].energy-=drain[s];
    }
    let reply=riposte||pursuit;
    if(reply){
      const target=other(reply.by);
      reply.amount=Math.min(reply.amount,d[target].spirit);
      if(!reply.amount||!d[reply.by].spirit||winner==='draw'&&played[target]==='blade')reply=null;
      else reply.landed=false;
    }
    d.history.push({moves:pair,winner,lost,focus:t.focus||'none',rival:t.rival,played,drain,
      links:t.links,...(reply?{reply}:{}),
      hint:t.hint,confidence:t.confidence,habit:t.habit,...(t.at==null?{}:{at:t.at}),
      perfect:!!t.perfect,precise:!!t.precise,energy:{a:d.a.energy,d:d.d.energy}});
  }
  function complete(b,winner,conceded=false){
    const d=b.duel;
    d.stage='verdict';d.winner=winner;d.conceded=conceded;
    const lead='两将交锋 '+d.history.length+' 合，';
    if(winner==='draw'){
      d.report=lead+d.a.name+'与'+d.d.name+'不分胜负，两军士气不变。';
      log(d.report);return;
    }
    for(const u of b.groups){
      if(!u.count||u.state==='rout')continue;
      const boost=u.side===winner;
      u.morale=clamp(u.morale+(boost?morale:-morale),0,100);
      if(u.state==='shaken'&&u.morale>=42)u.state='steady';
      if(u.morale<42)u.state='shaken';
    }
    const loser=d[other(winner)].name;
    if(estimate)d.after=estimate(b);
    const line=conceded?loser+'拨马退阵，'+d[winner].name+'胜出':lead+d[winner].name+'击败'+loser;
    d.report=line+'。我军士气'+(winner===d.player?' +':' −')+morale+'，敌军士气'+(winner===d.player?' −':' +')+morale+'。';
    log(d.report);
  }
  function command(b,m){
    const d=b.duel;
    if(m.command==='duel'){
      if(!available(b))return false;
      // Two drills can share the terrain seed. Different battle ids still
      // give them independent feints, and reopening one offer cannot reroll.
      let seed=(b.seed??0)^0x97415def;
      for(const ch of b.id||'')seed=Math.imul(seed^ch.charCodeAt(0),16777619);
      b.duel={stage:'offer',round:0,time:0,player:b.playerSide,history:[],paused:false,
        a:fighter(b.commanders.a),d:fighter(b.commanders.d),seed:seed>>>0};
      return true;
    }
    if(!active(b))return false;
    if(d.stage==='offer'){
      if(m.command==='duelDecline'){
        if(b.challenge==='open')b.challenge='declined';
        delete b.duel;return true;
      }
      if(m.command==='duelAccept'){
        if(b.challenge==='open')b.challenge='accepted';
        if(estimate)d.before=estimate(b);
        next(d);return true;
      }
    }
    if(d.stage==='verdict'&&m.command==='duelLeave'){d.stage='done';return true}
    if(m.round!==d.round)return false;
    if(d.stage==='ready'){
      if(m.command==='duelYield'){complete(b,other(d.player),true);return true}
      if(m.command==='duelArm'&&artReady(d,d.player)&&typeof m.value==='boolean'){
        d.turn.armed=m.value;return true;
      }
      if(m.command!=='duelMove'||!can(d[d.player],m.value,d.turn.armed))return false;
      d.turn.move=m.value;d.stage='clash';
      for(const s of sides){
        const i=s===d.player?m.value:d.turn.choice;
        const armed=s===d.player?d.turn.armed:d.turn.enemyArt;
        if(armed)d[s].spent=d.round;
        d[s].energy=Math.min(capacity,d[s].energy+cost(d[s],i,armed));
      }
      return true;
    }
    if(d.stage!=='clash')return false;
    if(m.command==='duelPause'&&typeof m.value==='boolean'){d.paused=m.value;return true}
    if(m.command==='duelFocus'&&!d.paused&&!d.turn.focus&&d.time<timing.impact){
      const w=windowFor(d.turn.move);
      // The display interpolates one snapshot ahead. Bind the input to
      // the visible needle, with bounded tolerance for a delayed message.
      const at=Number.isFinite(m.at)&&m.at>=0&&m.at<=d.time+.08&&d.time-m.at<=.15?m.at:d.time;
      d.turn.at=at;
      d.turn.focus=at>=w.open&&at<=w.close?'hit':'miss';
      d.turn.perfect=at>=w.early&&at<=w.late;
      return true;
    }
    return false;
  }
  function tick(b,seconds){
    const d=b.duel;
    if(d.stage!=='clash'||d.paused||!(seconds>0))return false;
    const before=d.time;
    // The army speed multiplier never shortens the player's timing window.
    d.time=Math.min(timing.end,before+seconds);
    if(before<timing.impact&&d.time>=timing.impact)impact(d);
    if(before<timing.reply&&d.time>=timing.reply){
      const h=d.history[d.round-1],reply=h?.reply;
      if(reply&&!reply.landed){
        const target=other(reply.by);
        d[target].spirit-=reply.amount;
        h.lost[target]+=reply.amount;
        reply.landed=true;
      }
    }
    if(d.time>=timing.end){
      const x=d.a.spirit,y=d.d.spirit;
      if(!x||!y||d.round>=maxRounds)complete(b,x===y?'draw':x>y?'a':'d');
      else next(d);
    }
    return true;
  }
  return {moves,links,timing,windowFor,arts,style,artReady,cost,morale,maxRounds,capacity,profile,active,available,can,damage,invite,command,tick};
}
if(typeof module!=='undefined')module.exports={battleDuel};
