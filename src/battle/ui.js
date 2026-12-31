// SPDX-License-Identifier: MPL-2.0
/* Field battle HUD. The campaign worker owns orders and their results.
 * Keep the DOM for buttons, banners and cards stable across snapshots. */
function liveBattleUI(options){
  'use strict';
  const {post}=options;
  const combat=battleRules();
  const campaign=document.getElementById('game');
  const kinds={spear:'枪盾兵',sword:'刀盾兵',archer:'弓兵',cavalry:'轻骑兵'};
  const formations={line:'横阵',column:'纵队',wedge:'锋矢',scatter:'疏阵'};
  const orders={hold:'坚守',move:'移动',attack:'攻击',charge:'冲锋',rout:'溃退'};
  const advice={
    line:'展开正面，适合步兵迎敌',column:'收窄队形，加快行军',
    wedge:'前锋突进，便于冲击敌阵',scatter:'拉开间隔，减少箭矢伤害'
  };
  const icons={
    blades:'M3 3l4 1 12 13-2 2L4 7zM14 19l5-5m-1 4 3 3M15.5 8.5 17 4l4-1-1 4-5 5M9 14l-4 5 2 1 5-5M5 14l5 5m-4-1-3 3',
    spear:'M4 21 16 6m-1 1 1-3 5-3-2 6-3 1M5 6l6-2-1 5-6 7-1-9zM12 14l5-6m-1 1 1 5',
    sword:'M3 4l4 1 9 10-2 2L4 7zM12 19l6-6m-3 3 5 5m-2 0 3-3M12 6l4-2 5 2c0 3-1 5-2 6M4 12q1 6 6 8',
    archer:'M3 6c8-1 13 2 15 15M3 6l15 15M4 20 20 4m-6 1 6-1-1 6M4 15v5h5',
    cavalry:'M4 21q10-5 9-10l-5 4-4-2 5-8 1-3 4 2q7 1 7 11l-1 6zM14 5q5 3 4 12M10 8h1',
    eye:'M2 12Q6 5 12 5t10 7q-4 7-10 7T2 12ZM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0M3 3l18 18',
    charge:'M4 18 19 3l2 1-1 5L7 21M3 12l9 9M6 17l-4 4M3 6l4-3 4 3',
    hold:'M12 2 3.5 5v6Q4 18 12 22q8-4 8.5-11V5zM12 5v13m-5-9h10',
    retreat:'M10 5 3 11l7 6M4 11h11q6 0 6 8',
    auto:'M3 5v14l9-7zM13 5v14l9-7z',
    prev:'M15 5l-7 7 7 7',
    closer:'M5 12h14M12 5v14',farther:'M5 12h14',
    centre:'M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
    area:'M3 8V4h4m4 0h2m4 0h4v4M3 11v2m18-2v2M3 16v4h4m4 0h2m4 0h4v-4',
    move:'M2 12h20M12 2v20M5 9l-3 3 3 3m14-6 3 3-3 3M9 5l3-3 3 3M9 19l3 3 3-3',
    sun:'M7 12a5 5 0 1 0 10 0 5 5 0 0 0-10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5m11-11L19 5',
    rain:'M6 14A4 4 0 0 1 6 6a6.4 6.4 0 0 1 12 1 3.6 3.6 0 0 1 0 7zM7 17l-1 3m6-3-1 4m6-4-1 3',
    pause:'M8 5v14m8-14v14',
    play:'M6 4l13 8-13 8Z'
  };
  const shapes={
    line:['11111','11111'],column:['11','11','11','11'],
    wedge:['00100','01010','10001'],scatter:['10101','01010','10101']
  };
  function icon(id){
    let body=icons[id]?`<path d="${icons[id]}"/>`:`<use href="#${id}"/>`;
    if(shapes[id]){
      const rows=shapes[id],gap=rows.length===2?6:5;
      body=rows.map((row,y)=>[...row].map((point,x)=>point==='0'?'':
        `<rect fill="currentColor" stroke="none" x="${10.3+4.8*(x-(row.length-1)/2)}" y="${10.3+gap*(y-(rows.length-1)/2)}" width="3.4" height="3.4" rx=".4"/>`).join('')).join('');
    }
    return `<svg viewBox="0 0 24 24" class="ico" aria-hidden="true">${body}</svg>`;
  }
  const tool=(cmd,glyph,name,tip)=>`<button data-battle-command="${cmd}" aria-label="${name}" data-tip="${tip}">
    ${icon(glyph)}<span>${name}</span></button>`;
  const score=side=>`<div class="battle-side ${side}">
    <button class="battle-general" data-battle-command="${side}-general">
      <b class="battle-standard" data-battle-ui="${side}-flag"></b>
      <span data-battle-ui="${side}-general"></span>
    </button><strong data-battle-ui="${side}"></strong>
    <small>士气 <em data-battle-ui="${side}-spirit"></em></small></div>`;
  const assessmentBox=key=>`<dl class="battle-intel" data-battle-ui="${key}" hidden>
    <dt>攻方策略</dt><dd></dd>
    <dt>抵达时守军</dt><dd></dd>
    <dt>当前可战</dt><dd></dd>
    <dt>我军自动胜算</dt><dd></dd>
  </dl>`;
  const root=document.createElement('section');
  root.id='battlefield';root.hidden=true;
  root.setAttribute('aria-label','实时野战');
  root.innerHTML=`
    <canvas class="battle-canvas" aria-label="战场" aria-describedby="battle-camera-hint"></canvas>
    <div class="battle-box" hidden></div>
    <div class="battle-banners" data-battle-ui="banners"></div>
    <header class="battle-top">
      <div class="battle-place">
        <div><b data-battle-ui="title"></b><span>野战</span></div>
        <p><span data-battle-ui="terrain"></span><i></i><span data-battle-ui="weather"></span></p>
      </div>
      <div class="battle-score">
        ${score('ally')}<i class="battle-versus">${icon('blades')}</i>${score('foe')}
        <div class="battle-balance" data-battle-ui="balance"><i></i></div>
        <div class="battle-phase">
          <b data-battle-ui="phase"></b><span data-battle-ui="outlook" hidden></span><time data-battle-ui="elapsed"></time>
        </div>
      </div>
      <div class="battle-view">
        ${tool('portrait','observe','近观','近观前排士兵　C')}
        ${tool('home','birdview','全景','回到全景　Home')}
        ${tool('clean','eye','隐藏','隐藏界面　H　·　双击画面恢复')}
        ${tool('map','map','地图','战场小地图')}
        ${tool('audio','sound','声音','配乐与音效')}
        ${tool('journal','book','战报','查看战报')}
        ${tool('help','help','操作','操作说明　?')}
      </div>
      <small id="battle-camera-hint" hidden></small>
    </header>
    <div class="battle-camera" role="group" aria-label="镜头控制" hidden>
      <button class="battle-compass" data-battle-command="reorient" aria-label="旋转镜头或回正"
        data-tip="拖动罗盘旋转、俯仰　·　点按回正">
        <svg viewBox="-26 -26 52 52" aria-hidden="true">
          <circle r="23" fill="#15211de8" stroke="#dfc088"/>
          <circle r="20" fill="none" stroke="#dfc088" stroke-width="2.5" stroke-dasharray=".9 4.336"/>
          <path d="M0-23v6M0 23v-6M-23 0h6M23 0h-6" stroke="#f2ce8c" stroke-width="1.5"/>
          <g data-battle-ui="needle">
            <path d="M0-17 5 0 0 15-5 0Z" fill="#ffe3af"/>
            <path d="M0-16 4.4 0H-4.4Z" fill="#dc5330"/>
            <path d="M0-16 4.4 0 0 14Z" fill="#49210a5c"/>
            <circle r="3" fill="#312918" stroke="#eac380" stroke-width="1.5"/>
          </g>
        </svg>
      </button>
      <div>
        ${tool('closer','closer','拉近','拉近镜头　+　·　可长按')}
        ${tool('farther','farther','拉远','拉远镜头　−　·　可长按')}
        ${tool('focus','centre','聚焦','聚焦选中部队　F')}
      </div>
      ${tool('box','area','框选','拖框选兵　B　·　按 Esc 取消')}
      ${tool('free','move','自由','从当前位置自由移动　WASD')}
    </div>
    <section class="battle-command" aria-label="主将号令">
      <button data-battle-command="general" aria-keyshortcuts="G">
        ${icon('cavalry')}<span data-battle-ui="general"></span><kbd>G</kbd>
      </button>
      <button data-battle-command="tactic" aria-keyshortcuts="V">
        <span data-battle-ui="tactic"></span><kbd>V</kbd><em data-battle-ui="ready"></em>
      </button>
      <button data-battle-command="duel" aria-keyshortcuts="J">
        ${icon('blades')}<span data-battle-ui="duel">单挑</span><kbd>J</kbd>
      </button>
      <div data-battle-ui="benefit"></div>
    </section>
    <div class="battle-news" data-battle-ui="news" role="status" hidden></div>
    <aside class="battle-pop" data-battle-ui="audio" hidden>${HanAudio.controls()}</aside>
    <aside class="battle-pop" data-battle-ui="journal" hidden>
      <h3>${icon('book')} 战报</h3>
      ${assessmentBox('intel')}
      <details class="battle-duel-log" data-battle-ui="passes" hidden>
        <summary></summary>
        <table><thead><tr><th>合</th><th></th><th></th></tr></thead><tbody></tbody></table>
        <small>数字为所损战意。◆ 发力，◆◆ 精准发力。</small>
      </details>
      <div data-battle-ui="log"></div>
    </aside>
    <aside class="battle-pop" data-battle-ui="help" hidden>
      <h3>${icon('help')} 战场操作</h3>
      <dl>
        <dt>平移</dt><dd>拖空地、中键拖动或按 WASD / 方向键。按住 Shift 加速。小地图可点按或拖动</dd>
        <dt>转镜</dt><dd>右键或 Shift 拖动，也可拖右侧罗盘。Q / E 旋转，Page Up / Down 俯仰</dd>
        <dt>缩放</dt><dd>对准地面滚动缩放，或长按右侧 + / −。触控板横滑旋转，捏合缩放</dd>
        <dt>触屏</dt><dd>单指拖空地平移，近观时绕人转。双指捏合、旋转或上下滑动调整俯仰</dd>
        <dt>找回视角</dt><dd>F 聚焦选中部队，点罗盘回正，Home 返回全景</dd>
        <dt>近观</dt><dd>C 进入或退出，直接拖动画面转镜，点罗盘恢复自动跟拍。按 [ 或 ] 切换士兵</dd>
        <dt>自由移动</dt><dd>近观中点「自由」、用中键拖动或按 WASD，原地解除跟拍</dd>
        <dt>选中部队</dt><dd>点兵牌或军旗，或按 1 至 4</dd>
        <dt>主将</dt><dd>点双方旗号看主将。G 看我方，Shift + G 看敌方</dd>
        <dt>号令</dt><dd>主将随轻骑兵行动。金圈内的友军士气损失减少两成，亲骑溃退则号令中断</dd>
        <dt>战法</dt><dd data-battle-ui="skill-help"></dd>
        <dt>阵前单挑</dt><dd>双方亲骑在场时按 J 邀战。1 突刺、2 架枪、3 虚晃，金区按 F 发力。第二合起选招前按 R 启用绝技。空格暂停，战后按 P 回放、C 拆招</dd>
        <dt>多选</dt><dd>点「框选」或按 B 后拖框，也可按住 Ctrl / ⌘ 拖动。按住 Shift 加选</dd>
        <dt>调整阵线</dt><dd>从选中的队伍拖出阵宽和朝向</dd>
        <dt>行军与攻击</dt><dd>点地面移动，右键敌军或点敌旗攻击</dd>
        <dt>自动结算</dt><dd>部署时可按当前战力结算。开战后，战报会更新自动胜算。交战满四分钟仍未分胜负，则按届时战况自动结算。</dd>
        <dt>暂停与继续</dt><dd>空格</dd>
        <dt>隐藏界面</dt><dd>H 隐藏，按 H 或双击画面恢复</dd>
      </dl>
    </aside>
    <div class="battle-bar">
      <aside class="battle-minimap">
        <canvas width="480" height="352" aria-label="战场小地图，点击或拖动移动镜头"></canvas>
        <i aria-hidden="true">北</i>
      </aside>
      <div class="battle-deck">
        <div class="battle-cards" data-battle-ui="units" role="group" aria-label="我军部队"></div>
        <div class="battle-orders" role="group" aria-label="部队指令">
          ${Object.entries(formations).map(([value,name])=>`<button data-battle-command="formation" data-value="${value}" data-tip="${advice[value]}">${icon(value)}${name}</button>`).join('')}
          <i></i>${tool('charge','charge','冲锋','向最近的敌军发起冲锋') }${tool('hold','hold','坚守','停止行军，就地防守')}
        </div>
        <div class="battle-soldier">
          ${tool('prev','prev','上一名','上一名士兵　[')}
          <span data-battle-ui="follow"></span>
          ${tool('next','right','下一名','下一名士兵　]')}
        </div>
      </div>
      <aside class="battle-actions">
        <p data-battle-ui="hint"></p>
        <button class="battle-start" data-battle-command="start">${icon('blades')}<span>开战</span></button>
        <div class="battle-speed" role="group" aria-label="战斗速度">
          <button data-battle-command="speed" data-value="0" aria-label="暂停" data-tip="暂停　空格">${icon('pause')}</button>
          ${[.5,1,2,4].map(k=>`<button data-battle-command="speed" data-value="${k}">${k}×</button>`).join('')}
        </div>
        <div class="battle-end">
          ${tool('auto','auto','自动结算','立即判定本场胜负')}
          ${tool('retreat','retreat','撤退','退出战斗，本战告负　R')}
        </div>
      </aside>
    </div>
    <div class="battle-tooltip" data-battle-ui="tip" role="tooltip" hidden></div>
    <dialog class="battle-confirm" aria-labelledby="battle-confirm-title">
      <h3 id="battle-confirm-title"></h3>${assessmentBox('summary')}<p></p>
      <div><button data-battle-command="cancel" autofocus>取消</button><button data-battle-command="confirm"></button></div>
    </dialog>`;
  if(options.drill){
    root.classList.add('battle-drill');
    root.querySelector('.battle-place>div span').textContent='演武';
    const selector=document.createElement('select');
    selector.className='battle-roster';selector.setAttribute('aria-label','演武换将');
    selector.add(new Option('换将','',true,true));
    selector.options[0].disabled=true;
    for(const o of options.drill.roster)selector.add(new Option(o.name+' · '+o.title,o.id));
    selector.addEventListener('change',()=>{
      const hero=Number(selector.value);selector.selectedIndex=0;selector.blur();
      options.drill.pick(hero);
    });
    root.querySelector('.battle-place>div').append(selector);
  }
  document.body.append(root);
  const canvas=root.querySelector('.battle-canvas'),boxEl=root.querySelector('.battle-box');
  const mapBox=root.querySelector('.battle-minimap'),mini=mapBox.querySelector('canvas'),miniCtx=mini.getContext('2d');
  let battlefield=null,ctx=null,entry=null;
  const $=name=>root.querySelector('[data-battle-ui="'+name+'"]');
  const cmd=name=>root.querySelector('[data-battle-command="'+name+'"]');
  const confirmBox=root.querySelector('.battle-confirm'),tip=$('tip'),cards=$('units');
  const fmt=n=>Math.max(0,n||0).toLocaleString('en-US');
  const esc=s=>String(s??'').replace(/[<>&"']/g,m=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[m]));
  const send=(command,extra={})=>{
    if(['start','charge','tactic','duelAccept'].includes(command))HanAudio.play('drums');
    else if(['formation','move','hold','attack','select','speed','duelArm'].includes(command))HanAudio.play('piece');
    post('battle',{command,...extra});
  };
  const duel=battleDuelUI(root,send,icon,options.drill);
  const text=(el,s)=>{if(el.textContent!==s)el.textContent=s};
  const press=(el,v)=>el.setAttribute('aria-pressed',String(v));
  const unit=id=>latest?.groups.find(u=>u.id===id);
  const mine=()=>latest.groups.filter(u=>u.side===latest.playerSide);
  const canOrder=u=>u.count>0&&u.state!=='rout';
  let latest=null,selected=new Set(),active=false,raf=0,dpr=1,last=0;
  const pointers=new Map(),dial=cmd('reorient'),needle=$('needle');
  const cameraBar=root.querySelector('.battle-camera'),hint=root.querySelector('#battle-camera-hint');
  let touchInput=matchMedia('(pointer: coarse)').matches,lastAngle=null,trackpad=null;
  let drag=null,preview=null,boxing=false,clean=false,panel='',pending=null,resumeSpeed=1;
  let newsTimer,tipTarget=null,tipTimer;
  function initField(){
    if(battlefield||ctx)return;
    battlefield=createBattlefield(canvas);
    cameraBar.hidden=!battlefield;
    if(!battlefield){
      ctx=canvas.getContext('2d');
      if(!ctx)throw Error('无法初始化战场画面');
      for(const id of ['portrait','home','clean','map'])cmd(id).hidden=true;
      mapBox.hidden=true;
    }
  }

  function closeTip(){
    clearTimeout(tipTimer);tipTarget=null;tip.hidden=true;
  }
  function showTip(button){
    if(!button||button===tipTarget||button.disabled||clean||pending)return;
    closeTip();tipTarget=button;
    tipTimer=setTimeout(()=>{
      if(!button.offsetWidth||!button.dataset.tip)return closeTip();
      text(tip,button.dataset.tip);tip.hidden=false;
      const rect=button.getBoundingClientRect(),w=tip.offsetWidth,h=tip.offsetHeight;
      tip.style.left=Math.max(8,Math.min(innerWidth-w-8,rect.left+(rect.width-w)/2))+'px';
      tip.style.top=(rect.top>h+18?rect.top-h-10:rect.bottom+10)+'px';
    },240);
  }
  root.addEventListener('pointerover',e=>{if(e.pointerType!=='touch')showTip(e.target.closest('[data-tip]'))});
  root.addEventListener('pointerout',e=>{if(tipTarget&&!tipTarget.contains(e.relatedTarget))closeTip()});
  root.addEventListener('focusin',e=>{if(e.target.matches(':focus-visible'))showTip(e.target.closest('[data-tip]'))});
  root.addEventListener('focusout',closeTip);
  function showPanel(id=''){
    if(id)cancelInput();
    closeTip();panel=id===panel?'':id;
    for(const key of ['journal','help','audio']){
      $(key).hidden=key!==panel;cmd(key).setAttribute('aria-expanded',String(key===panel));
    }
    if(panel==='audio')HanAudio.paint();
    if(panel==='journal'){
      paintOdds();
      duel.review($('passes'),latest.duel);
      $('news').hidden=true;cmd('journal').classList.remove('battle-unread');
    }
    root.classList.toggle('battle-map-open',panel==='map');
    cmd('map').setAttribute('aria-expanded',String(panel==='map'));
  }
  function boxMode(value){
    boxing=value;
    root.classList.toggle('battle-boxing',value);
    press(cmd('box'),value);
  }
  function cameraGuide(){
    if(!battlefield)return;
    const angle=battlefield.controls.yaw;
    if(angle!==lastAngle){
      needle.setAttribute('transform','rotate('+(angle*180/Math.PI-180)+')');
      lastAngle=angle;
    }
    const follow=!!battlefield.tracking,near=battlefield.distance<19;
    root.classList.toggle('battle-free-near',near&&!follow);
    if(hint.hidden!==!!panel)hint.hidden=!!panel;
    const help=boxing?'拖框选兵 · 点框选取消':
      follow?touchInput?'拖动环绕 · 双指缩放':'拖动环绕 · 滚轮缩放':
      near?touchInput?'自由平移 · 双指旋转':'自由平移 · F 聚焦':
      touchInput?'单指平移 · 双指旋转':innerWidth>=1024?'拖空地平移 · 右键或 Shift 拖动旋转':'拖空地平移 · 右键旋转';
    text(hint,help);
  }
  function clearDrag(){
    drag=preview=null;boxEl.hidden=true;
    root.removeAttribute('data-drag');
    const ids=[...pointers.keys()];
    pointers.clear();
    for(const id of ids)if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
    battlefield?.controls.hold(false);
  }
  function cancelInput(){
    trackpad=null;clearDrag();boxMode(false);battlefield?.controls.cancel();
  }
  function cleanView(value){
    clean=value;root.classList.toggle('battle-clean',clean);battlefield?.clean(clean);
    cancelInput();
    if(clean)showPanel();
  }
  function portrait(){
    const u=unit(battlefield?.tracking)||mine().find(u=>selected.has(u.id)&&u.count>0)||mine().find(u=>u.count>0);
    if(!u||!battlefield)return;
    if(!battlefield.tracking&&!selected.size)selectIds([u.id],false);
    cancelInput();battlefield.inspectUnit(u);paint();
  }
  function commander(ally=true){
    const side=latest.playerSide;
    return latest.commanders?.[ally?side:side==='a'?'d':'a'];
  }
  function inspectGeneral(ally=true){
    const c=commander(ally),u=unit(c?.unit);
    if(!u?.count||!battlefield)return;
    cancelInput();
    battlefield.inspectUnit(u,true);
    paint();
  }
  function issueTactic(){
    if(latest.phase==='battle'&&cmd('tactic').getAttribute('aria-disabled')==='false')send('tactic');
  }
  function overview(){cancelInput();battlefield?.home(latest);paint()}
  function frameSelection(){
    cancelInput();
    battlefield?.frameUnits(mine().filter(u=>selected.has(u.id)&&u.count));
    paint();
  }
  function toggleSpeed(){
    if(latest.phase==='battle')send('speed',{value:latest.speed?0:resumeSpeed});
  }
  function paintOdds(){
    const {attacker,defender,playerSide}=latest;
    const {chance,terms,ac,dc}=combat.field(latest,G.officers,F);
    const ours=playerSide==='a'?chance:100-chance;
    const then=attacker.forecast;
    const before=then&&(playerSide==='a'?then.chance:100-then.chance);
    const shift=then&&before!==ours?before+'% → ':'';
    const guard=then&&then.guards!==defender.n?fmt(then.guards)+' → ':'';
    const tactic=(playerSide==='d'?'敌军':'')+terms.name;
    text($('outlook'),tactic+' · 我军自动胜算 '+shift+ours+'%');
    const box=pending?.action==='auto'?$('summary'):panel==='journal'?$('intel'):null;
    if(!box)return;
    const [plan,troops,ready,odds]=box.querySelectorAll('dd');
    text(plan,terms.name+' · 城防 '+terms.wall+(terms.fort>1?' · 坚守':''));
    text(troops,guard+fmt(defender.n)+' 人');
    text(ready,'攻 '+fmt(ac)+' · 守 '+fmt(dc));
    text(odds,shift+ours+'%');
    box.hidden=false;
    if(pending?.action==='auto'){
      const warning=ours===0?(playerSide==='a'?'自动结算将判我军战败。':'自动结算将失去这座城。'):'';
      const detail=latest.phase==='deployment'?'按抵达时的兵力、主将、策略、士气和城防结算。':
        '按当前士气、疲劳和生效中的战法结算，溃兵不再参战。';
      text(confirmBox.querySelector('p'),warning+detail);
    }
  }
  // The two ways to end a battle are irreversible. Freeze the simulation
  // while the player decides, then restore the previous rate on cancel.
  function askEnd(action){
    cancelInput();
    pending={action,speed:latest.phase==='battle'?latest.speed:0};
    if(pending.speed)send('speed',{value:0});
    const retreat=action==='retreat';
    text(confirmBox.querySelector('h3'),retreat?'下令撤退？':'自动结算？');
    const loss=options.drill?'退出本次演武，战役进度不受影响。':latest.playerSide==='d'?'撤退将放弃此城，城内守军会被遣散，敌军将接管城池。':'我军将退出战场，本战判负。';
    $('summary').hidden=retreat;
    if(retreat)text(confirmBox.querySelector('p'),loss);
    else paintOdds();
    text(cmd('cancel'),'取消');text(cmd('confirm'),retreat?'确认撤退':'确认结算');
    confirmBox.showModal();
  }
  function decide(yes){
    if(!pending)return;
    const {action,speed}=pending;
    pending=null;confirmBox.close();
    if(action==='end'){
      if(yes)options.drill.replay();
      else{history.replaceState(null,'',location.href.split('#')[0]);location.reload()}
      return;
    }
    if(yes)send(action);
    else if(speed)send('speed',{value:speed});
  }
  confirmBox.addEventListener('cancel',e=>{e.preventDefault();decide(false)});

  const bannerNodes=new Map();
  const miniBG=document.createElement('canvas');
  miniBG.width=mini.width;miniBG.height=mini.height;
  let miniTerrain='';
  function drawRelief(){
    const g=miniBG.getContext('2d'),w=miniBG.width,h=miniBG.height;
    const img=g.createImageData(w,h),data=img.data;
    const elevation=(x,y)=>battlefield?.elevation(x/w*100,y/h*100)||0;
    for(let j=0;j<h;j+=2){
      for(let i=0;i<w;i+=2){
        const z=elevation(i,j),shade=1+.014*z+(z-elevation(i+3,j+3))*.086;
        const river=latest.terrain==='riverbank'&&Math.abs(i/w*100-38-Math.sin(j/h*11)*6)<3;
        const contour=Math.abs(z/2.4-Math.round(z/2.4))<.041?.84:1;
        const tone=contour*shade*(.975+.05*Math.sin(i*1.51+j*24.225));
        const rgb=river?[54,101,109]:[108*tone,117*tone,83*tone];
        for(const o of [0,1,w,w+1]){
          const k=(j*w+i+o)*4;
          data[k]=rgb[0];data[k+1]=rgb[1];data[k+2]=rgb[2];data[k+3]=255;
        }
      }
    }
    g.putImageData(img,0,0);g.fillStyle='#1820164a';g.fillRect(0,0,w,h);
    for(const tree of battlefield?.trees||[]){
      const x=(tree.x/620+.5)*w,y=(tree.z/620+.5)*h;
      g.fillStyle='#1b3326a8';g.beginPath();g.arc(x,y,3.6*tree.s,0,Math.PI*2);g.fill();
    }
    g.lineWidth=1;g.strokeStyle='#dfd6a620';
    for(let i=1;i<8;i++){
      g.beginPath();g.moveTo(i*w/8,0);g.lineTo(i*w/8,h);g.moveTo(0,i*h/8);g.lineTo(w,i*h/8);g.stroke();
    }
    miniTerrain=latest.terrain;
  }

  function faction(side){
    if(!latest)return 0;
    return side==='a'?latest.attacker?.f??0:latest.defender?.f??0;
  }
  function factionName(side){
    return latest?.practiceFlags?.[side]||(typeof F!=='undefined'?F[faction(side)]?.name:null)||(side==='a'?'攻':'守');
  }
  function area(){
    const w=root.clientWidth||innerWidth,h=root.clientHeight||innerHeight;
    return {w,h};
  }
  let stillPose=null;
  function resize(){
    if(!active)return;
    stillPose=null;
    const {w,h}=area();dpr=Math.min(2,window.devicePixelRatio||1);
    if(battlefield){battlefield.resize(w,h);return}
    if(!ctx)return;
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    }
    ctx.setTransform(dpr,0,0,dpr,0,0);
  }
  function pointer(e){
    if(battlefield)return battlefield.point(e.clientX,e.clientY);
    const rect=canvas.getBoundingClientRect();
    const {top,span}=flatArea();
    return {x:(e.clientX-rect.left)/rect.width*100,y:(e.clientY-top-rect.top)/span*100};
  }
  function pick(p,side){
    if(!p||!latest)return null;
    let best=null,d=Infinity;
    for(const u of latest.groups.filter(v=>v.count>0&&(!side||v.side===side))){
      const f=battleRanks(u),dx=p.x-u.x,dy=p.y-u.y,c=Math.cos(u.heading),s=Math.sin(u.heading);
      const outside=Math.hypot(Math.max(0,Math.abs(dx*c+dy*s)-f.depth/12.4),Math.max(0,Math.abs(dy*c-dx*s)-f.span/12.4));
      const distance=outside+.04*Math.hypot(dx,dy);
      if(distance<d){best=u;d=distance}
    }
    return d<1.75?best:null;
  }
  function selectIds(ids,additive){
    ids=ids.filter(id=>unit(id)?.count>0&&unit(id).side===latest.playerSide);
    if(!ids.length)return;
    if(!additive)selected=new Set(ids);
    else ids.forEach(id=>selected.has(id)?selected.delete(id):selected.add(id));
    const leader=selected.has(ids[0])?ids[0]:selected.values().next().value;
    if(leader){
      send('select',{id:leader});
      if(battlefield?.tracking&&battlefield.tracking!==leader)battlefield.inspectUnit(unit(leader));
    }
    paint();
  }
  function paintMini(){
    if(!latest||!mapBox.offsetWidth)return;
    const w=mini.width,h=mini.height,g=miniCtx;
    if(miniTerrain!==latest.terrain)drawRelief();
    g.drawImage(miniBG,0,0);
    const cam=battlefield?.overview;
    if(cam){
      g.fillStyle='#f8edbd1f';g.strokeStyle='#fff0b7bb';g.lineWidth=2;
      g.beginPath();
      for(const p of battlefield.visibleArea())g.lineTo(p.x*w/100,p.y*h/100);
      g.closePath();g.fill();g.stroke();
    }
    if(latest.phase==='deployment'){
      const attacking=latest.playerSide==='a';
      g.fillStyle='#7dcea033';g.fillRect(w*(attacking?.08:.56),h*.12,w*.36,h*.76);
      g.fillStyle='#d9897833';g.fillRect(w*(attacking?.56:.08),h*.12,w*.36,h*.76);
    }
    const chief=commander(),centre=unit(chief?.unit);
    if(chief?.present&&centre){
      g.beginPath();g.ellipse(centre.x*w/100,centre.y*h/100,chief.radius*w/100,chief.radius*h/100,0,0,Math.PI*2);
      g.strokeStyle=chief.active?'#ffe393':'#f4cb779c';g.lineWidth=chief.active?3:1.6;g.stroke();
      g.fillStyle=chief.active?'#ffdb782a':'#ffdb780e';g.fill();
    }
    for(const u of latest.groups){
      if(u.count<=0)continue;
      g.fillStyle=u.side===latest.playerSide?'#60e2bf':'#fa8b70';
      const f=battleRanks(u),x=u.x/100*w,y=u.y/100*h,rw=Math.max(11,f.depth/620*w),rh=Math.max(17,f.span/620*h);
      if(selected.has(u.id)){
        const dest=latest.groups.find(v=>v.id===u.target&&v.count>0);
        const gx=u.order==='move'?u.goalX:dest?.x,gy=u.order==='move'?u.goalY:dest?.y;
        if(gx!=null&&gy!=null){
          g.save();g.strokeStyle=dest?'#fd956d':'#edd38f';g.setLineDash([6,4]);g.lineWidth=2;
          g.beginPath();g.moveTo(x,y);g.lineTo(gx*w/100,gy*h/100);g.stroke();g.restore();
        }
      }
      g.save();g.translate(x,y);g.rotate(u.heading||0);
      g.strokeStyle='#151613c9';g.lineWidth=2;
      g.beginPath();g.rect(-rw/2,-rh/2,rw,rh);g.fill();g.stroke();
      g.beginPath();g.moveTo(rw/2,-6);g.lineTo(rw/2+7,0);g.lineTo(rw/2,6);g.fill();
      if(selected.has(u.id)){g.strokeStyle='#ffe08a';g.lineWidth=2;g.strokeRect(-rw/2-3,-rh/2-3,rw+6,rh+6)}
      if(u.id===latest.commanders?.[u.side]?.unit){
        g.rotate(Math.PI/4);g.fillStyle='#ffe197';g.fillRect(-5,-5,10,10);
      }
      g.restore();
    }
    if(cam){
      g.save();g.translate(cam.x*w/100,cam.y*h/100);
      g.rotate(Math.atan2(Math.sin(cam.yaw)*w,-Math.cos(cam.yaw)*h));
      g.beginPath();g.moveTo(0,-14);g.lineTo(8,7);g.lineTo(0,3);g.lineTo(-8,7);g.closePath();
      g.lineWidth=3;g.strokeStyle='#181912';g.stroke();g.fillStyle='#fff7ce';g.fill();
      g.restore();
    }
  }

  const flatArea=()=>{
    const {w,h}=area(),top=Math.min(h*.24,100);
    return {w,h,top,span:Math.max(1,h-top-root.querySelector('.battle-bar').offsetHeight-16)};
  };
  function projectUnit(u,lift){
    if(battlefield)return battlefield.project(u.x,u.y,lift);
    const {top,w,span}=flatArea();
    return {x:u.x/100*w,y:top+u.y/100*span-lift,visible:true};
  }
  function paintFallback(){
    if(!ctx)return;
    const {w,h,span}=flatArea();
    ctx.drawImage(miniBG,0,0,w,h);
    for(const u of latest.groups){
      if(!u.count)continue;
      const {x,y}=projectUnit(u,0),f=battleRanks(u);
      ctx.save();ctx.translate(x,y);ctx.rotate(u.heading||0);
      ctx.fillStyle=u.side===latest.playerSide?'#57c9a5':'#cf5d42';
      const bw=Math.max(8,w*f.depth/620),bh=Math.max(14,span*f.span/620);
      ctx.fillRect(-bw/2,-bh/2,bw,bh);
      ctx.strokeStyle=selected.has(u.id)?'#ffe6ab':'#191b15';ctx.lineWidth=2;ctx.strokeRect(-bw/2,-bh/2,bw,bh);
      ctx.restore();
    }
  }
  function updateBanners(){
    for(const [id,{node,stem}] of bannerNodes)if(!unit(id)?.count){
      node.remove();stem.remove();bannerNodes.delete(id);
    }
    for(const u of latest.groups){
      if(!u.count)continue;
      if(!bannerNodes.has(u.id)){
        const node=document.createElement('button'),stem=document.createElement('i');
        node.dataset.battleBanner=u.id;
        node.innerHTML='<b>'+icon(u.type)+'</b><span></span><i><em></em></i>';
        $('banners').append(stem,node);bannerNodes.set(u.id,{node,stem});
      }
      const {node,stem}=bannerNodes.get(u.id);
      const friendly=u.side===latest.playerSide;
      node.className='battle-banner '+(friendly?'ally':'foe')+(selected.has(u.id)?' selected':'')+
        (u.state==='rout'?' rout':'')+(u.engaged?' engaged':'');
      const chief=latest.commanders?.[u.side];
      node.classList.toggle('commander',chief?.unit===u.id);
      node.classList.toggle('rallied',u.led&&!!chief?.active);
      node.classList.toggle('many',u.count>=10000);
      stem.className='battle-stem '+(friendly?'ally':'foe');
      text(node.querySelector('span'),fmt(u.count));
      node.querySelector('em').style.width=Math.round(u.morale)+'%';
      node.dataset.tip=(friendly?'我军':'敌军')+' · '+kinds[u.type]+'　'+fmt(u.count)+' 人\n士气 '+Math.round(u.morale)+'　'+activity(u);
      if(chief&&u.id===chief.unit)node.dataset.tip+='\n主将 '+chief.name+'　'+chief.title;
      if(u.led)node.dataset.tip+='\n号令范围内，士气损失 −20%';
      node.setAttribute('aria-label',node.dataset.tip);
    }
  }
  // Spread a row left to right. A cluster of overlapping labels shares
  // the displacement equally, preserving the order of the units below.
  function alignRow(items,width,step){
    const blocks=[];
    items.sort((a,b)=>a.p.x-b.p.x);
    for(const [i,{p}] of items.entries()){
      let center=p.x-i*step,n=1;
      while(blocks.length&&blocks[blocks.length-1].center>center){
        const prev=blocks.pop();
        center=(center*n+prev.center*prev.n)/(n+prev.n);n+=prev.n;
      }
      blocks.push({center,n});
    }
    let i=0;
    for(const block of blocks){
      const start=Math.max(step/2,Math.min(width-(items.length-.5)*step,block.center));
      for(let j=0;j<block.n;j++,i++)items[i].x=start+i*step;
    }
  }
  function placeBanners(){
    const host=$('banners');
    host.hidden=!!battlefield&&(!!battlefield.tracking||battlefield.distance<19);
    if(host.hidden||!bannerNodes.size)return;
    const first=host.querySelector('button');
    const w=cameraBar.hidden?canvas.clientWidth:cameraBar.getBoundingClientRect().left-3;
    const step=first.offsetWidth+6,h=first.offsetHeight,rowH=h+9;
    const ribbon=root.querySelector('.battle-command').getBoundingClientRect();
    const header=root.querySelector('.battle-phase').getBoundingClientRect();
    // On narrow phones the camera hint wraps below the three command
    // buttons. Keep the flags and their hit targets clear of both rows.
    const top=Math.max(header.bottom-9,ribbon.top<innerHeight*.45?ribbon.bottom+6:0,
      hint.getBoundingClientRect().bottom+6)+h;
    const bottom=Math.min(root.querySelector('.battle-deck').getBoundingClientRect().top-12,
      ribbon.top>innerHeight*.45?ribbon.top-9:innerHeight);
    const points=[];
    for(const [id,{node,stem}] of bannerNodes){
      const p=projectUnit(unit(id),7.1);
      node.style.visibility=stem.style.visibility=p.visible?'':'hidden';
      if(p.visible)points.push({node,stem,p});
    }
    const rows=[];
    for(const q of points.sort((a,b)=>a.p.y-b.p.y)){
      let row=rows[rows.length-1];
      if(!row||q.p.y>=row.y+rowH||(row.items.length+1)*step>w){
        const y=Math.max(top,q.p.y,row?row.y+rowH:0);
        rows.push(row={y,items:[]});
      }
      row.items.push(q);
    }
    // Keep the bottom rank clear of the command deck.
    let limit=bottom;
    for(const row of rows.reverse()){
      const y=Math.round(Math.min(row.y,limit));limit=y-rowH;
      alignRow(row.items,w,step);
      for(const {node,stem,p,x} of row.items){
        node.style.transform='translate('+Math.round(x-step/2+3)+'px,'+(y-h)+'px)';
        stem.style.height=Math.hypot(p.x-x,p.y+6-y)+'px';
        stem.style.transform='translate('+Math.round(x)+'px,'+y+'px) rotate('+Math.atan2(x-p.x,p.y+6-y)+'rad)';
      }
    }
  }
  function renderFrame(now){
    // reveal() samples performance.now() mid-frame. The first animation
    // callback after a roster change can still carry an earlier timestamp.
    const dt=Math.max(0,Math.min(.05,(now-(last||now))/1000));
    last=Math.max(last,now);
    const replay=duel.active&&duel.frame(now,dt);
    // The compositor keeps the last frame. While inspecting a pose or
    // picking officers, avoid posing both armies and resubmitting them.
    // A resize, a seek or a new camera still needs a fresh frame.
    const pose=replay||latest.duel;
    if(duel.active&&(pose.paused||duel.picking)){
      const key=[latest.id,pose.stage,pose.round,pose.time,pose.revision,pose.angle,pose.lens?.id,pose.rehearsal,pose.lesson].join('/');
      if(stillPose===key)return;
      stillPose=key;
    }else stillPose=null;
    if(battlefield){
      if(drag?.kind==='zoom'&&now>drag.repeatAt)battlefield.controls.zoomBy(drag.direction*dt*2.15,null,null,true);
      battlefield.sync(latest,selected,preview);
      const tracking=battlefield.tracking;
      battlefield.render(now/1000,dt,replay?{...latest,duel:replay}:latest);
      if(tracking!==battlefield.tracking)paint();
    }else if(duel.active)duel.diagram(ctx,miniBG,area());
    else paintFallback();
    if(!duel.active&&!clean){
      cameraGuide();
      placeBanners();paintMini();
    }
  }
  function draw(now){
    if(!active||!latest||entry)return;
    renderFrame(now);raf=requestAnimationFrame(draw);
  }

  function strength(side,key){
    const living=latest.groups.filter(u=>u.side===side&&u.count>0);
    const count=living.reduce((n,u)=>n+u.count,0);
    const morale=living.reduce((n,u)=>n+u.morale*u.count,0)/Math.max(1,count);
    const flag=$(key+'-flag'),name=factionName(side);
    text(flag,name);
    flag.classList.toggle('long',name.length>1);
    text($(key),fmt(count));text($(key+'-spirit'),String(Math.round(morale)));
    return count;
  }
  function paintCommand(){
    const c=commander(),panel=root.querySelector('.battle-command');
    panel.hidden=!c;
    if(!c)return;
    const now=latest.elapsed,ready=cmd('tactic'),hero=cmd('general');
    const challenge=cmd('duel');
    challenge.disabled=!duel.available(latest);
    const challenged=!challenge.disabled&&latest.challenge==='open';
    challenge.classList.toggle('challenged',challenged);
    text($('duel'),latest.duel?'已战':challenged?'应战':'单挑');
    challenge.dataset.tip=latest.duel?'本场单挑已结束':challenge.disabled?'双方亲骑在场才可单挑':
      '阵前单挑　J\n与'+commander(false).name+'单挑五合，胜负影响两军士气。每战一次。';
    for(const ally of [true,false]){
      const key=ally?'ally-general':'foe-general',chief=commander(ally),el=cmd(key);
      text($(key),chief.name);
      const status=chief.present?'':' · 失联';
      el.dataset.tip=(ally?'我军':'敌军')+'主将 '+chief.name+status+'　统率 '+chief.war+'　智略 '+chief.wit+
        '\n'+chief.title+'　'+chief.effect+(battlefield?'\n近观主将　'+(ally?'G':'Shift + G'):'');
      el.setAttribute('aria-label',el.dataset.tip);
      el.disabled=!battlefield||!unit(chief.unit)?.count;
      press(el,battlefield?.tracking===chief.unit&&battlefield?.atFront);
    }
    text($('general'),c.name);
    hero.classList.toggle('long-name',c.name.length>=4);
    hero.dataset.tip=cmd('ally-general').dataset.tip;
    hero.setAttribute('aria-label','近观主将 '+c.name);hero.disabled=cmd('ally-general').disabled;
    press(hero,battlefield?.tracking===c.unit&&battlefield?.atFront);
    const deploying=latest.phase==='deployment',left=Math.max(0,c.readyAt-now);
    const active=c.active?Math.ceil(c.castAt+c.duration-now):0;
    const state=!c.present?'失联':deploying?'备战':active?'生效 '+active+'s':left?Math.ceil(left)+'s':'可用';
    text($('tactic'),c.title);text($('ready'),state);
    text($('benefit'),c.present?'号令 '+c.covered+' 队　'+c.effect:'亲骑溃散，号令中断');
    const detail=c.effect+(c.duration?'，持续 '+c.duration+' 秒':'')+'，冷却 '+c.cooldown+' 秒';
    ready.dataset.tip='战法 · '+c.title+'　V\n'+detail+'\n主将周围 '+Math.round(c.radius*6.2)+' 米内有效';
    ready.setAttribute('aria-label',c.title+' '+state+' '+detail);
    ready.setAttribute('aria-disabled',String(deploying||!c.present||left>0));
    panel.classList.toggle('in-effect',!!active);
    ready.style.setProperty('--ready',(1-left/c.cooldown)*100+'%');
    text($('skill-help'),'按 V 发动「'+c.title+'」。'+detail+'。');
  }
  function activity(u){
    if(!u.count)return '覆没';
    if(u.state==='rout')return '溃退';
    if(u.engaged)return '接战';
    if(u.firing)return '射击';
    return u.order==='hold'?formations[u.formation]:orders[u.order];
  }
  function paintCards(){
    const allies=mine(),key=allies.map(u=>u.id+u.type).join('/');
    if(cards.dataset.army!==key){
      cards.dataset.army=key;
      cards.innerHTML=allies.map((u,i)=>`<button data-battle-unit="${esc(u.id)}" class="battle-card" aria-keyshortcuts="${i+1}">
        <i class="battle-art ${u.type}"></i><kbd>${i+1}</kbd>
        <span class="battle-card-text"><b>${kinds[u.type]}</b><strong></strong>
          <small>${icon('flag')}<em></em><span></span></small></span>
        <i class="battle-count"><em></em></i>
      </button>`).join('');
    }
    allies.forEach((u,i)=>{
      const card=cards.children[i],spirit=Math.round(u.morale);
      card.disabled=!u.count;
      card.classList.toggle('led',!!u.led);
      card.classList.toggle('commander',u.id===commander()?.unit);
      card.classList.toggle('many',u.count>=10000);
      card.classList.toggle('rout',u.state==='rout');
      card.classList.toggle('danger',u.state==='rout'||spirit<35);
      card.classList.toggle('engaged',u.engaged||u.firing);
      press(card,selected.has(u.id));
      text(card.querySelector('strong'),fmt(u.count));
      text(card.querySelector('small em'),String(spirit));
      text(card.querySelector('small span'),activity(u));
      card.querySelector('.battle-count em').style.width=Math.round(100*u.count/Math.max(1,u.max))+'%';
      card.dataset.tip=kinds[u.type]+'　'+fmt(u.count)+' / '+fmt(u.max)+' 人　'+formations[u.formation]+
        '\n士气 '+spirit+'　疲劳 '+Math.round(u.fatigue)+(u.type==='archer'?'　箭矢 '+u.ammo:'')+'　'+(u.count?orders[u.order]:'覆没');
      if(u.id===commander()?.unit)card.dataset.tip+='\n主将 '+commander().name+'　近观 G';
      if(u.led)card.dataset.tip+='\n号令范围内，士气损失 −20%';
      card.setAttribute('aria-label',card.dataset.tip);
    });
    const ordered=allies.filter(u=>canOrder(u)&&selected.has(u.id));
    for(const b of root.querySelectorAll('.battle-orders button')){
      b.disabled=!ordered.length;
      const {battleCommand,value}=b.dataset;
      press(b,ordered.length>0&&ordered.every(u=>battleCommand==='formation'?u.formation===value:u.order===battleCommand));
    }
    const follow=unit(battlefield?.tracking);
    root.classList.toggle('battle-close',!!follow);
    cmd('focus').disabled=!selected.size;
    dial.dataset.tip=follow?'拖动绕人旋转　·　点按恢复跟拍':'拖动罗盘旋转、俯仰　·　点按回正';
    if(follow){
      const c=latest.commanders?.[follow.side],lead=c?.unit===follow.id&&battlefield.atFront;
      text($('follow'),lead?(follow.side===latest.playerSide?'我':'敌')+'将 · '+c.name:kinds[follow.type]+' · '+fmt(follow.count));
    }
    const name=follow?'退出近观':'近观';
    text(cmd('portrait').querySelector('span'),name);
    cmd('portrait').setAttribute('aria-label',name);
    cmd('portrait').dataset.tip=(follow?name:'近观前排士兵')+'　C';
    press(cmd('portrait'),!!follow);
    const focus=ordered[0];
    text($('hint'),!ordered.length?'请选择部队':ordered.length>1?'已选 '+ordered.length+' 支部队':
      latest.phase==='deployment'?'拖动部队调整阵线':kinds[focus.type]+'　疲劳 '+Math.round(focus.fatigue)+(focus.type==='archer'?'　箭矢 '+focus.ammo:''));
  }
  function paint(){
    if(!latest)return;
    if(!duel.active&&duel.showing(latest)){
      cleanView(false);showPanel();
      clearTimeout(newsTimer);$('news').hidden=true;
    }
    if(duel.paint(latest,!battlefield))return;
    const deploy=latest.phase==='deployment',speed=latest.speed;
    const terrain={plain:'开阔平原',riverbank:'河岸平野',pass:'山口要道',woodland:'林地'}[latest.terrain]||'野外';
    const city=typeof G!=='undefined'?G.atlas?.places?.[latest.location]:null;
    const weather=latest.weather||'晴';
    if($('weather').textContent!==weather)$('weather').innerHTML=icon(weather==='细雨'?'rain':'sun')+esc(weather);
    text($('terrain'),terrain);text($('title'),city?.name||'野外');
    root.classList.toggle('battle-deploy',deploy);
    root.classList.toggle('battle-paused',!deploy&&!speed);
    text($('phase'),deploy?'战前部署':speed?'交战':'已暂停');
    $('outlook').hidden=!deploy||!!options.drill;
    if(deploy||panel==='journal'||pending?.action==='auto')paintOdds();
    const t=Math.floor(latest.elapsed||0);
    text($('elapsed'),String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0'));
    const a=strength(latest.playerSide,'ally'),b=strength(latest.playerSide==='a'?'d':'a','foe');
    root.classList.toggle('battle-large',Math.max(a,b)>=10000);
    $('balance').style.setProperty('--share',a*100/Math.max(1,a+b)+'%');
    const messages=latest.log||[],log=$('log'),key=messages.join('\n');
    if(log.dataset.messages!==key){
      log.dataset.messages=key;
      log.innerHTML=messages.map(msg=>'<p>'+esc(msg)+'</p>').join('');
      if(!deploy&&messages.length&&panel!=='journal'){
        cmd('journal').classList.add('battle-unread');
        clearTimeout(newsTimer);text($('news'),messages[0]);$('news').hidden=false;
        newsTimer=setTimeout(()=>{$('news').hidden=true},5200);
      }
    }
    if(speed)resumeSpeed=speed;
    for(const btn of root.querySelectorAll('[data-battle-command="speed"]')){
      const k=Number(btn.dataset.value);
      press(btn,!deploy&&k===speed);
      if(!k){
        const name=speed?'暂停':'继续';
        if(btn.getAttribute('aria-label')!==name){
          btn.setAttribute('aria-label',name);btn.dataset.tip=name+'　空格';btn.innerHTML=icon(speed?'pause':'play');
        }
      }
    }
    cmd('auto').hidden=deploy&&!!options.drill;cmd('start').hidden=!deploy;
    paintCommand();paintCards();updateBanners();
    if(tipTarget&&!tip.hidden)text(tip,tipTarget.dataset.tip);
  }

  // Decide between an order and camera motion once per pointer sequence.
  // All captures, including those begun on a banner, end on the canvas.
  // Never reinterpret the last few pixels of a drag as a separate click.
  function pair(){
    const [a,b]=pointers.values();
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,span:Math.hypot(a.x-b.x,a.y-b.y),angle:Math.atan2(b.y-a.y,b.x-a.x)};
  }
  function seekMap(x,y){
    const r=mini.getBoundingClientRect();
    if(!r.width||!r.height)return;
    battlefield.focusUnit({x:(x-r.left)*100/r.width,y:(y-r.top)*100/r.height});
  }
  function onField(e){
    return e.target===canvas||e.target.closest('.battle-banner');
  }
  root.addEventListener('contextmenu',e=>{
    if(onField(e)||e.target.closest('.battle-camera,.battle-minimap'))e.preventDefault();
  });
  root.addEventListener('wheel',e=>{
    if(!active||entry||pending||!battlefield||!onField(e))return;
    e.preventDefault();touchInput=false;
    if(!panel&&!pointers.size&&!trackpad)battlefield.controls.wheel(e);
  },{passive:false});
  // Some trackpads send a single native gesture for pinch and twist.
  for(const type of ['gesturestart','gesturechange','gestureend']){
    root.addEventListener(type,e=>{
      if(type==='gestureend'){trackpad=null;return}
      if(!active||entry||pending||panel||!battlefield||!onField(e))return;
      e.preventDefault();
      if(pointers.size)return;
      const next={x:e.clientX??innerWidth/2,y:e.clientY??innerHeight/2,
        angle:(e.rotation||0)*Math.PI/180,span:200*(e.scale||1)};
      if(trackpad&&type==='gesturechange')battlefield.controls.pinch({...trackpad,y:next.y},next);
      trackpad=next;
    },{passive:false});
  }
  canvas.addEventListener('dblclick',()=>{
    if(clean)cleanView(false);
    else if(battlefield?.tracking)battlefield.reorient(latest);
  });
  root.addEventListener('pointerdown',e=>{
    if(duel.active)return;
    touchInput=e.pointerType==='touch';
    const field=onField(e),map=e.target===mini,compass=dial.contains(e.target);
    const zoomButton=e.target.closest('[data-battle-command=closer],[data-battle-command=farther]');
    const additional=touchInput&&pointers.size>0;
    if(!active||!latest||entry||pending||e.button>2||!field&&!map&&!compass&&!zoomButton&&!additional)return;
    if(panel&&!map){showPanel();return}
    if((map||compass||zoomButton)&&e.button!==0)return;
    closeTip();e.preventDefault();trackpad=null;
    const x=e.clientX,y=e.clientY,nav=battlefield?.controls;
    pointers.set(e.pointerId,{x,y});
    canvas.setPointerCapture(e.pointerId);
    if(pointers.size>1){
      // A second finger permanently vetoes any in-progress order.
      drag=preview=null;boxEl.hidden=true;boxMode(false);
      nav?.hold('pinch');
      root.dataset.drag='orbit';
      return;
    }
    if(zoomButton){
      const direction=zoomButton.dataset.battleCommand==='closer'?-1:1;
      drag={kind:'zoom',direction,repeatAt:performance.now()+260};
      nav.zoomBy(direction*.34);
      root.dataset.drag=direction<0?'closer':'farther';
      return;
    }
    const banner=field&&e.target.closest('.battle-banner')?.dataset.battleBanner;
    // With the unit labels hidden up close, a press on a shield should
    // never quietly redeploy its entire formation.
    const tactical=field&&!clean&&(!battlefield||!battlefield.tracking&&(battlefield.distance>=19||boxing||e.ctrlKey||e.metaKey));
    const p=tactical&&!banner?pointer(e):null;
    const ally=banner?unit(banner):pick(p,latest.playerSide);
    let kind;
    if(map)kind='map';
    else if(compass)kind='compass';
    else if(e.button===1)kind='pan';
    else if(e.button===2)kind='orbit';
    else if(tactical&&(boxing||e.ctrlKey||e.metaKey))kind='box';
    else if(battlefield?.tracking||nav&&(e.shiftKey||e.altKey))kind='orbit';
    else if(p&&ally&&selected.has(ally.id))kind='line';
    else kind=nav?'pan':'box';
    nav?.hold(kind==='compass'?'orbit':kind);
    drag={kind,x,y,lastX:x,lastY:y,p,banner,button:e.button,shift:e.shiftKey,
      order:tactical&&!e.altKey&&!e.metaKey&&!e.ctrlKey&&!boxing,threshold:e.pointerType==='touch'?9:5};
    if(kind==='map')seekMap(x,y);
  });
  function movePointer(e){
    const id=e.pointerId,x=e.clientX,y=e.clientY,nav=battlefield?.controls;
    if(!pointers.has(id))return;
    const prev=pointers.size===2?pair():null;
    pointers.set(id,{x,y});
    if(prev){nav?.pinch(prev,pair());return}
    if(!drag||!latest||drag.kind==='zoom')return;
    const d=drag,dx=x-d.lastX,dy=y-d.lastY;
    if(!dx&&!dy)return;
    if(!d.moved){
      if(Math.hypot(x-d.x,y-d.y)<d.threshold)return;
      d.moved=true;
      root.dataset.drag=d.kind;
      if(d.kind==='pan')d.anchor=nav?.anchor(d.x,d.y);
    }
    d.lastX=x;d.lastY=y;
    if(d.kind==='pan'){
      const follow=battlefield?.tracking;
      d.anchor=nav?.pan(d.anchor,x,y,dx,dy);
      if(follow)paint();
    }else if(d.kind==='orbit'||d.kind==='compass'){
      nav?.orbit(dx,dy);
    }else if(d.kind==='map'){
      seekMap(x,y);
    }else if(d.kind==='line'){
      const p=pointer(e);
      if(!p){preview=null;return}
      const width=Math.max(2.8,Math.hypot(p.x-d.p.x,p.y-d.p.y));
      const heading=Math.atan2(p.y-d.p.y,p.x-d.p.x)+Math.PI/2;
      preview={x:(p.x+d.p.x)/2,y:(p.y+d.p.y)/2,heading,width};
    }else if(d.kind==='box'){
      boxEl.hidden=false;
      boxEl.style.left=Math.min(x,d.x)+'px';boxEl.style.top=Math.min(y,d.y)+'px';
      boxEl.style.width=Math.abs(x-d.x)+'px';boxEl.style.height=Math.abs(y-d.y)+'px';
    }
  }
  canvas.addEventListener('pointermove',movePointer);
  canvas.addEventListener('pointerup',e=>{
    if(!pointers.has(e.pointerId))return;
    movePointer(e);
    pointers.delete(e.pointerId);
    if(pointers.size)return;
    const d=drag,line=preview;
    clearDrag();
    if(!latest||!d||pending||d.kind==='zoom'||e.button!==d.button)return;
    if(d.kind==='map'){showPanel();return}
    if(d.kind==='compass'){if(!d.moved)battlefield.reorient(latest);return}
    if(clean||battlefield?.tracking)return;
    if(d.moved){
      if(line&&selected.size){
        send('move',{ids:[...selected],...line});
      }else if(d.kind==='box'){
        const ids=[];
        for(const u of mine()){
          if(!u.count)continue;
          const s=projectUnit(u,1);
          if(s.visible&&(s.x-d.x)*(s.x-d.lastX)<=0&&(s.y-d.y)*(s.y-d.lastY)<=0)ids.push(u.id);
        }
        if(ids.length)selectIds(ids,d.shift);
        boxMode(false);
      }
      return;
    }
    if(!d.order||d.button===1)return;
    const target=d.banner?unit(d.banner):pick(d.p);
    if(target?.side===latest.playerSide){
      if(d.button===0)selectIds([target.id],d.shift);
    }else if(target&&(d.button===2||d.banner)){
      if(selected.size)send('attack',{ids:[...selected],target:target.id});
    }else if(d.p&&!d.shift&&d.button===0&&selected.size){
      send('move',{ids:[...selected],x:d.p.x,y:d.p.y});
    }
  });
  for(const type of ['pointercancel','lostpointercapture']){
    canvas.addEventListener(type,e=>{if(pointers.has(e.pointerId))cancelInput()});
  }
  root.addEventListener('click',e=>{
    if(!latest||duel.active)return;
    const button=e.target.closest('button');
    if(!button||button.disabled||button.closest('.sound-panel'))return;
    closeTip();
    const {battleBanner:id,battleUnit:card,battleCommand:command,value}=button.dataset;
    // Pointer activations of these controls were consumed by the gesture.
    // Keep native keyboard and assistive-technology clicks working.
    if((id||command==='reorient'||command==='closer'||command==='farther')&&e.detail)return;
    if(['journal','help','map','audio'].includes(command)){showPanel(command);return}
    if(panel)showPanel();
    if(id){
      const u=unit(id);
      if(u?.side===latest.playerSide)selectIds([id],e.shiftKey);
      else if(u&&selected.size)send('attack',{ids:[...selected],target:id});
    }else if(card){
      selectIds([card],e.shiftKey);
      if(!battlefield?.tracking&&!e.shiftKey)battlefield?.focusUnit(unit(card));
    }else if(command==='reorient')battlefield?.reorient(latest);
    else if(command==='closer'||command==='farther')battlefield?.controls.zoomBy(command==='closer'?-.34:.34);
    else if(command==='box')boxMode(!boxing);
    else if(command==='free'){cancelInput();battlefield?.controls.free();paint()}
    else if(command==='focus')frameSelection();
    else if(command==='portrait')portrait();
    else if(command==='general'||command==='ally-general'||command==='foe-general')inspectGeneral(command!=='foe-general');
    else if(command==='tactic')issueTactic();
    else if(command==='duel')send('duel');
    else if(command==='clean')cleanView(true);
    else if(command==='home')overview();
    else if(command==='prev'||command==='next'){battlefield?.stepSoldier(command==='prev'?-1:1);paint()}
    else if(command==='formation')send(command,{ids:[...selected],value});
    else if(command==='speed'){
      if(value==='0')toggleSpeed();else send('speed',{value:Number(value)});
    }else if(command==='retreat'||command==='auto')askEnd(command);
    else if(command==='cancel'||command==='confirm')decide(command==='confirm');
    else if(command)send(command,{ids:[...selected]});
  });
  const movement=['KeyQ','KeyE','KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight',
    'PageUp','PageDown','Minus','Equal','NumpadAdd','NumpadSubtract'];
  const shortcuts=['KeyG','KeyV','KeyJ','KeyH','KeyC','KeyB','BracketLeft','BracketRight','Space','Escape','KeyR','KeyF','Home','Slash','Digit1','Digit2','Digit3','Digit4'];
  document.addEventListener('keydown',e=>{
    if(!active||e.code!=='Escape'&&(e.ctrlKey||e.metaKey||e.altKey))return;
    // Do not let shortcuts reach the campaign underneath the battle.
    e.stopImmediatePropagation();
    if(entry)return;
    if(duel.active){duel.key(e);return}
    if(e.target.matches?.('select')||pending)return;
    if(e.code!=='Escape'&&e.target.closest?.('.sound-panel'))return;
    if(e.code==='ShiftLeft'||e.code==='ShiftRight'){battlefield?.controls.key(e.code,true);return}
    if(!movement.includes(e.code)&&!shortcuts.includes(e.code))return;
    touchInput=false;
    e.preventDefault();
    if(movement.includes(e.code)){
      if(!panel&&(!pointers.size||drag?.kind==='orbit'||drag?.kind==='compass')){
        if(drag)drag.order=false;
        battlefield?.controls.key(e.code,true);
      }
      return;
    }
    if(e.repeat)return;
    closeTip();
    if(panel&&e.code==='Escape'){showPanel();return}
    if(e.code==='Escape'&&(boxing||pointers.size)){cancelInput();return}
    if(e.code==='Slash'&&!clean){showPanel('help');return}
    if(panel)showPanel();
    if(e.code==='KeyH'||(clean&&e.code==='Escape'))cleanView(!clean);
    else if(e.code==='KeyC'||(battlefield?.tracking&&e.code==='Escape'))portrait();
    else if(e.code==='KeyG')inspectGeneral(!e.shiftKey);
    else if(e.code==='KeyJ'&&duel.available(latest))send('duel');
    else if(e.code==='KeyV')issueTactic();
    else if(e.code==='BracketLeft'||e.code==='BracketRight'){battlefield?.stepSoldier(e.code==='BracketLeft'?-1:1);paint()}
    else if(e.code==='Space')toggleSpeed();
    else if(e.code==='Escape'){clearDrag();selected.clear();paint()}
    else if(e.code==='KeyR'&&!clean)askEnd('retreat');
    else if(e.code==='KeyF')frameSelection();
    else if(e.code==='KeyB'&&battlefield&&!battlefield.tracking&&!clean)boxMode(!boxing);
    else if(e.code==='Home')overview();
    else if(/^Digit[1-4]$/.test(e.code))selectIds([latest.playerSide+(Number(e.code.slice(-1))-1)],e.shiftKey);
  },true);
  document.addEventListener('keyup',e=>{if(active)battlefield?.controls.key(e.code,false)},true);
  window.addEventListener('blur',()=>{if(active)cancelInput()});
  document.addEventListener('visibilitychange',()=>{if(active&&document.hidden)cancelInput()});
  window.addEventListener('resize',()=>{if(active&&!entry){cancelInput();closeTip();resize();paint()}});
  const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  let hudReady=null,engineReady=null,compiled=null;
  async function prepareEngine(){
    const mode=new URLSearchParams(location.search).get('engine');
    compiled=await loadBattleKernel(mode,window.HanField);
    if(!options.drill){
      const installed=compiled&&await options.installKernel(compiled);
      root.dataset.formations=installed?'moonbit':'js';
    }
  }
  function loadHUD(){
    if(hudReady)return hudReady;
    // Custom properties can retain relative url() tokens. Resolve them from
    // their stylesheet, just as CSS does. The offline build embeds data URLs.
    const sheet=document.querySelector('link[rel="stylesheet"][href$="/base.css"]');
    const style=getComputedStyle(document.documentElement);
    const images=['--metal','--trim','--ring','--battle-units'].map(async key=>{
      const url=style.getPropertyValue(key).match(/url\(["']?([^"')]+)["']?\)/)?.[1];
      if(!url)throw Error('缺少战场界面资源 '+key);
      const image=new Image();
      image.src=sheet?new URL(url,sheet.href).href:url;
      await image.decode();
      return image;
    });
    hudReady=Promise.all([...images,document.fonts?.load('86px Brush')]).catch(error=>{
      hudReady=null;throw new Error('军旗与兵牌加载失败',{cause:error});
    });
    return hudReady;
  }
  function assemble(){
    const kernel=battleKernel(compiled);
    battlefield?.useKernel(kernel);
    if(options.drill){
      options.drill.useKernel(kernel);
      root.dataset.formations=kernel?'moonbit':'js';
    }
    resize();
    battlefield?.visible(true);
    battlefield?.sync(latest,selected,preview);
    battlefield?.home(latest);
    if(options.drill)battlefield?.inspectUnit(unit(drillUnit()),true);
    if(!battlefield)drawRelief();
    paint();
  }
  function reveal(){
    root.hidden=false;resize();last=0;
    fieldAudio();
    renderFrame(performance.now());
    root.inert=false;root.removeAttribute('aria-busy');
    // The roster dialog restores focus to its opener. During a rematch
    // the duel stage is painted while the root is still hidden, so only
    // now can Enter be directed to the new invitation.
    if(duel.active)root.querySelector('.battle-duel').focus({preventScroll:true});
    entry?.screen.remove();entry=null;
    raf=requestAnimationFrame(draw);
    if(!options.drill)post('battleReady',{id:latest.id});
  }
  function enter(){
    HanAudio.battle('loading');
    const screen=entry?.screen||document.getElementById('loading')||document.createElement('div');
    const token=entry={screen};
    const current=()=>entry===token&&active;
    root.hidden=true;root.inert=true;root.setAttribute('aria-busy','true');
    const city=G.atlas?.places?.[latest.location]?.name||'野外';
    const place=city+' · '+(options.drill?'演武':'野战');
    const opening=screen.classList.contains('launch')&&window.HanLaunch?.battle(place);
    if(!opening){
      screen.className='battle-loading';
      screen.innerHTML=`<section>
        <strong>山河志</strong><i>三国</i>
        <div class="battle-load-place"></div>
        <div role="progressbar" aria-label="战场准备进度" aria-valuemin="0" aria-valuemax="100"><b></b></div>
        <div class="battle-load-status"><span role="status"></span><output></output></div>
        <button type="button" hidden>重新加载</button>
      </section>`;
      text(screen.querySelector('.battle-load-place'),place);
    }
    const bar=screen.querySelector('[role=progressbar]'),fill=bar.firstElementChild;
    const phase=screen.querySelector('[role=status]'),number=screen.querySelector('output');
    const retry=screen.querySelector('button');
    function progress(n,label){
      if(!current()||token.failed)return;
      if(opening)return opening.progress(n,label);
      const percent=Math.round(n);
      bar.setAttribute('aria-valuenow',percent);
      fill.style.width=percent+'%';
      text(phase,label);text(number,percent+'%');
    }
    progress(0,'正在准备战场');
    if(!screen.isConnected)document.body.append(screen);
    async function open(){
      // Let the cover paint before creating the WebGL context or terrain.
      await frame();await frame();
      if(!current())return;
      progress(3,'正在准备战场模拟');
      await (engineReady??=prepareEngine());
      if(!current())return;
      initField();
      progress(6,'正在集结两军');
      // A save in combat still needs a complete campaign behind the field.
      await Promise.all([options.campaignReady,loadHUD(),HanAudio.prepareBattle(),
        battlefield?.prepare(latest,(f,label)=>progress(6+f*64,label))]);
      if(!current())return;
      progress(73,'正在布置阵列');
      await frame();
      if(!current())return;
      assemble();
      progress(84,'正在准备光影');
      await frame();
      if(!current())return;
      await battlefield?.warm();
      if(!current())return;
      progress(94,'正在绘制战场');
      await frame();
      if(!current())return;
      // Draw the actual camera, shadows and post-processing while covered.
      // The next draw happens in the reveal frame, even if the browser has
      // discarded the hidden canvas's previous drawing buffer.
      if(battlefield)await battlefield.firstFrame(latest);
      else paintFallback();
      if(!current())return;
      progress(100,'两军就绪');
      await frame();
      if(!current())return;
      if(opening)await opening.enter(()=>{if(current())reveal()});
      else reveal();
    }
    open().catch(error=>{
      if(!current())return;
      token.failed=true;
      root.hidden=true;
      console.warn('战场准备失败',error);
      text(phase,error.message||'战场加载失败');
      retry.hidden=false;retry.onclick=enter;retry.focus();
    });
  }
  let heardUntil=0;
  function fieldAudio(){
    if(duel.replaying)return;
    if(duel.showing(latest)){
      const d=latest.duel;
      HanAudio.battle(d.paused?'paused':d.stage==='clash'?'active':'deployment');
      return;
    }
    HanAudio.battle(latest.phase==='deployment'?'deployment':latest.speed?'active':'paused');
    // The 2D renderer has no animated weapons. Use the actual simulation
    // timestamps instead, and never replay events from before a saved game.
    if(!battlefield){
      if(!entry&&latest.speed&&latest.elapsed>heardUntil){
        for(const u of latest.groups){
          if(!u.count)continue;
          const pan=(u.x-50)/50;
          if(u.loosedAt>heardUntil)HanAudio.play('volley',.68,pan);
          if(u.swingAt>heardUntil)HanAudio.play('steel',.58,pan);
          if(u.type==='cavalry'&&u.pace>1)HanAudio.play('hooves',.57,pan);
        }
      }
      heardUntil=latest.elapsed;
    }
  }
  function update(battle){
    if(!active&&!battle)return;
    const opening=battle&&(!active||latest?.id!==battle.id);
    latest=battle;active=!!battle;
    if(campaign&&(opening||!active))campaign.inert=active;
    if(!active){
      stillPose=null;duel.paint(null);
      HanAudio.battle(null);
      entry?.screen.remove();entry=null;
      root.hidden=true;root.removeAttribute('aria-busy');
      battlefield?.visible(false);
      if(confirmBox.open)confirmBox.close();
      pending=null;showPanel();cleanView(false);
      cmd('journal').classList.remove('battle-unread');
      $('passes').open=false;
      clearTimeout(newsTimer);$('news').hidden=true;delete $('log').dataset.messages;
      cancelAnimationFrame(raf);raf=0;selected.clear();return;
    }
    for(const id of selected)if(!unit(id)?.count)selected.delete(id);
    if(opening){
      cancelAnimationFrame(raf);
      const first=mine().find(u=>u.id===battle.selected&&u.count>0)||mine().find(u=>u.count>0);
      selected=new Set(first?[first.id]:[]);resumeSpeed=1;
      // Both drill renderers keep the prepared field across roster changes.
      // A second loading cover on the tactical map would eat the next key.
      if(options.drill&&!entry&&(battlefield?.ready||ctx)){assemble();reveal()}
      else enter();
    }else if(!entry){fieldAudio();paint()}
  }
  function drillResult(result){
    HanAudio.battle('result');HanAudio.play('gong');
    pending={action:'end',speed:0};latest.speed=0;cleanView(false);
    $('summary').hidden=true;
    text(confirmBox.querySelector('h3'),result.winner==='attacker'?'演武获胜':'演武结束');
    text(confirmBox.querySelector('p'),'我军余 '+fmt(result.attackerRemaining)+' 人，敌军余 '+fmt(result.defenderRemaining)+' 人。演武不影响战役存档。');
    text(cmd('cancel'),'回到战役');text(cmd('confirm'),'再演一场');confirmBox.showModal();
  }
  return {update,drillResult,get active(){return active}};
}


/* Standalone practice uses the same simulation and controls. There is no
 * campaign clock, worker or storage slot to resume or overwrite here. */
function drillUnit(){
  const focus=new URLSearchParams(location.search).get('focus');
  return focus==='spear'?'a0':focus==='sword'?'a1':focus==='archer'?'a2':'a3';
}
function startFieldDrill(){
  const home=G.create().cities,city=home.find(c=>c.name==='天水'),army=home.find(c=>c.name==='汉中');
  const match=duelPractice(G.officers,army.hero,city.hero,new URLSearchParams(location.search));
  const loyalty=G.scenario(G.defaultId).loyalty,preview=liveBattle({},G.officers,F);
  const roster=G.officers.filter(o=>loyalty[o.id]===army.f).map(o=>({id:o.id,name:o.name,title:preview.tacticName(o.id)}));
  let sequence=0,engine,last=0;
  function scenario(hero){
    // Clear light makes the weapon cues easier to learn. Preserve the
    // rainy scenario and its original orders for standard field drills.
    const world={player:army.f,seed:match.direct?1:372,sequence:sequence++,difficulty:match.level};
    const sim=liveBattle(world,G.officers,F,(_,result)=>ui.drillResult(result));
    sim.begin({from:army.id,to:city.id,f:army.f,n:10000,morale:army.morale,hero,units:{}},{...city,hero:match.d});
    // The exercise can pair officers from rival factions and different
    // years. Do not assign them the flags of the default garrisons.
    if(match.direct||match.d!==city.hero||loyalty[hero]!==army.f)
      sim.current.practiceFlags=duelStandards(G.officers[hero].name,G.officers[match.d].name);
    return sim;
  }
  function pick(rematch=false,offer=false){
    if(engine?.current&&engine.current.phase!=='deployment')return;
    ui.update(null);
    engine=scenario(match.a);
    const order=(command,params)=>engine.command({command,...params});
    // Set opening orders just as the player can during deployment.
    for(const [i,x,y] of [[0,43,43],[1,43,57],[2,39,50],[3,43,34]]){
      const ids=['a'+i];
      order('move',{ids,x,y});order(i===3?'charge':'attack',{ids,target:'d'+(i===2?1:i)});
    }
    order('select',{id:drillUnit()});
    engine.current.log=['演武不计入战役。开战后亲骑将率先冲锋。'];
    if(rematch||offer||sequence===1&&match.direct)order('duel');
    if(rematch)order('duelAccept');
    last=performance.now();ui.update(engine.current);
  }
  // Share the riders actually on the field, including a commander
  // changed from the deployment menu before entering a lesson.
  function formLink(key){
    const url=new URL(location.href);
    const {a,d,level}=match;
    for(const [name,value] of Object.entries({duel:1,hero:G.officers[a].name,foe:G.officers[d].name,level}))
      url.searchParams.set(name,value);
    if(key)url.searchParams.set('train',key);
    else url.searchParams.delete('train');
    // Browsers can disallow URL changes in an offline file.
    if(url.href!==location.href)try{history.replaceState(history.state,'',url)}catch{}
  }
  const drill={
    officers:G.officers,roster,get level(){return match.level},
    form:match.direct&&new URLSearchParams(location.search).get('train'),
    formLink,
    pick(hero){
      if(engine?.current?.phase!=='deployment'||!G.officers[hero])return;
      if(hero===match.d)match.d=match.a;
      match.a=hero;
      if(match.direct)formLink();
      pick();
    },
    match(a,d,level){
      if(engine?.current?.phase!=='deployment'||!G.officers[a]||!G.officers[d]||a===d||![0,1,2].includes(level))return;
      Object.assign(match,{a,d,level,direct:true});
      formLink();
      pick(false,true);
    },
    replay:()=>pick(),rematch:()=>pick(true),useKernel:kernel=>engine.useKernel(kernel)
  };
  const ui=liveBattleUI({drill,post(type,order){
    if(type!=='battle'||!engine.current)return;
    engine.command(order);
    if(engine.current)ui.update(engine.current);
  }});
  function frame(now){
    if(!document.hidden&&engine.current&&now-last>=60){
      if(engine.tick(Math.min(.15,(now-last)/1000))&&engine.current)ui.update(engine.current);
      last=now;
    }
    requestAnimationFrame(frame);
  }
  pick();requestAnimationFrame(frame);
}
