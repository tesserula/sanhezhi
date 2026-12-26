// SPDX-License-Identifier: MPL-2.0
// Turn gameplay snapshots into per-soldier posts. Deliberately independent
// of WebGL so both engines can replay the exact same ranks in Node.
function battleActors(units,isTracked=()=>false,fall=()=>{}){
  const ranksFor=typeof module==='undefined'?battleRanks:require('./simulation.js').battleRanks;
  const SCALE=6.2,MAN=1.15;
  function toWorld(sx,sy){return {x:(sx-50)*SCALE,z:(sy-50)*SCALE}}
  function hash(n){const x=Math.sin(n*127.1)*43758.5453;return x-Math.floor(x)}
  function seedFor(u){return hash(u.id.length*7.3+u.id.charCodeAt(0)+u.id.charCodeAt(1)*3.1)*100}

  function layout(u,view){
    const ranks=ranksFor(u),out=[];
    for(let i=0;i<ranks.n;i++){
      const pt=ranks.spot(i),scatter=u.formation==='scatter',rout=u.state==='rout';
      const k=rout?1.5:scatter?.4:view.cav?.07:.116;
      pt[0]+=(hash(i*3.1+view.seed)-.5)*ranks.step*k;
      pt[1]+=(hash(i*5.7+view.seed)-.5)*ranks.pitch*k;
      out.push(pt);
    }
    if(u.formation==='wedge'){
      out.front=[];
      for(let i=0;i<out.length;i++){
        if(out[i-1]?.[2]!==out[i][2]||out[i+1]?.[2]!==out[i][2])out.front.push(i);
      }
    }else out.front=Array.from({length:ranks.cols},(_,i)=>(i+Math.floor(ranks.cols/2))%ranks.cols);
    // Keep a single commander in the centre of the first mounted rank
    // even if a line changes width, or the wedge deploys as a column.
    if(view.cav&&out.length&&out.front[0]!==0){
      const lead=out.front[0],other=out.front.indexOf(0);
      [out[0],out[lead]]=[out[lead],out[0]];
      out.front[0]=0;out.front[other]=lead;
    }
    out.cols=ranks.cols;out.span=ranks.span;out.depth=ranks.depth;out.pitch=ranks.pitch;out.step=ranks.step;
    return out;
  }

  // Keep identities when the simulation removes men. Choose a soldier
  // on the side that took the blow and close his file from behind.
  function removeFallen(view,u,spots,n){
    const actors=view.actors;
    while(actors.length>n){
      let j=actors.length-1,score=-Infinity;
      for(let i=view.leader&&actors.length>1?1:0;i<actors.length;i++){
        const a=actors[i],row=spots[i][2];
        const front=a.foe?.u.id===u.hitFrom;
        const tracked=isTracked(view,u,i);
        const s=(front?6:0)+a.flinch*3+hash(actors.length+23*a.index)-row*.16-(tracked?40:0);
        if(s>score){score=s;j=i}
      }
      const a=actors[j],last=actors.length-1;
      a.live=false;
      if(a.rig)fall(view,a);
      while(j<last){
        let pick=last,best=Infinity;
        for(let i=j+1;i<=last;i++){
          const row=spots[i][2]-spots[j][2];
          if(row>1)break;
          if(row===0&&spots[j][2]<spots[last][2])continue;
          const d=Math.abs(spots[i][0]-spots[j][0]);
          if(d<best){best=d;pick=i}
        }
        actors[j]=actors[pick];j=pick;
      }
      actors.pop();
    }
  }

  // Copy mutable drill snapshots as well as Worker packets. Advance a
  // continuous clock just behind the simulation to remove the 80 ms
  // stop/start cadence. The same sample drives the feet and camera.
  function capture(view,u,at,deploying){
    const q=view.history,last=q[q.length-1];
    if(!deploying&&last&&last.at===at)return;
    if(deploying||last&&last.at>at)q.length=0;
    q.push({at,u:{...u},depth:ranksFor(u).depth});
    if(q.length>16)q.shift();
  }
  function sample(view,at){
    const q=view.history;
    while(q.length>1&&q[1].at<=at+1e-7)q.shift();
    const s=q[0],e=q[1]||s,u=s.u,v=e.u;
    const k=e===s?0:Math.max(0,(at-s.at)/(e.at-s.at));
    const dh=v.heading-u.heading;
    view.heading=u.heading+Math.atan2(Math.sin(dh),Math.cos(dh))*k;
    // Position is the centre. If the last rank vanishes, interpolate
    // the *front* until it is time to remove it in the view as well.
    const offset=(u.engaged||v.engaged)?(e.depth-s.depth)*k/(2*SCALE):0;
    view.x=u.x+(v.x-u.x)*k+Math.cos(view.heading)*offset;
    view.y=u.y+(v.y-u.y)*k+Math.sin(view.heading)*offset;
    view.state=u;
  }

  function gather(view,motion,dt,combatTime,deploying){
    sample(view,combatTime);
    const u=view.state,key=[u.count,u.width,u.formation,u.state==='rout'].join('/');
    const old=view.spots;
    if(key!==view.layoutKey){
      view.spots=layout(u,view);view.layoutKey=key;
      if(old&&old.length>view.spots.length)removeFallen(view,u,old,view.spots.length);
    }
    const spots=view.spots,p=toWorld(view.x,view.y),actors=view.actors;
    const fx=Math.cos(view.heading),fz=Math.sin(view.heading),s=view.seed;
    // The point arrests first. The exposed files on either side filter
    // forward in sequence instead of charging straight through the leader.
    const other=units.get(u.opponent||u.target)?.unit;
    const front=other&&fx*(other.x-view.x)+fz*(other.y-view.y)>0;
    const press=!deploying&&front&&u.state!=='rout'&&(u.engaged||combatTime-u.swingAt<1.1);
    view.contact=deploying?0:Math.min(3.6,Math.max(0,(view.contact||0)+dt*(press?1:-.93)));
    for(let i=0;i<spots.length;i++){
      let a=actors[i];
      if(!a){
        const lead=i===0&&view.leader,scale=MAN*(lead?1.075:.93+.14*hash(i*2.3+s));
        a=actors[i]=motion.body(view.kind,u.side,i,scale,view.faces[i],hash(i*9.7+s)*6.28,lead);
        a.variance=(hash(i*1.7+s)-.5)*.10;
      }
      const pt=spots[i];
      a.slot=i;
      a.castAt=view.commander?.castAt;
      let offset=pt[1];
      if(u.formation==='wedge'&&pt[2]>0&&view.contact){
        const lane=Math.min(3,Math.round(Math.abs(pt[0])/spots.step));
        const t=Math.min(1,Math.max(0,(view.contact-.13-.13*lane-.17*a.seed)/(.64+.46*lane)));
        offset-=Math.min(lane,pt[2])*(spots.pitch-.16)*t*t*(3-2*t);
      }
      motion.set(a,p.x-fz*pt[0]-fx*offset,p.z+fx*pt[0]-fz*offset,view.heading+a.variance,u,deploying);
    }
    const moved=deploying?0:Math.hypot(view.x-view.px,view.y-view.py)*SCALE;
    view.px=view.x;view.py=view.y;
    view.speed+=(moved/Math.max(.001,dt)-view.speed)*Math.min(1,dt*5);
  }
  return {SCALE,toWorld,hash,seedFor,capture,gather};
}
if(typeof module!=='undefined')module.exports={battleActors};
