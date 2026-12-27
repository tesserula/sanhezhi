// SPDX-License-Identifier: MPL-2.0
/* Real-time field armies. Positions are sampled from the same gate-to-gate
 * polylines as the road renderer. Distances on the map are in kilometres.
 * Each column instantiates one model per representative, not per soldier. */
(function(root,T){
  'use strict';
  const {Batch}=HanArt;
  const {clamp}=HanWorld;
  const capacity=60;
  function footman(){
    const b=new Batch(),iron=0x414450,leather=0x4d3325,bronze=0xce9746,shirt=0xeeeeee;
    for(const sign of [-1,1]){
      const x=sign*.134;
      b.box(x,0,.036,.172,.136,.317,0x2b211e);
      b.post(x,.12,0,.089,.39,0x54402f,6,.102);
      b.post(x,.49,0,.115,.376,0x53505b,6,.117);
      b.post(x,.42,0,.109,.046,bronze,6);
      b.beam([x*2.04,1.403,0],[x*2.57,1.09,.038],.091,shirt,7,.072);
      b.beam([x*2.57,1.09,.038],[x*2.4,.939,.201],.069,leather,0,.047);
      b.box(x*2.4,.867,.153,.114,.126,.121,0xc28252);
      b.post(x*2.03,1.31,0,.166,.168,iron,6,.116);
    }
    b.post(0,.67,0,.347,.37,shirt,8,.248,7);
    b.post(0,.92,0,.24,.49,iron,8,.311);
    b.post(0,1.02,0,.273,.076,leather,8);
    b.box(0,1.023,.244,.141,.083,.043,bronze);
    for(let i=0;i<3;i++)b.box(0,1.119+i*.079,.254,.34,.022,.04,0xa69778);
    b.post(0,1.407,0,.26,.088,shirt,8,.193,7);
    b.post(0,1.474,.025,.128,.133,0xb5714c,6);
    b.post(0,1.543,.035,.103,.208,0xc78b60,7,.163);
    b.post(0,1.687,.007,.195,.19,iron,8,.067);
    b.post(0,1.676,.007,.218,.061,bronze,8,.205);
    b.post(0,1.864,0,.037,.16,shirt,5,.081,7);
    // Spear, point and a leather-faced round shield carried on the left.
    b.post(.33,.23,.21,.027,2.38,leather,5);
    b.post(.33,2.56,.21,.068,.34,0xb7c4c2,5,0);
    b.post(.33,2.41,.21,.052,.17,shirt,5,.04,7);
    b.beam([-.38,1.04,.14],[-.48,1.04,.22],.37,bronze);
    b.beam([-.48,1.04,.22],[-.5,1.04,.24],.331,shirt,7);
    b.beam([-.5,1.04,.24],[-.54,1.04,.28],.09,bronze);
    return b.geometry();
  }

  function miniature(){
    const b=new Batch();
    for(const k of [-1,1])b.box(.14*k,0,0,.21,.73,.25,0x3a291b);
    b.post(0,.55,0,.45,1,0xffffff,6,.36,7);
    b.post(0,1.47,0,.29,.39,0x514a41,6,.15);
    b.post(0,1.73,0,.31,.09,0xffc261,6,.29);
    b.post(.36,.49,.17,.04,1.92,0xe4ba78,4);
    return b.geometry();
  }
  function armor(color,clock,aboard){
    const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
    mat.onBeforeCompile=shader=>{
      shader.uniforms.tint={value:new T.Color(color).multiplyScalar(1.62)};
      shader.uniforms.beat=clock;
      shader.uniforms.march={value:aboard?0:1};
      shader.vertexShader='attribute vec3 surface; attribute float gait; uniform vec3 tint; uniform float beat,march;\n'+
        shader.vertexShader.replace('#include <color_vertex>',`
          #include <color_vertex>
          if(surface.z>6.5)vColor.rgb*=tint;
        `).replace('#include <begin_vertex>',`
          #include <begin_vertex>
          float a=beat+gait;
          float step=sin(a)*march;
          if(position.y<.735&&abs(position.x)<.27){
            float weight=1.-smoothstep(.04,.74,position.y);
            transformed.z+=weight*.36*step*sign(position.x);
            transformed.y+=weight*.135*max(0.,cos(a)*sign(position.x))*march;
          }
          transformed.y+=.045*abs(step)*smoothstep(.15,.73,position.y);
          if(position.x>.298)transformed.z-=step*.075;
          if(position.x<-.298)transformed.z+=step*.075;
          transformed.z+=.052*max(0.,position.y-.87);
        `);
    };
    return mat;
  }
  function install(ctx){
    const {scene,geo,container,view}=ctx;
    const active=new Map(),materials=new Map(),beat={value:0},helper=new T.Object3D();
    let detailed,simple,shadow,shade,pole;
    function prepare(){
      if(detailed)return;
      ctx.standards??=HanTraffic.standards(ctx);
      detailed=footman();simple=miniature();
      const gait=new T.InstancedBufferAttribute(Float32Array.from({length:capacity},(_,i)=>i*.91),1);
      for(const model of [simple,detailed])model.setAttribute('gait',gait);
      shadow=new T.CircleGeometry(.51,10);shadow.rotateX(-Math.PI/2);
      shade=new T.MeshBasicMaterial({color:0x22160a,transparent:true,opacity:.47,depthWrite:false});
      const mast=new Batch();
      mast.post(0,0,0,.069,5.7,0x805020,6,.05);
      mast.post(0,5.67,0,.164,.42,0xffcd78,6,0);
      pole=mast.geometry();
    }
    function create(m){
      prepare();
      const group=new T.Group(),deck=new T.Group(),staff=new T.Group();
      const faction=ctx.game.factions[m.f];
      group.name=faction.lord+'军 · '+m.n+' 人';
      scene.add(group);group.add(deck);deck.add(staff);
      if(!materials.has(m.f))materials.set(m.f,[armor(faction.color,beat,false),armor(faction.color,beat,true)]);
      const men=new T.InstancedMesh(simple,materials.get(m.f)[0],capacity);
      const feet=new T.InstancedMesh(shadow,shade,capacity);
      for(const obj of [men,feet]){
        obj.instanceMatrix.setUsage(T.DynamicDrawUsage);obj.frustumCulled=false;deck.add(obj);
      }
      const ferry=ctx.ships.mesh('transport');deck.add(ferry);
      staff.add(new T.Mesh(pole,ctx.mat));
      const flag=ctx.standards.make([{x:0,y:5.62,z:0,w:3.95,h:2.79,id:m.from}],staff);
      flag.change(ctx.game,m.f);
      const tag=document.createElement('button');
      tag.dataset.live='column:'+m.mid;tag.className='march-pin f'+m.f;
      tag.title=faction.lord+'军 · '+ctx.game.cities[m.from].name+' → '+ctx.game.cities[m.to].name+' · 查看行军';
      tag.innerHTML='<i>'+faction.name+'</i><b>'+m.n.toLocaleString('en-US')+'</b><span></span>';
      container.append(tag);
      const line=geo.track(m.from,m.to);
      function dispose(){
        tag.remove();group.removeFromParent();men.dispose();feet.dispose();flag.mesh.geometry.dispose();
      }
      return {group,deck,men,feet,ferry,staff,tag,dispose,line};
    }
    function place(mesh,i,x,y,z,angle,scale){
      helper.position.set(x,y,z);
      helper.rotation.y=angle;helper.scale.setScalar(scale);helper.updateMatrix();
      mesh.setMatrixAt(i,helper.matrix);
    }
    function draw(unit,m,p,following,lane){
      const {line,group,deck,men,feet,staff,ferry,tag}=unit;
      const {w,h}=ctx.size(),zoom=view.width;
      const at=ctx.project(p.x,p.y,p.z);
      if(at.distance<=ctx.cam.near||at.x< -70||at.x>w+70||at.y< -90||at.y>h+90){
        group.visible=false;tag.hidden=true;return;
      }
      const distant=zoom>1100,close=zoom<.72;
      const size=Math.max(.001,(p.sailing?(distant?1.76:3.37):distant?3.45:close?2:6.6)/at.scale);
      const sign=line.a===m.from?1:-1,heading=p.angle+(sign<0?Math.PI:0);
      const crossing=zoom<4&&line.bridges.find(b=>Math.abs(p.s-b.s)<b.span*.5+.0095);
      const sailing=p.sailing||!!crossing?.ferry;
      const files=sailing?2:distant?2:m.n>=5500&&zoom<4?5:3;
      const rows=sailing?4:distant?3:clamp(4+Math.floor(m.n/1100),5,close?12:8);
      const gap=1.57*size;
      // Keep the centre of the formation on the timed route. At a gate,
      // spread the front ranks forward instead of stacking men in the wall.
      const length=(rows-1)*gap;
      const centre=clamp(p.s,length*.5,Math.max(length*.5,line.total-length*.5));
      men.geometry=close?detailed:simple;
      group.position.set(p.x,p.y,p.z);group.visible=true;
      deck.rotation.set(0,0,0);deck.position.y=0;unit.voyage=null;
      men.material=materials.get(m.f)[+sailing];
      for(const mesh of [men,...staff.children]){
        if(sailing)ctx.mirror.vessel?.(mesh);else mesh.layers.set(0);
      }
      men.count=feet.count=rows*files;
      ferry.visible=sailing;
      if(sailing){
        // The empty water between the banks lies below the elevation
        // grid. Keep the deck, shadows, men and standard on one transform.
        const river=p.sailing?null:geo.river(p.x,p.z);
        const cut=river?HanWorld.smooth(0,.006,river.width*.5-river.distance)*geo.exaggeration*.00188:0;
        unit.voyage={y:-cut,heading,size,phase:m.mid*.83,sea:p.sailing};
        ferry.geometry=ctx.ships.geometry('transport',zoom<1.1,!ctx.game.speed);
        ferry.position.set(0,0,0);ferry.rotation.y=heading;ferry.scale.setScalar(size);
      }
      for(let r=0;r<rows;r++){
        const off=(.5*(rows-1)-r)*gap;
        const a=sailing?{x:p.x+Math.sin(heading)*off,z:p.z+Math.cos(heading)*off,angle:p.angle,s:p.s}:
          line.sample(centre+sign*off);
        const yaw=a.angle+(sign<0?Math.PI:0),ux=Math.cos(yaw),uz=-Math.sin(yaw);
        const cross=crossing&&!sailing?Math.max(0,1-((a.s-crossing.s)/(crossing.span*.5+.0095))**2):0;
        for(let file=0;file<files;file++){
          const side=(file-(files-1)*.5)*(sailing?.96:1.21)*size;
          const x=a.x+ux*side,z=a.z+uz*side;
          const y=sailing?HanShips.types.transport.deck*size:geo.surface(x,z)-p.y+size*.07+(cross>0?.0004+.00316*cross:0);
          const i=r*files+file;
          place(men,i,x-p.x,y,z-p.z,yaw,size);
          place(feet,i,x-p.x,y+.015*size,z-p.z,yaw,size);
          if(r===1&&file===Math.floor(files/2))staff.position.set(x-p.x,y,z-p.z);
        }
      }
      men.instanceMatrix.needsUpdate=feet.instanceMatrix.needsUpdate=true;
      staff.rotation.y=view.yaw-.19;staff.scale.setScalar(size*(distant?1.24:close?1.18:1.08));
      tag.hidden=following||zoom<1.2;
      if(!tag.hidden){
        tag.classList.toggle('compact',distant||w<520);
        const x=clamp(at.x,39,w-39),y=clamp(at.y-(distant?41:69)-lane*28,17,h-17);
        tag.style.transform='translate3d('+x+'px,'+y+'px,0) translate(-50%,-50%)';
        const ahead=ctx.project(p.x+Math.sin(heading)*size,p.y,p.z+Math.cos(heading)*size);
        tag.lastChild.style.transform='rotate('+Math.atan2(ahead.y-at.y,ahead.x-at.x)+'rad)';
      }
    }
    let previous,stamp,lastFrame;
    // The Worker posts pulses 80 ms apart. Interpolate within its last interval
    // for tracking shots. Never cross an hour or settle a battle in the renderer.
    function frame(now,reduced){
      const s=ctx.game;
      const elapsed=lastFrame?clamp(now-lastFrame,0,100):0;
      lastFrame=now;
      if(!s.routes?.length)return;
      if(s.speed&&!ctx.scenic&&!reduced&&!document.querySelector('dialog[open]')){
        // The walk cycle is in real seconds even during close-up slow time.
        beat.value=(beat.value+elapsed*.0095)%(Math.PI*2);
        const left=clamp(80-(now-s.pulseAt),0,80);
        s.visualFraction=Math.max(0,s.fraction-left*s.speed/2000);
      }else s.visualFraction=s.fraction;
    }
    function update(){
      const s=ctx.game,all=s.routes||[];
      if(previous!==all){
        previous=all;
        const ids=new Set(all.map(m=>m.mid));
        for(const [mid,v] of active)if(!ids.has(mid)||v.epoch!==s.epoch){
          v.dispose();active.delete(mid);
        }
        for(const m of all)if(!active.has(m.mid))active.set(m.mid,{...create(m),epoch:s.epoch});
        stamp=null;
      }
      if(!all.length)return;
      const key=[s.campaignDay,s.hour,s.visualFraction,s.follow,s.speed,ctx.scenic,view.x,view.z,view.width,view.yaw,view.elevation,ctx.size().w,ctx.size().h].join('/');
      if(key===stamp)return;
      stamp=key;
      const lanes=new Map();
      for(const m of all){
        const unit=active.get(m.mid),line=unit.line;
        if(ctx.scenic||!line.contains(view.x,view.z,view.width*3)){
          unit.group.visible=false;unit.tag.hidden=true;continue;
        }
        const p=position(geo,s,m);
        const lane=lanes.get(line)||0;lanes.set(line,lane+1);
        draw(unit,m,p,s.follow===m.mid,lane);
      }
    }
    function afloat(time){
      for(const {group,deck,voyage:v} of active.values()){
        if(!group.visible||!v)continue;
        const {heading,size,phase,sea}=v;
        const roll=(sea?.022:.012)*Math.sin(time*1.24+phase);
        deck.rotation.set(roll*Math.sin(heading),0,roll*Math.cos(heading));
        deck.position.y=v.y+.000074+(sea?.000091:.000042)*Math.sin(time*1.49+phase);
        ctx.water.boat(group.position.x,group.position.z,heading,ctx.game.speed?.94:0,
          HanShips.types.transport.length*.5*size,phase,.91);
      }
    }
    return {frame,update,active,afloat};
  }
  function position(geo,game,m){
    const line=geo.track(m.from,m.to),progress=Han.progress(game,m,game.visualFraction);
    return line.point((m.from===line.a?progress:1-progress)*line.total);
  }
  root.HanColumns={install,position};
})(window,THREE);
