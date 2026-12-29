// SPDX-License-Identifier: MPL-2.0
/* 湔堋, head of the Min irrigation works. The two mouths described in
 * Shui Jing Zhu, chapter 33, and the inscribed stone figure (AD 168)
 * inform this reconstruction. The bar migrated. Its profile, the work
 * camp and the placement of the figure are illustrative. Local +z runs
 * downstream in metres, +x towards the inner (eastern) arm. */
(function(root){
  'use strict';
  const {random,project,mix,smooth,noise}=typeof module==='undefined'?root.HanWorld:require('../geography.js');
  const length=362,cut=1.88;

  function site(geo){
    // Snap the upstream nose to the thalweg, away from the existing
    // mountain lookout. Keep both shipping lanes open on the same reach.
    const p=project(103.6007,31.011),q=geo.river(p.x,p.z);
    const angle=q.angle,si=Math.sin(angle),co=Math.cos(angle);
    function point(x,z){return {x:q.x+.001*(co*x+si*z),z:q.z+.001*(co*z-si*x)}}
    return {point,angle,nose:point(0,0)};
  }
  function locate(geo){
    const {point,angle}=site(geo),pitch=.337;
    const p=point(0,49),head=point(-4,22);
    return {...p,width:.14,yaw:angle-2.366,pitch,elevation:pitch,
      study:['堰头',.041,angle-2.3,.324,1000*(head.x-p.x),1000*(head.z-p.z)]};
  }

  // Keep the head armoured and narrow. Only the older downstream bar
  // carries scrub. Turn the low tail back into the gravel bed.
  function section(z){
    const head=smooth(-2,18,z),tail=1-smooth(length-87,length,z);
    const span=(1.2+5.2*head+6.9*smooth(9,77,z)+2.1*Math.sin(.026*z)+noise(z*.077,5)*.6)*tail;
    const x=(1.6*Math.sin(z*.031)+.012*z)*tail;
    const h=(.76+2.49*head+.29*Math.sin(.047*z))*tail;
    return {x,span,h};
  }
  // Weathered cobbles, exposed below the woven cages and around the foot.
  function cobble(b,rand,x,y,z,r){
    const {tone}=HanArt,c=tone(rand()<.43?0x73695a:0x7b8179,.56+rand()*.89);
    const top=[x+.17*r,y+r*.78,z-.16*r],base=[x,y-.88*r,z],a=rand()*2;
    const points=[];
    for(let i=0;i<6;i++){
      const u=a+i*Math.PI/3,d=r*(.71+rand()*.42);
      points.push([x+Math.sin(u)*d,y+rand()*.2*r,z+Math.cos(u)*d*1.23]);
    }
    for(let i=0;i<6;i++){
      const p=points[i],q=points[(i+1)%6];
      b.tri(p,q,top,c,15);b.tri(q,p,base,tone(c,.79),15);
    }
  }

  // Long bamboo cages of river stone. Each course follows the surveyed
  // fall. Weave the diagonals on the curved skin, sharing its endpoints.
  function cage(b,rand,a,d,r){
    const {tone}=HanArt,n=8,phase=rand()*.35,stone=tone(0x837764,.78+.33*rand());
    const split=tone(0xab8354,.73+.46*rand()),length=Math.hypot(d[0]-a[0],d[2]-a[2]);
    const u=(d[2]-a[2])/length,v=(a[0]-d[0])/length;
    function at(i,k,f=1){
      const angle=i*2*Math.PI/n+phase,c=r*Math.sin(angle)*f;
      return [mix(a[0],d[0],k)+u*c,mix(a[1],d[1],k)+Math.cos(angle)*r*f,mix(a[2],d[2],k)+v*c];
    }
    for(let i=0;i<n;i++){
      const p=at(i,0),q=at(i+1,0),s=at(i,1),t=at(i+1,1);
      b.quad(p,s,t,q,stone,15);
      b.tri(a,p,q,stone,15);b.tri(d,t,s,stone,15);
      const rings=Math.ceil(length/.64);
      for(let j=0;j<=rings;j++){
        const k=j/rings,f=j&&j<rings?.004:.009;
        b.quad(at(i,k-f,1.025),at(i,k+f,1.025),at(i+1,k+f,1.025),at(i+1,k-f,1.025),split);
        if(j<rings){
          const end=(j+1)/rings;
          b.quad(at(i,k-f,1.013),at(i,k+f,1.013),at(i+1,end+f,1.013),at(i+1,end-f,1.013),split);
        }
      }
    }
  }

  function works(b,rand){
    const {tone}=HanArt;
    const wood=0x715036,lashing=0xbda074,straw=0xa58b58;
    // Bamboo poles stacked under a thatched, open-sided working shed.
    for(const side of [-1,1]){
      for(const z of [-4,0,4]){
        b.post(side*2.4,-.7,z,.132,4.05,wood,7,.115,3);
        b.post(side*2.4,2.71,z,.149,.22,lashing,7);
        b.beam([side*2.4,2.17,z],[side*1.42,3.03,z],.075,wood,3);
      }
      b.beam([side*2.4,2.97,-4.83],[side*2.4,2.97,4.83],.114,wood,3);
      for(let j=-4;j<=4;j++)b.beam([0,4.24,j],[side*3.14,2.86,j],.078,wood,3);
      for(let i=0;i<36;i++){
        const z=(i-18)*.291,end=z+.298,run=side*(3.17+.23*rand()),h=2.87+.09*rand();
        b.quad([run,h,z],[run,h,end],[0,4.39,end],[0,4.39,z],tone(straw,.84+rand()*.32),13);
        b.quad([run,h,z],[run,h-.22,z],[run,h-.2,end],[run,h,end],tone(straw,.52+rand()*.35),13);
      }
    }
    b.beam([0,4.34,-5.41],[0,4.34,5.41],.124,wood,3);
    for(let i=0;i<7;i++)for(let j=0;j<9-i;j++){
      const x=(j+i*.5)*.179-.2,y=.11+.15*i;
      b.beam([x,y,-3.65-rand()*.77],[x,y,3.61+rand()*.8],.089,tone(0x9b8442,.73+.47*rand()),3,.073);
    }
    // Temporary work trestles for weaving empty baskets.
    for(const z of [-8,-5.8]){
      for(const s of [-1,1])b.beam([s*.78,-.39,z],[-s*.14,1.16,z],.068,wood,3);
      b.beam([-.91,.79,z],[.91,.79,z],.073,lashing,3);
    }
    for(let i=0;i<8;i++)b.beam([i*.15-.57,.94,-9.2],[i*.15-.64,.94,-4.9],.036,straw,3);
  }

  // The 2.9 m sandstone carving in the Sichuan Museum catalogue.
  function figure(b){
    const stone=0xbeb4a0,shade=0x9f9480;
    b.box(0,-.55,0,1.74,.72,1.63,shade,15,.9);
    b.post(0,.16,0,.53,1.39,stone,11,.363,15);
    b.post(0,1.55,0,.363,.62,stone,11,.45,15);
    b.post(0,2.17,0,.43,.13,stone,11,.21,15);
    b.post(0,2.3,0,.226,.43,stone,11,.257,15);
    b.box(0,2.69,0,.64,.079,.59,shade,15);
    b.box(0,2.75,0,.42,.28,.46,stone,15,.72);
    b.box(0,2.4,.217,.085,.207,.098,stone,15,.62);
    for(const side of [-1,1]){
      b.beam([side*.363,1.99,.04],[side*.29,1.53,.31],.158,stone,15,.206);
      b.beam([side*.29,1.53,.31],[0,1.84,.37],.206,stone,15,.169);
      b.beam([side*.177,2.56,.195],[side*.051,2.575,.239],.021,shade);
    }
  }

  function build(ctx,o,group){
    const {Batch,tone}=HanArt,{geo}=ctx,rand=random(168);
    const core=new Batch(),trees=[];
    const base=geo.elevation(o.nose.x,o.nose.z);
    // The terrain shader cuts a riverbed in DEM metres before applying
    // vertical exaggeration. Follow it down the entire length of the bar.
    function water(x,z){
      const p=o.point(x,z);
      return (geo.elevation(p.x,p.z)-base-cut)*1.18;
    }
    function crest(z){const s=section(z);return water(s.x,z)+s.h}
    const profile=[-1.24,-1,-.84,-.69,-.47,-.19,.19,.47,.69,.84,1,1.24];
    let last;
    for(let z=-3;z<=length+1;z+=2){
      const s=section(z),row=[];
      for(let i=0;i<profile.length;i++){
        const q=profile[i],f=Math.abs(q),edge=f>.69;
        const x=s.x+q*(s.span+(edge?rand()*.76:noise(z*.15,q*5)*1.75));
        const h=z<=-3||z>=length||f>1?-1.31:
          s.h*(1-smooth(.43,1.01,f)*.92)-(edge?.41*rand():0);
        row.push([x,water(x,z)+h,z]);
        if(last&&i){
          const side=Math.abs(q+profile[i-1])*.5;
          const grass=smooth(10,82,z+noise(z*.13,q*4)*29);
          const tint=side>.74?0x706959:side>.21?HanArt.gradient(0x998161,0x80894d,grass):0x9f865c;
          core.quad(last[i-1],row[i-1],row[i],last[i],tone(tint,.81+rand()*.27),side>.74?15:10);
        }
      }
      last=row;
    }
    for(const side of [-1,1])for(let i=0;i<93;i++){
      const z=38+rand()*244,s=section(z),x=s.x+side*s.span*(.35+.25*rand());
      if((x<0&&z>53&&z<74)||(x>0&&z>99&&z<119))continue;
      const h=z>71&&rand()<.2?4+rand()*5.12:.55+rand()*1.68;
      trees.push({x,z,y:water(x,z)+s.h-.47,h,understory:h<3});
    }
    for(const [x,z] of [[-5.68,65],[6.31,109]]){
      core.place(x,crest(z)-.09,z,.07);works(core,rand);
    }
    core.place(-2.06,crest(30),30,Math.PI+.38);
    figure(core);
    core.mesh(group,ctx.mat).name='湔堋 · 分水堤与堰工棚';
    ctx.foliage.plant(group,trees,168,{far:true});
    let closeUp;
    return (time,visible)=>{
      if(visible&&!closeUp)closeUp=closeDetail(ctx,o,group,water,crest);
      closeUp?.(time,visible);
    };
  }

  function closeDetail(ctx,o,group,water,crest){
    const rand=random(729),detail=new HanArt.Batch(),hits=[];
    for(const side of [-1,1]){
      for(let z=0;z<120;z+=6){
        for(let k=0;k<3;k++){
          const point=t=>{
            const s=section(t),x=s.x+side*(s.span*.97-k*.88+.11*rand());
            return [x,water(x,t)+.42+k*1.02,t];
          };
          if(z<k*6)continue;
          cage(detail,rand,point(z),point(z+5.99),.65-.045*k);
        }
        if(z<60&&z%12===0){
          const s=section(z);
          hits.push(o.point(s.x+side*(s.span+1),z));
        }
      }
      for(let i=0;i<990;i++){
        const z=rand()**1.84*331,s=section(z),r=.19+rand()**2*.74;
        const x=s.x+side*(s.span+.5+rand()**2*3.6);
        cobble(detail,rand,x,water(x,z)+r*(rand()-.68),z,r);
      }
      for(let i=0;i<95;i++){
        const z=10+(i+rand()*.66)*1.17,s=section(z),x=s.x+side*(s.span-.59);
        const y=water(x,z),r=.082+rand()*.07;
        detail.post(x,y-.31,z,r,s.h+.68+rand()*.54,0x5d422e,6,r*.84,3);
        detail.post(x,y+s.h-.23,z,r*1.12,.167,0xb09158,6);
      }
      // Battered, layered upper lip, with spalls on the working side.
      for(let i=0;i<400;i++){
        const z=3+rand()**1.25*136,s=section(z),x=s.x+side*(s.span*(.53+.22*rand()));
        const h=s.h*(1-smooth(.43,1.01,Math.abs(x-s.x)/s.span)*.92);
        cobble(detail,rand,x,water(x,z)+h-.1,z,.13+rand()*.39);
      }
      // Reeds in gravel pockets above the waterline.
      for(let i=0;i<139;i++){
        const z=17+rand()*129,s=section(z),x=s.x+side*s.span*(.39+.18*rand());
        const y=water(x,z)+s.h-.38;
        for(let j=0;j<19;j++){
          const u=x+rand()-.5,v=z+rand()-.5;
          detail.tri([u-.076,y,v],[u+.076,y,v],[u+.57*side*rand(),y+.6+rand()*.71,v+rand()-.5],
            HanArt.tone(0x949450,.52+rand()*.68));
        }
      }
    }
    // Finish the upstream prow across the gap between the side courses.
    for(let i=0;i<15;i++){
      const z=i*.93-1,s=section(z),w=Math.max(.72,s.span-.18*i);
      const y=crest(z)-.29;
      cage(detail,rand,[s.x-w,y,z],[s.x+w,y,z+.11],.59);
    }
    // Dry reserve baskets and leaning poles by the crew's work site.
    for(const [x,z] of [[4.1,33],[-4,47],[6,68]]){
      for(let i=0;i<3;i++){
        const u=x+(i===2?.5:i),h=i===2?1.34:.39;
        cage(detail,rand,[u,crest(z)+h,z],[u+.17,crest(z+4)+h,z+4],.49);
      }
      for(let j=0;j<8;j++){
        const u=x+1.14+.126*j;
        detail.beam([u,crest(z+4)-.36,z+4],[x-.921+rand(),crest(z)+2.63+rand()*.17,z+.92],
          .071,HanArt.tone(0xb39256,.77+rand()*.33),3,.056);
      }
    }
    const near=detail.mesh(group,ctx.mat);near.name='竹笼石堤';
    const crew=HanTraffic.walkers(ctx,group,9);
    const workers=Array.from({length:9},(_,i)=>HanPeople.resident(32+i,1,i%8,.96,1,'dyke'));
    ctx.renderer.shadowMap.needsUpdate=true;
    return (time,close)=>{
      if(near.visible!==close)ctx.renderer.shadowMap.needsUpdate=true;
      near.visible=close;
      if(!close){crew.begin(false);return}
      for(const p of hits)ctx.water.hit(p.x,p.z,o.angle,.00157,1,.012,p.x);
      crew.begin(true);
      for(let i=0;i<9;i++){
        const step=(time+23.7*i+3.7*Math.sin(i*9))%210,leg=step%105,dir=step<105?1:-1;
        const z=12+(dir===1?leg:105-leg),worker=workers[i];
        const turn=smooth(102,105,leg),yaw=(dir<0?Math.PI:0)-Math.PI*turn;
        worker.look.grade=(crest(z+.29)-crest(z-.29))/.58*Math.cos(yaw);
        crew.person(worker,section(z).x+dir*.81*Math.cos(turn*Math.PI),crest(z),z,yaw,
          time/(worker.height*worker.stride)+i*.73,time);
      }
      crew.finish();
    };
  }

  function install(ctx){
    const o=site(ctx.geo),{nose}=o;
    let group,tick;
    function update(time){
      const {width,x,z}=ctx.view,d=Math.hypot(nose.x-x,nose.z-z);
      // Do not cache a profile sampled from a neighbouring high-res sheet.
      if(width>9||d>width*2+.38||ctx.geo.station?.name!=='都江堰'){
        if(group?.visible){group.visible=false;ctx.renderer.shadowMap.needsUpdate=true}
        if(group&&(d>12||width>21)){HanCities.clearGroup(group);group=tick=null}
        return;
      }
      if(!group){
        group=new THREE.Group();group.name='湔堋';
        group.rotation.y=o.angle;
        group.scale.setScalar(.001);
        tick=build(ctx,o,group);ctx.scene.add(group);
        ctx.renderer.shadowMap.needsUpdate=true;
      }
      if(!group.visible)ctx.renderer.shadowMap.needsUpdate=true;
      group.visible=true;group.position.set(nose.x,ctx.geo.surface(nose.x,nose.z),nose.z);
      group.scale.y=.001*ctx.geo.exaggeration/1.18;
      tick(time,width<1.65);
    }
    return {update};
  }
  if(typeof module!=='undefined')module.exports={site,locate,section,length};
  else root.HanDujiang={locate,install};
})(globalThis);
