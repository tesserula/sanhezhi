// SPDX-License-Identifier: MPL-2.0
// Render snapshots without advancing combat. In particular, the timing bar
// must be driven by the same clock as the order accepted by the worker.
function battleDuelUI(root,send,icon,drill){
  'use strict';
  const rules=battleDuel(),{moves,links,timing,morale,capacity,maxRounds,style,artReady,windowFor}=rules;
  const {ride,sounds,approachSounds,technique,keyframes,armory}=duelChoreography();
  const ordinal=['','一','二','三','四','五'];
  // Original in-game challenges, not quotations from the chronicles.
  const challenges={
    张飞:'先接我一矛，再报姓名！',关羽:'待我收刀时，你可要当心。',赵云:'我若收枪，你敢追来么？',
    马超:'听见马蹄声，再举枪就迟了。',吕布:'我这杆戟，可还没遇上挡得住的人。',
    张郃:'别只盯着戟尖，且看我的马往哪走。',许褚:'我便立在此处，看你如何破阵！',
    黄忠:'嫌我老？且听这刀上风声。',徐晃:'斧落之前，劝你握紧兵刃。',典韦:'你我之间，何须旁人插手！',
    孙策:'今日这一阵，我来打头！',曹操:'阵前也有虚实，将军可辨得清？',
    诸葛亮:'将军出招之前，可曾想好如何收招？',周瑜:'战鼓已响，且看谁先乱了节拍。'
  };
  const symbols=[
    'M4 31 25 10m-7 1L33 3l-8 15-1-6-6-1ZM6 24l6 6M4 25l7 7M16 16l4 4',
    'M4 11 17 16 31 10 29 19Q27 26 17 32 7 26 5 19ZM17 16v16M2 5h32m-6-3 6 3-6 3',
    'M4 28Q7 12 26 9l-4-4L34 8l-8 9 1-5Q12 13 4 28ZM9 30q7-12 20-9m-3-3 5 4-6 2'
  ];
  const sigil=i=>`<svg viewBox="0 0 36 36" aria-hidden="true"><path d="${symbols[i]}"/></svg>`;
  const badge=`<i>绝</i><b></b><span></span>`;
  const fighter=(side,label)=>`<div class="duel-fighter ${side}">
    <div class="duel-name"><small>${label}</small><b></b><span></span><strong></strong></div>
    <div class="duel-bar"><i></i></div>
    <div class="duel-energy"><div>气力</div>${'<i></i>'.repeat(capacity)}<span></span></div>
    ${side==='us'?`<button class="duel-art" data-duel="Arm" aria-keyshortcuts="R">${badge}<kbd>R</kbd></button>`:
      `<div class="duel-art">${badge}</div>`}
    <output></output>
  </div>`;
  const shortcut=(action,label,key,style='')=>`<button class="${style}" data-duel="${action}"
    ${key?'aria-keyshortcuts="'+key+'"':''}><span>${label}</span>${key?'<kbd>'+({Escape:'Esc',Space:'空格',Enter:'↵'}[key]||key)+'</kbd>':''}</button>`;
  const view=document.createElement('section');
  view.className='battle-duel';view.hidden=true;view.tabIndex=-1;
  view.setAttribute('aria-label','武将单挑');
  view.innerHTML=`
    <header class="duel-score">
      ${fighter('us','我军')}
      <div class="duel-round"><b></b><span>${'<i></i>'.repeat(maxRounds)}</span><small hidden></small></div>
      ${fighter('them','敌军')}
    </header>
    <div class="duel-flare" aria-hidden="true"></div>
    <div class="duel-foot">
      <section data-stage="offer">
        <h2>阵前单挑</h2>
        <div class="duel-challenge"><b></b><span></span></div>
        <p>先破对手战意者胜，五合后比剩余战意。<br>胜军士气 +${morale}，败军 −${morale}。每战一次，两军暂歇。</p>
        <div class="duel-buttons">
          ${shortcut('Decline','暂不应战','Escape')}
          ${drill?shortcut('Roster','换将','G')+shortcut('Train','练招','T'):''}
          ${shortcut('Accept','迎战','Enter','primary')}
        </div>
      </section>
      <section data-stage="ready">
        <div class="duel-note"></div>
        <div class="duel-read"><strong></strong><span></span></div>
        <div class="duel-moves">${moves.map((m,i)=>`<button data-duel="Move" data-move="${i}" aria-keyshortcuts="${i+1}">
          ${sigil(i)}<span><b>${m.name}</b><small></small></span>
          <kbd>${i+1}</kbd><em></em></button>`).join('')}
        </div>
        ${shortcut('Guide','招法','/','duel-quit duel-guide')}
        ${shortcut('Quit','认负','Escape','duel-quit')}
      </section>
      <section data-stage="guide">
        <h2>交锋要诀</h2>
        <div class="duel-list"></div>
        <div class="duel-links">
          <strong>发力成功，下一合可接一招</strong>
          ${links.map((link,i)=>`<div><b>${moves[link.from].name} → ${moves[i].name}</b>${link.full} · ${link.brief}</div>`).join('')}
        </div>
        <p>起手旁显示敌招概率。两合连破起手，<br>
          当心诱招。连用同招也容易被防备。<br>
          同招互损战意，双方架枪则无伤。<br>
          突刺宜早，架枪稍缓，虚晃最迟。<br>
          金区回气 1，胜招多破 3，败招少损 4。<br>
          正中亮带再增减 2 点。敌将也能发力。</p>
        <div class="duel-secrets">
          <strong>第二合起，选招前点绝技或按 R，每方限一次</strong>
          <div><b></b><span></span></div><div><b></b><span></span></div>
        </div>
        <div class="duel-buttons">${shortcut('Back','继续选招','Escape','primary')}</div>
      </section>
      <section data-stage="quit">
        <h2>拨马退阵？</h2>
        <p>认负后我军士气 −${morale}，敌军 +${morale}，本场无法再次单挑。</p>
        <div class="duel-buttons">${shortcut('Yield','确认认负','')}${shortcut('Cancel','继续单挑','Escape','primary')}</div>
      </section>
      <section data-stage="clash">
        <div class="duel-pair"><b></b>${icon('blades')}<b></b></div>
        <p class="duel-beat" role="status"></p>
        <div class="duel-meter"><i><em></em></i><b></b><s hidden></s></div>
        <div class="duel-buttons">
          ${shortcut('Pause','暂停','Space')}
          ${shortcut('Focus','发力','F','primary')}
        </div>
      </section>
      <section data-stage="verdict">
        <h2></h2><p></p><div class="duel-odds"></div>
        <button data-duel="Highlight" class="duel-best" title="回看战意差变化最大的一合"><i></i><span></span></button>
        <div class="duel-buttons">${shortcut('Replay','回放','P')}${drill?shortcut('Change','换将','G'):''}${shortcut('Rematch','再斗一场','')}${shortcut('Leave','返回战场','Enter','primary')}</div>
      </section>
      <section data-stage="replay" aria-label="交锋回放">
        <div class="duel-pair"><b></b>${icon('blades')}<b></b></div>
        <p class="replay-note"></p>
        <div class="replay-track">
          <button data-duel="Earlier" aria-keyshortcuts="[" title="上一动作 ["><span></span></button>
          <div class="replay-ruler">
            <input type="range" value="0" min="0" max="${timing.end*1000}" step="1" aria-label="本合播放进度">
            <span title="金色发力区间"></span><b title="本合按下发力的位置" hidden></b>
            <i style="left:${100*timing.impact/timing.end}%" aria-hidden="true"></i>
            <i class="replay-reply" style="left:${100*timing.reply/timing.end}%" hidden aria-hidden="true"></i>
          </div>
          <button data-duel="Later" aria-keyshortcuts="]" title="下一动作 ]"><span></span></button>
        </div>
        ${drill?'<div class="training-forms" aria-label="选择练习招式" hidden></div>':''}
        <div class="replay-controls">
          <div class="replay-rounds" aria-label="选择回合">${ordinal.slice(1).map((n,i)=>
            `<button data-duel="Jump" data-pass="${i+1}" aria-keyshortcuts="${i+1}">${n}</button>`).join('')}</div>
          ${shortcut('Play','暂停','Space')}
          ${shortcut('Rate','0.5×','')}
          ${shortcut('Study','拆招','C')}
          ${drill?shortcut('Try','亲试','Enter','primary'):''}
          ${shortcut('Angle','特写','V')}
          ${shortcut('Hide','净屏','H')}
          ${shortcut('Stop','战果','Escape','primary')}
        </div>
      </section>
    </div>`;
  root.append(view);
  const el=s=>view.querySelector(s);
  const act=key=>el('[data-duel="'+key+'"]');
  const fill=(n,value)=>{if(n.textContent!==String(value))n.textContent=value};
  const gold=el('.duel-meter i'),marker=el('.duel-meter b'),pressed=el('.duel-meter s');
  const pos=t=>Math.min(1,t/timing.impact)*100+'%';
  const secrets=view.querySelectorAll('.duel-secrets div');
  const faces=['.us','.them'].map(key=>{
    const node=el(key);
    return {name:node.querySelector('b'),stats:node.querySelector('span'),life:node.querySelector('strong'),
      bar:node.querySelector('.duel-bar i'),loss:node.querySelector('output'),badge:node.querySelector('.duel-art'),
      pips:node.querySelectorAll('.duel-energy i'),special:node.querySelector('.duel-energy span')};
  });
  const dots=view.querySelectorAll('.duel-round i'),attacks=view.querySelectorAll('[data-move]');
  const jumps=view.querySelectorAll('[data-pass]'),ruler=el('.replay-ruler input');
  const pair=el('[data-stage=clash] .duel-pair'),reprise=el('[data-stage=replay] .duel-pair');
  const panels=view.querySelectorAll('[data-stage]');
  let duel=null,stage='',round=-1,count=0,panel='',receivedAt=0,needle=0,picker;
  let film=null,flatView=false,filmAudio='',revision=0,study;
  const inspect=duelInspection(view,()=>!flatView&&!study?.showing&&film);
  let training,lessonKey,lessonView;
  let stops=[],earlier,later;
  let cues=[],played=0,answered=false,landed=false,alternate=false,returnTo=null;
  const secondMove=(d,reply)=>faces[reply.by===d.player?0:1].school.answers[reply.kind];
  const artOf=(d,s,kind=style(d[s]))=>armory(weaponOf(d,s)).arts[kind];
  const linkAt=(turn,side,value)=>turn.links?.[side]===value?links[value]:null;
  const moveName=(turn,s,i)=>linkAt(turn,s,i)?.full||moves[i].name;
  const weaponOf=(d,s)=>battleRegalia({...d[s],unit:s+'3'}).weapon;
  const sign=(weapon,i)=>i===0&&weapon==='长斧'?'压低斧刃':moves[i].sign.replace('枪',weapon.at(-1));
  function swing(d,time){
    if(d.paused)return;
    while(played<cues.length&&time>=cues[played][0]){
      const [at,name,gain,pan]=cues[played++];
      if(time-at<.195&&time<timing.impact)HanAudio.play(name,gain,pan);
    }
    const reply=d.history[d.round-1]?.reply;
    if(!reply||answered)return;
    const blade=secondMove(d,reply).sweep;
    if(time<timing.reply-(blade?.24:.15))return;
    answered=true;
    if(time<timing.reply)HanAudio.play(blade?'sweep':'thrust',1,reply.by===d.player?-.42:.42);
  }
  function clean(on){
    view.classList.toggle('duel-clean',on);
    if(on)view.focus({preventScroll:true});
  }
  function openStudy(track,resume,settings){
    study??=duelStudySheet(view,rules,ordinal,artOf);
    clean(false);
    if(!track.paused)track.toggle();
    film=track;returnTo=null;showFilm();
    study.open(track,(take,selection)=>{
      if(film!==track)return;
      if(take){
        returnTo={track,resume,selection};
        film=take;showFilm();
      }else if(resume&&track.paused&&!track.ended){track.toggle();showFilm()}
    },settings);
  }
  function lesson(index){
    const next=training.demonstrate(index);
    if(!next)return;
    if(film)next.copyView(film.view);
    film=next;
    drill.formLink(training.form.key);
    revision=-1;lessonKey=null;clean(false);showFilm();
  }
  function train(key){
    training=duelTraining(duel,rules,weaponOf(duel,duel.player),armory);
    const forms=el('.training-forms');
    forms.replaceChildren(...training.entries.map((form,i)=>{
      const btn=document.createElement('button');
      btn.dataset.duel='Form';btn.dataset.form=i;
      btn.setAttribute('aria-keyshortcuts',String(i+1));
      btn.title=(i+1)+' · '+form.goal;
      btn.innerHTML=`<kbd>${i+1}</kbd><span>${form.name}</span><i aria-hidden="true"></i>`;
      return btn;
    }));
    const index=training.entries.findIndex(form=>form.key===key);
    lesson(index>=0?index:training.entries.length-1);
  }
  function tryMove(){
    if(!training.start())return;
    lessonView=film.view;
    film=null;clean(false);
    HanAudio.battle('active');filmAudio='active';
    display(training.current);
  }
  function playback(key,pass){
    if(training){
      if(key==='Form'){lesson(pass);return}
      if(key==='Jump'){lesson(pass-1);return}
      if(key==='Try'){tryMove();return}
      if(key==='Study')return;
      if(key==='Stop'){
        training=null;drill.formLink(null);
      }
    }
    if(returnTo&&(key==='Stop'||key==='Study')){
      const {track,resume,selection}=returnTo;
      openStudy(track,resume,selection);return;
    }
    if(key==='Study'){openStudy(film,!film.paused);return}
    if(key==='Stop'){
      film=null;clean(false);filmAudio='';
      HanAudio.battle('deployment');display(duel);return;
    }
    if(key==='Play')film.toggle();
    if(key==='Rate')film.speed();
    if(key==='Angle')film.camera();
    if(key==='Hide')clean(!view.classList.contains('duel-clean'));
    if(key==='Jump')film.seek(pass);
    if(key==='Step')film.seek(round,film.current.time+pass/30,true);
    if(key==='Earlier'&&earlier)film.seek(round,earlier.time,true);
    if(key==='Later'&&later)film.seek(round,later.time,true);
    showFilm();
  }
  function markStops(time){
    const before=stops.findLast(stop=>stop.time<time-.0005);
    const after=stops.find(stop=>stop.time>time+.0005);
    if(before!==earlier||after!==later){
      earlier=before;later=after;
      for(const [button,stop,role] of [[act('Earlier'),before,'上一动作'],[act('Later'),after,'下一动作']]){
        button.disabled=!stop;
        fill(button.firstElementChild,stop?.label||'');
        button.setAttribute('aria-label',role+(stop?'，'+stop.label:''));
      }
    }
    return stops.find(stop=>Math.abs(stop.time-time)<.0005);
  }
  ruler.addEventListener('input',()=>{
    if(!film)return;
    film.seek(film.current.round,ruler.valueAsNumber/1000,true);
    showFilm();
  });
  function showFilm(){
    const d=film.current;
    const sound=d.paused?'paused':'active';
    if(sound!==filmAudio){HanAudio.battle(sound);filmAudio=sound}
    display(d);
    swing(d,d.time);
    revision=d.revision;
    return d;
  }
  function action(btn){
    if(!duel||!btn||btn.disabled||!btn.offsetWidth)return;
    const key=btn.dataset.duel;
    if(film){playback(key,Number(btn.dataset.form??btn.dataset.pass));return}
    if(training?.current){
      if(key==='Focus')training.focus();
      if(key==='Pause'){
        training.pause();
        filmAudio=training.current.paused?'paused':'active';HanAudio.battle(filmAudio);
      }
      display(training.current);return;
    }
    if(key==='Train'){train('skill');return}
    if(key==='Replay'||key==='Highlight'){
      film=duelReplay(duel,rules);
      if(film){
        if(key==='Highlight'){
          film.seek(duelMoment(duel.history).round);
          if(!flatView&&!matchMedia('(prefers-reduced-motion: reduce)').matches)film.camera();
        }
        revision=0;showFilm();
      }
      return;
    }
    if(key==='Roster'||key==='Change'){
      picker??=duelRoster(view,drill,rules,armory);
      picker.open(duel);return;
    }
    if(key==='Rematch'){
      if(drill){HanAudio.play('drums');HanAudio.play('whinny',.93,-.41);drill.rematch()}
      return;
    }
    if(['Quit','Guide','Back','Cancel'].includes(key)){
      panel=key==='Quit'?'quit':key==='Guide'?'guide':'';
      display(duel);return;
    }
    if(key==='Focus'){send('duelFocus',{round:duel.round,at:needle});return}
    if(key==='Accept')HanAudio.play('whinny',.93,-.41);
    const value=key==='Move'?Number(btn.dataset.move):key==='Pause'?!duel.paused:
      key==='Arm'?!duel.turn.armed:undefined;
    send('duel'+key,{round:duel.round,value});
  }
  // Take the touch at first contact. Lifting a finger can take longer
  // than the centre of the timing band stays under the needle.
  act('Focus').addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0)return;
    e.preventDefault();action(e.currentTarget);
  });
  view.addEventListener('click',e=>{
    e.stopPropagation();
    if(film&&view.classList.contains('duel-clean')){clean(false);return}
    const target=e.target.closest('button');
    if(target===act('Focus')&&e.detail)return;
    action(target);
    // After changing speed or lens by touch, Enter should start the
    // attempt. Keep native button focus for Tab + Enter navigation.
    if(training&&film&&e.detail&&target===document.activeElement)view.focus({preventScroll:true});
  });
  function key(e){
    if(study?.showing){
      if(e.code==='KeyC'&&!e.repeat){e.preventDefault();study.close()}
      return;
    }
    if(picker?.showing){picker.key(e);return}
    if(e.code==='Tab')return;
    if(e.code==='Enter'&&e.target.closest?.('.battle-duel button')){
      if(e.repeat)e.preventDefault();
      return;
    }
    if(film){
      if(inspect(e))return;
      if(e.code==='Comma'||e.code==='Period'){
        e.preventDefault();playback('Step',e.code==='Comma'?-1:1);return;
      }
      const id=/^(?:Digit|Numpad)([1-7])$/.exec(e.code);
      const cmd={Space:'Play',KeyP:'Stop',Escape:'Stop',KeyV:'Angle',KeyH:'Hide',KeyC:'Study',
        BracketLeft:'Earlier',BracketRight:'Later',
        Enter:training?'Try':'',KeyT:training?'Stop':''}[e.code];
      const delta=e.code==='ArrowLeft'?-1:e.code==='ArrowRight'?1:0;
      if(delta&&e.target===ruler)return;
      if(!cmd&&!id&&!delta)return;
      e.preventDefault();
      if(!e.repeat)playback(cmd||'Jump',id?Number(id[1]):(training?training.index+1:round)+delta);
      return;
    }
    const go={offer:'Accept',verdict:'Leave',quit:'Cancel',guide:'Back'};
    const back={offer:'Decline',ready:'Quit',quit:'Cancel',clash:'Pause',guide:'Back',verdict:'Leave'};
    const choice={Enter:go[stage],Escape:back[stage],Space:'Pause',KeyF:'Focus',KeyR:'Arm',
      KeyP:'Replay',KeyT:'Train',KeyG:stage==='verdict'?'Change':'Roster',Slash:stage==='guide'?'Back':'Guide'}[e.code];
    const digit=/^(?:Digit|Numpad)([1-3])$/.exec(e.code);
    if(!choice&&!digit&&e.code!=='Enter')return;
    e.preventDefault();
    if(!e.repeat)action(digit?attacks[digit[1]-1]:act(choice));
  }
  function result(h,p,e){
    const x=moves[h.moves[p]].name,y=moves[h.moves[e]].name;
    const move=h.winner==='draw'?x+'相持':h.winner===p?x+'破'+y:y+'破'+x;
    const losses=[];
    if(h.lost[p])losses.push('我将 −'+h.lost[p]);
    if(h.lost[e])losses.push('敌将 −'+h.lost[e]);
    if(h.drain?.[e])losses.push('敌气 −'+h.drain[e]);
    if(h.drain?.[p])losses.push('我气 −'+h.drain[p]);
    return move+' · '+(losses.join('　')||'战意不变');
  }
  function caption(host,d,p,e){
    const t=d.turn,h=d.history[d.round-1],reply=h?.reply;
    const next=reply&&d.time>=timing.impact+.19;
    const label=(s,i)=>!next?moveName(t,s,i):reply.by===s?secondMove(d,reply).name:'回身招架';
    fill(host.firstElementChild,label(p,t.move));
    fill(host.lastElementChild,label(e,t.choice));
    if(!h)return '';
    if(!reply)return result(h,p,e)+(t.precise?' · 敌将精准':t.rival?' · 敌将发力':'');
    if(!reply.landed)return result(h,p,e);
    const target=reply.by===p?e:p;
    if(h.lost[target]===reply.amount){
      const led=reply.kind==='blade'?'同招'+secondMove(d,reply).label:'败中反击';
      return led+' · '+(target===p?'我将':'敌将')+' −'+reply.amount+
        (h.lost[reply.by]?'　'+(target===p?'敌将':'我将')+' −'+h.lost[reply.by]:'');
    }
    return (target===p?'我将':'敌将')+'再损 '+reply.amount+'　此合共损 '+h.lost[target]+' 战意';
  }
  function review(host,d){
    host.hidden=d?.stage!=='done'||!d.history.length;
    if(host.hidden)return;
    const p=d.player,e=p==='a'?'d':'a';
    const sides=[p,e],heads=host.querySelectorAll('th'),rows=host.querySelector('tbody');
    fill(host.querySelector('summary'),'单挑回顾 · '+d[p].spirit+' 对 '+d[e].spirit+'　'+
      (d.conceded?'认负':d.winner==='draw'?'平手':d[d.winner].name+'胜'));
    sides.forEach((s,i)=>fill(heads[i+1],(i?'敌 · ':'我 · ')+d[s].name));
    rows.replaceChildren();
    d.history.forEach((h,i)=>{
      const tr=rows.insertRow();
      fill(tr.insertCell(),ordinal[i+1]);
      for(const side of sides){
        const cell=tr.insertCell(),focused=side===p?h.focus==='hit':h.rival;
        if(h.winner===side)cell.className=side===p?'won':'lost';
        const school=armory(weaponOf(d,side)),tech=school.arts[h.played?.[side]],perfect=side===p?h.perfect:h.precise;
        fill(cell,(tech?tech.name+' · ':'')+moveName(h,side,h.moves[side])+(perfect?' ◆◆':focused?' ◆':'')+
          (h.lost[side]?'  −'+h.lost[side]:'')+(h.drain?.[side]?' 气−'+h.drain[side]:''));
        if(h.reply?.by===side)cell.title=school.answers[h.reply.kind].name+' · 第二击破 '+h.reply.amount+' 战意';
      }
    });
  }
  function effect(h,side,ally){
    const skill=h?.played?.[side];
    if(!skill)return '发动';
    const win=h.winner===side,draw=h.winner==='draw';
    switch(skill){
      case 'roar':return win||draw?'破势':'被制';
      case 'blade':return draw?'反制':win?'追击':'被制';
      case 'return':
        if(win||draw)return '未触发';
        return h.reply?.by===side||h.lost[side==='a'?'d':'a']?'反击':'卸力';
      case 'force':return win?'重击':draw?'相持':'受挫';
      case 'shift':return win?'破招':h.moves[side]===1?'回气':'免耗';
      case 'gallop':return !(ally?h.focus==='hit':h.rival)?'失时':win?'追击':draw?'相持':'卸力';
    }
  }
  function paintArt(d,side,ally){
    const f=d[side],face=faces[ally?0:1],art=face.school.arts[style(f)],node=face.badge;
    const selected=ally?d.turn?.armed:d.turn?.enemyArt;
    const enabled=stage==='ready'&&artReady(d,side),used=f.spent;
    const playing=stage==='clash'||stage==='replay';
    const live=selected&&(playing||stage==='ready');
    node.hidden=!['offer','ready'].includes(stage)&&!(playing&&live);
    if(node.hidden)return;
    const label=used&&!live?'已用':live?(playing?effect(d.history[round-1],side,ally):ally?'已选':'本合发动'):
      enabled?(ally?'启用':'可用'):'二合可用';
    node.classList.toggle('lit',!!live);node.classList.toggle('spent',!!used&&!live);
    node.classList.toggle('can-arm',enabled);
    node.title=art.name+' · '+art.text;
    fill(node.querySelector('b'),art.name);
    fill(node.querySelector('span'),label);
    if(ally){
      node.disabled=!enabled;
      node.setAttribute('aria-pressed',String(!!live));
      node.setAttribute('aria-label',art.name+'，'+label+'。'+art.text);
    }
  }
  function display(d){
    const p=d.player,e=p==='a'?'d':'a',us=d[p],them=d[e],t=d.turn;
    const next=d.replay?'replay':panel||d.stage;
    const changed=next!==stage||round!==d.round||alternate!==!!d.rehearsal||d.lesson!==lessonKey;
    const seek=d.replay&&revision!==d.revision;
    const row=d.history[d.round-1],second=!!row?.reply?.landed;
    const scoreChanged=changed||count!==d.history.length||seek||second!==landed;
    // Restoring or seeking past a swing must not restart its sound.
    if(changed||seek){
      cues=d.stage==='clash'?approachSounds(d,weaponOf):[];
      played=0;
      while(played<cues.length&&d.time>=cues[played][0])played++;
      const answer=row?.reply&&armory(weaponOf(d,row.reply.by)).answers[row.reply.kind];
      answered=d.time>=timing.reply-(answer?.sweep?.24:.15);
    }
    const follow=second&&!landed&&count===d.history.length;
    const strike=(d.history.length>count||follow)&&!changed&&!seek&&(stage==='clash'||stage==='replay');
    if(flatView&&!d.paused&&next!=='verdict'){
      if((changed||seek)&&(next==='clash'||next==='replay')&&d.time<.1)HanAudio.play('clop',.86);
      if(strike)for(const [cue,gain] of sounds(d,follow,follow&&weaponOf(d,row.reply.by)))HanAudio.play(cue,gain);
    }
    if(changed){
      if(next==='verdict'&&stage&&stage!=='replay'){
        HanAudio.play('gong');
        if(!d.conceded&&d.winner!=='draw')HanAudio.play('cheer',1,d.winner===p?-.44:.44);
      }
      stage=next;round=d.round;view.dataset.phase=stage;alternate=!!d.rehearsal;lessonKey=d.lesson;
      view.classList.toggle('rehearsal',alternate);
      view.classList.toggle('training',!!training);
      if(drill){
        act('Try').hidden=!training;
        el('.training-forms').hidden=!training;
      }
      for(const panel of panels)panel.hidden=panel.dataset.stage!==stage;
      const title=el('.duel-round b');
      if(training){
        const label=document.createElement('em');
        label.textContent=training.form.name;
        title.replaceChildren(training.current?'亲试':training.attempted?'回看':'示范',label);
      }else fill(title,!round?'两军阵前':stage==='verdict'?'战果':d.replay?
        (alternate?'试演 · ':'回放 · ')+ordinal[round]:'第'+ordinal[round]+'合');
      const alert=el('.duel-round small');
      alert.hidden=stage!=='ready'||!t?.habit;
      if(!alert.hidden){
        const bait=t.habit==='bait';
        fill(alert,bait?'谨防诱招':'重招被察');
        alert.title=bait?'前两合都在克制起手，敌将可能诱你出招。':'前两合出招相同，敌将会有所防备。';
      }
      if(next!=='clash')view.classList.remove('on-beat','stopped','focused','perfect','missed','technique');
      if(!root.inert)view.focus({preventScroll:true});
    }
    if(scoreChanged){
      count=d.history.length;landed=second;
      dots.forEach((dot,i)=>{
        const win=d.history[i]?.winner;
        dot.className=win?win==='draw'?'draw':win===p?'won':'lost':round===i+1?'now':'';
      });
      [p,e].forEach((side,i)=>{
        const f=d[side],ui=faces[i];
        fill(ui.name,f.name);fill(ui.life,'战意 '+f.spirit);
        fill(ui.stats,'武艺 '+f.skill+'　智略 '+f.wit);
        const weapon=ui.weapon=weaponOf(d,side);
        ui.school=armory(weapon);
        const link=stage==='ready'&&links[t.links?.[side]];
        const order=ui.order=d.stage==='clash'&&(side===p||row)?technique(weapon,side===p?t.move:t.choice):null;
        fill(ui.special,weapon+' · '+(order||(link?'可接'+link.name:'擅长'+moves[f.specialty].name)));
        ui.special.classList.toggle('available',!!link);
        ui.special.title=link?link.full+' · '+link.text:'';
        ui.bar.style.transform='scaleX('+f.spirit/100+')';
        ui.pips.forEach((unit,j)=>unit.classList.toggle('full',j<f.energy));
        const lost=!strike?0:follow?row.reply.by===side?0:row.reply.amount:row.lost[side];
        fill(ui.loss,lost?'−'+lost:'');
        ui.loss.classList.toggle('hit',!!lost);
      });
      view.classList.toggle('impact',!!(strike&&(row.lost.a||row.lost.d)));
      if(strike&&follow){
        // Restart the two short animations without flushing layout.
        for(const n of [el('.duel-flare'),faces[0].loss,faces[1].loss]){
          for(const animation of n.getAnimations())animation.currentTime=0;
        }
      }
    }
    if(scoreChanged||stage==='ready'){
      paintArt(d,p,true);paintArt(d,e,false);
    }
    if(stage==='guide'&&changed){
      el('.duel-list').innerHTML=moves.map((m,i)=>`<span><b>${m.name}</b>克${moves[m.beats].name} · 破 ${rules.damage(d,p,i)}</span>`).join('');
      [us,them].forEach((f,i)=>{
        const a=faces[i].school.arts[style(f)],row=secrets[i];
        fill(row.querySelector('b'),(i?'敌 · ':'我 · ')+a.name);
        fill(row.querySelector('span'),a.text);
      });
    }else if(stage==='ready'){
      const h=d.history.at(-1);
      const note=el('.duel-note');
      note.classList.toggle('lit',!!t.armed);note.classList.toggle('warning',!!t.enemyArt&&!t.armed);
      const skill=t.armed?faces[0].school.arts[style(us)]:t.enemyArt?faces[1].school.arts[style(them)]:null;
      fill(note,skill?(t.armed?'':'敌将')+skill.name+'　'+skill.text:
        h?'上合　'+result(h,p,e)+(h.reply?' · '+secondMove(d,h.reply).name:h.rival?' · 敌将发力':''):'留意敌将起手，光标进入金色区间时发力');
      fill(el('.duel-read strong'),them.name+' · '+sign(faces[1].weapon,t.hint));
      const estimates=el('.duel-read span');
      if(t.odds){
        estimates.replaceChildren(...moves.map((m,i)=>{
          const chance=document.createElement('i');
          chance.classList.toggle('tell',i===t.hint);
          chance.textContent=m.name+' '+t.odds[i]+'%';
          return chance;
        }));
      }else fill(estimates,moves[t.hint].name+'可能性 '+t.confidence+'%');
      attacks.forEach((btn,i)=>{
        const good=moves[i].beats===t.hint,link=linkAt(t,p,i);
        const change=rules.cost(us,i,t.armed);
        btn.disabled=!rules.can(us,i,t.armed);
        fill(btn.querySelector('small'),'克'+moves[moves[i].beats].name+' · '+
          (change===0?'免耗气':(change<0?'耗气':'回气')+Math.abs(change)));
        const chance=t.odds?'，克制机会 '+t.odds[moves[i].beats]+'%':'';
        btn.title=technique(faces[0].weapon,i)+' · '+moves[i].name+'克'+moves[moves[i].beats].name+chance+'，基础伤害 '+rules.damage(d,p,i)+
          (link?'。连招「'+link.full+'」'+link.text:'');
        btn.classList.toggle('suggested',good&&!btn.disabled);
        btn.classList.toggle('linked',!!link&&!btn.disabled);
        fill(btn.querySelector('em'),btn.disabled?'气力不足':link?link.name+' · '+link.brief:
          good?'破起手':t.habit==='bait'&&i===t.hint?'防诱招':i===us.specialty?'擅长':'');
      });
    }else if(stage==='clash'){
      const w=windowFor(t.move);
      const after=d.time>=timing.impact,open=d.time>=w.open&&d.time<=w.close;
      const hit=t.focus==='hit',miss=t.focus==='miss';
      if(changed){
        gold.style.left=pos(w.open);gold.style.width=pos(w.close-w.open);
        const hot=gold.querySelector('em');
        hot.style.left=(w.early-w.open)/(w.close-w.open)*100+'%';
        hot.style.width=(w.late-w.early)/(w.close-w.open)*100+'%';
        view.classList.toggle('technique',!!(t.armed||t.enemyArt));
      }
      const report=caption(pair,d,p,e);
      const status=after?report:
        hit?(t.perfect?'精准发力 · 攻防额外 +2':'发力成功 · 交锋时回气 1'):
        miss?(t.at<w.open?'出手过早':'出手过晚'):d.time>w.close?'错过时机':open?'此刻发力！':
        faces[0].order+' · 瞄准金区中央';
      pressed.hidden=!Number.isFinite(t.at);
      if(!pressed.hidden)pressed.style.left=pos(t.at);
      fill(el('.duel-beat'),d.paused?'单挑暂停':status);
      receivedAt=performance.now();meter(d,receivedAt);
      view.classList.toggle('on-beat',open&&!d.paused&&!t.focus);
      view.classList.toggle('focused',hit);
      view.classList.toggle('perfect',!!t.perfect);
      view.classList.toggle('missed',miss);
      view.classList.toggle('stopped',d.paused);
      act('Focus').disabled=d.paused||!!t.focus||after;
      fill(act('Focus').querySelector('span'),t.perfect?'精准':hit?'已发力':miss||d.time>w.close?'失时':'发力');
      fill(act('Pause').querySelector('span'),d.paused?'继续':'暂停');
    }else if(stage==='replay'){
      const h=film.history[d.round-1],before=d.time<timing.impact;
      if(changed){
        jumps.forEach((btn,i)=>{
          const row=film.history[i];
          btn.hidden=!row||alternate&&i+1!==round;
          if(!row)return;
          btn.setAttribute('aria-pressed',String(i+1===round));
          btn.setAttribute('aria-label','第'+ordinal[i+1]+'合，'+result(row,p,e));
          btn.className=row.winner===p?'won':row.winner===e?'lost':'draw';
        });
        act('Angle').hidden=flatView;
        act('Angle').title='拖动转镜，滚轮或双指缩放，右键拖动平移，双击空处复位';
        view.classList.toggle('inspectable',!flatView);
        act('Study').hidden=alternate;
        fill(act('Stop').querySelector('span'),training?'返回':alternate?'返回拆招':'战果');
        if(training){
          fill(act('Try').querySelector('span'),training.attempted?'再练':'亲试');
          for(const btn of el('.training-forms').children){
            const i=Number(btn.dataset.form);
            btn.setAttribute('aria-pressed',String(i===training.index));
            const best=training.best[i];
            btn.dataset.best=best;
            btn.setAttribute('aria-label',training.entries[i].name+(['',' · 发力成功',' · 精准'][best]));
          }
        }
        el('.replay-reply').hidden=!h.reply;
        stops=keyframes(d,h,faces[0].weapon,faces[1].weapon);
        ruler.title='按 [ 或 ] 切换动作，按逗号或句号逐帧查看';
        const band=el('.replay-ruler span'),mark=el('.replay-ruler b'),w=windowFor(t.move);
        band.style.left=w.open/timing.end*100+'%';band.style.width=(w.close-w.open)/timing.end*100+'%';
        mark.hidden=!Number.isFinite(h.at);
        if(!mark.hidden){
          mark.style.left=h.at/timing.end*100+'%';
          mark.className=h.perfect?'perfect':h.focus==='hit'?'hit':'miss';
        }
      }
      const cue=t.hint==null?'':sign(faces[1].weapon,t.hint)+(t.hint===t.choice?' · 起手属实':' · 虚招诱敌');
      const w=windowFor(t.move);
      const miss=!Number.isFinite(h.at)?'发力失时':h.at<w.open?'早了 '+(w.open-h.at).toFixed(2)+' 秒':'晚了 '+(h.at-w.close).toFixed(2)+' 秒';
      const effort=h.perfect?'精准发力':h.focus==='hit'?'发力成功':h.focus==='miss'?miss:'未发力';
      const report=caption(reprise,d,p,e);
      const stop=markStops(d.time);
      let note=training?(training.attempted&&!before?training.feedback(row):
        before?training.form.goal:film.ended?'按回车或点「亲试」，在金区发力':report):
        before?(cue||'两将交锋')+'　'+effort:report;
      if(d.paused&&stop&&stop.time){
        const aim=stop.time===w.beat?'金区中心 '+w.beat.toFixed(2)+' 秒 · '+effort:'';
        note=stop.label+' · '+(stop.cue||aim||report);
      }
      fill(el('.replay-note'),note);
      view.classList.toggle('stopped',d.paused);
      fill(act('Play').querySelector('span'),film.ended?'重播':d.paused?'继续':'暂停');
      fill(act('Rate').querySelector('span'),d.rate+'×');
      fill(act('Angle').querySelector('span'),d.angle?'全景':'特写');
      const ms=Math.round(1000*d.time);
      if(ruler.valueAsNumber!==ms)ruler.value=ms;
      if(d.paused)ruler.setAttribute('aria-valuetext',(stop?stop.label+'，':'')+d.time.toFixed(2)+' 秒');
      else if(ruler.hasAttribute('aria-valuetext'))ruler.removeAttribute('aria-valuetext');
    }else if(stage==='verdict'){
      const draw=d.winner==='draw',win=d.winner===p;
      fill(el('[data-stage=verdict] h2'),draw?'不分胜负':d[d.winner].name+'胜');
      fill(el('[data-stage=verdict] p'),(d.conceded?'我方认负':count+' 合 · 战意 '+us.spirit+' 对 '+them.spirit)+
        '　'+(draw?'两军士气不变':win?'我军士气 +'+morale+'，敌军 −'+morale:'我军士气 −'+morale+'，敌军 +'+morale));
      const change=Number.isFinite(d.before)&&Number.isFinite(d.after)&&d.before!==d.after;
      fill(el('.duel-odds'),change?'我军自动胜算 '+d.before+'% → '+d.after+'%':'');
      const moment=duelMoment(d.history);
      act('Highlight').hidden=!moment;
      if(moment){
        const m=moves[d.history[moment.round-1].moves[moment.side]];
        fill(act('Highlight').querySelector('span'),'第'+ordinal[moment.round]+'合　'+d[moment.side].name+'以'+m.name+'净胜 '+moment.gain+' 点战意');
      }
    }
  }
  // Smooth the needle between snapshots, but never cross a timing
  // boundary before the simulation will accept the corresponding input.
  function frame(now,dt){
    if(training?.current){
      const replay=training.step(document.hidden?0:dt);
      if(replay){
        replay.copyView(lessonView);
        film=replay;revision=-1;return showFilm();
      }
      if(!training.current.paused)display(training.current);
      return training.current;
    }
    if(film){
      // A seek, angle change or pause has already painted the HUD in
      // showFilm(). Don't touch the DOM again until the clock runs.
      if(film.paused)return film.current;
      // A direct lesson link starts behind the launch dissolve. Keep
      // the first pose in view until even the earliest rear can be seen.
      if(training&&!film.current.time&&document.documentElement.classList.contains('opening-field'))return film.current;
      if(!document.hidden)film.advance(dt);
      return showFilm();
    }
    if(stage!=='clash'||!duel)return;
    meter(duel,now);
  }
  function meter(d,now){
    const t=d.time,w=windowFor(d.turn.move);
    const edge=t<w.open?w.open-.005:t<=w.close?w.close:timing.impact;
    needle=d.paused||training?t:Math.min(edge,t+Math.max(0,Math.min(.08,(now-receivedAt)/1000)));
    const x=pos(needle);
    if(marker.style.left!==x)marker.style.left=x;
    swing(d,t>=timing.impact?t:needle);
  }
  // For the no-WebGL tactical view use the same positions and contact
  // time as the mounted pair. Do not run a second combat simulation.
  function diagram(ctx,ground,{w,h}){
    const d=film?.current||training?.current||duel,p=d.player,t=d.stage==='clash'?d.time:0;
    ctx.save();
    ctx.drawImage(ground,0,0,w,h);
    ctx.fillStyle='#0f1c1a80';ctx.fillRect(0,0,w,h);
    const size=Math.min(w/11.2,h/7.8);
    ctx.translate(w*.5,h*.44);ctx.scale(size,size);ctx.lineWidth=.021;
    for(const radius of [3.96,4.06,2.66]){
      ctx.strokeStyle='#ecd39c77';ctx.beginPath();ctx.arc(0,0,radius,0,2*Math.PI);ctx.stroke();
    }
    for(const side of ['a','d']){
      const us=side===p,a=ride(d,side,t,faces[us?0:1].weapon);
      const tint=us?'#246859':'#8b3424';
      ctx.save();ctx.translate(a.x,a.z);ctx.rotate(a.heading);
      ctx.strokeStyle='#e1b77b';ctx.lineWidth=.055;
      ctx.beginPath();ctx.moveTo(0,0);
      const angle=Math.atan2(-a.z,-a.x)-a.heading;
      ctx.lineTo(Math.cos(angle)*2.42,Math.sin(angle)*2.42);ctx.stroke();
      ctx.beginPath();ctx.moveTo(.48,-.29);ctx.lineTo(1.15,0);ctx.lineTo(.48,.29);
      ctx.fillStyle='#f1d49c';ctx.fill();
      ctx.rotate(-a.heading);ctx.fillStyle=tint;
      ctx.beginPath();ctx.arc(0,0,.78,0,Math.PI*2);ctx.fill();ctx.stroke();
      ctx.font='.54px Brush,serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#ffe6b7';
      ctx.fillText(d[side].name,0,0,1.34);ctx.restore();
    }
    const contact=d.history[d.round-1]?.reply?.landed?timing.reply:timing.impact;
    if(t>=contact&&t<contact+.33){
      ctx.strokeStyle='#fff2b6';ctx.lineWidth=.06;
      for(let i=0;i<10;i++){
        ctx.rotate(Math.PI/5);ctx.beginPath();ctx.moveTo(.12,0);ctx.lineTo(.52,0);ctx.stroke();
      }
    }
    ctx.restore();
  }
  function paint(b,flat=false){
    const active=rules.active(b);
    flatView=flat;
    if((film||training)&&(!active||b.duel.stage!==(training?'offer':'verdict'))){
      if(study?.showing)study.close();
      film=null;training=null;returnTo=null;filmAudio='';clean(false);
    }
    if(active!==!!duel){
      root.classList.toggle('dueling',active);view.hidden=!active;
      if(!active)picker?.close();
      panel='';stage='';round=-1;count=0;
    }
    duel=active?b.duel:null;
    if(!duel)return false;
    if(film||training)return true;
    if(drill){
      const deploy=b.phase==='deployment';
      view.classList.toggle('can-pick',deploy);
      act('Roster').hidden=act('Change').hidden=act('Train').hidden=!deploy;
    }
    if(duel.stage!=='ready')panel='';
    if(duel.stage==='offer'){
      const called=b.challenge==='open';
      const rival=duel[duel.player==='a'?'d':'a'];
      const line=challenges[rival.name];
      el('.duel-challenge').hidden=!line;
      if(line){
        fill(el('.duel-challenge b'),rival.name);
        fill(el('.duel-challenge span'),'「'+line+'」');
      }
      fill(el('[data-stage=offer] h2'),called?rival.name+'邀战':'阵前单挑');
      fill(act('Accept').querySelector('span'),called?'应战':'出阵');
      fill(act('Decline').querySelector('span'),called?'拒战':'暂不出阵');
    }
    display(duel);
    if(drill?.form&&duel.stage==='offer'&&b.phase==='deployment'){
      const first=drill.form;drill.form=null;train(first);
    }
    if(duel.stage==='verdict'){
      act('Replay').hidden=!duel.history.length;
      act('Rematch').hidden=!drill||b.phase!=='deployment';
      fill(act('Leave').querySelector('span'),b.phase==='deployment'?'返回部署':b.speed?'继续交战':'返回战场');
    }
    return true;
  }
  return {paint,key,frame,diagram,review,showing:rules.active,available:rules.available,
    get active(){return !!duel},get replaying(){return !!film||!!training},get picking(){return !!picker?.showing}};
}
