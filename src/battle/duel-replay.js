// SPDX-License-Identifier: MPL-2.0
// A local playback clock. Reconstruct each individual contact from
// recorded losses and energy. Playback never reruns AI or damage.
function duelMoment(history){
  let best=null;
  for(const [i,{lost}] of history.entries()){
    // A counter can wound both officers. Pick the change in the lead
    // after all reductions, not simply the exchange with the biggest hit.
    const gain=Math.abs(lost.a-lost.d);
    if(gain&&gain>=(best?.gain||0))best={round:i+1,side:lost.a>lost.d?'d':'a',gain};
  }
  return best;
}

function duelReplay(source,rules,rehearsal){
  'use strict';
  rehearsal=!!rehearsal;
  if(source?.stage!=='verdict'||!source.history.length)return null;
  const {history,player:p}=source,enemy=p==='a'?'d':'a';
  const {timing,capacity,cost}=rules;
  const spirit={a:100,d:100},energy={a:3,d:3},frames=[];
  for(const [i,h] of history.entries()){
    const turn={
      move:h.moves[p],choice:h.moves[enemy],hint:h.hint,confidence:h.confidence,
      armed:!!h.played?.[p],enemyArt:!!h.played?.[enemy],
      rival:h.rival,precise:h.precise,focus:h.focus,perfect:h.perfect,at:h.at,links:h.links
    };
    const frame={stage:'clash',player:p,round:i+1,turn,replay:true,rehearsal,lesson:source.lesson};
    const pose=n=>{
      const copy={...frame,history:history.slice(0,n)};
      for(const s of ['a','d']){
        const f=source[s];
        copy[s]={...f,spirit:spirit[s],energy:energy[s],spent:f.spent<=i+1?f.spent:undefined};
      }
      return copy;
    };
    for(const s of ['a','d']){
      const change=cost(source[s],h.moves[s],!!h.played?.[s]);
      energy[s]=Math.max(0,Math.min(capacity,energy[s]+change));
    }
    const before=pose(i);
    for(const s of ['a','d']){
      spirit[s]=Math.max(0,spirit[s]-h.lost[s]);
      // Old saves predate the per-pass energy and scouting record.
      const recovered=(s===p?h.focus==='hit':h.rival)?1:0;
      energy[s]=h.energy?.[s]??Math.max(0,Math.min(capacity,energy[s]+recovered)-(h.drain?.[s]||0));
    }
    const after=pose(i+1);
    let bind=after;
    if(h.reply?.landed){
      const {by,amount}=h.reply,target=by==='a'?'d':'a';
      bind=pose(i+1);
      bind[target].spirit+=amount;
      bind.history[i]={...h,lost:{...h.lost,[target]:h.lost[target]-amount},reply:{...h.reply,landed:false}};
    }
    frames.push({before,bind,after});
  }
  const firstRound=rehearsal?frames.length:1;
  let index=firstRound-1,time=0,rate=.5,paused=false,revision=0,angle=0;
  // Inspection moves the eye only. A camera revision requests a new
  // paused frame without invalidating the gait, the playhead or sounds.
  let lens;
  function inspect(yaw=0,pitch=0,scale=1,x=0,y=0){
    if(![yaw,pitch,scale,x,y].every(Number.isFinite)||scale<=0)return;
    const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
    lens={
      yaw:clamp((lens?.yaw||0)+yaw,-2.55,2.55),
      pitch:clamp((lens?.pitch||0)+pitch,-.42,1.28),
      scale:clamp((lens?.scale||1)*scale,.26,1.54),
      x:clamp((lens?.x||0)+x,-3.48,3.48),
      y:clamp((lens?.y||0)+y,-1.79,1.36),
      id:(lens?.id||0)+1
    };
  }
  function copyView(view){
    angle=view.angle;rate=view.rate;lens=view.lens;
  }
  const atEnd=()=>index===frames.length-1&&time>=timing.end;
  function seek(round,t=0,freeze=t>0){
    if(!Number.isInteger(round)||round<firstRound||round>frames.length||!Number.isFinite(t))return false;
    index=round-1;time=Math.min(timing.end,Math.max(0,t));revision++;
    paused=freeze;
    return true;
  }
  function advance(dt){
    if(paused||!Number.isFinite(dt)||dt<=0)return;
    time+=dt*rate;
    while(time>=timing.end&&index<frames.length-1){time-=timing.end;index++}
    if(atEnd()){time=timing.end;paused=true}
  }
  // Compare alternatives using the actual combat resolver on detached
  // copies. The first replay frame already paid the cost of the move.
  // Recover starting energy from the previous pass, including any drain.
  function study(armed,effort){
    const first=frames[index].before,h=history[index],round=index+1;
    const start=s=>{
      const f={...first[s],energy:index?frames[index-1].after[s].energy:3};
      if(f.spent===round)delete f.spent;
      return f;
    };
    const us=start(p),them=start(enemy);
    const available=rules.artReady({round,[p]:us},p);
    armed=available&&(armed??first.turn.armed);
    effort??=h.perfect?2:h.focus==='hit'?1:0;
    const takes=[];
    const options=rules.moves.map((move,value)=>{
      const at=effort?move.beat-(effort===1?.16:0):undefined;
      const turn={...first.turn,armed,focus:effort?'hit':'none',perfect:effort===2,at};
      const d={stage:'ready',round,time:0,player:p,history:history.slice(0,index),turn,[p]:{...us},[enemy]:{...them}};
      const trial={duel:d};
      if(!rules.command(trial,{command:'duelMove',value,round}))return null;
      rules.tick(trial,timing.reply);
      takes[value]=d;
      const {lost}=d.history[index];
      return {own:lost[p],foe:lost[enemy],net:lost[enemy]-lost[p],energy:d[p].energy};
    });
    // Build a separate one-pass film only when a row is requested. The
    // source clock and the incoming commands remain untouched.
    function rehearse(value){
      if(!Number.isInteger(value)||!takes[value])return null;
      const take=duelReplay({...takes[value],stage:'verdict'},rules,true);
      take.copyView({angle,rate,lens});
      return take;
    }
    return {us,them,round,available,armed,effort,options,rehearse,links:first.turn.links,move:h.moves[p],foeMove:h.moves[enemy],
      foeArt:h.played?.[enemy],foeEffort:h.precise?2:h.rival?1:0,net:h.lost[enemy]-h.lost[p]};
  }
  return {
    advance,seek,study,history,rehearsal,inspect,copyView,
    toggle(){if(atEnd())seek(firstRound);else paused=!paused},
    speed(){rate=rate===.5?1:rate===1?.25:.5},
    camera(){angle=1-angle;lens=undefined},
    center(){lens=undefined},
    get view(){return {angle,rate,lens}},
    get ended(){return atEnd()},
    get paused(){return paused},
    get current(){
      const f=frames[index],pose=time<timing.impact?f.before:time<timing.reply?f.bind:f.after;
      return Object.assign(pose,{time,rate,paused,revision,angle,lens});
    }
  };
}

// Keep touches on the ruler, controls and study sheet native. A drag in
// the empty field orbits the exchange. Two fingers frame a detail.
function duelInspection(view,track){
  'use strict';
  const points=new Map();
  let held,dragged=false;
  const field=e=>track()&&e.target===view;
  const size=()=>Math.max(290,Math.min(view.clientWidth,view.clientHeight));
  const span=([a,b])=>Math.max(14,Math.hypot(a.x-b.x,a.y-b.y));
  function pan(film,dx,dy,scale){
    const k=5.8*(film.view.lens?.scale||1)/size();
    film.inspect(0,0,scale,-dx*k,dy*k);
  }
  view.addEventListener('pointerdown',e=>{
    dragged=false;
    if(!field(e)||e.button!==0&&e.button!==2||points.size>=2)return;
    held=track();points.set(e.pointerId,{x:e.clientX,y:e.clientY});
    view.setPointerCapture(e.pointerId);
    view.focus({preventScroll:true});
  });
  view.addEventListener('pointermove',e=>{
    const p=points.get(e.pointerId);
    if(!p||held!==track()||!held)return;
    const dx=e.clientX-p.x,dy=e.clientY-p.y;
    if(!dragged&&Math.hypot(dx,dy)<3)return;
    dragged=true;
    const both=points.size>1,before=both?span([...points.values()]):0;
    p.x=e.clientX;p.y=e.clientY;
    if(both)pan(held,dx*.5,dy*.5,before/span([...points.values()]));
    else if(e.shiftKey||e.buttons===2)pan(held,dx,dy,1);
    else held.inspect(-dx*3.46/size(),-dy*2.16/size());
  });
  function release(e){
    if(points.delete(e.pointerId)&&!points.size)held=null;
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])view.addEventListener(type,release);
  view.addEventListener('contextmenu',e=>{if(field(e))e.preventDefault()});
  view.addEventListener('dblclick',e=>{if(field(e))track().center()});
  view.addEventListener('click',e=>{
    if(dragged&&e.target===view&&e.detail)e.stopImmediatePropagation();
    dragged=false;
  },true);
  view.addEventListener('wheel',e=>{
    if(!field(e))return;
    e.preventDefault();
    const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?size():1);
    track().inspect(0,0,Math.exp(Math.max(-.51,Math.min(.51,pixels*(e.ctrlKey?.008:.00133)))));
  },{passive:false});
  return e=>{
    const film=track();
    if(!film||e.target.matches?.('input'))return false;
    const press={KeyW:[0,.08],KeyS:[0,-.08],KeyA:[.112],KeyD:[-.112],
      Equal:[0,0,.89],NumpadAdd:[0,0,.89],Minus:[0,0,1.124],NumpadSubtract:[0,0,1.124]}[e.code];
    if(e.code==='Home')film.center();
    else if(press)film.inspect(...press);
    else return false;
    e.preventDefault();return true;
  };
}
if(typeof module!=='undefined')module.exports={duelReplay,duelMoment};
