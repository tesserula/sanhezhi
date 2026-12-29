// SPDX-License-Identifier: MPL-2.0
/* A representative farm southeast of Xu. The shared crossbar and trailing
 * plough follow Han reliefs. The enclosing yard and stores appear in 196. */
(function(root,T){
  'use strict';
  const {Batch,tone}=HanArt;
  const {random}=HanWorld;
  const wood=0x674129;
  function team(ctx,parent){
    const b=new Batch(),group=new T.Group(),legs=[];
    parent.add(group);
    // Elliptic sections give the oxen a high shoulder and a low poll.
    for(const side of [-1,1]){
      const coat=side<0?0x543528:0x865334;
      const x=side*.77;
      let last;
      for(const [z,h,w,d] of [[-.94,.95,.12,.12],[-.72,.96,.33,.37],[0,.98,.39,.39],
        [.48,1,.35,.46],[.77,1.02,.22,.29],[.99,1.02,.21,.24],[1.21,.86,.19,.19],[1.32,.79,.135,.1],[1.39,.8,0,0]]){
        const ring=[];
        for(let j=0;j<=12;j++){
          const a=j*Math.PI/6;
          ring.push([x+Math.cos(a)*w,h+Math.sin(a)*d,z]);
          if(last&&j)b.quad(last[j-1],last[j],ring[j],ring[j-1],z>1.3?0x34251c:coat);
        }
        last=ring;
      }
      for(const s of [-1,1]){
        const a=[x+s*.34,1.21,1.04];
        b.beam([x+s*.13,1.14,1.03],a,.043,0xc5b488,0,.03);
        b.beam(a,[x+s*.415,1.35,1.135],.032,0xc5b488,0,.003);
        b.beam([x+s*.15,1.04,.93],[x+s*.326,1.069,.853],.064,coat,0,.027);
        b.post(x+s*.176,1.024,1.12,.029,.04,0x211a16,6);
        for(const k of [-1,1]){
          const shin=new Batch();
          shin.post(0,-.86,0,.059,.88,coat,6,.126);
          shin.post(0,-.87,.012,.074,.117,0x332523,6);
          const mesh=shin.mesh(group,ctx.mat);
          mesh.position.set(x+s*.18,.925,k*.55);legs.push([mesh,side+s*1.57+k*1.47]);
        }
        b.beam([x+s*.224,1.3,.726],[x+s*.11,.794,.63],.026,wood);
      }
      b.beam([x,1.1,-.86],[x+.08,.35,-1.11],.034,coat);
    }
    b.box(0,1.27,.73,2.49,.137,.15,wood,3);
    b.beam([0,1.32,.73],[0,.36,-2.06],.067,wood,3);
    const [w,h,d]=HanGait.handles.plough,base=.07,tail=-2.94;
    const level=h+base,tip=tail+d;
    b.beam([0,.05,-1.68],[0,level,tip],.06,wood,3);
    b.beam([-w,level,tip],[w,level,tip],.029,wood,3);
    for(const s of [-1,1])b.beam([s*w,level,tip-.13],[s*w,level,tip+.091],.019,wood,3);
    b.box(0,.04,-1.86,.25,.14,.65,0x493726,0,.54);
    b.mesh(group,ctx.mat);
    const farmer=HanTraffic.walkers(ctx,group,1),driver=HanPeople.resident(15,0,2,1,.834,'plough');
    return t=>{
      // Turn at the headlands while keeping yoke, team and plough together.
      const phase=(t+11)%62/31,back=phase>=1,u=phase%1;
      const turn=HanWorld.smooth(.89,1,u),along=Math.min(u/.89,1);
      group.position.set(-8+.13*Math.sin(phase*Math.PI),.07,13+(back?1-along:along)*23);
      group.rotation.y=(back?Math.PI:0)+Math.PI*turn;
      for(const [m,p] of legs)m.rotation.x=.28*Math.sin(t*4.7+p);
      farmer.begin(true);
      farmer.person(driver,0,base,tail,0,t*.834/(driver.height*driver.stride),t,1-turn);
      farmer.finish();
    };
  }
  function build(ctx,group,detail,organised){
    const b=new Batch(),rand=random(196),{styles,dwelling,roof}=HanCities;
    const season=ctx.lighting.season,trees=[];
    const winter=season==='冬',ripe=season==='秋';
    const crops=winter?[0x866342,0x807041,0x685337]:ripe?[0xb8923d,0x978839,0x97703a]:
      season==='夏'?[0x627624,0x426926,0x838531]:[0x769033,0x85903e,0x617e32];
    const field=(x,z,w,d,ploughed)=>{
      const grain=random(Math.round((x+100)*7251+(z+100)*137)),color=grain();
      const soil=ploughed?0x805e41:crops[Math.floor(color*3)],straw=ripe?0xc69e51:0x819244;
      b.box(x,-.09,z,w,.146,d,soil,10);
      for(const side of [-1,1]){
        b.box(x+side*w*.5,-.02,z,.56,.23,d,0x807440,10,.99);
        b.box(x,-.02,z+side*d*.5,w,.24,.44,0x998155,10,.987);
      }
      if(!detail)return;
      // A continuous crest and two slumped sides replace square blocks.
      // The cultivated surface and individual blades share each crest.
      const rows=Math.ceil(d/1.65),bare=ploughed||winter;
      const height=ploughed?.076:winter?.11:ripe?.47:season==='夏'?.34:.159;
      const near=Math.abs(x)<26&&z===24;
      for(let q=.37;q<w-.23;q+=.59){
        const u=x-w*.5+q,shade=.77+grain()*.34;
        let last;
        for(let k=0;k<=rows;k++){
          const r=z+d*(k/rows-.5),m=u+.133*Math.sin(r*.39)+grain()*.075;
          const v=.062+height*(.68+grain()*.49)*Math.min(1,k,rows-k);
          const crest=[m,v,r],row=[[m-.31,.049,r],crest,[m+.31,.049,r]];
          if(last){
            const c=tone(soil,shade*(.86+grain()*.24));
            for(let side=0;side<2;side++)b.quad(last[side],row[side],row[side+1],last[side+1],c,10);
            if(!bare)for(let l=0;l<(near?18:4);l++){
              const t=grain(),a=HanWorld.mix(last[1][0],m,t)+.32*(grain()-.5);
              const y=HanWorld.mix(last[1][1],v,t)*.75,f=r-(1-t)*d/rows;
              const tip=[a+grain()*.22-.074,y+.11+height*(.32+grain()*.62),f-.103];
              const leaf=tone(straw,.58+grain()*.61);
              b.tri([a-.09,y,f-.102],[a+.089,y,f+.109],tip,leaf);
              if(near)b.tri([a-.067,y,f+.097],[a+.067,y,f-.098],tip,leaf);
            }
          }
          last=row;
        }
      }
    };
    for(const [x,w] of [[-68,32],[-40,21],[-14,25],[14,22],[43,30],[72,22]]){
      for(const [z,d] of [[-64,38],[-22,39],[24,44],[66,33]]){
        if(z===-22&&Math.abs(x)<28)continue;
        field(x,z,w,d,x===-14&&z===24||rand()<.17);
      }
    }
    // The threshing floor is open to the south. The storage bins and
    // cart access, absent in the early scenarios, follow the field paths.
    b.box(-1,-.19,-22,56,.33,40,0xb49265,10);
    for(const [x,z,w] of [[-18,-36,14],[0,-36,15],[-21,-25,8]]){
      dwelling(b,x,.14,z,w,6.6,2.8,x===0?0x4d5149:0x83714d,styles[1]);
    }
    b.place(0,0,0);
    HanQuarter.well(b,-12,-25,styles[1],roof);
    if(organised){
      for(const sign of [-1,1]){
        b.box(-1+sign*27,.032,-22,.62,1.96,40,0xb89062,9);
        b.box(-1+sign*15,.05,-3,24,1.87,.612,0xaa895c,9);
        b.box(-1+sign*2.74,.05,-3,.29,3.45,.28,wood,3);
      }
      b.box(-1,.07,-41.7,54,1.9,.66,0xaa895c,9);
      roof(b,-1,3.35,-3,7.92,3.16,1.21,0x575a4e,1);
      for(const x of [13,21])for(const z of [-34,-24,-14])HanQuarter.store(b,x,z,6.43,3.6+rand()*.7,0x99703e);
      for(const x of [-17,-14,-11])for(const z of [-10,-14]){
        b.post(x,.13,z,1.23,1.68,0xb9934a,11,1.08,13);
        b.post(x,1.8,z,1.24,1.12,0xc2a75b,11,.05,13);
      }
    }
    for(const x of [-29,27.5,59.8])for(let j=0;j<11;j++){
      const z=-64+j*13+rand()*4;
      if(x<40&&Math.abs(z+19)<29)continue;
      trees.push({x,z,h:3.9+rand()*6.27,y:-.17});
    }
    for(const side of [-1,1])trees.push({x:side*15,z:-4.71,h:8.35,y:0});
    if(detail){
      HanQuarter.cart(b,6,-12,.32,rand,.14);
      HanQuarter.cart(b,-7,-20,-.67,rand,.14);
      b.place(0,0,0);
      for(let i=0;i<24;i++)b.post(-18+rand()*14,.145,-30+rand()*2,.34,.63+rand()*.34,0x976239,8,.26,4);
      for(const x of [1.96,-.86]){
        for(let j=0;j<=46;j+=2.3)b.post(x,.035,j+1,.068,.94,wood,5,.049,3);
        b.box(x,.65,24,.091,.084,46,wood,3);
      }
    }
    ctx.foliage.plant(group,trees,412);
    b.mesh(group,ctx.mat,detail).name=organised?'屯田与粮囤':'田舍';
    if(detail){
      const drive=team(ctx,group);
      const walk=HanTraffic.crowd(ctx,{id:196},{gates:[],streets:[],districts:[],stalls:[]},group,[
        {x:-.27,z:6,angle:0,length:52,floor:.14},{x:-1,z:-26,angle:Math.PI*.5,length:16,floor:.14},
        {x:-16,z:-20,angle:Math.PI*.5,length:11,floor:.14},{x:10,z:-6,angle:1.57,length:16,floor:.14}
      ]);
      return t=>{walk(t,0,0,.23);drive(t)};
    }
  }
  root.HanTuntian={build};
})(window,THREE);
