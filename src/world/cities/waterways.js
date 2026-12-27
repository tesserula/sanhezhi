// SPDX-License-Identifier: MPL-2.0
/* Local waterways, embankments, plank walkways and small gate markets.
 * All dimensions are metres in the same local frame as the walls. */
(function(root){
  'use strict';
  const {mix,random}=HanWorld,{tone}=HanArt;
  const wood=0x704731,dark=0x472d22,plank=0x967458,haze=0x54716a;

  function bridgeY(s,d){
    const y=1-Math.min(1,Math.abs(d*2/s.length))**3;
    return (s.outer?.138:.247)+(s.outer?1.151:1.32)*y;
  }
  function footing(p,x,z){
    for(const s of p.spans){
      const dx=x-s.x,dz=z-s.z;
      if(Math.abs(dx)>s.length||Math.abs(dz)>s.length)continue;
      const u=s.angle?Math.cos(s.angle)*dx-Math.sin(s.angle)*dz:dx;
      const v=s.angle?Math.sin(s.angle)*dx+Math.cos(s.angle)*dz:dz;
      if(Math.abs(u)<s.width*.5&&Math.abs(v)<s.length*.5)return bridgeY(s,v);
    }
    return .208;
  }
  function span(b,s,rand,lantern){
    const {length,width,x,z,angle}=s;
    b.place(x,0,z,angle);
    const n=Math.round(length/.39),half=width*.5;
    for(let i=0;i<n;i++){
      const front=(i/n-.5)*length+.008,back=((i+1)/n-.5)*length-.008;
      const v=bridgeY(s,front),u=bridgeY(s,back);
      b.quad([-half,v,front],[-half,u,back],[half,u,back],[half,v,front],tone(plank,.77+rand()*.37),3);
    }
    const steps=Math.ceil(length/2.95);
    for(let i=0;i<=steps;i++){
      const u=(i/steps-.5)*length,v=u+length/steps;
      const h=bridgeY(s,u),h1=bridgeY(s,v);
      if(i>0&&i<steps&&i%2===0)b.box(0,h-.42,u,width+.33,.28,.36,wood,3);
      for(const sign of [-1,1]){
        const x=sign*(half-.156);
        b.box(x,-.32,u,.224,h+1.54,.225,wood,3);
        b.box(x,h+1.172,u,.301,.141,.31,0x533622,3);
        if(i%2===0)b.box(x*.81,-.28,u,.43,h+.076,.44,dark,3);
        if(i===steps)continue;
        b.beam([x,h-.136,u],[x,h1-.136,v],.146,wood,3);
        b.beam([x,h+.485,u],[x,h1+.485,v],.057,wood,3);
        b.beam([x,h+1.032,u],[x,h1+1.032,v],.085,wood,3);
      }
    }
    if(s.outer&&s.width>7)for(const i of [-1,1])for(const j of [-1,1]){
      const u=half*i,v=j*(length/2-2.8);
      b.box(u,.15,v,.22,3.05,.22,dark,3);
      b.box(u-i*.32,3.17,v,.967,.13,.146,wood,3);
      lantern(b,u-i*.599,2.72,v,.251);
    }
  }
  function build(b,p,t,style,plant,home,art){
    const {lantern,pavilion,market,roof}=art;
    const rand=random(t.id*827+33571);
    b.place(0,0,0);
    const nearSpan=(x,z,r)=>p.spans.some(a=>Math.abs(Math.cos(a.angle)*(x-a.x)-Math.sin(a.angle)*(z-a.z))<r+a.width*.5&&Math.abs(Math.sin(a.angle)*(x-a.x)+Math.cos(a.angle)*(z-a.z))<a.length*.5+7);
    const interp=(a,b,f)=>[mix(a[0],b[0],f),mix(a[1],b[1],f)];
    // A splash of damp soil under the reeds makes the waterline legible
    // even when the crowns of trees obscure the edge of the moat.
    const verge=random(68331+t.id*771);
    function reeds(x,z,thick){
      const h=.33+verge()*.72;
      const tint=verge()<.5?0x958047:0x6e7136;
      const radius=.72+verge()*.79;
      for(let j=0;j<thick;j++){
        const a=verge()*Math.PI*2,l=radius*verge();
        const u=x+Math.cos(a)*l,v=z+Math.sin(a)*l;
        const y=.28+(.44+verge()*.8)*h,lean=.23+verge()*.52,w=.024+verge()*.053;
        const ca=Math.cos(a*1.92),sa=Math.sin(a*1.92);
        b.tri([u-w*sa,.121,v+w*ca],[u+w*sa,.121,v-w*ca],
          [u+lean*ca,y,v+lean*sa],tone(tint,.52+.69*verge()));
      }
    }
    for(const q of p.ditches){
      const a=q.a,u=q.b,c=q.c,d=q.d;
      const n=Math.max(2,Math.ceil(Math.hypot(u[0]-a[0],u[1]-a[1])/8));
      let prev=null;
      for(let k=0;k<=n;k++){
        const f=k/n,L=interp(a,u,f),R=interp(d,c,f);
        const left=k>0&&k<n?(rand()-.5)*.088:0;
        const right=k>0&&k<n?(rand()-.5)*.125:0;
        const bank=(r,y)=>[mix(L[0],R[0],r),y,mix(L[1],R[1],r)];
        const here=[
          bank(left-4.91/p.moat,-.04),bank(left-1.96/p.moat,.57+rand()*.37),bank(left,.161),
          bank(1+right,.161),bank(1+right+2.16/p.moat,.58+rand()*.36),bank(1+right+5.2/p.moat,-.04)
        ];
        if(prev)for(let i=0;i<5;i++){
          const water=i===2,border=i===0||i===4;
          b.quad(prev[i],prev[i+1],here[i+1],here[i],water?haze:tone(border?0x747244:0x84795b,.82+rand()*.31),water?11:10);
        }
        prev=here;
        for(const sign of [-1,1]){
          const row=sign===1?1+right:left;
          const [x,,z]=bank(row+sign*(2.7+rand()*3.9)/p.moat);
          const [rx,,rz]=bank(row);
          if(!nearSpan(rx,rz,1.52)&&verge()<.61){
            reeds(rx,rz,16);
            if(verge()<.61)reeds(rx+verge()*2.93-1.41,rz+verge()*2.9-1.21,11);
          }
          if(nearSpan(x,z,7))continue;
          if(rand()<(sign>0?.41:.08)){
            const n=1+Math.floor(3*rand());
            for(let i=0;i<n;i++)plant(x+rand()*3-1.5,z+rand()*3-1.5,(sign<0?2.5:5.3)+rand()*(i?4:7.1));
          }
          if(rand()<.27){
            const [rx,,rz]=bank(row);
            for(let j=0;j<5;j++){
              const du=rand()*1.4-.7,dv=rand()*1.4-.7;
              b.tri([rx+du,.13,rz+dv],[rx+du+.29,.13,rz+dv+.23],[rx+du+.12,.34+rand()*.91,rz+dv+.29],tone(0x8b8b4f,.81+rand()*.32));
            }
          }
          if(rand()<.12){
            const [rx,,rz]=bank(row+sign*.042);
            b.box(rx,.105,rz,1.7+rand()*.82,.43+rand()*.39,1.08+rand(),0x796d51,1,.66);
          }
        }
      }
    }
    for(const q of p.canals){
      const half=q.width*.5,l=q.from-27-p.moat*.67,r=q.to+27+p.moat*.67;
      const angle=q.axis?-Math.PI*.5:0;
      const point=(u,v=0)=>q.axis?[q.at-v,u]:[u,q.at+v];
      const intersect=p.canals.filter(o=>o.axis!==q.axis).sort((a,b)=>a.at-b.at);
      const base=q.axis?.291:.293;
      b.place(q.x??0,0,q.z??0,angle);
      b.quad([l,base,half],[r,base,half],[r,base,-half],[l,base,-half],haze,11);
      // Break the quay at side canals, leaving a continuous water surface.
      for(const side of [-1,1]){
        const v=side*(half+.57);
        const [ax,az]=point(0);
        b.place(ax,0,az,angle);
        let start=q.from;
        for(const branch of [...intersect,{at:q.to,width:-1.36}]){
          const end=branch.at-branch.width*.5-.68;
          const u=(start+end)*.5,span=end-start;
          b.box(u,.101,v,span,.63,1.2,0x978975,1);
          b.box(u,.08,v+side*1.94,span,.49,3.51,0xa79072,10);
          if(span>11)for(let i=0;i<Math.ceil(span/23);i++){
            const [x,z]=point(u,v+side*(.96+verge()*.685));
            (b.footpaths??=[]).push({x,z,length:span-5.7,floor:.579,
              angle:angle+(verge()<.5?-1:1)*Math.PI/2});
          }
          start=branch.at+branch.width*.5+.68;
        }
        for(let pos=q.from+23;pos<q.to-21;pos+=4.09+rand()*8.13){
          const [x,z]=point(pos,v);
          if(nearSpan(x,z,5.8)||intersect.some(o=>Math.abs(o.at-pos)<o.width/2+6))continue;
          if(rand()<.48){
            const [u,w]=point(pos,v+side*(1.17+rand()*2.11));
            plant(u,w,4.89+rand()*7.95);
          }else if(rand()<.31){
            b.place(x,0,z,angle+(side<0?0:Math.PI));
            b.box(0,.54,1.2,4.21,.28,3,plank,3);
            for(const k of [-1,1])b.box(2*k,.13,2.49,.24,.99,.26,dark,3);
            if(verge()<.84){
              for(let i=0;i<1+3*verge();i++)b.post(i*.63-1.27,.819,1.36+verge()*.76,.297,
                .48+.43*verge(),i%2?0x88542d:0xab8656,7,.213,4);
              const [u,,v]=b.transform(1.26,0,1.63);
              (b.footpaths??=[]).push({x:u,z:v,angle:Math.atan2(b.b,b.a),length:1.6,floor:.827});
            }
          }
        }
      }
      for(const s of [-1,1]){
        const [x,z]=point(s>0?q.to:q.from),y=6.35+t.rank*1.14;
        b.place(x,0,z,angle+s*Math.PI/2);
        for(const j of [-1,1]){
          b.box(j*(half+1.1),0,0,3.33,y+.15,15.4,style.wall,9);
          b.box(j*(half-.21),0,7.84,.47,4.16,.6,wood,3);
        }
        b.box(0,4.2,0,q.width+4.67,y-3.73,14.8,style.wall,9);
        b.box(0,3.91,7.51,q.width+3.81,.55,.67,dark,3);
        pavilion(b,0,y+.44,0,q.width+.91,8.3,5.15,style,1);
      }
    }
    for(const s of p.spans)span(b,s,rand,lantern);
    if(p.builders)return;
    // A gate precinct extends beyond the curtain, with a small court
    // for porters, stalls, luggage, a well and a shaded roadside shelter.
    for(const gate of p.gates){
      const {x,z,angle}=gate;
      const cos=Math.cos(angle),sin=Math.sin(angle);
      const distance=p.moat&&!p.open.includes(gate.side)?p.moat+45:32;
      const site=(u,v)=>[x+cos*u+sin*v,z+cos*v-sin*u];
      if(gate.main){
        const [wx,wz]=site(18.26,distance+14.86);
        b.place(wx,0,wz,angle-.118);
        HanQuarter.well(b,0,0,style,roof);
        HanQuarter.cart(b,...site(-7.55,distance+9.95),angle+.29,rand);
        if(gate.central)HanQuarter.cart(b,...site(7.63,distance-3.4),angle-.217,rand);
      }
      for(const j of [-1,1]){
        const oblique=(rand()-.5)*.27,u=j*(15.5+rand()*5.8),v=distance+rand()*7.66;
        const [a,c]=site(u,v);
        const occupied=gate.central||rand()<.66;
        if(occupied){
          b.place(a,0,c,angle+oblique);
          b.box(0,-.19,0,19.7,.27,18,0x95805a,10,.94);
          if(j>0){
            b.box(0,0,-2.1,12.08,.47,7.32,0x85735e,1);
            for(const side of [-1,1]){
              for(const m of [-1.5,-.5,.5,1.5])b.post(m*3.45,.36,-2.1+side*2.52,.196,4.07,wood,6,.173,3);
              b.box(0,4.08,-2.1+side*2.58,12.14,.43,.33,dark,3);
              lantern(b,side*4.37,3.61,.63,.277);
            }
            roof(b,0,4.5,-2.1,13.91,8.38,2.81,style.tile,1,style.trim);
            b.box(0,.45,-2.2,9.12,.53,1.29,wood,3);
          }else{
            b.place(a,0,c,angle+oblique+Math.PI*.5);
            market(b,-2.46,.3,3.89,rand);
            market(b,1.8,.3,4.22,rand);
            for(let i=0;i<7;i++)b.post(rand()*7-3.5,.13,rand()*2.6+1.44,.32,.49+rand()*.29,i%2?0x674a2d:0xa8834d,7,.29,3);
          }
          for(let i=0;i<4;i++){
            const [tx,tz]=site(u+j*(5.9+rand()*5.44),v-10+19*rand());
            plant(tx,tz,5.67+rand()*8.91);
          }
        }
        if(!gate.main||t.rank<2)continue;
        const n=2+Math.floor(rand()*(1+t.rank));
        for(let k=0;k<n;k++){
          const [tx,tz]=site(j*(32+rand()*16+Math.floor(k/3)*23),distance+((k%3)-.41)*17+rand()*5.4);
          home(tx,tz,9.73+rand()*5.42,5.91+rand()*2.63,3.12+rand()*2.6,rand()<.5?3:0,angle+oblique);
          for(let l=0;l<2;l++)plant(tx+rand()*12-6,tz+rand()*5+4.27,4.13+rand()*7.66);
        }
      }
    }
  }
  function vessel(awning){
    const b=new HanArt.Batch();
    const sections=[[-4.27,.21,.93],[-3.86,.673,.825],[-3,.938,.719],[-1.94,1.062,.68],[1.43,1.077,.676],[3,.9,.763],[3.73,.592,.96],[4.28,.123,1.38]];
    for(let i=1;i<sections.length;i++){
      const [z0,w0,h0]=sections[i-1],[z,w,h]=sections[i];
      for(const s of [-1,1]){
        b.quad([s*w0*.62,-.44,z0],[s*w*.62,-.44,z],[s*w,h,z],[s*w0,h0,z0],s<0?0x634126:0x472e1b,3);
        b.beam([s*w0,h0,z0],[s*w,h,z],.089,0x947044,3);
        b.beam([s*w0*.81,h0-.517,z0],[s*w*.8,h-.517,z],.046,0x905336,3);
      }
      b.quad([-w0,h0-.091,z0],[w0,h0-.091,z0],[w,h-.098,z],[-w,h-.098,z],plank,3);
    }
    if(awning){
      const arc=(i,z)=>[Math.cos(i*Math.PI/9)*1.095,.72+1.69*Math.sin(i*Math.PI/9),z];
      for(let i=0;i<9;i++){
        b.quad(arc(i,-1.868),arc(i,1.79),arc(i+1,1.79),arc(i+1,-1.868),tone(0x776040,i%2?.9:1),13);
        for(const z of [-1.903,-.674,.674,1.836])b.beam(arc(i,z),arc(i+1,z),.048,0x3c2b1c,3);
      }
    }else{
      for(let j=0;j<5;j++)for(const s of [-1,1]){
        b.post(s*.404,.58,j*.731-1.42,.331,.72+j%3*.183,j%2?0x997249:0xb49a61,9,.373,4);
      }
    }
    const z=-2.81;
    b.post(0,.67,z,.284,.91,0x645340,7,.172,4);
    b.post(0,1.5,z,.219,.54,0x48505a,7,.271,4);
    b.post(0,1.951,z,.142,.338,0xbb8154,7,.116,4);
    b.post(0,2.174,z,.423,.227,0xab8856,12,.033,13);
    b.beam([.32,1.772,z-.21],[1.41,.31,z-.81],.053,0xc5a264,3);
    b.beam([1.32,.461,z-.763],[1.76,-.15,z-1.07],.126,wood,3);
    return b.geometry();
  }
  function traffic(ctx,t,p,parent){
    if(!p.canals.length&&!p.ponds.length)return;
    const T=window.THREE,r=random(441+t.id*913),sets=[[],[]];
    for(const q of p.canals){
      const axis=q.axis?'z':'x',other=q.axis?'x':'z';
      const stops=p.spans.filter(a=>!a.outer&&a[other]===q.at).map(a=>a[axis]);
      stops.push(q.from,q.to,...p.canals.filter(c=>c.axis!==q.axis).map(c=>c.at));
      stops.sort((a,b)=>a-b);
      for(let i=1;i<stops.length;i++){
        const a=stops[i-1],d=stops[i]-a;
        if(d<49)continue;
        const amount=Math.max(1,Math.round(d/86));
        for(let k=0;k<amount;k++){
          const s=r()<.5?1:-1,half=d/amount*.5;
          const move=r()<.58;
          sets[+(r()<.69)].push({q,mid:a+(2*k+1)*half,reach:move?Math.max(1,half-18):.21,
            rate:move?.038+r()*.035:.116,phase:r()*6.28,scale:.84+r()*.258,s,
            across:(move?.73+1.034*r():q.width*.5-2.52)*s});
        }
      }
    }
    for(const {built,x,z,rx,rz} of p.ponds){
      if(built){
        for(const s of [-1,1]){
          // A pair of curved trips on either side of the island keep the
          // boats clear of its steps and their bows pointed into the turn.
          for(let i=0;i<3;i++)sets[1].push({cx:x+s*239,cz:z+47,rx:149,rz:127,
            rate:s*.012,phase:i*Math.PI*2/3+.93*s,scale:1.11});
          sets[1].push({cx:x+s*9,cz:z+75,rx:.1,rz:.15,rate:0,phase:1.573,scale:1.153});
        }
      }else if(rx>=60&&rz>=43){
        const s=rx>135?-1:1;
        sets[1].push({cx:x+rx*.476*s,cz:z,rx:rx*.145,rz:rz*.408,rate:s*1.218/Math.max(rx*.18,rz*.41),
          phase:.177,scale:.843});
      }
    }
    const holder=new T.Object3D();
    ctx.sampans??=[vessel(false),vessel(true)];
    const draws=sets.map((ships,i)=>{
      const mesh=new T.InstancedMesh(ctx.sampans[i],ctx.mat,ships.length);
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.userData.shared=true;mesh.receiveShadow=true;mesh.frustumCulled=false;parent.add(mesh);
      ctx.mirror.vessel?.(mesh);
      return (time,x,z,width)=>{
        let count=0;
        mesh.visible=width<2.41;
        if(!mesh.visible)return;
        for(const {q,mid,reach,rate,phase,scale,s,across,cx,cz,rx,rz} of ships){
          const a=time*rate+phase;
          let u,v,angle,speed;
          if(q){
            // A narrow return loop keeps the bow tangent through a reversal.
            // Moored boats bob without leaving a travelling wake.
            const swing=reach>1?1.12*s:0;
            const along=mid+Math.sin(a)*reach,side=q.at+across+swing*Math.cos(a);
            const da=rate*reach*Math.cos(a),ds=-rate*swing*Math.sin(a);
            u=q.axis?side:along;v=q.axis?along:side;
            speed=swing?Math.hypot(da,ds):0;
            angle=swing?Math.atan2(q.axis?ds:da,q.axis?da:ds):(q.axis?s<0?0:Math.PI:s*Math.PI/2);
          }else{
            u=cx+rx*Math.cos(a);v=cz+rz*Math.sin(a);
            const dx=-rx*rate*Math.sin(a),dz=rz*rate*Math.cos(a);
            angle=rate===0?0:Math.atan2(dx,dz);
            speed=Math.hypot(dx,dz);
          }
          if(Math.hypot(x*1000-u,z*1000-v)>width*2450+31)continue;
          holder.position.set(u,.317+Math.sin(time*1.21+phase)*.034,v);
          holder.rotation.set(.017*Math.sin(time*1.59+phase),angle,.028*Math.cos(time*1.731+phase),'YXZ');
          const c=Math.cos(t.angle),sine=Math.sin(t.angle);
          const worldX=t.x+.001*(u*c+v*sine),worldZ=t.z+.001*(-u*sine+v*c);
          ctx.water?.boat(worldX,worldZ,t.angle+angle,Math.min(1,speed*.56),
            .0061*scale,phase,.83);
          holder.scale.setScalar(scale);holder.updateMatrix();
          mesh.setMatrixAt(count++,holder.matrix);
        }
        mesh.count=count;mesh.instanceMatrix.needsUpdate=true;
      };
    });
    return (...args)=>draws.forEach(f=>f(...args));
  }
  root.HanCanals={build,footing,traffic};

})(window);
