// SPDX-License-Identifier: MPL-2.0

/* The cloth is a subdivided 3D surface. One edge remains anchored to the
 * pole. Both sides read correctly as the camera circles a city. */
(function(root,T){
  'use strict';
  const {Batch}=HanArt;
  const {random,clamp,mix,smooth}=HanWorld;
  const TAU=2*Math.PI;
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
  const oak=0x77401f,frame=0x4c2815,deck=0xb38251,rope=0x8f754b,silk=0xe7c08a;
  function junk(b,large=true,transport=false){
    const hull=[[ -6.3,.62,1.64],[-4.32,1.38,1.22],[-1.85,1.64,.96],[2.36,1.54,.99],[4.89,.98,1.29],[6.48,.12,1.78]];
    for(let i=1;i<hull.length;i++){
      const [z0,w0,h0]=hull[i-1],[z1,w1,h1]=hull[i];
      b.quad([-w0,h0,z0],[-w1,h1,z1],[w1,h1,z1],[w0,h0,z0],deck,3);
      for(const s of [-1,1]){
        const A=[s*w0,h0,z0],B=[s*w1,h1,z1];
        b.quad(A,B,[w1*s*.58,-.42,z1*.83],[w0*s*.58,-.42,z0*.83],oak,3);
        b.beam(A,B,.094,frame);
        b.beam([A[0],A[1]+.38,A[2]],[B[0],B[1]+.38,B[2]],.045,deck);
        b.beam([A[0]*.92,A[1]-.27,A[2]*.976],[B[0]*.92,B[1]-.27,B[2]*.976],.083,0xcca567);
        b.post(s*w0,h0,z0,.053,.55,oak,4);
      }
    }
    b.box(0,.55,-5.98,1.36,1.26,.25,frame,3);
    if(transport){
      b.box(0,.93,0,2.56,.29,6.82,deck,3);
      for(const s of [-1,1])for(let j=-2;j<=2;j++){
        const z=j*1.37;
        b.beam([s,1.64,z],[s*3.22,.05,z-.89],.062,oak,3);
        b.beam([s*2.87,.29,z-.75],[s*3.54,-.21,z-1.03],.117,deck,3);
      }
      for(let i=-1;i<=1;i++)b.post(.58*i,1.19,-3.96,.32,.66,oak,8,.29,3);
      return;
    }
    b.box(0,.91,-2.71,2.62,1.37,3.38,0x774424,3);
    for(const s of [-1,1])for(let i=0;i<4;i++)b.box(1.32*s,1.24,-3.9+i*.75,.075,.69,.57,0x27221c,5);
    HanCities.roof(b,0,2.26,-2.64,3.22,3.76,.86,large?0x634c3c:0x84673d,0);
    if(!large)return;
    b.post(0,.62,.83,.133,9.43,oak,7,.067);
    b.beam([0,9.72,.83],[0,1.85,5.72],.032,rope);
    b.beam([0,9.72,.83],[0,1.86,-5.83],.033,rope);
    const pos=(u,v)=>[(u-.5)*(6.33-v*2.61)+v*.38,2.17+v*6.97+.43*u,1.07+Math.sin(u*Math.PI)*.64+u*.51];
    for(let i=0;i<7;i++){
      for(let j=0;j<5;j++){
        const a=pos(j/5,i/7),c=pos((j+1)/5,i/7);
        b.quad(a,c,pos((j+1)/5,(i+1)/7),pos(j/5,(i+1)/7),j%2?silk:0xffdfa7,4);
        b.beam(a,c,.041,0x72502b);
      }
    }
    b.beam(pos(0,1),pos(1,1),.072,frame);
    b.tri([0,9.98,.86],[0,9.21,.86],[-2.64,9.11,1.24],0xb7341b);
  }

  function townsfolk(){
    // Sleeve and leg pivots are local to the torso. A shared geometry kit
    // lets people in different poses travel on the same bridge.
    const body=[];
    for(let outfit=0;outfit<3;outfit++){
      const b=new Batch(),hem=[.21,.483,.298][outfit];
      b.post(0,hem,0,outfit===0?.32:.282,.862-hem,0xded6c4,8,.187,7);
      b.post(0,hem,0,outfit===0?.326:.292,.061,0x947a5b,8,.277,7);
      b.post(0,.84,0,.177,.565,0xf4ead5,8,.225,7);
      b.post(0,.916,0,.216,.106,0x604933,8);
      b.box(-.041,.92,.213,.093,.091,.022,0xc79b54);
      b.beam([-.138,1.39,.151],[.161,1.049,.146],.041,0xf4e9c5,7);
      b.beam([.136,1.397,.142],[-.069,1.157,.17],.04,0x756044,7);
      b.post(0,1.383,.009,.085,.104,0xc28762,7,.092,16);
      b.post(0,1.446,.016,.101,.195,0xd19763,8,.132,16);
      b.post(0,1.573,-.022,.141,.118,0x382620,8,.094);
      if(outfit===1){
        b.post(0,1.587,0,.348,.151,0xcfac76,12,.123,16);
        b.post(0,1.729,0,.124,.091,0xc69459,8,.082,16);
        b.post(0,.811,-.327,.118,.391,0xb5844c,8,.227,7);
        b.post(0,1.186,-.327,.239,.048,0x895331,8,.231,7);
        for(const s of [-1,1])b.beam([s*.139,1.349,.102],[s*.15,1.069,-.344],.033,0x775734,7);
      }else if(outfit===2){
        b.post(0,1.585,-.04,.145,.122,0x5e482f,7,.161,7);
        b.post(0,1.675,-.076,.114,.085,0x483224,7,.084);
        b.beam([.166,1.658,-.081],[-.167,1.658,-.093],.031,0xa7875a);
      }else b.post(0,1.665,-.041,.073,.115,0x332521,6,.085);
      body.push(b.geometry());
    }
    const leg=new Batch();
    leg.post(0,-.612,.008,.074,.601,0xa5a299,6,.101,7);
    leg.post(0,-.616,0,.084,.197,0x573e2e,6,.079,7);
    leg.box(0,-.699,.054,.162,.121,.285,0x49372e,7);
    const sleeve=new Batch();
    sleeve.beam([0,.047,0],[0,-.228,.019],.097,0xe3dbca,7,.13);
    sleeve.beam([0,-.228,.02],[0,-.387,.154],.128,0xe5ddcf,7,.157);
    sleeve.beam([0,-.368,.145],[0,-.403,.187],.157,0x836146,7,.152);
    sleeve.post(0,-.429,.217,.054,.11,0xc9956c,6,.048,16);
    return {body,leg:leg.geometry(),sleeve:sleeve.geometry()};
  }
  const hues=[0x475368,0xa38758,0x96634a,0x414948,0x773b28,0xa5946d,0x403237,0x676542,0x72634f,0x8b857a];
  // A single set of models and joints for ambient street life and the
  // campaign's worker-supplied traffic. Positions are city-local metres.
  function walkers(ctx,group,count){
    ctx.townsfolk??=townsfolk();
    const {body,leg,sleeve}=ctx.townsfolk;
    const models=[];
    function batch(geometry,n){
      const mesh=new T.InstancedMesh(geometry,ctx.mat,n||1);
      mesh.userData.shared=true;mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      group.add(mesh);models.push(mesh);
      return mesh;
    }
    const capacity=count[0]+count[1]+count[2];
    const coats=body.map((g,i)=>batch(g,count[i]));
    const feet=batch(leg,2*capacity),arms=batch(sleeve,2*capacity);
    const dummy=new T.Object3D(),color=new T.Color(),joint=new T.Matrix4(),limb=new T.Matrix4();
    dummy.rotation.order='YXZ';
    const tints=hues.map(h=>color.setHex(h).clone());
    function pose(mesh,matrix,tint){
      mesh.setMatrixAt(mesh.count,matrix);
      mesh.setColorAt(mesh.count,tint);
      mesh.count++;
    }
    function attach(mesh,x,y,rotation,tint){
      joint.makeRotationX(rotation);joint.setPosition(x,y,0);
      limb.multiplyMatrices(dummy.matrix,joint);
      pose(mesh,limb,tint);
    }
    function begin(visible){
      for(const mesh of models){mesh.visible=visible;mesh.count=0}
    }
    function person(px,y,pz,angle,height,step,swing,outfit,shade){
      const tint=tints[shade];
      dummy.position.set(px,y-.31*swing*swing*height,pz);
      dummy.rotation.set(.027,angle,.027*step);
      dummy.scale.setScalar(height);dummy.updateMatrix();
      pose(coats[outfit],dummy.matrix,tint);
      for(const s of [-1,1]){
        attach(feet,s*.096,.705,s*swing,tint);
        attach(arms,s*.203,1.289,-s*swing*.84,tint);
      }
    }
    function finish(){
      for(const mesh of models){
        mesh.instanceMatrix.needsUpdate=true;
        if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
      }
    }
    return {begin,person,finish};
  }
  function crowd(ctx,t,plan,group,footpaths=[]){
    const rand=random(t.id*32531+247),citizens=[];
    function add(x,z,angle,length=0,phase=rand()){
      citizens.push({x,z,angle,length,phase,speed:.74+rand()*.7,height:.89+.24*rand(),color:Math.floor(rand()*hues.length)});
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
        for(let k=0;k<Math.min(275,d.w*.69);k++){
          const vertical=rand()>.45;
          const angle=(vertical?0:Math.PI*.5)+(rand()>.5?Math.PI:0);
          const dx=vertical?rand()*8-4:0,dz=vertical?0:rand()*6-3;
          add(d.x+dx,d.z+dz,angle,(vertical?d.d:d.w)*.87);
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
      for(let i=0;i<2;i++){
        const a=o.angle,u=(i===0?1:-1)*(1+rand());
        add(o.x+Math.sin(a)*5.19+Math.cos(a)*u,o.z+Math.cos(a)*5.19-Math.sin(a)*u,
          a+(i===0?1:-1)*Math.PI*.5,2.72);
        citizens.at(-1).floor=o.y+.228;
      }
    }
    for(const o of footpaths){
      add(o.x,o.z,o.angle,o.length);
      citizens.at(-1).floor=o.floor;
      if(o.length<4)citizens.at(-1).speed*=.31;
    }
    const outfit=random(5531+t.id*263),count=[0,0,0];
    for(const citizen of citizens){
      citizen.outfit=Math.floor(outfit()*3);
      count[citizen.outfit]++;
    }
    const actors=walkers(ctx,group,count);
    return (time,x,z,width)=>{
      actors.begin(width<1.75);
      if(width>=1.75)return;
      for(const o of citizens){
        // Turn at the end of each short lane. Only the long cliff gallery
        // continues through the forest and out of the field of view.
        const v=o.phase*2+time*o.speed/o.length,u=v-Math.floor(v);
        const back=!o.path&&(Math.floor(v)&1);
        const r=((back?1-u:u)-.5)*o.length;
        let angle=o.angle+(back?Math.PI:0),px=o.x+Math.sin(o.angle)*r,pz=o.z+Math.cos(o.angle)*r,floor=o.floor;
        if(o.path){
          const index=u*(o.path.length-1),i=Math.floor(index),f=index-i;
          const a=o.path[i],b=o.path[i+1];
          px=mix(a.x,b.x,f)+o.lane;pz=mix(a.z,b.z,f);floor=mix(a.y,b.y,f)+.011;
          angle=Math.atan2(b.x-a.x,b.z-a.z)+(o.speed<0?Math.PI:0);
        }else{
          const turn=Math.min(.18,.29*o.speed/o.length);
          angle+=Math.PI*smooth(1-turn,1,u);
        }
        if((px-x*1000)**2+(pz-z*1000)**2>(width*1900)**2)continue;
        const speed=Math.abs(o.speed);
        const phase=(3.41+1.75*speed)*time+o.phase*19;
        const step=Math.sin(phase),swing=step*clamp(speed*.372,.04,.46);
        const y=floor??plan.ground?.(px,pz)??HanCanals.footing(plan,px,pz);
        actors.person(px,y,pz,angle,o.height,step,swing,o.outfit,o.color);
      }
      actors.finish();
    };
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
  root.HanTraffic={urban,standards,junk,crowd,walkers};

})(window,THREE);
