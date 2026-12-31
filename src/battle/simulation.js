// SPDX-License-Identifier: MPL-2.0
/* The worker and the view use the same footprint. Positions are in metres,
 * local -z is the front. A depleted rank closes from the rear. */
function battleRanks(u){
  const cav=u.type==='cavalry',loose=u.formation==='scatter',wedge=u.formation==='wedge';
  const max=Math.max(1,u.max||u.count||1);
  const cap=Math.min(max,cav?108:280,Math.round((cav?28:72)+Math.sqrt(max)*(cav?2.6:6.4)));
  const n=Math.min(cap,Math.max(0,Math.ceil(u.count)),Math.round(cap*Math.sqrt(Math.max(0,u.count)/max)));
  const pitch=cav?3.15:loose?1.86:1.16;
  const base=cav?1.96:loose?2.05:1.12,width=(u.width||8)*6.2;
  let cols=Math.min(Math.max(n,1),Math.max(3,Math.round(width/base)));
  if(u.formation==='column')cols=Math.min(cols,cav?5:9);
  const step=Math.max(base*.88,Math.min(base*1.28,width/cols));
  let rows=Math.max(1,Math.ceil(n/cols)),starts=null;
  if(wedge){
    starts=[0];
    for(let r=0;starts[r]<n;r++)starts.push(Math.min(n,starts[r]+Math.min(cols,1+2*r)));
    rows=Math.max(1,starts.length-1);
    cols=Math.min(cols,rows*2-1);
  }
  function spot(i){
    const row=wedge?Math.min(Math.floor(Math.sqrt(i)),Math.floor((cols+1)/2)):Math.floor(i/cols);
    let r=row;
    if(wedge)while(starts[r+1]<=i)r++;
    const start=wedge?starts[r]:r*cols,fill=wedge?starts[r+1]-start:Math.min(n-start,cols);
    return [(i-start-(fill-1)/2)*step,(r-(rows-1)/2)*pitch,r];
  }
  return {cap,n,rows,cols,step,pitch,span:cols*step,depth:rows*pitch,spot};
}

function battleContact(kernel){
  'use strict';
  // Geometry is derived, not saved. Work in metres in this module.
  const shapes=new WeakMap();
  function shape(u){
    let s=shapes.get(u);
    if(!s||s.count!==u.count||s.width!==u.width||s.formation!==u.formation){
      const f=battleRanks(u),lower=[];
      const push=(chain,x,y)=>{
        while(chain.length>=2){
          const a=chain[chain.length-2],b=chain[chain.length-1];
          if((b.x-a.x)*(y-a.y)>(b.y-a.y)*(x-a.x)+1e-6)break;
          chain.pop();
        }
        chain.push({x,y});
      };
      // Trace the outside files, including the point of a wedge and
      // an incomplete last rank. Tiny pads handle a single soldier/row.
      let i=0,radius=0;
      for(let row=0;row<f.rows;row++){
        const size=Math.max(1,Math.min(u.formation==='wedge'?1+row*2:f.cols,f.cols,f.n-i));
        const x=(row-(f.rows-1)*.5)*f.pitch,y=(size-1)*f.step*.5+.005;
        const pad=f.rows===1?.005:0;
        push(lower,x-pad,-y);
        if(pad)push(lower,x+pad,-y);
        radius=Math.max(radius,Math.hypot(x,y));i+=size;
      }
      // Local x points backwards. Negating both axes preserves winding.
      const points=lower.concat(lower.slice().reverse().map(p=>({x:p.x,y:-p.y})));
      s={count:u.count,width:u.width,formation:u.formation,points,radius,heading:null};
      shapes.set(u,s);
    }
    if(s.heading!==u.heading){
      s.heading=u.heading;s.c=Math.cos(u.heading);s.s=Math.sin(u.heading);
      for(const p of s.points){p.dx=-s.c*p.x+s.s*p.y;p.dy=-s.s*p.x-s.c*p.y}
      let a=s.points[s.points.length-1];
      for(const b of s.points){
        const x=b.dx-a.dx,y=b.dy-a.dy,len=Math.hypot(x,y);
        b.nx=y/len;b.ny=-x/len;b.len=len;a=b;
      }
    }
    return s;
  }
  // Closest pair of convex hulls, switching to the separating axis
  // of least penetration on overlap. The normal points from a to b.
  function measure(a,b){
    const A=shape(a),B=shape(b);
    const dx=(b.x-a.x)*6.2,dy=(b.y-a.y)*6.2,d=Math.hypot(dx,dy);
    const far=d-A.radius-B.radius;
    let gap=far,nx=dx/(d||1),ny=dy/(d||1);
    if(far<170){
      let sep=-Infinity,ax=0,ay=0,best=Infinity;
      for(let dir=1;dir>=-1;dir-=2){
        const edge=dir===1?A.points:B.points,other=dir===1?B.points:A.points;
        for(const p of edge){
          let min=Infinity;
          for(const q of other){
            const x=dx*dir+q.dx-p.dx,y=dy*dir+q.dy-p.dy;
            const side=x*p.nx+y*p.ny;
            min=Math.min(min,side);
            const t=Math.min(0,Math.max(-p.len,y*p.nx-x*p.ny));
            const vx=x+t*p.ny,vy=y-t*p.nx,e=vx*vx+vy*vy;
            if(e<best){best=e;nx=vx*dir;ny=vy*dir}
          }
          if(min>sep){sep=min;ax=dir*p.nx;ay=dir*p.ny}
        }
      }
      if(sep<=1e-6){gap=sep;nx=ax;ny=ay}
      else{gap=Math.sqrt(best);nx/=gap;ny/=gap}
    }
    const ac=a.type==='cavalry',bc=b.type==='cavalry';
    const af=A.c*nx+A.s*ny,bf=-B.c*nx-B.s*ny;
    const mounted=(ac?Math.abs(af):0)+(bc?Math.abs(bf):0);
    const spears=(a.type==='spear'&&af>.55?1:0)+(b.type==='spear'&&bf>.55?1:0);
    const stop=1.65+.89*mounted+(spears===2?1.46:spears&&(ac||bc)?.82:spears?-.125:0);
    return {gap,nx,ny,stop,af,bf};
  }
  // Only the portion of a rank near the contact line is in reach.
  // Clip both hulls to a shallow band, then intersect their extents
  // along the tangent. This also covers a wedge hitting a long flank.
  function engagedEdge(u,nx,ny,sign){
    const pts=shape(u).points;
    let front=-Infinity,min=Infinity,max=-Infinity;
    for(const p of pts)front=Math.max(front,sign*(p.dx*nx+p.dy*ny));
    const cav=u.type==='cavalry';
    const cut=front-(cav?5.8:u.type==='spear'?2.75:1.76);
    let prev=pts[pts.length-1],d=sign*(prev.dx*nx+prev.dy*ny)-cut;
    let t=prev.dy*nx-prev.dx*ny;
    for(const p of pts){
      const along=sign*(p.dx*nx+p.dy*ny)-cut,side=p.dy*nx-p.dx*ny;
      if(along>=0){min=Math.min(min,side);max=Math.max(max,side)}
      if((along>=0)!==(d>=0)){
        const edge=t+(side-t)*d/(d-along);
        min=Math.min(min,edge);max=Math.max(max,edge);
      }
      d=along;t=side;
    }
    const mid=(u.y*nx-u.x*ny)*6.2,pad=cav?1.06:.58;
    return {min:mid+min-pad,max:mid+max+pad};
  }
  measure.frontage=(a,b,m)=>{
    const left=engagedEdge(a,m.nx,m.ny,1),right=engagedEdge(b,m.nx,m.ny,-1);
    const width=Math.min(left.max,right.max)-Math.max(left.min,right.min);
    const files=Math.max(1,Math.min(battleRanks(a).span,battleRanks(b).span));
    return Math.min(1,Math.sqrt(Math.max(.12,(width+.8)/(.74*files))));
  };
  if(!kernel)return measure;
  // Both engines consume precisely the same footprint, including a
  // partial last row. A formation can turn between a hit and its damage
  // calculation, so refresh the projection for each frontage query.
  const hull=new Float64Array(kernel.memory.buffer,kernel.hull(),6+2*560*5);
  const kind=u=>u.type==='cavalry'?3:u.type==='spear'?1:0;
  function pack(points,offset){
    for(let i=0;i<points.length;i++){
      const p=points[i];
      hull[offset++]=p.dx;hull[offset++]=p.dy;
      hull[offset++]=p.nx;hull[offset++]=p.ny;hull[offset++]=p.len;
    }
    return offset;
  }
  function contact(a,b){
    const A=shape(a),B=shape(b);
    pack(B.points,pack(A.points,6));
    kernel.measure(A.points.length,B.points.length,(b.x-a.x)*6.2,(b.y-a.y)*6.2,
      A.radius,B.radius,A.c,A.s,B.c,B.s,kind(a),kind(b));
    return {gap:hull[0],nx:hull[1],ny:hull[2],stop:hull[3],af:hull[4],bf:hull[5]};
  }
  contact.frontage=(a,b,{nx,ny})=>{
    const A=shape(a),B=shape(b);
    pack(B.points,pack(A.points,6));
    return kernel.frontage(A.points.length,B.points.length,nx,ny,kind(a),kind(b),
      (a.y*nx-a.x*ny)*6.2,(b.y*nx-b.x*ny)*6.2,Math.max(1,Math.min(battleRanks(a).span,battleRanks(b).span)));
  };
  return contact;
}

/* Real-time field battle aligned with a Total War command loop.
 * The Worker owns every mutable value; the browser only sends orders and
 * renders the returned formation state. Coordinates stay on a 0–100 field
 * so campaign saves and the strategic layer keep the same contract. */
function liveBattle(world,officers,factions,finish){
  'use strict';
  const kinds={
    spear:{name:'枪盾兵',short:'枪',speed:5.55,range:2.6,missile:0,attack:1.02,armor:1.22,charge:1.08,mass:1.12},
    sword:{name:'刀盾兵',short:'刀',speed:6.05,range:2.3,missile:0,attack:1.22,armor:1.06,charge:1.18,mass:1},
    archer:{name:'弓兵',short:'弓',speed:5.25,range:2.1,missile:24,attack:.96,armor:.74,charge:.82,mass:.78},
    cavalry:{name:'轻骑兵',short:'骑',speed:10.7,range:3.1,missile:0,attack:1.48,armor:.94,charge:1.92,mass:1.46}
  };
  const ratios=[['spear',.40],['sword',.22],['archer',.23],['cavalry',.15]];
  const formations={
    line:{speed:.92,melee:1.12,missile:.92,front:1.18,turn:1.6},
    column:{speed:1.18,melee:.86,missile:1.22,front:.72,turn:2.2},
    wedge:{speed:1.08,melee:1.04,missile:1.08,front:.9,turn:1.9},
    scatter:{speed:.84,melee:.78,missile:.62,front:.7,turn:2.4}
  };
  const rules=(typeof module==='undefined'?battleRules:require('./rules.js').battleRules)();
  const duel=(typeof module==='undefined'?battleDuel:require('./duel.js').battleDuel)(writeLog,b=>{
    const {chance}=rules.field(b,officers,factions);
    return b.playerSide==='a'?chance:100-chance;
  },world.difficulty);
  let battle=world.battle||null,selected='a0',power;
  const total=side=>battle?.groups?.filter(u=>u.side===side).reduce((n,u)=>n+Math.max(0,u.count),0)||0;
  const alive=side=>battle?.groups?.filter(u=>u.side===side&&u.count>0&&u.state!=='rout')||[];
  const unit=id=>battle?.groups?.find(u=>u.id===id);
  const controlled=u=>u&&u.side===battle?.playerSide;
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const wrap=a=>{while(a>Math.PI)a-=Math.PI*2;while(a<-Math.PI)a+=Math.PI*2;return a};
  // A command is attached to the mounted guard, never a fifth pool of men.
  // Only carry timing across a save. Rebuild the effects from the officer
  // and the position of each formation on every simulation step.
  const tactics={
    breach:{name:'破阵',effect:'近战伤害提高 25%',duration:8},
    guard:{name:'铁壁',effect:'受到的伤害降低 25%',duration:8},
    rally:{name:'整军',effect:'士气恢复 12，疲劳降低 18',duration:0}
  };
  function appoint(side,army,previous){
    const id=army.hero,o=officers[id],war=o?.war??rules.deputy.war,wit=o?.wit??rules.deputy.wit;
    const skill=wit>=85&&wit>=war-2?'guard':war>=88?'breach':'rally';
    const old=previous?.hero===id?previous:null;
    return {hero:id,name:o?.name||(side==='a'?rules.deputy.name:'守城校尉'),unit:side+'3',war,wit,
      skill,title:tactics[skill].name,effect:tactics[skill].effect,duration:tactics[skill].duration,
      radius:12+Math.round(war*.08),cooldown:36-Math.round(wit*.1),
      castAt:old?.castAt??null,readyAt:old?.readyAt??0};
  }
  function muster(){
    const prev=battle.commanders;
    battle.commanders={a:appoint('a',battle.attacker,prev?.a),d:appoint('d',battle.defender,prev?.d)};
    const {attacker:a,defender:d}=battle;
    a.heroName=battle.commanders.a.name;
    d.heroName=battle.commanders.d.name;
    power=rules.strikes(rules.terms(a,d,a.tid,officers,factions));
    updateCommand();
  }
  function updateCommand(){
    for(const side of ['a','d']){
      const c=battle.commanders[side],guard=unit(c.unit);
      c.present=!!guard&&guard.count>0&&guard.state!=='rout';
      c.covered=0;
      c.active=c.present&&c.castAt!=null&&battle.elapsed<c.castAt+c.duration;
      for(const u of battle.groups){
        if(u.side!==side)continue;
        u.led=c.present&&u.count>0&&u.state!=='rout'&&distance(guard,u)<=c.radius;
        if(u.led)c.covered++;
      }
    }
  }
  function invoke(side){
    const c=battle.commanders[side];
    if(battle.phase!=='battle'||!c.present||battle.elapsed<c.readyAt)return false;
    c.castAt=battle.elapsed;c.readyAt=battle.elapsed+c.cooldown;
    c.active=c.duration>0;
    if(c.skill==='rally')for(const u of battle.groups){
      if(u.side!==side||!u.led)continue;
      u.morale=Math.min(100,u.morale+12);u.fatigue=Math.max(0,u.fatigue-18);
      if(u.state==='shaken'&&u.morale>=42)u.state='steady';
    }
    writeLog((side===battle.playerSide?'我军':'敌军')+c.name+'发动「'+c.title+'」，'+c.covered+' 队'+c.effect+'。');
    return true;
  }
  function commandAI(){
    const side=battle.playerSide==='a'?'d':'a',c=battle.commanders[side];
    if(!c.present||battle.elapsed<c.readyAt)return;
    const need=battle.groups.some(u=>{
      if(u.side!==side||!u.led)return false;
      if(c.skill==='rally')return u.morale<52||u.fatigue>34;
      if(c.skill==='guard'&&u.hitAt!=null&&battle.elapsed-u.hitAt<1.6)return true;
      return u.engaged;
    });
    if(need)invoke(side);
  }
  function empowered(u,skill){
    const c=battle.commanders[u.side];
    return u.led&&c.active&&c.skill===skill;
  }
  function defaultHeading(side){return side==='a'?0:Math.PI}
  function defaultWidth(u){
    const n=Math.max(1,u.count||u.max||1);
    if(u.formation==='column')return 2.6;
    if(u.formation==='wedge')return 7.4;
    if(u.formation==='scatter')return clamp(7+Math.sqrt(n)*.12,8,16);
    return clamp(4.1+Math.sqrt(n)*.084,4.4,10);
  }
  let kernel=null,measure=battleContact(),strike=new Float64Array(6);
  const kindCode={spear:1,sword:2,cavalry:3,archer:4};
  function useKernel(instance){
    kernel=instance;
    measure=battleContact(kernel);
    strike=kernel?new Float64Array(kernel.memory.buffer,kernel.strike(),6):new Float64Array(6);
  }
  const gap=(a,b)=>Math.max(0,measure(a,b).gap)/6.2;
  function zone(side){
    return side==='a'?{x0:8,x1:44,y0:12,y1:88}:{x0:56,x1:92,y0:12,y1:88};
  }
  function fieldHeight(terrain,x,y){
    const nx=(x-50)/50,ny=(y-50)/50;
    let h=1.15*Math.sin(nx*2.1)*Math.cos(ny*1.7)+.55*Math.sin(nx*4.4+ny*3.2);
    if(terrain==='pass')h+=7.4*Math.exp(-(((x-28)/16)**2))+6.6*Math.exp(-(((x-74)/17)**2))-1.8*Math.exp(-(((y-50)/22)**2));
    if(terrain==='riverbank'){
      const river=38+Math.sin(y*.11)*6;
      h-=2.4*Math.exp(-(((x-river)/7)**2));
    }
    if(terrain==='woodland')h+=.7*Math.sin(nx*5.2-ny*3.6);
    return h;
  }
  function dress(u){
    if(!Number.isFinite(u.heading))u.heading=defaultHeading(u.side);
    if(!Number.isFinite(u.width)||u.width<2)u.width=defaultWidth(u);
    if(!Number.isFinite(u.ammo))u.ammo=u.type==='archer'?18:0;
    if(!u.state)u.state=u.count>0?'ready':'dead';
    if(!Number.isFinite(u.fatigue))u.fatigue=0;
    if(!Number.isFinite(u.morale))u.morale=70;
    u.pace=u.pace||0;u.runup=u.runup||0;
    u.kickX=u.kickX||0;u.kickY=u.kickY||0;
    u.engaged=!!u.engaged;u.firing=!!u.firing;
    return u;
  }
  function makeGroups(side,n,heroId,morale){
    let left=n;const groups=[];
    ratios.forEach(([type,ratio],i)=>{
      const count=i===ratios.length-1?left:Math.min(left,Math.max(1,Math.round(n*ratio)));
      left-=count;
      const slot=type==='archer'?{x:side==='a'?20:80,y:50}:
        type==='cavalry'?{x:side==='a'?28:72,y:side==='a'?66:34}:
        type==='spear'?{x:side==='a'?26:74,y:43}:{x:side==='a'?26:74,y:57};
      const group={id:side+i,side,type,count,max:count,morale:clamp(morale??70,25,100),
        fatigue:0,formation:type==='cavalry'?'wedge':'line',order:'hold',target:null,
        x:slot.x,y:slot.y,goalX:null,goalY:null,cooldown:0,state:count?'ready':'dead',hero:heroId,
        heading:defaultHeading(side),width:0,ammo:type==='archer'?18:0,engaged:false,firing:false,
        chargeReady:true,pace:0,runup:0,kickX:0,kickY:0};
      group.width=defaultWidth(group);groups.push(group);
    });
    return groups;
  }
  function terrainFor(city){
    const kind=city?.kind||'';
    if(['bank','port','canal','wu','jianye'].includes(kind))return 'riverbank';
    if(['pass','gorge','frontier'].includes(kind))return 'pass';
    if(['plain','dyke'].includes(kind))return 'plain';
    return city?.id%3===0?'riverbank':city?.id%3===1?'woodland':'plain';
  }
  function writeLog(text){
    if(!battle)return;
    battle.log.unshift(text);battle.log.length=Math.min(10,battle.log.length);
  }
  function begin(army,city){
    if(battle)return battle;
    const playerSide=army.f===world.player?'a':city.f===world.player?'d':null;
    if(!playerSide)return null;
    selected=playerSide+'0';
    const seed=rules.draw(world),guard=rules.leader(city);
    // Showing a field must not change the sequence of later marching orders.
    battle={id:'battle-'+(army.mid??++world.sequence),type:'field',phase:'deployment',location:city.id,
      terrain:terrainFor(city),weather:(seed&65535)<65536*.28?'细雨':'晴',elapsed:0,speed:0,selected,playerSide,
      attacker:{...army,units:{...army.units}},
      defender:{cityId:city.id,f:city.f,n:city.troops,hero:guard,morale:city.morale,wall:city.wall},
      volleys:[],groups:[...makeGroups('a',army.n,army.hero,army.morale),...makeGroups('d',city.troops,guard,city.morale)],
      log:['两军在'+city.name+'郊外接触，等待部署。'],seed,think:0};
    world.battle=battle;muster();return battle;
  }
  function restore(){
    battle=world.battle||null;
    if(battle&&!Array.isArray(battle.groups))battle=null;
    if(battle){
      battle.playerSide=battle.playerSide==='d'?'d':'a';
      battle.groups.forEach(dress);
      battle.volleys??=[];
      battle.think??=0;
      battle.seed??=world.seed;
      muster();
      selected=battle.selected||battle.playerSide+'0';world.battle=battle;
    }
  }
  function nearest(u,side,prefer){
    let best=null,score=Infinity;
    for(const v of alive(side)){
      let d=distance(u,v);
      if(prefer==='archer'&&v.type==='archer')d*=.72;
      if(prefer==='weak')d*=.55+v.count/Math.max(1,v.max)*.45;
      if(d<score){score=d;best=v}
    }
    return best;
  }
  function setOrder(u,order){
    u.order=order;
    if(order!=='move')u.goalHeading=null;
    if(order==='rout')u.state='rout';
    else if(u.state==='rout')u.state='shaken';
    if(order!=='charge')u.chargeReady=true;
  }
  function faceToward(u,x,y,dt){
    const want=Math.atan2(y-u.y,x-u.x),delta=wrap(want-u.heading);
    const form=formations[u.formation]||formations.line;
    const f=battleRanks(u),mounted=u.type==='cavalry';
    const rate=Math.min(form.turn,(mounted?15:10)/Math.max(1,Math.hypot(f.depth,f.span)*.5));
    u.heading=wrap(u.heading+clamp(delta,-rate*dt,rate*dt));
  }
  function start(){
    if(!battle||battle.phase!=='deployment')return;
    battle.phase='battle';battle.speed=1;battle.think=0;
    writeLog('战鼓响起，两军依令展开。');
    planAI();
  }
  function place(u,x,y,heading,width){
    const box=zone(u.side);
    u.x=clamp(Number(x)||u.x,box.x0,box.x1);
    u.y=clamp(Number(y)||u.y,box.y0,box.y1);
    if(Number.isFinite(heading))u.heading=heading;
    if(Number.isFinite(width))u.width=clamp(width,2.6,24);
    u.goalX=u.goalY=null;setOrder(u,'hold');
  }
  // Reserve the destination, not the whole path. Friendly files can
  // still pass one another on the march, but two formations cannot
  // be assigned the same resting place. Prefer the shortest separation
  // along a hull normal, including an alternate exit at a map boundary.
  function reservePosts(squad){
    const setup=battle.phase==='deployment';
    const fixed=[],bounds=setup?zone(battle.playerSide):{x0:4,x1:96,y0:8,y1:92};
    const heading=(u,x,y)=>u.goalHeading??(x===u.x&&y===u.y?u.heading:Math.atan2(y-u.y,x-u.x));
    const end=u=>setup||u.order!=='move'||u.goalX==null?u:
      {...u,x:u.goalX,y:u.goalY,heading:heading(u,u.goalX,u.goalY)};
    for(const v of battle.groups)if(controlled(v)&&v.count>0&&!squad.includes(v)&&
      (setup||v.order==='hold'||v.order==='move'))fixed.push(end(v));
    for(const u of squad){
      const spot=end(u),x=spot.x,y=spot.y;
      function free(){
        for(const other of fixed){
          const m=measure(spot,other);
          const margin=1.18+(u.type==='cavalry'?.9*Math.abs(m.af):0)+
            (other.type==='cavalry'?.9*Math.abs(m.bf):0);
          if(m.gap<margin-.001)return {...m,step:(margin-m.gap+.02)/6.2};
        }
        return null;
      }
      const obstruction=free();
      if(obstruction){
        let distance=Infinity,bx=x,by=y;
        // Try both sides, plus tangents if the first exit would put us
        // outside the deployment zone or on top of a third unit.
        for(let i=0;i<12;i++){
          const angle=Math.atan2(obstruction.ny,obstruction.nx)+Math.PI+i*Math.PI/6;
          const advance=Math.cos(angle),across=Math.sin(angle);
          let step=obstruction.step;
          for(let j=0;j<12&&step<distance;j++){
            spot.x=clamp(x+advance*step,bounds.x0,bounds.x1);
            spot.y=clamp(y+across*step,bounds.y0,bounds.y1);
            if(!setup)spot.heading=heading(u,spot.x,spot.y);
            const hit=free();
            if(!hit){
              distance=Math.hypot(spot.x-x,spot.y-y);bx=spot.x;by=spot.y;
              break;
            }
            step+=Math.max(.26,hit.step);
          }
        }
        spot.x=bx;spot.y=by;
        if(!setup){spot.heading=heading(u,bx,by);u.goalX=bx;u.goalY=by}
      }
      fixed.push(spot);
    }
  }
  function move(ids,x,y,heading,width){
    const squad=(ids||[]).map(unit).filter(u=>controlled(u)&&u.count>0&&u.state!=='rout');
    if(!squad.length||!Number.isFinite(x)||!Number.isFinite(y))return;
    const cx=squad.reduce((sum,u)=>sum+u.x,0)/squad.length,cy=squad.reduce((sum,u)=>sum+u.y,0)/squad.length;
    for(const u of squad){
      const goalX=clamp(x+u.x-cx,4,96),goalY=clamp(y+u.y-cy,8,92);
      u.target=null;
      if(battle.phase==='deployment')place(u,goalX,goalY,heading,width);
      else{
        u.goalX=goalX;u.goalY=goalY;
        u.goalHeading=Number.isFinite(heading)?heading:null;
        if(Number.isFinite(width))u.width=clamp(width,2.6,24);
        setOrder(u,'move');
      }
    }
    reservePosts(squad);
  }
  function attack(ids,target){
    const t=unit(target);if(!t||t.side===battle.playerSide||t.count<=0)return;
    for(const id of ids||[]){
      const u=unit(id);if(!u||u.side!==battle.playerSide||u.count<=0||u.state==='rout')continue;
      u.target=t.id;u.goalX=u.goalY=null;setOrder(u,'attack');
    }
  }
  function finishBattle(result){
    if(!battle)return;
    const current=battle;finish(current,result);battle=null;world.battle=null;
  }
  function retreat(){
    if(!battle)return;
    writeLog('主将下令撤军，部队开始脱离战场。');
    finishBattle({winner:battle.playerSide==='a'?'defender':'attacker',reason:'retreat',
      attackerRemaining:total('a'),defenderRemaining:total('d')});
  }
  function autoResolve(reason='auto'){
    if(!battle)return;
    const stats=rules.field(battle,officers,factions),a=total('a'),d=total('d');
    const result=rules.resolve(stats,battle.seed,a,d);
    result.reason=reason;
    // Distribute only the additional casualties, never respawn a dead or
    // routed formation. Take integer remainders from the last active rank.
    function deduct(side,ready,lost){
      for(const u of alive(side)){
        const count=u.count,n=Math.round(lost*count/ready);
        ready-=count;lost-=n;u.count-=n;
        if(!u.count)u.state='dead';
      }
    }
    deduct('a',stats.ac,a-result.attackerRemaining);
    deduct('d',stats.dc,d-result.defenderRemaining);
    finishBattle(result);
  }
  function command(m){
    if(!battle)return false;
    if(m.command==='duel'||duel.active(battle))return duel.command(battle,m);
    const ids=Array.isArray(m.ids)?m.ids:[m.id||selected];
    if(m.command==='select'){
      const u=unit(m.id);
      if(controlled(u)){selected=u.id;battle.selected=selected}
      return true;
    }
    if(m.command==='start'){start();return true}
    if(m.command==='speed'){
      const value=Number(m.value);if([0,.5,1,2,4].includes(value))battle.speed=value;return true;
    }
    if(m.command==='move'){move(ids,m.x,m.y,m.heading,m.width);updateCommand();return true}
    if(m.command==='tactic')return invoke(battle.playerSide);
    if(m.command==='attack'){attack(ids,m.target);return true}
    if(m.command==='formation'){
      if(['line','column','wedge','scatter'].includes(m.value)){
        const squad=ids.map(unit).filter(u=>controlled(u)&&u.count>0&&u.state!=='rout');
        for(const u of squad){u.formation=m.value;u.width=defaultWidth(u)}
        reservePosts(battle.phase==='deployment'?squad:squad.filter(u=>u.order==='move'));
        updateCommand();
      }
      return true;
    }
    if(m.command==='charge'){
      const t=unit(m.target);for(const id of ids){
        const u=unit(id);if(u&&u.side===battle.playerSide&&u.count>0&&u.state!=='rout'){
          u.target=t&&t.side!==battle.playerSide?t.id:nearest(u,battle.playerSide==='a'?'d':'a')?.id||null;
          u.goalX=u.goalY=null;setOrder(u,'charge');
        }
      }
      return true;
    }
    if(m.command==='hold'){for(const id of ids){const u=unit(id);if(controlled(u)&&u.state!=='rout'){setOrder(u,'hold');u.target=null;u.goalX=u.goalY=null}}return true}
    if(m.command==='retreat'){retreat();return true}
    if(m.command==='auto'){autoResolve();return true}
    return false;
  }
  function planAI(){
    if(!battle)return;
    duel.invite(battle);
    const ai=battle.playerSide==='a'?'d':'a',foe=battle.playerSide;
    const friends=battle.groups.filter(u=>u.side===ai&&u.count>0&&u.state!=='rout');
    const spears=friends.filter(u=>u.type==='spear'||u.type==='sword');
    for(const u of friends){
      if(u.morale<26){setOrder(u,'rout');u.target=null;continue}
      if(u.type==='archer'&&u.ammo>0){
        const t=nearest(u,foe);u.target=t?.id||null;
        if(t&&gap(u,t)<kinds.archer.missile*.42){
          const away=Math.atan2(u.y-t.y,u.x-t.x);
          u.goalX=clamp(u.x+Math.cos(away)*8,6,94);u.goalY=clamp(u.y+Math.sin(away)*8,10,90);
          setOrder(u,'move');
        }else setOrder(u,'attack');
        continue;
      }
      if(u.type==='cavalry'){
        const prey=nearest(u,foe,'archer')||nearest(u,foe,'weak');
        u.target=prey?.id||null;
        if(prey){
          const flank=prey.y<50?prey.y-10:prey.y+10;
          // Commit to the charge before arriving at the flank waypoint.
          // Its distance from the target can be as high as sqrt(8²+10²).
          if(gap(u,prey)>13.5){u.goalX=clamp(prey.x+(ai==='a'?-8:8),6,94);u.goalY=clamp(flank,10,90);setOrder(u,'move')}
          else setOrder(u,'charge');
        }
        continue;
      }
      const t=nearest(u,foe);u.target=t?.id||null;
      if(u.type==='spear'&&spears.length>1&&battle.elapsed<6){setOrder(u,'hold');continue}
      if(t&&gap(u,t)>18){
        u.goalX=clamp(t.x+(ai==='a'?-6:6),6,94);u.goalY=clamp(u.y*.35+t.y*.65,12,88);setOrder(u,'move');
      }else setOrder(u,t?'attack':'hold');
    }
  }
  const startPoint=new WeakMap();
  function moveUnit(u,dt){
    if(u.count<=0)return;
    const engaged=u.engaged;
    u.engaged=false;u.firing=false;u.opponent=null;
    u.cooldown=Math.max(0,(u.cooldown||0)-dt);
    let pos=startPoint.get(u);
    if(!pos){pos={};startPoint.set(u,pos)}
    pos.x=u.x;pos.y=u.y;
    // A hit changes momentum in world space. Decay it even if the
    // formation is standing its ground or has since turned to flee.
    const fade=Math.exp(-dt*7);
    u.x+=u.kickX*(1-fade)/(7*6.2);u.y+=u.kickY*(1-fade)/(7*6.2);
    u.kickX*=fade;u.kickY*=fade;
    const rout=u.state==='rout'||u.order==='rout',mounted=u.type==='cavalry';
    const target=unit(u.target);
    if((u.order==='attack'||u.order==='charge')&&(!target||target.count<=0||target.state==='rout')){
      u.target=nearest(u,u.side==='a'?'d':'a')?.id||null;
    }
    const next=unit(u.target),charge=u.order==='charge';
    let tx=u.goalX,ty=u.goalY,travel=Infinity,stop=false;
    if(rout){
      tx=u.side==='a'?3:97;ty=u.y;
      if(u.morale<48)u.morale=Math.min(48,u.morale+dt*1.1);
      else if(u.x<=5||u.x>=95){u.state='steady';setOrder(u,'hold')}
    }else if(next&&u.order!=='move'&&u.order!=='hold'){
      const m=measure(u,next),range=u.ammo&&!charge?kinds[u.type].missile:0;
      stop=range>0&&m.gap<range*6.2&&m.gap>(kinds[u.type].range+1.4)*6.2;
      travel=Math.max(0,m.gap-m.stop);
      tx=next.x;ty=next.y;
    }
    if(tx==null||u.order==='hold'||stop){
      u.pace=Math.max(0,u.pace-dt*(mounted?12:9));
      u.runup=0;
      if(!stop&&!engaged&&u.pace>0){
        u.x=clamp(u.x+Math.cos(u.heading)*u.pace*dt/6.2,3,97);
        u.y=clamp(u.y+Math.sin(u.heading)*u.pace*dt/6.2,6,94);
      }
      return;
    }
    const dx=tx-u.x,dy=ty-u.y,len=Math.hypot(dx,dy);
    if(len>1e-6)faceToward(u,tx,ty,dt);
    const form=formations[u.formation]||formations.line;
    const wet=battle.weather==='细雨'?.91:1;
    const top=kinds[u.type].speed*form.speed*(charge?1.36:rout?1.13:1)*wet*Math.max(.55,1-u.fatigue/160);
    const along=len>0?clamp((dx*Math.cos(u.heading)+dy*Math.sin(u.heading))/len,0,1):0;
    const accel=mounted?5.6:6.6,brake=mounted?13:10;
    const remaining=Math.min(len*6.2,travel);
    // Riders need room to wheel. A charge carries momentum all the
    // way to contact, an ordinary approach decelerates into guard.
    const turn=mounted?along*along:.24+.76*along;
    const aim=top*turn;
    const speed=charge&&travel>0?aim:Math.min(aim,Math.sqrt(2*brake*remaining));
    u.pace+=clamp(speed-u.pace,-brake*dt,accel*dt);
    const metres=Math.min(remaining,u.pace*dt*(mounted?along:1));
    if(len>1e-6&&metres>1e-7){
      const step=metres/6.2;
      u.x=clamp(u.x+dx/len*step,3,97);u.y=clamp(u.y+dy/len*step,6,94);
      u.fatigue=Math.min(100,u.fatigue+(charge?2.4:rout?1.6:1.15)*dt);
    }
    if(engaged||along<.7||u.pace<.5)u.runup=0;
    else u.runup=Math.min(40,u.runup+metres);
    if(u.runup>(mounted?10:4))u.chargeReady=true;
    if(u.order==='move'&&Math.hypot(tx-u.x,ty-u.y)<1e-5){
      u.x=tx;u.y=ty;u.pace=0;
      if(u.goalHeading!=null){
        const delta=wrap(u.goalHeading-u.heading);
        if(Math.abs(delta)>form.turn*dt){u.heading=wrap(u.heading+Math.sign(delta)*form.turn*dt);return}
        u.heading=u.goalHeading;
      }
      u.goalX=null;u.goalY=null;setOrder(u,'hold');
    }
  }

  function resolveContacts(dt){
    // In a crowded crossing, project out only the closing component.
    // This lets a march slide along a rank or withdraw from it.
    const groups=battle.groups;
    for(let pass=0;pass<3;pass++){
      let corrected=false;
      for(let i=0;i<groups.length;i++){
        const a=groups[i];if(a.count<=0||a.state==='rout')continue;
        for(let j=i+1;j<groups.length;j++){
          const b=groups[j];
          if(a.side===b.side||b.count<=0||b.state==='rout')continue;
          const m=measure(a,b),depth=m.stop-m.gap;
          if(depth<.001)continue;
          const pa=startPoint.get(a),pb=startPoint.get(b);
          const va=Math.max(0,(a.x-pa.x)*m.nx+(a.y-pa.y)*m.ny);
          const vb=Math.max(0,(pb.x-b.x)*m.nx+(pb.y-b.y)*m.ny);
          const w=va+vb>.00001?va/(va+vb):kinds[b.type].mass/(kinds[a.type].mass+kinds[b.type].mass);
          // Never fling a group across the field after a mid-fight
          // formation change. Local bodies absorb the remaining error.
          const step=Math.min(depth,dt*7)/6.2;
          a.x-=m.nx*step*w;a.y-=m.ny*step*w;
          b.x+=m.nx*step*(1-w);b.y+=m.ny*step*(1-w);
          corrected=true;
        }
      }
      if(!corrected)break;
    }
  }
  function aspect(attacker,defender){
    const incoming=Math.atan2(attacker.y-defender.y,attacker.x-defender.x);
    const facing=wrap(incoming-defender.heading);
    const abs=Math.abs(facing);
    if(abs>2.2)return 'rear';
    if(abs>1.15)return 'flank';
    return 'front';
  }
  function hurt(u,v,lost,shock){
    if(lost<=0||v.count<=0)return;
    if(empowered(v,'guard'))lost*=.75;
    lost=Math.max(1,Math.min(v.count,Math.round(lost)));
    v.hitAt=battle.elapsed;v.hitFrom=u.id;
    // Attrition removes a file at the back. Keep the occupied front
    // fixed when a whole row disappears during contact.
    const front=v.engaged?battleRanks(v).depth:0;
    v.count-=lost;
    if(front&&v.count>0){
      const close=(front-battleRanks(v).depth)/12.4;
      v.x+=Math.cos(v.heading)*close;v.y+=Math.sin(v.heading)*close;
    }
    v.morale=Math.max(0,v.morale-(lost/Math.max(1,v.max)*26+shock)*(v.led?.8:1));
    v.fatigue=Math.min(100,v.fatigue+1.4);
    u.morale=Math.max(0,u.morale-lost/Math.max(1,v.max)*3);
    if(v.count<=0){
      v.count=0;v.state='dead';v.target=null;v.engaged=false;
      writeLog((u.side===battle.playerSide?'我军':'敌军')+'击溃了'+kinds[v.type].name+'。');
    }else if(v.state==='rout')return;
    else if(v.morale<24&&v.count<v.max*.78){
      setOrder(v,'rout');v.target=null;
      writeLog((v.side===battle.playerSide?'我军':'敌军')+kinds[v.type].name+'士气崩溃，开始溃退。');
    }else if(v.morale<42)v.state='shaken';
    else v.state='steady';
    const c=battle.commanders[v.side];
    if(c.present&&v.id===c.unit&&(v.count<=0||v.state==='rout')){
      updateCommand();
      writeLog((v.side===battle.playerSide?'我军':'敌军')+c.name+'的亲骑溃散，军令中断。');
    }
  }
  function shoot(u,v,dt){
    if(u.type!=='archer'||u.order==='charge'||u.ammo<=0||u.count<=0||v.count<=0)return false;
    const dist=gap(u,v);if(dist>kinds.archer.missile||dist<1.2)return false;
    u.firing=true;u.opponent=v.id;faceToward(u,v.x,v.y,dt);
    if(u.drawAt==null||u.mark!==v.id){
      u.mark=v.id;u.drawAt=battle.elapsed;u.releaseAt=u.drawAt+1.55*.69;
    }
    if(battle.elapsed+1e-7<u.releaseAt)return true;
    u.ammo=Math.max(0,u.ammo-1);
    u.loosedAt=u.releaseAt;u.releaseAt+=1.55;
    // Time of flight belongs to the saved simulation. Only the rendered
    // shafts are transient. Predict the lead once, then never steer a shot.
    const travel=clamp(distance(u,v)*6.2/62,.24,3.4);
    const lead=v.pace*travel/6.2;
    const x=v.x+Math.cos(v.heading)*lead,y=v.y+Math.sin(v.heading)*lead;
    const form=formations[v.formation]||formations.line;
    const weather=battle.weather==='细雨'?.82:1;
    const height=fieldHeight(battle.terrain,u.x,u.y)-fieldHeight(battle.terrain,v.x,v.y);
    let damage;
    if(kernel){
      damage=kernel.volley(kinds.archer.attack,u.count,u.morale,weather,power[u.side],
        form.missile,+(v.formation==='scatter'),height,kinds[v.type].armor);
    }else{
      damage=kinds.archer.attack*(u.count/100)*Math.max(.28,u.morale/100)*weather*power[u.side];
      damage*=form.missile*(v.formation==='scatter'?.7:1)*(1+clamp(height,-2,3)*.04);
      damage*=Math.max(.5,1-kinds[v.type].armor*.16);
      damage*=2.4;
    }
    battle.volleys.push({from:u.id,to:v.id,x,y,at:u.loosedAt+travel,
      damage,shock:v.formation==='column'?.8:.35});
    return true;
  }
  function landArrows(){
    const shots=battle.volleys;
    let n=0;
    for(const shot of shots){
      if(shot.at>battle.elapsed){shots[n++]=shot;continue}
      const u=unit(shot.from),v=unit(shot.to);
      if(!u||!v||v.count<=0)continue;
      const f=battleRanks(v),dx=(shot.x-v.x)*6.2,dy=(shot.y-v.y)*6.2;
      const c=Math.cos(v.heading),s=Math.sin(v.heading);
      const off=Math.max(Math.abs(dx*c+dy*s)-f.depth*.52,Math.abs(dy*c-dx*s)-f.span*.52);
      const coverage=clamp(1-off/7,0,1);
      if(coverage>0)hurt(u,v,shot.damage*coverage,shot.shock*coverage);
    }
    shots.length=n;
  }
  // A forward spear can land the first point while the shorter blade
  // is still closing. At close quarters its bearer braces the shield.
  function reaches(u,m){
    return m.gap<=m.stop+.18||u.type==='spear'&&m.af>.58&&m.gap<=3.22;
  }
  function hit(u,v,dt){
    if(u.count<=0||v.count<=0||u.state==='rout')return;
    if(u.order!=='move'&&shoot(u,v,dt))return;
    const m=measure(u,v);
    // A retreat or a lateral move retains its heading. Otherwise the
    // auto-counter turns the formation back into its pursuer every step.
    if(u.order==='move'&&((u.goalX-u.x)*m.nx+(u.goalY-u.y)*m.ny)<.01)return;
    if(!reaches(u,m))return;
    u.engaged=true;v.engaged=true;u.opponent=v.id;v.opponent??=u.id;
    if(u.order==='hold')faceToward(u,v.x,v.y,dt);
    // Entering range starts the stroke. A thrust laid in during a
    // charge, or men already pressed together, have no extra wind-up.
    if(u.contactWith!==v.id||battle.elapsed-u.contactAt>.21){
      const set=u.type!=='archer'&&((u.order==='charge'&&u.runup>2)||
        (u.pace<.4&&v.pace<.4)||m.gap<m.stop-.24);
      const prepare=u.type==='archer'?.57:u.type==='spear'?.082:u.type==='cavalry'?.155:.235;
      u.readyAt=battle.elapsed+(set?0:prepare);
    }
    u.contactAt=battle.elapsed;u.contactWith=v.id;
    if(u.cooldown>1e-7||battle.elapsed<u.readyAt-1e-7)return;
    u.cooldown=u.order==='charge'?.82:.9;
    u.swingAt=battle.elapsed;
    const kind=kinds[u.type],form=formations[u.formation]||formations.line;
    const side=aspect(u,v);
    const high=fieldHeight(battle.terrain,u.x,u.y)-fieldHeight(battle.terrain,v.x,v.y);
    const frontage=measure.frontage(u,v,m);
    if(kernel){
      kernel.melee(kindCode[u.type],kindCode[v.type],side==='rear'?2:side==='flank'?1:0,
        +(v.formation==='line'),+(v.formation==='scatter'),kind.attack,u.count,u.morale,u.fatigue,
        form.melee,form.front,power[u.side],kinds[v.type].armor,high,frontage,+empowered(u,'breach'),
        +(u.order==='charge'&&u.chargeReady),u.pace,u.runup,m.af,v.pace,kind.charge,kind.mass,kinds[v.type].mass);
    }else jsStrike(u,v,m,kind,form,side,high,frontage);
    // Only this layer mutates the save, advances cooldowns and emits events.
    if(strike[2]>0){
      const [,,momentum,force,push,recoil]=strike;
      v.morale=Math.max(0,v.morale-(u.type==='cavalry'?9:4)*force*(v.led?.8:1));
      v.kickX+=m.nx*push;v.kickY+=m.ny*push;
      u.kickX-=m.nx*recoil;u.kickY-=m.ny*recoil;
      u.impactAt=v.impactAt=battle.elapsed;u.impactPower=momentum;v.impactPower=force;
      u.chargeReady=false;
    }
    u.pace=0;u.runup=0;
    hurt(u,v,strike[0],strike[1]);
  }
  function jsStrike(u,v,m,kind,form,side,high,frontage){
    const morale=Math.max(.25,u.morale/100),fatigue=Math.max(.45,1-u.fatigue/180);
    const flank=side==='rear'?1.55:side==='flank'?1.28:1;
    let damage=kind.attack*(u.count/100)*morale*fatigue*form.melee*form.front*flank*power[u.side];
    damage*=Math.max(.48,1-kinds[v.type].armor*.2)*(1+clamp(high,-2.5,3.5)*.035);
    damage*=frontage;
    if(empowered(u,'breach'))damage*=1.25;
    const cav=u.type==='cavalry',brace=side==='front'&&v.formation==='line'&&v.type==='spear'&&v.pace<2;
    const momentum=clamp(u.pace/(cav?13:6.4),0,1)*clamp(u.runup/(cav?14:5),0,1)*Math.max(0,m.af);
    strike[2]=0;
    if(u.order==='charge'&&u.chargeReady&&momentum>.12){
      const force=momentum*(brace?.2:1);
      damage*=1+(kind.charge-1)*force;
      strike[2]=momentum;strike[3]=force;
      strike[4]=force*kind.mass/kinds[v.type].mass*(cav?3.6:1.7);
      strike[5]=(brace?3.2:.72)*momentum;
    }
    if(u.type==='spear'&&v.type==='cavalry')damage*=1.62;
    if(u.type==='cavalry'&&(v.type==='archer'||v.formation==='scatter'))damage*=1.32;
    if(u.type==='sword'&&v.type==='spear'&&side!=='front')damage*=1.18;
    if(v.formation==='line'&&side==='front'&&v.type==='spear')damage*=.86;
    strike[0]=damage*2.1;
    strike[1]=side==='rear'?2.4:side==='flank'?1.3:.4;
  }
  function broken(side){
    const units=battle.groups.filter(u=>u.side===side);
    return units.length&&units.every(u=>u.count<=0||u.state==='rout');
  }
  function simulate(dt){
    battle.think-=dt;if(battle.think<=0){planAI();battle.think=.85}
    for(const u of battle.groups)moveUnit(u,dt);
    resolveContacts(dt);
    landArrows();
    updateCommand();
    for(const u of battle.groups){
      if(u.count<=0||u.state==='rout')continue;
      const t=unit(u.target),enemy=u.side==='a'?'d':'a';
      const touching=v=>reaches(u,measure(u,v));
      const near=t&&t.count>0&&t.state!=='rout'&&touching(t)?t:alive(enemy).find(touching);
      if(near)hit(u,near,dt);
      else if(t&&t.count>0&&t.state!=='rout'&&u.order!=='move')hit(u,t,dt);
      else if(u.type==='archer'&&u.order!=='move'){
        const mark=nearest(u,enemy);if(mark)shoot(u,mark,dt);
      }
    }
    for(const u of battle.groups){
      if(!u.firing)u.drawAt=null;
      if(u.count<=0||u.state==='rout'||u.engaged||u.firing)continue;
      u.fatigue=Math.max(0,u.fatigue-dt*1.4);
      const winner=battle.duel?.winner;
      const penalty=winner&&winner!=='draw'&&winner!==u.side?duel.morale:0;
      const rest=Math.min(88,(u.side==='a'?battle.attacker:battle.defender).morale??70)-penalty;
      if(u.morale<rest)u.morale=Math.min(rest,u.morale+dt*.55);
    }
    battle.elapsed+=dt;
    updateCommand();commandAI();
    const a=broken('a'),d=broken('d');
    if(a||d){
      // A broken attacking army cannot occupy the city, even on a mutual rout.
      finishBattle({winner:a?'defender':'attacker',reason:'break',attackerRemaining:total('a'),defenderRemaining:total('d')});
    }else if(battle.elapsed>=240)autoResolve('stale');
  }
  function tick(seconds){
    if(duel.active(battle))return duel.tick(battle,seconds);
    if(!battle||battle.phase!=='battle'||battle.speed<=0)return false;
    let remaining=Math.min(3,Math.max(0,seconds))*battle.speed;
    while(remaining>1e-9&&battle){const dt=Math.min(1/30,remaining);simulate(dt);remaining-=dt}
    return true;
  }
  return {begin,restore,command,tick,useKernel,tacticName:id=>appoint('a',{hero:id}).title,get current(){return battle},total};
}
if(typeof module!=='undefined')module.exports={liveBattle,battleRanks,battleContact};
