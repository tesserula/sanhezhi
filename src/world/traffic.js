// SPDX-License-Identifier: MPL-2.0

/* The cloth is a subdivided 3D surface. One edge remains anchored to the
 * pole. Both sides read correctly as the camera circles a city. */
(function(root,T){
  'use strict';
  const {random}=HanWorld;
  function standards(ctx){
    const cols=Math.ceil(Math.sqrt(Han.palette.length)),rows=Math.ceil(Han.palette.length/cols);
    const c=document.createElement('canvas');c.width=384*cols;c.height=276*rows;
    let painted;
    const ink=c.getContext('2d'),map=new T.CanvasTexture(c);
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
    function paint(){
      const {scenarioId,factions}=ctx.game;
      painted=scenarioId;
      const rng=random(120);
      ink.clearRect(0,0,c.width,c.height);
      for(const [i,faction] of factions.entries()){
        ink.save();ink.translate(384*(i%cols),276*Math.floor(i/cols));
        ink.beginPath();ink.moveTo(0,0);
        for(let j=0;j<6;j++){ink.lineTo(32,46*j+22);ink.lineTo(3,46*(j+1))}
        ink.lineTo(384,276);ink.lineTo(384,0);ink.closePath();ink.clip();
        const grad=ink.createLinearGradient(0,0,280,265);
        const color=new T.Color(faction.color);
        grad.addColorStop(0,color.clone().lerp(new T.Color(0xffce72),.28).getStyle());
        grad.addColorStop(.2,faction.color);
        grad.addColorStop(1,color.multiplyScalar(.34).getStyle());
        ink.fillStyle=grad;ink.fillRect(0,0,384,276);
        for(let j=0;j<2200;j++){
          ink.fillStyle=rng()>.5?'#ffebc827':'#0e0d1755';
          ink.fillRect(rng()*382,rng()*274,1+rng()*8,rng()*3);
        }
        ink.strokeStyle='#efd293';ink.lineWidth=10;ink.strokeRect(8,6,368,264);
        ink.strokeStyle='#cf9e47';ink.lineWidth=4;ink.strokeRect(32,20,332,236);
        ink.font='228px Brush, "Kaiti SC", serif';ink.textAlign='center';ink.textBaseline='middle';
        ink.fillStyle='#fff3c6';ink.strokeStyle='rgba(32,15,7,.88)';ink.lineWidth=13;
        ink.strokeText(faction.name,199,150);ink.fillText(faction.name,199,150);
        ink.restore();
      }
      map.needsUpdate=true;
    }
    paint();document.fonts?.load('120px Brush',ctx.game.factions.map(f=>f.name).join('')).then(paint).catch(()=>{});
    const material=new T.ShaderMaterial({
      uniforms:{map:{value:map},clock:ctx.uniforms.clock,...T.UniformsUtils.clone(T.UniformsLib.fog)},
      fog:true,
      side:T.DoubleSide,
      vertexShader:`attribute vec3 flag;
        attribute float country;
        varying vec2 atlas;
        varying float light;
        #include <fog_pars_vertex>
        uniform float clock;
        void main(){
          float u=uv.x, v=uv.y;
          float phase=flag.z+clock*3.3-u*6.2+v*.29;
          float breath=.88+.08*cos(clock*1.44+flag.z);
          float ripple=sin(phase)+.3*cos(1.87*phase+1.49*v);
          vec3 p=position;
          p.x-=u*flag.x*(breath+.04*sin(phase));
          p.z+=u*flag.x*(.33+ripple*.128);
          p.y-=(1.-v)*flag.y+u*u*.1*flag.y-u*flag.y*.081*cos(phase);
          vec4 mvPosition=modelViewMatrix*vec4(p,1.);
          gl_Position=projectionMatrix*mvPosition;
          #include <fog_vertex>
          vec3 across=mat3(modelViewMatrix)*vec3(-.92,0.,.33);
          vec2 tile=vec2(mod(country,${cols}.),${rows-1}.-floor(country/${cols}.));
          atlas=(tile+vec2((across.x>0.?u:1.-u)*.989+.005,.008+v*.984))/vec2(${cols}.,${rows}.);
          light=.66+.26*sin(phase+1.)+.14*v;
        }`,
      fragmentShader:`uniform sampler2D map; varying vec2 atlas; varying float light;
        #include <fog_pars_fragment>
        void main(){
          vec4 fabric=texture2D(map,atlas);
          if(fabric.a<.45)discard;
          gl_FragColor=vec4(fabric.rgb*light,1.);
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`
    });
    function make(specs,parent){
      const n=12,m=6,xyz=[],uv=[],cloth=[],cou=[],ix=[];
      specs.forEach((v,i)=>{
        const k=xyz.length/3;
        for(let j=0;j<=m;j++)for(let l=0;l<=n;l++){
          xyz.push(v.x,v.y,v.z);uv.push(l/n,j/m);cou.push(0);cloth.push(v.w,v.h,v.x*.13+v.z*.09+i);
          if(l&&j){
            const q=k+j*(n+1)+l;
            ix.push(q-n-2,q-n-1,q,q-n-2,q,q-1);
          }
        }
      });
      const g=new T.BufferGeometry();
      for(const [name,a,len] of [['position',xyz,3],['uv',uv,2],['flag',cloth,3],['country',cou,1]])g.setAttribute(name,new T.Float32BufferAttribute(a,len));
      g.setIndex(ix);g.computeBoundingSphere();g.boundingSphere.radius+=10;
      const mesh=new T.Mesh(g,material);parent.add(mesh);mesh.name='军旗';
      function change(s,override){
        const c=g.attributes.country;
        specs.forEach((f,i)=>c.array.fill(override??s.cities[f.id].f,i*(n+1)*(m+1),(i+1)*(n+1)*(m+1)));
        c.needsUpdate=true;
      }
      change(ctx.game);return {mesh,change};
    }
    return {make,sync(){if(painted!==ctx.game.scenarioId)paint()}};
  }
  const walkers=HanPeople.walkers;
  function crowd(ctx,t,plan,group,footpaths=[]){
    const rand=random(t.id*32531+247),citizens=[],circuits=[];
    const markets=plan.districts.filter(d=>d.kind==='market');
    function add(x,z,angle,length=0,phase=rand()){
      citizens.push({x,z,angle,length,phase,speed:.74+rand()*.7,height:.951+.115*rand(),color:Math.floor(rand()*10)});
    }
    for(const gate of plan.gates){
      const u=Math.sin(gate.angle),v=Math.cos(gate.angle),wide=gate.central?27:9;
      for(let i=0;i<wide;i++){
        const dir=rand()>.5?1:-1,d=gate.central?139:68;
        const a=dir*(.29+rand()*1.58);
        add(gate.x+v*a+u*16,gate.z-u*a+v*16,dir>0?gate.angle:gate.angle+Math.PI,d);
      }
    }
    for(const d of plan.districts){
      if(d.kind==='market'){
        const row=HanMarket.rows(d,plan);
        if(row){
          const start=citizens.length;
          for(let k=0;k<row.length*.63;k++){
            add(d.x,d.z,Math.PI*.5,row.length);
            citizens.at(-1).floor=row.floor;
          }
          circuits.push(citizens.slice(start));
        }else for(let k=0;k<Math.min(275,d.w*.69);k++){
          const vertical=rand()>.45;
          const angle=(vertical?0:Math.PI*.5)+(rand()>.5?Math.PI:0);
          const dx=vertical?rand()*8-4:0,dz=vertical?0:rand()*6-3;
          add(d.x+dx,d.z+dz,angle,(vertical?d.d:d.w)*.87);
          citizens.at(-1).floor=.276;
        }
      }else if(d.kind==='palace'||d.kind==='office'){
        for(let k=0;k<d.d*.147;k++){
          const u=rand()<.5?-1:1;
          const length=d.d*(d.d>290?.392:.242);
          const z=d.z+d.d*.462-length*.5;
          add(d.x+u*(.97+rand()*(d.w>230?3.89:1.57)),z,u===1?Math.PI:0,length);
        }
      }else if(['kiln','craft','relay','granary'].includes(d.kind)){
        for(let k=0;k<d.d*.098;k++)add(d.x+(rand()-.5)*4.2,d.z+d.d*.126,rand()<.5?0:Math.PI,d.d*.602);
      }
    }
    for(const road of plan.streets){
      if(road.length<17)continue;
      const density=road.width>9?.146:.039;
      const shift=Math.min(1.53,road.width*.137);
      for(let k=0;k<road.length*density;k++){
        const u=rand()<.5?-1:1,r=u*(.27+rand()*shift);
        add(road.x+Math.cos(road.yaw)*r,road.z-Math.sin(road.yaw)*r,
          road.yaw+(u===1?Math.PI:0),road.length-2.71);
      }
    }
    if(plan.boardwalk){
      const pts=plan.boardwalk;
      for(let i=0;i<47;i++){
        const heading=rand()>.52?1:-1;
        add(0,0,0,(pts.length-1)*4.2,i/47+rand()*.009);
        const traveler=citizens.at(-1);
        traveler.path=pts;
        traveler.lane=heading*(.25+rand()*.82);
        traveler.speed*=heading*.83;
      }
    }
    for(const o of plan.stalls){
      const counter={small:true};
      for(let i=0;i<2;i++){
        const a=o.angle,u=(i===0?1:-1)*(.12+.19*rand()),v=i===0?-.86:1.19;
        add(o.x+Math.sin(a)*v+Math.cos(a)*u,o.z+Math.cos(a)*v-Math.sin(a)*u,
          a+(i===0?1:-1)*Math.PI*.5,2.72);
        const p=counter[i?'buy':'sell']=citizens.at(-1);
        Object.assign(p,{floor:o.y+.228,stall:a+(i?Math.PI:0),task:i?'shop':'sell',counter});
      }
    }
    for(const o of footpaths){
      add(o.x,o.z,o.angle,o.length);
      const p=citizens.at(-1);
      p.floor=o.floor;
      if(o.stall!=null)Object.assign(p,{stall:o.stall,task:o.task,counter:o.counter});
      if(o.counter)o.counter[o.task]=p;
      if(o.length<4)p.speed*=.31;
      if(o.task==='buy')p.speed=.935+p.phase*.169;
    }
    const outfit=random(5531+t.id*263);
    for(const [i,o] of citizens.entries()){
      o.outfit=Math.floor(outfit()*3);
      const partner=o.counter?.sell.who?.kind;
      o.who=HanPeople.resident(i+t.id*5131,o.outfit,o.color,o.height,o.speed,o.task,partner);
      o.speed=o.who.speed;
    }
    for(const group of circuits)HanFootpaths.circuit(group);
    // Add friends after the regular traffic. A change to their number
    // should not reseed a town's existing outfits or routes.
    for(const area of plan.districts)if(area.kind==='market'){
      const row=HanMarket.rows(area,plan);
      for(const spot of HanStreet.corners(area,t.id,row)){
        for(const angle of [spot.angle,spot.angle+Math.PI]){
          add(area.x+spot.x,area.z+spot.z,angle,spot.length);
          const o=citizens.at(-1);
          o.floor=row?.floor??.276;
          const id=citizens.length-1+t.id*5131;
          const partner=angle===spot.angle?null:citizens.at(-2).who.kind;
          o.who=HanPeople.resident(id,0,o.color,o.height,1.04+.27*rand(),'talk',partner);
          o.speed=o.who.speed;
        }
        const a=citizens.at(-2),b=citizens.at(-1);
        HanStreet.pair(a,b,spot);
        for(const o of [a,b]){
          o.emphasis=.69+.44*rand();
          o.who.stride=HanGait.stride(o.pace,o.who.height,o.who.look,o.who.seed);
        }
      }
    }
    for(const o of citizens)if(o.task==='sell'){
      const c=o.counter;
      if(c.corner){
        const {x,z,angle,length,floor,stall}=c.buy;
        add(x,z,angle,length);
        const p=c.next=citizens.at(-1);
        Object.assign(p,{floor,stall,task:'buy',counter:c});
        const id=citizens.length-1+t.id*5131;
        p.who=HanPeople.resident(id,0,p.color,p.height,1.02,'buy',o.who.kind,c.buy.who.kind);
        p.speed=p.who.speed;
      }
      HanMarket.open(c);
    }
    const arrange=HanStreet.greetings(citizens);
    const actors=walkers(ctx,group,citizens.length,true);
    const available=HanFootpaths.lanes(),visible=[];
    return (time,x,z,width)=>{
      actors.begin(width<1.75);
      if(width>=1.75)return;
      if(ctx.streetSound.active)for(const d of markets){
        ctx.streetSound.market(d,x*1000,z*1000,ctx.view.yaw-t.angle);
      }
      const {y:wet,w:snow}=ctx.uniforms.localAir.value;
      const rain=wet-snow;
      const radius=Math.max(width*1900,Math.min(160,1000*(ctx.scene.fog.far+ctx.distance)));
      visible.length=0;
      if(width<.22)arrange(time);
      for(const o of citizens){
        if(!o.path&&Math.max(Math.abs(o.x-x*1000),Math.abs(o.z-z*1000))>radius+o.length*.5+4)continue;
        HanFootpaths.stroll(o,time,rain);
        if(o.peer)HanStreet.visit(o,time);
        if(o.counter)HanMarket.browse(o,time);
        if((o.px-x*1000)**2+(o.pz-z*1000)**2>(radius+4)**2)continue;
        visible.push(o);
      }
      const count=visible.length;
      for(let i=0;i<count;i++)if(visible[i].space?.solid)visible.push(visible[i].space);
      available(visible);
      visible.length=count;
      for(const o of visible){
        if(o.peer)HanStreet.talk(o);
        else if(o.counter)HanMarket.trade(o);
        else if(width<.22&&o.neighbour)HanStreet.passing(o,time);
        const y=o.level??ground(o.px,o.pz);
        if(o.level==null&&(plan.ground||plan.spans.length&&y>.21)){
          const u=.29*Math.sin(o.yaw),v=.29*Math.cos(o.yaw);
          const grade=(ground(o.px+u,o.pz+v)-ground(o.px-u,o.pz-v))/.58;
          o.who.look.grade=Math.max(-.28,Math.min(.28,grade));
        }
        actors.person(o.who,o.px,y,o.pz,o.yaw,o.cycle,time,o.activity,o.cover,!!o.path);
      }
      actors.finish();
    };
    function ground(x,z){return plan.ground?.(x,z)??HanCanals.footing(plan,x,z)}
  }
  function urban(ctx,t,p,parent,flags,smoke,footpaths){
    ctx.standards??=standards(ctx);
    const sign=ctx.standards.make(flags,parent),people=crowd(ctx,t,p,parent,footpaths);
    const clouds=root.HanAtmosphere?.hearth?.(ctx,parent,smoke);
    const boats=HanCanals.traffic(ctx,t,p,parent);
    let current=ctx.game.cities[t.id].f;
    return (time,x,z,width)=>{
      sign.mesh.visible=width<3.6;
      const owner=ctx.game.cities[t.id].f;
      if(owner!==current){current=owner;sign.change(ctx.game)}
      if(clouds)clouds.visible=width<5.2;
      people(time,x,z,width);
      boats?.(time,x,z,width);
    };
  }
  root.HanTraffic={urban,standards,crowd,walkers};

})(window,THREE);
