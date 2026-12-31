// SPDX-License-Identifier: MPL-2.0
// Rider, weapon and hoof paths on the local duel ground.
function duelChoreography(){
  'use strict';
  const {style,timing,windowFor,moves,arts,links}=(typeof battleDuel==='function'?battleDuel:require('./duel.js').battleDuel)();
  const ease=(lo,hi,x)=>{const v=Math.min(1,Math.max(0,(x-lo)/(hi-lo)));return v*v*(3-2*v)};
  const slope=(a,b,t)=>{const k=(t-a)/(b-a);return k<0||k>1?0:6*k*(1-k)/(b-a)};
  // The cut, seat and horse share a preparation and a release.
  const forms={
    roar:  {peak:.52,release:1.12,lean:-.19,twist:-.24,lift:.23,draw:.06,aim:[.07,.76,-.65],overhead:true},
    blade: {peak:.67,release:1.19,lean:-.04,twist:-.48,lift:-.12,draw:.18,aim:[.09,-.15,-.98]},
    return:{peak:.62,release:1.13,lean:-.14,twist:.36,lift:.07,draw:.23,aim:[-.37,.49,-.79]},
    force: {peak:.71,release:1.22,lean:.05,twist:-.31,lift:.29,draw:.13,aim:[.11,.89,-.44],overhead:true},
    shift: {peak:.53,release:1.09,lean:.04,twist:.43,lift:.05,draw:.06,aim:[-.33,.29,-.9]},
    gallop:{peak:.48,release:1.15,lean:.24,twist:-.14,lift:-.13,draw:-.14,aim:[.03,.11,-.99]}
  };
  // Seven sets of hand positions for the same three tactical orders.
  // Aim is local to the saddle (+x weapon side, +y up, -z forward).
  // The player commits at the same beat even when a heavier head needs
  // to start rising earlier. These are descriptive, in-game move names.
  const schools={
    长枪:{names:['中平直刺','挑枪外拨','点枪换线'],mass:.14,hook:0,draw:.144,turn:-.09,
      aim:[[.02,.035,-1],[-.29,.68,-.67],[.07,-.17,-.98]]},
    蛇矛:{names:['探身挺矛','横矛托架','抖矛虚点'],mass:.37,hook:.1,draw:.07,turn:-.21,
      aim:[[.11,.25,-.96],[-.38,.48,-.79],[-.07,.29,-.95]]},
    偃月刀:{names:['压肩推刀','横刀上托','藏锋斜撩'],mass:.79,hook:.16,draw:.128,turn:-.39,
      aim:[[.134,-.142,-.98],[-.32,.26,-.91],[.12,-.31,-.94]]},
    长刀:{names:['斜劈进刀','提刀拦截','低扫回锋'],mass:.59,hook:.04,draw:.085,turn:-.32,
      aim:[[.132,.554,-.82],[-.224,.58,-.78],[.11,-.082,-.99]]},
    长斧:{names:['举斧下劈','横柄架开','钩斧回拖'],mass:1,hook:.35,draw:.047,turn:-.29,
      aim:[[.081,.863,-.5],[-.278,.39,-.877],[.058,.466,-.88]]},
    方天戟:{names:['挺戟压锋','月牙锁枪','虚挑反钩'],mass:.68,hook:1,draw:.098,turn:.21,
      aim:[[-.1,.397,-.91],[-.418,.537,-.731],[.04,.68,-.732]]},
    长戟:{names:['探戟直取','勾戟卸刃','掩身回钩'],mass:.42,hook:.77,draw:.167,turn:.295,
      aim:[[-.127,.173,-.977],[-.34,.34,-.877],[-.125,-.036,-.99]]}
  };
  const prepare=(move,mass)=>(move===1?.51:move===2?.39:.55)+.195*mass;
  function stroke(weapon,p,t){
    if(p.move<0)return null;
    const {mass,hook,draw,turn,aim}=schools[weapon]||schools.长枪;
    const {guard,move,chain,windup,follow,lock}=p,fake=move===2;
    // A signature wind-up or linked action temporarily owns the wrist.
    // Yield completely to the bind and any counter in its second half.
    const weight=(1-.97*windup)*(1-.84*chain);
    const start=.096-.06*mass,peak=prepare(move,mass);
    const release=guard?1.246:fake?.947:1.19;
    const set=ease(start,peak,t)*(1-ease(peak,release,t))*weight;
    const drive=ease(peak,1.093,t)*(1-ease(1.093,1.386,t))*weight;
    const yieldBack=follow*(1-p.chamber)*(1-lock);
    const direction=aim[move],rise=direction[1];
    // The snake spear gives two small false points. A hooked guard
    // turns back around the shaft. A heavy blade carries on past it.
    const flick=weapon==='蛇矛'&&fake?Math.sin(2*Math.PI*(t-.22)/.386)*set:0;
    const hookIn=hook*(guard?1:fake?.79:.28);
    const press=weapon==='偃月刀'&&move===0?set:0;
    const thrust=move===0?drive:0;
    // Tuck the haft across the saddle before bracing it. Leave a few
    // frames on either side of the grasp to reach and release the pole.
    const brace=guard&&!p.art&&!p.linked;
    return {
      aim:direction,set,high:Math.max(0,rise-.47)*set,
      cradle:brace?ease(.109,.497,t)*(1-ease(.774,1.192,t)):0,
      grasp:brace?ease(.216,.538,t)*(1-ease(.736,1.021,t)):0,
      lean:.113*press-.087*rise*set+(.14-.058*mass)*thrust+.05*mass*yieldBack,
      twist:turn*set+(.158*mass-.32*hookIn)*drive+.134*mass*yieldBack+.065*flick,
      x:.048*mass*set-.036*hookIn*drive,
      y:(rise*.22-(guard?.104:0))*set-.065*press+.052*flick-.105*mass*yieldBack,
      z:draw*set-(guard?.049:.128)*drive-.051*flick+.093*(1-mass)*yieldBack,
      yaw:-.24*hookIn*drive+.052*flick+.084*mass*yieldBack,
      pitch:.122*flick+(fake?-.23*rise:guard?.12:-.135*mass)*drive-.32*mass*yieldBack,
      roll:((guard?-.74:fake?.74:.49)*mass-.68*hookIn)*set+1.02*hookIn*(drive+.68*lock)-
        .47*mass*yieldBack+.31*flick+(p.counter?.roll||0)*(p.chamber-.64*p.riposte),
      elbow:(.58*rise+.23*mass-.312)*set-.26*thrust
    };
  }
  // Stops on the replay ruler follow the actual wind-up, input window
  // and recorded contacts. There is no second blow after a knockout.
  function keyframes(d,h,weapon='长枪',opposing){
    const side=d.player,move=h.moves[side],kind=h.played?.[side];
    const linked=h.links?.[side]===move;
    const school=armory(weapon);
    const peak=kind?school.forms[kind].peak:linked?move===2?.48:.575:prepare(move,school.mass);
    const open={
      roar:['提缰','马以后蹄承重，骑手挺胸断喝'],
      blade:['藏锋','压低'+weapon.at(-1)+'锋，转肩蓄力'],
      return:['收'+weapon.at(-1),school.forms.return.cue||'先让半步，收肘把枪带回身侧'],
      force:['高举','举刃过顶，握近刃口再向下压'],
      shift:['换线','坐骑斜移，手上顺势换线'],
      gallop:['催马',school.forms.gallop.cue||'伏身送肩，借马势抢进中路']
    }[kind]||(linked?[
      ['拨开','从高处拨开来招，随即收肘反刺'],
      ['让肩','顺势让肩，收回兵器卸力'],
      ['佯退','先勒马后撤，诱对手出招']
    ][move]:[ ['蓄势',school.names[0]],['托架','双手托住长柄，上挑前放开左手'],['虚点',school.names[2]] ][move]);
    const keys=[{time:0,label:'对阵'},{time:kind==='roar'?.37:peak,label:open[0],cue:open[1]},
      {time:moves[move].beat,label:'发力'},{time:timing.impact,label:'交锋'}];
    if(h.reply){
      const {label,cue}=armory(h.reply.by===side?weapon:opposing).answers[h.reply.kind];
      keys.push({time:1.714,label,cue:d[h.reply.by].name+cue},
        {time:timing.reply,label:'再击'});
    }else if(h.played?.[h.winner]==='force'){
      keys.push({time:1.755,label:'压刃',cue:'压低交锋点，逼对方沉肩接招'});
    }
    keys.push({time:h.reply?2.414:2.125,label:'收势',cue:'收回长柄，坐骑斜退拉开距离'});
    return keys;
  }
  // Contact in ground space. A rising parry catches a thrust above
  // the rider's eye. A feint passes under the opposing guard. Mirroring
  // the fighters reverses the pressure without flipping the camera.
  function bind(d,again){
    const {move,choice}=d.turn,reply=again&&d.history[d.round-1]?.reply;
    if(reply){
      const sign=reply.by===d.player?1:-1;
      const opening=bind(d,false);
      // Attack the space left by the first bind. A deflection above the
      // shoulder opens the lower line, a low sweep exposes the upper one.
      switch(reply.kind){
        case 'return':return {x:.091*sign,y:opening.y<2.55?2.88:2.46,z:-.034*sign,pitch:-.56};
        case 'blade':return {x:.064*sign,y:3.18,z:.041*sign,pitch:.96};
        case 'gallop':return {x:.194*sign,y:opening.y<2.55?2.912:2.38,z:.026*sign,pitch:opening.y<2.55?.46:-.28};
        default:return {x:.092*sign,y:2.966,z:-.02*sign,pitch:.29};
      }
    }
    // Use the committed actions on both sides of the first contact.
    // Waiting for the history row would teleport the blades on impact.
    if(move!==choice&&(d.turn.armed||d.turn.enemyArt)){
      const lead=moves[move].beats===choice,sign=lead?1:-1;
      const side=lead?d.player:d.player==='a'?'d':'a';
      const art=(lead?d.turn.armed:d.turn.enemyArt)&&style(d[side]);
      if(art==='force')return {x:.188*sign,y:3.057,z:-.063*sign,pitch:-1.03,hammer:sign};
      if(art==='gallop')return {x:.204*sign,y:2.453,z:.083*sign,pitch:-.32};
      if(art==='shift')return {x:.112*sign,y:2.524,z:-.156*sign,pitch:.13};
    }
    if(move===choice){
      if(move===1)return {x:0,y:2.94,z:0,pitch:.09,press:true};
      if(move===2)return {x:0,y:2.49,z:0,pitch:-.37};
      return {x:0,y:2.79,z:0,pitch:.16};
    }
    if(move===2||choice===2){
      const low=move===1||choice===1,sign=(move===2?1:-1)*(low?1:-1);
      return low?{x:.131*sign,y:2.34,z:-.025*sign,pitch:-.8}:
        {x:.162*sign,y:2.62,z:.036*sign,pitch:-.12};
    }
    const sign=move===1?1:-1;
    return {x:.101*sign,y:3.13,z:.024*sign,pitch:.89};
  }
  // The tactical fallback hears the same material as the 3D scene.
  // Compose these once per impact, never per frame.
  function sounds(d,again,weapon){
    const {move,choice,perfect,precise}=d.turn,h=d.history[d.round-1];
    if(again)return armory(weapon).answers[h.reply.kind].sweep?[['steel',.65],['cleave',1]]:
      [['steel',.72],['glance',1]];
    if(move===1&&choice===1&&!h.lost?.a&&!h.lost?.d)return [['haft',.94]];
    if(h.played?.[h.winner]==='force'||h.played?.a==='roar'||h.played?.d==='roar')
      return [['steel',.67],['cleave',1]];
    if(move===1||choice===1)return [['steel',.54],['glance',.92]];
    return perfect||precise?[['steel',.76],['cleave',.76]]:[['steel',move===choice?.71:.92]];
  }
  // Motion between the first and second contacts. An actual counter
  // must break the bind, chamber the weapon, then extend afresh.
  // A skill key is shared by every loadout. Its name, sound and wrist
  // path belong to the weapon actually carried by the answering rider.
  // Build the small set once, outside the frame loop.
  const counters={
    return:{name:'回马枪',label:'回身',cue:'拨马转身，拧腰回刺',
      turn:-.71,lean:-.085,lift:.154,draw:.23,aim:[.073,.52,-.85]},
    blade:{name:'拖刀反斩',label:'反斩',cue:'压腕收刃，回身向上斜斩',sweep:true,
      turn:-.61,lean:-.06,lift:-.18,draw:.157,aim:[-.071,-.257,-.966]},
    gallop:{name:'追风连刺',label:'追身',cue:'收枪换线，向前再抢一步',
      turn:-.23,lean:.17,lift:.16,draw:.12,aim:[.09,.56,-.82]},
    counter:{name:links[0].full,label:'反刺',cue:'先把锋尖撤出，再从中路反刺',
      turn:.29,lean:-.09,lift:.09,draw:.22,aim:[-.26,.31,-.92]}
  };
  for(const [weapon,school] of Object.entries(schools)){
    const head=weapon.at(-1),cut=head==='刀'||head==='斧',hook=head==='戟';
    // Telegraph the shape of the blade in the ready pose too. The
    // wind-up can peak a little earlier or later than a couched spear.
    const opening=school.forms={...forms};
    const answers=school.answers={...counters};
    if(cut){
      opening.return={...forms.return,peak:.672,twist:-.24,lean:-.068,lift:.123,draw:.145,aim:[.109,.671,-.732],
        cue:'侧身让开半步，把刃口带到肩上'};
      opening.gallop={...forms.gallop,peak:.54,twist:-.38,lift:.038,lean:.141,draw:-.05,aim:[.09,.44,-.891],
        cue:'伏身提刃，借马势斜劈'};
      answers.counter={...counters.counter,turn:.079,lift:.024,roll:-.43,aim:[-.114,.165,-.98],
        cue:'横刃拨挡，转腕送出刃尖'};
      answers.return={name:'回马'+head,label:'回斩',cue:'带缰回身，沉肩从侧上方劈下',sweep:true,
        turn:-.81,lean:-.044,lift:.186,draw:.169,aim:[.137,.616,-.775],roll:-.75};
      answers.gallop={name:'追风连斩',label:'追斩',cue:'顺马势提刃，翻腕斜斩',sweep:true,
        turn:-.452,lean:.087,lift:.182,draw:.101,aim:[-.165,.482,-.858],roll:-.62};
      if(head==='斧')answers.blade={name:'拖斧反劈',label:'反劈',cue:'沉肘带回斧钩，侧身抡起斧刃',sweep:true,
        turn:-.724,lean:.008,lift:-.146,draw:.094,aim:[.108,-.146,-.983],roll:-.59};
    }else if(hook){
      opening.return={...forms.return,peak:.552,twist:.489,lean:-.1,lift:-.04,draw:.186,aim:[-.18,.18,-.967],
        cue:'缩身收戟，横过戟钩留住对方兵刃'};
      opening.blade={...forms.blade,twist:-.219,lift:-.087,aim:[-.17,-.06,-.978]};
      opening.gallop={...forms.gallop,peak:.455,twist:.161,lift:-.131,draw:-.08,aim:[-.131,-.12,-.984],
        cue:'催马挺戟，把侧钩送到敌刃下方'};
      answers.counter={...counters.counter,turn:.356,lift:.119,roll:.81,aim:[-.18,.423,-.889],
        cue:'翻过侧钩，戟尖直取中路'};
      answers.return={name:'回马戟',label:'回钩',cue:'转身扣住来刃，旋腕回钩',sweep:true,
        turn:-.567,lean:-.101,lift:.094,draw:.164,aim:[-.208,.35,-.913],roll:1.12};
      answers.gallop={name:'追风钩挑',label:'追挑',cue:'压戟换线，向前一步翻钩上挑',
        turn:.069,lean:.114,lift:-.051,draw:.125,aim:[-.176,.17,-.971],roll:.91};
      answers.blade={name:'拖戟反挑',label:'反挑',cue:'收戟沉腕，借侧钩挑开来刃',
        turn:-.347,lean:-.104,lift:-.12,draw:.202,aim:[-.159,-.102,-.982],roll:1.25};
    }else{
      opening.blade={...forms.blade,twist:-.104,lift:-.081,draw:.216,aim:[.026,-.204,-.978]};
      answers.blade={name:'拖'+head+'反挑',label:'反挑',cue:'收肘沉锋，由下向上挑开来刃',
        turn:-.243,lean:-.111,lift:-.128,draw:.222,aim:[-.056,-.132,-.99],roll:-.24};
    }
    const reply=answers.blade.label;
    school.arts={...arts,return:{...arts.return,name:answers.return.name},
      blade:{...arts.blade,name:'拖'+head,text:arts.blade.text.replace('反斩',reply)}};
  }
  const armory=weapon=>schools[weapon]||schools.长枪;
  // Non-verbal efforts belong to the named performers. Anonymous
  // officers can share their fighting style without sharing a voice.
  const calls={
    roar:{at:.228,peak:.391,end:.736,cue:'bellow',names:['张飞','许褚','甘宁','孙策']},
    force:{at:.978,peak:1.12,end:1.358,cue:'grunt',names:['吕布','典韦','颜良','文丑']}
  };
  const voice=(art,f)=>calls[art]?.names.includes(f.name)?calls[art]:null;
  function approachSounds(d,weaponOf){
    const t=d.turn,p=d.player,e=p==='a'?'d':'a',events=[];
    if(t.armed||t.enemyArt)events.push([.095,'bridle',.81,t.armed?-.56:.56]);
    for(const s of [p,e])if(s===p?t.armed:t.enemyArt){
      const effort=voice(style(d[s]),d[s]);
      if(effort&&!events.some(a=>a[1]===effort.cue))events.push([effort.at,effort.cue,.92,s===p?-.42:.42]);
    }
    const attacker=t.move===1?e:p;
    if(t.move!==1||t.choice!==1||t.armed||t.enemyArt){
      const blade=/[刀斧]$/.test(weaponOf(d,attacker));
      const sweep=blade||t.move===2||t.choice===2||(t.armed||t.enemyArt)&&
        [p,e].some(s=>(s===p?t.armed:t.enemyArt)&&['force','blade','roar'].includes(style(d[s])));
      events.push([timing.impact-(sweep?.27:.16),sweep?'sweep':'thrust',.91,attacker===p?-.23:.23]);
    }
    return events.sort((a,b)=>a[0]-b[0]);
  }
  // Only an accepted input can change the stroke, and only from the
  // moment it was made. A replay knows the eventual result in advance.
  // Keep a missed early lunge distinct from a belated catch at the wrist.
  function effort(turn,us,move,t){
    const {beat,open}=windowFor(move);
    const hit=us?turn.focus==='hit':turn.rival;
    const clean=us?turn.perfect:turn.precise;
    const at=us&&Number.isFinite(turn.at)?turn.at:beat;
    const age=t-at;
    if(age<=0)return 0;
    if(hit){
      const press=ease(0,.167,age)*(1-ease(timing.impact,1.686,t));
      return (clean?1:.62)*press;
    }
    if(!us||turn.focus!=='miss')return 0;
    return -ease(0,.123,age)*(1-ease(.153,.412,age))*(at<open?1:.66);
  }
  // Two offset tracks leave the horse heads clear. Derive gait from
  // distance along each track so replay and refresh rate agree.
  function ride(d,side,t,weapon){
    const us=d.player===side,sign=us?1:-1;
    const playing=d.stage==='clash';
    const move=playing?(us?d.turn.move:d.turn.choice):-1;
    const guard=move===1,feint=move===2;
    const h=d.history[d.round-1],winner=h?.winner;
    const linked=playing&&d.turn.links?.[side]===move;
    const reply=playing&&h?.reply,answers=reply?.by===side;
    const counter=answers?armory(weapon).answers[reply.kind]:null;
    const foe=playing?(us?d.turn.choice:d.turn.move):-1;
    const art=playing&&(us?d.turn.armed:d.turn.enemyArt)?h?.played?.[side]||style(d[side]):null;
    const form=art?armory(weapon).forms[art]:null;
    const drive=playing?effort(d.turn,us,move,t):0;
    const force=Math.max(0,drive),miss=Math.max(0,-drive);
    const pulse=(a,b,c)=>ease(a,b,t)*(1-ease(b,c,t));
    const rate=(a,b,c)=>slope(a,b,t)-slope(b,c,t);
    const windup=form?pulse(.025,form.peak,form.release):0;
    const call=art&&voice(art,d[side]);
    const cry=call?pulse(call.at,call.peak,call.end):0;
    const rear=art==='roar'?pulse(.04,.37,.76):0;
    const load=art==='return'?pulse(.05,.39,1.13):0;
    const pivot=art==='shift'?pulse(.12,.57,1.19):0;
    const surge=art==='gallop';
    const lost=winner&&winner!=='draw'&&winner!==side;
    const taken=(h?.lost?.[side]||0)-(reply?.landed&&!answers?reply.amount:0);
    const reach=guard?.98:feint?1.34:1.28;
    const half=art==='roar'?.54:art==='return'?.43:surge?.02:guard?.49:feint?.22:.08;
    const arrive=surge?1.27:1.38;
    const withdraw=reply?1.84:1.65;
    const charge=ease(half,arrive,t),returning=ease(withdraw,2.76,t);
    const approach=charge-returning;
    // While collected on its hind hooves the horse cannot sidestep.
    // Delay a feint until weight has settled back onto the forelegs.
    const fakeStart=art==='roar'?.68:.16,fakePeak=art==='roar'?.9:.61;
    const fakeEnd=art==='roar'?1.18:.98;
    const fake=feint?pulse(fakeStart,fakePeak,fakeEnd):0;
    const check=lost?(reply?pulse(1.45,1.708,1.99):pulse(1.45,1.81,2.42)):0;
    const chamber=reply?pulse(1.485,1.714,1.99):0;
    const riposte=answers?pulse(1.73,timing.reply,2.391):0;
    // Read the second blow off the actual bind. Taking a rising blade
    // on an extended arm and yielding to a low return thrust put the
    // wrist, off shoulder and rein on opposite sides of the saddle.
    const receiving=reply&&!answers;
    const high=receiving&&bind(d,true).y>2.72;
    const catchTime=receiving&&reply.kind==='gallop'?2.163:high?2.219:2.193;
    const secondHit=receiving?pulse(timing.reply,catchTime,2.592)*(.56+.036*Math.min(16,reply.amount)):0;
    const cover=receiving?(high?1:-1)*pulse(1.716,1.986,2.238):0;
    const knock=(high?1:-1)*secondHit;
    const checked=playing&&h?.played?.[side==='a'?'d':'a']==='roar'&&winner!==side?
      pulse(timing.impact,1.654,reply?1.99:2.375):0;
    const overreach=lost&&art==='force'?pulse(timing.impact,1.762,reply?2.018:2.432):0;
    // A spent rider takes a deeper breath between passes. Keep the
    // whole attack clear of this layer, including the hit that caused it.
    const winded=(1-ease(0,68,d[side]?.spirit??100))*(1-ease(.05,.59,t)+ease(2.335,2.765,t));
    const part=pulse(reply?2.046:1.57,reply?2.41:2.11,2.75);
    const spread=lost?.24:guard?.11:.16;
    const wind=ease(.05,.61,t)*(1-ease(.73,1.19,t));
    const release=reply?1.711:2.27;
    const second=reply?ease(1.743,1.989,t)*(1-ease(2.061,2.316,t)):0;
    const cut=ease(guard?.56:1.0,1.38,t)*(1-ease(1.54,release,t))+(answers?riposte:.42*second);
    const gather=ease(.44,.85,t)*(1-ease(reply?2.22:2.02,reply?2.62:2.49,t));
    const hammer=playing&&h?.played?.[winner]==='force';
    const lock=ease(1.21,timing.impact,t)*(1-ease(hammer&&!reply?1.61:1.49,reply?1.692:1.78,t))+second;
    const react=ease(timing.impact,1.62,t)*(1-ease(1.69,reply?1.99:2.32,t));
    const follow=reply?pulse(timing.impact,1.667,1.944)+pulse(timing.reply,2.28,2.64):
      ease(timing.impact,1.71,t)*(1-ease(1.78,2.53,t));
    const catchHigh=guard&&foe===0,deflected=move===0&&foe===1;
    const beat=pulse(timing.impact,1.683,reply?1.967:2.31);
    const crush=hammer?(lost?-beat:beat):0;
    const lift=(deflected?.617:catchHigh?.21:feint&&foe===1?-.38:0)*beat;
    const roll=(guard&&foe===2?.28:feint&&foe===1?-.29:catchHigh?.19:0)*beat;
    const chain=linked?pulse(.054,feint?.48:.575,1.16):0;
    // Sell a withdrawal before the feint. A linked guard lets the
    // outside shoulder yield. A counter starts from a high bind.
    const lure=linked&&feint&&art!=='roar'?.21:0;
    const thrust=answers?(reply.kind==='gallop'?.175:.094):0;
    const back=reply?.123:.18;
    const pace=slope(half,arrive,t)-slope(withdraw,2.76,t);
    const vx=reach*pace-(lost?back*(reply?rate(1.45,1.708,1.99):rate(1.45,1.81,2.42)):0)-
      (art==='return'?.16*rate(.05,.39,1.13):0)-lure*rate(.054,.48,1.16)+thrust*rate(1.73,timing.reply,2.391);
    const vz=.078*pace-(feint?.21*rate(fakeStart,fakePeak,fakeEnd):0)-(art==='shift'?.18*rate(.12,.57,1.19):0)-
      spread*rate(reply?2.046:1.57,reply?2.41:2.11,2.75);
    // The countering rider looks back over the weapon shoulder while
    // the horse wheels off line. The inside hind hoof bears the turn.
    const wheel=answers&&reply.kind==='return'?pulse(1.448,1.696,1.982):0;
    const angle=.19-.075*approach-.10*fake-.06*check-.12*pivot-.29*load+.086*part+
      (answers?.119:-.041)*chamber-.558*wheel;
    const heading=(us?0:Math.PI)+angle;
    const speed=Math.hypot(vx,vz),stride=Math.tanh(speed*3.8)/Math.max(.001,speed);
    const forward=stride*(vx*Math.cos(angle)+vz*Math.sin(angle));
    const sideways=stride*(vz*Math.cos(angle)-vx*Math.sin(angle));
    // Loose silk lags the cut, then swings past the socket as the
    // weapon stops. Use the angular profiles so seeking needs no history.
    const age=t-(reply&&t>=timing.reply?timing.reply:timing.impact);
    const shock=age<0?0:Math.sin(30*age)*Math.exp(-8*age)*(guard&&foe===1?.22:1);
    const sweep=playing?(form?form.aim[1]*rate(.025,form.peak,form.release):.47*rate(.05,.61,1.19))+
      (guard?.59:feint?.38:.22)*slope(1.17,1.43,t)+(reply?(counter?.aim[1]??.7)*rate(1.485,1.714,1.99):0):0;
    const recoil=h?.lost?Math.min(1.04,(lost?.45:.086)+taken*.021):
      lost?.98:winner==='draw'?(guard?.09:.32):.08;
    const flinch=react*recoil+.76*secondHit+.234*checked;
    return {
      launch:half,arrive,withdraw,x:sign*(-3.16+reach*approach-back*check-.16*load-lure*chain+thrust*riposte),
      z:-sign*(.81-.078*approach+.21*fake+.18*pivot+spread*part),heading,
      vx:vx*sign,vz:vz*sign,speed,gait:ease(0,1.15,speed),
      stride:reach/1.236,phase:(charge+returning)*Math.PI*2,
      travel:forward,sideStep:sideways,bank:.14*approach-.15*check+.31*pivot-.26*part-.63*wheel-.28*load,
      art,form,windup,rear,riposte,rest:1-ease(.01,.55,t)+ease(reply?2.31:2.17,2.75,t),
      second,chamber,counter,secondHit,lift,roll,linked,chain,wheel,
      cover,knock,checked,overreach,winded,
      force,miss,cry,flinch,crush,flutter:.112*sweep+.66*shock+.136*force-.204*miss-.38*crush,
      strain:Math.min(1,Math.max(.6*cut,force,riposte,.98*rear,.81*windup,flinch)),
      wind,cut,gather,lock,fake,guard,follow,move,melee:.17+.83*ease(.02,.62,t)*(1-ease(reply?2.21:1.9,2.75,t)),
      stagger:(.49+.37*recoil)*check+.49*secondHit,
      salute:0,retire:0,nod:0
    };
  }
  // A short salute ends in a low, sustainable carry. A concession
  // acknowledges the opponent quietly. Neither side celebrates a draw.
  function acknowledge(p,d,side,elapsed){
    const win=d.winner===side,draw=d.winner==='draw';
    const respect=ease(.21,.63,elapsed)*(1-ease(.88,1.52,elapsed));
    const lower=ease(win?.856:.193,win?1.728:.95,elapsed);
    if(win&&!d.conceded)p.salute=ease(.056,.686,elapsed)*(1-ease(.826,1.665,elapsed));
    p.retire=lower*(win?1:draw?.69:.84);
    p.nod=win?.46*ease(.98,1.37,elapsed)*(1-ease(1.43,1.988,elapsed)):
      draw?.64*respect:.61*respect+.41*lower;
    if(!win&&!draw)p.flinch=.41*respect;
  }
  // Integrate a smooth acceleration, a short coast, then a soft stop.
  // A single quintic concentrates too much of the movement at mid-step
  // when the second blow releases into a quick backward stride.
  function travel(u){
    const ramp=.327,x=Math.min(u,1-u),t=x/ramp;
    const length=x<ramp?ramp*t*t*t*(1-t*.5):x-ramp*.5;
    const k=length/(1-ramp);
    return u>.5?1-k:k;
  }
  // Each pass is only a few steps. Pre-place successive diagonal pairs
  // on the ground instead of reversing a full gallop at the bind. The
  // same footprints can be sampled in either direction when scrubbing.
  function footwork(d,side,scale,toes){
    const start=ride(d,side,0),{launch,arrive,art,withdraw}=start;
    const steps=toes.map(()=>[]);
    const front=side===d.player?0:1;
    function anchor(i,t){
      const pose=ride(d,side,t),c=Math.cos(pose.heading),s=Math.sin(pose.heading);
      const {x,z}=toes[i];
      return {x:pose.x-scale*(x*s+z*c),z:pose.z+scale*(x*c-z*s)};
    }
    for(let i=0;i<4;i++){
      const fore=i<2,lead=i===front||i===3-front;
      let last=anchor(i,0);
      function step(lo,hi,sample){
        const next=anchor(i,sample);
        const span=Math.hypot(next.x-last.x,next.z-last.z);
        steps[i].push({lo,hi,from:last,to:next,height:Math.min(.165,.016+.227*span)});
        last=next;
      }
      const interval=(from,to,first)=>{
        const span=to-from;
        // The hind limb of each pair starts slightly earlier on backing.
        const delay=(fore===(from<timing.impact)?0:.023)*span;
        const place=(a,b,c)=>step(Math.max(0,from+span*a+delay),from+span*b+delay,from+span*c);
        if(first){place(-.016,.229,.365);place(.476,.739,1)}
        else{place(.231,.475,.61);place(.74,.984,1)}
      };
      if(art==='roar'){
        // Both hind legs carry the rear. Land the near foreleg before
        // lifting either hock, then step forward into the cut.
        if(fore){
          step(.53,lead?.766:.827,lead?.856:.947);
          step(lead?.887:1.143,lead?1.14:1.385,arrive);
        }else{
          if(lead){step(.767,1.01,.989);step(1.117,1.383,arrive)}
          else{step(.88,1.134,1.119);step(1.159,1.397,arrive)}
        }
      }else{
        if(launch>.36&&(art==='return'||art==='shift'||start.move===2)){
          const t=lead?.009:.202;
          step(t,t+.19,.37);
        }
        interval(launch,arrive,lead);
      }
      if(withdraw>1.8){
        // Collect into a half-step, plant for the second stroke, then
        // back away. The near pair moves first on the withdrawal.
        if(lead)step(1.611,1.814,1.982);
        else step(1.444,1.602,1.721);
        interval(withdraw,2.74,!lead);
      }else interval(1.55,2.74,!lead);
    }
    const feet=steps.map(()=>({}));
    return (t,pose)=>{
      const c=Math.cos(pose.heading),s=Math.sin(pose.heading);
      for(let i=0;i<4;i++){
        const path=steps[i],foot=feet[i];
        let j=0;
        while(j+1<path.length&&path[j].hi<=t)j++;
        const {from,to,lo,hi,height}=path[j],u=Math.min(1,Math.max(0,(t-lo)/(hi-lo)));
        const k=travel(u);
        const x=from.x+k*(to.x-from.x)-pose.x,z=from.z+k*(to.z-from.z)-pose.z;
        foot.x=(z*c-x*s)/scale;foot.z=(-x*c-z*s)/scale;
        foot.lift=Math.sin(Math.PI*u)**2;
        // Let the old print fade even when the next swing is already
        // scheduled. A new anchor must not erase it on landing.
        const last=j&&t<lo?path[j-1]:path[j];
        foot.from=last.from;
        foot.trail=ease(last.lo,last.lo+.056,t)*(1-ease(last.lo+.073,last.lo+.346,t));
        foot.y=foot.lift*height;
        foot.tilt=foot.lift*Math.cos(Math.PI*u)*(i<2?-.52:-.36);
        foot.planted=u===0||u===1;
      }
      return feet;
    };
  }
  // Keep both horses on firm, nearly level ground, including at the ford.
  function clearing(floor){
    let best=Infinity,chosen;
    for(let x=6;x<=78;x+=4)for(let z=-24;z<=24;z+=4){
      const y=floor(x,z);
      if(y< -5)continue;
      let slope=0;
      for(let i=-5;i<=5;i++)for(const k of [-2,0,2])slope=Math.max(slope,Math.abs(floor(x+i,z+k)-y));
      const score=slope+.003*Math.max(0,floor(x,z+9)-y)+.001*Math.abs(z);
      if(score<best){best=score;chosen={x,y,z}}
    }
    return chosen||{x:0,z:0,y:floor(0,0)};
  }
  return {ride,bind,stroke,armory,keyframes,footwork,clearing,ease,timing,sounds,approachSounds,acknowledge,
    stance:(f,weapon)=>armory(weapon).forms[style(f)],
    technique:(weapon,move)=>schools[weapon]?.names[move]};
}

if(typeof module!=='undefined')module.exports={duelChoreography};
