// SPDX-License-Identifier: MPL-2.0
// Lessons are local to the standalone practice field. Construct a fresh
// exchange for every attempt, including the real setup move for a link.
// Never give the lesson the campaign's groups, random stream or log.
function duelTraining(offer,rules,weapon,armory){
  'use strict';
  const replay=typeof duelReplay==='function'?duelReplay:require('./duel-replay.js').duelReplay;
  armory??=(typeof duelChoreography==='function'?duelChoreography:require('./duel-motion.js').duelChoreography)().armory;
  const {moves,links,timing,windowFor,style}=rules;
  const {arts,answers}=armory(weapon);
  const p=offer.player,e=p==='a'?'d':'a',art=style(offer[p]);
  const examples={
    roar:[1,1,'双方架枪时断喝，破战意 7、气力 1'],
    blade:[1,1,'同招接住来刃，'+answers.blade.name+' 12 点'],
    return:[0,1,'先受克制，卸去 12 点再以'+answers.return.name+'反击 8 点'],
    force:[0,2,'突刺破虚晃，再添 14 点重击'],
    shift:[0,2,'仅余 1 气也可突刺，胜招多破 7 点'],
    gallop:[0,2,'发力破虚晃，'+answers.gallop.name+' 10 点']
  };
  const [move,foe,goal]=examples[art];
  const cuesByWeapon={
    长枪:['收肘平枪，趁对方虚晃直取中路','先点枪，再从对方架起的兵器下方刺入'],
    蛇矛:['探身挺矛，抢在对方换线前出手','轻抖两次，让对方先架空再出矛'],
    偃月刀:['沉肩压刀，借马势向前推刃','先把刀锋藏低，再斜撩对方空当'],
    长刀:['刀背提至肩上，向前斜劈','先扫下路，再翻腕收锋'],
    长斧:['提斧蓄势，借斧头的重量下劈','先提斧诱敌，再回拖斧钩'],
    方天戟:['提戟压锋，趁对方虚晃送出戟尖','先挑高月牙，再翻腕反钩'],
    长戟:['缩臂收戟，趁虚直取中路','先侧身收锋，再翻转戟钩']
  };
  const [attack,feint]=cuesByWeapon[weapon]||cuesByWeapon.长枪;
  const cues=[attack,'双手上托，拨开突刺后顺势回气',feint];
  const entries=[
    ...moves.map(({name,beats},i)=>({key:['thrust','guard','feint'][i],name,move:i,foe:beats,goal:cues[i]})),
    ...links.map(({name,from,brief},i)=>({key:['counter','yield','lure'][i],name,move:i,
      foe:i===1?2:moves[i].beats,setup:from,goal:'上合'+moves[from].name+'发力 → '+moves[i].name+' · '+brief})),
    {key:'skill',name:arts[art].name,move,foe,setup:art==='shift'?0:1,skill:true,goal}
  ];
  const best=new Uint8Array(entries.length);
  let selected,take,attempt=false;
  const input=(b,command,value)=>rules.command(b,{command,value,round:b.duel.round});
  function prepare(){
    const form=entries[selected];
    const d={stage:'ready',player:p,round:1,history:[],time:0,paused:false,seed:1,
      a:{...offer.a},d:{...offer.d},turn:{}};
    const b={duel:d,groups:[]};
    if(form.setup!=null){
      d.turn={choice:form.setup,rival:false,enemyArt:false};
      input(b,'duelMove',form.setup);
      if(!form.skill){
        rules.tick(b,moves[form.setup].beat);
        input(b,'duelFocus');
      }
      rules.tick(b,timing.end);
    }
    d.turn={links:d.turn.links||{},choice:form.foe,rival:false,enemyArt:false};
    if(form.skill)input(b,'duelArm',true);
    input(b,'duelMove',form.move);
    d.lesson=form.key;
    return b;
  }
  function film(b){
    return replay({...b.duel,stage:'verdict'},rules,true);
  }
  function demonstrate(index){
    if(!Number.isInteger(index)||!entries[index])return null;
    take=null;selected=index;attempt=false;
    const b=prepare();
    rules.tick(b,moves[entries[index].move].beat);
    input(b,'duelFocus');
    rules.tick(b,timing.end);
    return film(b);
  }
  function start(){
    if(take||selected==null)return false;
    take=prepare();
    return true;
  }
  function step(dt){
    if(!take||take.duel.paused||!Number.isFinite(dt)||!(dt>0))return null;
    const b=take,round=b.duel.round;
    rules.tick(b,dt);
    if(b.duel.stage==='clash')return null;
    const h=b.duel.history.at(-1);
    best[selected]=Math.max(best[selected],h.perfect?2:h.focus==='hit'?1:0);
    const track=film(b);
    track.seek(round,timing.end);
    take=null;attempt=true;
    return track;
  }
  function feedback(h){
    if(!Number.isFinite(h.at))return '未发力 · 光标进入金区时按 F 或点发力';
    const delta=h.at-windowFor(h.moves[p]).beat;
    const status=h.perfect?'精准':h.focus==='hit'?'发力成功':'失时';
    const miss=Math.abs(delta)<.005?'正中亮带':(delta<0?'比中心早 ':'比中心晚 ')+Math.abs(delta).toFixed(2)+' 秒';
    return status+' · '+miss+'　己损 '+h.lost[p]+' / 敌损 '+h.lost[e];
  }
  return {
    entries,best,demonstrate,start,step,feedback,
    focus(){return !!take&&input(take,'duelFocus')},
    pause(){return !!take&&input(take,'duelPause',!take.duel.paused)},
    get current(){return take?.duel},
    get index(){return selected},
    get form(){return entries[selected]},
    get attempted(){return attempt}
  };
}
if(typeof module!=='undefined')module.exports={duelTraining};
