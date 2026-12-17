
/* Armies occupy the same ground as cities. The campaign is resolved once
 * by the rules module. Replaying the march only advances this visual clock. */
(function(root,T){
  'use strict';
  const {Batch,paint}=HanArt;
  const {random,clamp,smooth,mix}=HanWorld;
  const pi=Math.PI;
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
    return b.geometry();
  }
  function armor(f,time,moving){
    const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
    mat.onBeforeCompile=sh=>{
      sh.uniforms.livery={value:new T.Color([0x2aab70,0x3c74cb,0xe34d2d][f])};sh.uniforms.clock=time;
      sh.vertexShader=`attribute vec3 surface;
        attribute float gait;
        uniform vec3 livery;
        uniform float clock;
        `+sh.vertexShader.replace('#include <color_vertex>',`
            #include <color_vertex>
            if(surface.z>6.5)vColor.xyz*=livery;
          `).replace('#include <begin_vertex>',`
            #include <begin_vertex>
            float swing=sin(clock*${moving?'13.9':'1.1'}+gait);
            ${moving?`
              float stepPhase=swing*sign(position.x);
              if(position.y<.72){
                float t=1.-smoothstep(.013,.72,position.y);
                transformed.z+=t*.34*stepPhase;
                transformed.y+=t*.139*max(0.,cos(clock*13.9+gait)*sign(position.x));
              }
              if(abs(position.x)>.292 && position.y>.836)transformed.z-=max(0.,1.48-position.y)*.66*stepPhase;
              transformed.y+=.047*abs(swing)*smoothstep(.14,.64,position.y);
              transformed.z+=.076*max(0.,position.y-.87);
            `:`transformed.y+=swing*.014*smoothstep(.89,1.45,position.y);`}
          `);
    };
    mat.customProgramCacheKey=()=>`armor-${f}-${+moving}`;
    return mat;
  }
  function install(ctx){
    const {scene,geo,mat,uniforms}=ctx;
    ctx.standards??=HanTraffic.standards(ctx);
    const body=footman();
    body.setAttribute('gait',new T.InstancedBufferAttribute(Float32Array.from({length:54},(_,i)=>i*1.32),1));
    const walking=[0,1,2].map(f=>armor(f,uniforms.clock,true));
    const q=new T.Quaternion(),pos=new T.Vector3(),scale=new T.Vector3(),up=new T.Vector3(0,1,0),matrix=new T.Matrix4();
    function position(mesh,index,x,y,z,yaw,size){
      matrix.compose(pos.set(x,y,z),q.setFromAxisAngle(up,yaw),scale.setScalar(size));mesh.setMatrixAt(index,matrix);
    }
    const marchGroup=new T.Group();scene.add(marchGroup);marchGroup.name='行军';marchGroup.visible=false;
    marchGroup.scale.setScalar(.001);
    const column=new T.InstancedMesh(body,walking[0],54);
    column.instanceMatrix.setUsage(T.DynamicDrawUsage);
    column.frustumCulled=false;column.receiveShadow=true;marchGroup.add(column);
    const emblem=new T.Group();marchGroup.add(emblem);
    const staff=new Batch();staff.post(0,0,0,.092,7.52,0x704621,6,.062);staff.post(0,7.49,0,.203,.53,0xfbd98c,6,0);staff.mesh(emblem,mat,false);
    const flag=ctx.standards.make([{x:0,y:7.43,z:0,w:5.74,h:3.91,id:0}],emblem);
    const shadow=new T.CircleGeometry(1,12);shadow.rotateX(-pi/2);
    const contact=new T.InstancedMesh(shadow,new T.MeshBasicMaterial({color:0x160f06,transparent:true,opacity:.37,depthWrite:false}),54);
    contact.instanceMatrix.setUsage(T.DynamicDrawUsage);contact.frustumCulled=false;marchGroup.add(contact);
    let passage=null;
    function deploy({from,to,att,count}){
      const track=geo.track(from,to);
      if(!track)return false;
      const rows=clamp(Math.round(count/1300)+5,6,18);
      column.material=walking[att];column.count=contact.count=rows*3;
      passage={track,reverse:from===track.b,rows};
      marchGroup.visible=true;flag.change(ctx.game,att);
      return true;
    }

    function step(progress,close=true){
      if(!passage)return;
      marchGroup.visible=close;
      const {track,reverse}=passage;
      const toPath=d=>track.point(reverse?track.total-d:d);
      const leader=toPath(progress);
      if(!close)return leader;
      const p=toPath(progress-.00327);
      marchGroup.position.set(p.x,p.y,p.z);
      emblem.position.set(0,.21,0);emblem.rotation.y=ctx.view.yaw-.31;
      for(let i=0;i<column.count;i++){
        const d=progress-Math.floor(i/3)*.00144;
        const a=toPath(Math.max(d,0)),ang=a.angle+(reverse?pi:0),n=(i%3-1)*.00117;
        const x=a.x+Math.cos(ang)*n,z=a.z-Math.sin(ang)*n;
        const y=Math.max(geo.surface(x,z),a.y);
        const lx=(x-p.x)*1000,ly=(y-p.y)*1000,lz=(z-p.z)*1000;
        const size=d>0?1.04:0;
        position(column,i,lx,ly+.017,lz,ang,size);
        position(contact,i,lx+.28,ly+.099,lz-.14,ang,size*.46);
      }
      column.instanceMatrix.needsUpdate=contact.instanceMatrix.needsUpdate=true;
      return leader;
    }
    function stop(){marchGroup.visible=false;passage=null}
    ctx.army={deploy,step,stop};
    return ctx.army;
  }
  root.HanLife={install};
})(window,THREE);
