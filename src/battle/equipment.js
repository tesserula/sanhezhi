// SPDX-License-Identifier: MPL-2.0
/* Formed metal, leather and brocade. Build into the troop vertex buffer
 * so the fittings share the pose, shadow and draw call of their bearer. */
function battleEquipment(T,K,U){
  'use strict';
  const {v3,xf,seg,tube,lathe,rng}=K,PI=Math.PI;
  const brass=[1.36,1.27,1.04],steel=[1.05,1.08,1.12],red=[2.25,1.28,1.1];
  function bead(B,at,r,rect,limb,color=brass,scale=[1,1,1],sides=6){
    B.add(new T.SphereGeometry(r,sides,Math.max(3,Math.floor(sides*.62))),{m:xf(...at,0,0,0,...scale),rect,color,values:{limb}});
  }
  function cord(B,points,r,rect,limb,color,radial=5){
    const path=points.map(p=>v3(...p));
    B.add(tube(path,Array.isArray(r)?r:points.map(()=>r),radial),{rect,color,values:{limb}});
  }
  // Shared hem positions, opposite normals on the two faces.
  function sheet(B,n,m,point,rect,limb,color,back=true){
    for(let side=0;side<=(back?1:0);side++){
      const xyz=[],uv=[],idx=[];
      for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
        xyz.push(...point(i/n,j/m));uv.push(i/n,1-j/m);
        if(i&&j){
          const d=j*(n+1)+i,a=d-n-2,b=a+1,c=d-1;
          if(side)idx.push(a,b,d,a,d,c);else idx.push(a,d,b,a,c,d);
        }
      }
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      g.setIndex(idx);g.computeVertexNormals();
      B.add(g,{rect,color:side?color.map(x=>x*.69):color,values:{limb}});
    }
  }
  // Each row gives the height, spine, cutting edge and half thickness.
  function blade(B,m,sections,limb,bright=1){
    for(const s of [-1,1]){
      const xyz=[],uv=[],idx=[];
      sections.forEach(([y,spine,edge,r],j)=>{
        for(const [q,x] of [[0,0],[.08,1],[.63,.83],[.91,.48],[1,0]]){
          const i=xyz.length/3;
          xyz.push(x*r*s,y,spine+(edge-spine)*q);uv.push(q,j/(sections.length-1));
          if(q&&j){
            if(s>0)idx.push(i-6,i-5,i,i-6,i,i-1);
            else idx.push(i-6,i,i-5,i-6,i-1,i);
          }
        }
      });
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      g.setIndex(idx);g.computeVertexNormals();
      B.add(g,{m,rect:U.steel,color:steel.map(c=>c*bright),values:{limb}});
    }
  }
  function dao(B,hand,hi,short=false){
    const arm=short?22:5;
    const base=xf(...hand,-.55,0,0,1,short?.74:1,1);
    const part=(geo,y,rect,color)=>B.add(geo,{m:base.clone().multiply(new T.Matrix4().makeTranslation(0,y,0)),rect,color,values:{limb:arm}});
    part(new T.CylinderGeometry(.016,.017,.186,hi?8:4),0,U.leather);
    if(!hi){
      part(new T.BoxGeometry(.017,.77,.052),.474,U.steel);
      part(new T.ConeGeometry(.028,.112,4).scale(.32,1,1),.912,U.steel);
      return;
    }
    blade(B,base,[[.087,.019,-.034,.009],[.127,.02,-.036,.009],[.46,.022,-.032,.008],
      [.76,.026,-.027,.007],[.856,.029,-.02,.006],[.904,.031,-.004,.005],[.965,.036,.035,.0004]],arm,.91);
    part(new T.CylinderGeometry(.05,.043,.02,10).scale(.69,1,1.28),.09,U.gold,brass);
    part(new T.CylinderGeometry(.027,.036,.04,8).scale(.52,1,1.18),.115,U.gold);
    part(new T.TorusGeometry(.034,.008,5,16).rotateY(PI/2),-.128,U.steel);
    for(const y of [-.09,-.062,.064])part(new T.CylinderGeometry(.019,.019,.011,7),y,U.gold);
  }
  function shield(B,c,w,h,large){
    const [x,y,z]=c,point=(s,t)=>[x+1.1*Math.sin(s*w/1.1),y+h*(t*(1-.4*s*s*t)-.5),z+1.1*(1-Math.cos(s*w/1.1))+.01];
    for(const edge of [-.5,.5]){
      cord(B,[point(edge,0),point(edge,1)],.016,U.leather,6);
      cord(B,Array.from({length:11},(_,i)=>point(i*.1-.5,edge+.5)),.015,U.leather,6);
      for(const t of [.05,.33,.63,.94]){
        const p=point(edge*.915,t);p[2]-=.013;
        bead(B,p,.011,U.gold,6,brass,[1,1,.8],5);
      }
    }
    B.add(new T.TorusGeometry(large?.085:.075,.007,5,20),{m:xf(x,y,z-.005),rect:U.gold,values:{limb:6}});
  }
  function grip(B,[x,y,z]){
    cord(B,[[x,y-.134,z-.068],[x,y-.134,z],[x,y+.134,z],[x,y+.134,z-.068]],.014,U.leather,6,[.89,.78,.65],7);
    for(const end of [-.134,.134])bead(B,[x,y+end,z-.051],.024,U.gold,6,brass,[1,1,.53]);
  }
  function tassel(B,[x,y,z],hi){
    const axis=dy=>[x,y+dy,z];
    if(!hi){
      B.add(seg(axis(-.163),axis(-.015),.043,.021,4),{rect:U.tassel,color:red,values:{limb:5}});
      return;
    }
    const random=rng(761);
    for(let i=0;i<15;i++){
      const angle=2*PI*i/15,length=.114+.091*random(),radius=.029+.028*random();
      const point=(h,r,t)=>v3(x+r*Math.cos(angle+t),y-h,z+r*Math.sin(angle+t));
      const path=[point(.022,.015,0),point(.049,.022,.15),
        point(.088,.026,.28),point(length,radius,.16+random()*.39)];
      B.add(tube(path,[.005,.009,.008,.002],4,5),{rect:U.tassel,
        color:[1.04+1.06*random(),.89,.76],values:{limb:29}});
    }
    B.add(seg(axis(-.036),axis(.005),.024,.019,10),{rect:U.leather,values:{limb:5}});
    for(const dy of [-.032,-.009])B.add(seg(axis(dy),axis(dy+.006),.0246,.0246,10),
      {rect:U.gold,color:brass,values:{limb:5}});
  }
  function halberd(B,hand,style){
    const [x,y,z]=hand,axis=dy=>[x,y+dy,z],tip=style===0?1.84:1.97;
    const hardware=(lo,hi,r,rect,color)=>B.add(seg(axis(lo),axis(hi),r,r*.975,10),{rect,color,values:{limb:5}});
    hardware(-.89,tip,.023,U.lacquer);
    hardware(-.95,-.79,.028,U.gold,brass);hardware(-.16,.32,.025,U.leather);
    for(const k of [-.78,-.73,-.17,-.12,.1,.29,.34,1.14,1.18,tip-.11,tip-.06,tip])hardware(k,k+.022,.027,U.gold,brass);
    hardware(tip-.2,tip+.054,.029,U.metal);
    hardware(tip-.04,tip+.056,.032,U.gold,brass);
    const m=xf(...axis(tip));
    if(style===0){
      blade(B,m,[[.04,.049,-.041,.023],[.126,.109,-.071,.024],[.24,.132,-.087,.026],
        [.37,.135,-.064,.023],[.51,.13,-.015,.017],[.606,.159,.076,.011],[.69,.205,.204,.0002]],5,.96);
      cord(B,[[x,y+tip+.07,z+.052],[x,y+tip+.22,z+.124],[x,y+tip+.4,z+.135]],.008,U.gold,5);
    }else{
      blade(B,m,[[.045,.022,-.022,.015],[.13,.058,-.058,.024],[.24,.05,-.05,.018],[.61,.001,-.001,.0005]],5,.93);
      if(style===1){
        blade(B,m,[[-.124,.01,-.016,.01],[-.018,-.069,-.134,.015],[.04,.03,-.176,.02],
          [.136,-.049,-.215,.016],[.194,-.159,-.225,.009],[.32,-.213,-.214,.0001]],5,.94);
        bead(B,axis(tip+.051),.047,U.gold,5,brass);
      }
    }
    const random=rng(121);
    for(let i=0;i<18;i++){
      const a=2*PI*i/18,s=Math.sin(a),c=Math.cos(a),d=.19+.21*random();
      cord(B,[[x+.024*s,y+tip-.053,z+.024*c],[x+.05*s,y+tip-.1,z+.05*c],
        [x+.059*s,y+tip-.17,z+.067*c+.027],[x+.046*s,y+tip-d,z+.057*c+.124]],
        [.009,.016,.014,.001],U.tassel,5,[2+random()*2,1,1]);
    }
  }

  // Raised beast mask on the commander's breastplate and horse frontlet.
  function mask(B,x,y,z,k,limb,trim){
    const p=(a,b,d)=>[x+k*a,y+k*b,z-k*d];
    const dot=(a,b,d,r,mat=U.gold,col=trim,scale)=>bead(B,p(a,b,d),r*k,mat,limb,col,scale,9);
    const arc=(ps,r,mat=U.gold,col=trim)=>cord(B,ps.map(q=>p(...q)),r*k,mat,limb,col,7);
    dot(0,0,0,.092,U.metal,[.54,.52,.5],[1,1,.32]);
    for(const r of [.074,.094])B.add(new T.TorusGeometry(r*k,.006*k,6,32),{m:xf(...p(0,0,.013)),rect:U.gold,color:trim,values:{limb}});
    for(const s of [-1,1]){
      dot(.035*s,.008,.027,.023,U.hair,[.75,.5,.34],[1.24,.8,.67]);
      dot(.033*s,.008,.042,.01,U.gold,brass,[1.2,.65,.73]);
      arc([[0,.013,.042],[s*.018,.037,.042],[s*.051,.034,.03],[s*.064,.051,.025]],.009);
      arc([[s*.061,.022,.031],[s*.051,-.012,.038],[s*.021,-.024,.052],[s*.041,-.04,.036]],.009);
      arc([[s*.028,-.017,.047],[s*.018,-.041,.048],[s*.001,-.038,.049]],.005);
      arc([[s*.023,.045,.034],[s*.008,.061,.03],[s*.021,.067,.025]],.004);
    }
    dot(0,.004,.042,.02,U.gold,trim,[.82,1.38,.91]);
    dot(0,-.015,.059,.02,U.gold,brass,[1.23,.58,.66]);
    B.add(new T.TorusGeometry(.022*k,.005*k,6,18),{m:xf(...p(0,-.06,.046)),rect:U.gold,color:trim,values:{limb}});
  }
  const regalia=[
    {cloak:[.69,.026,.015],trim:brass,plume:[.45,.048,.008]},
    {cloak:[.024,.13,.145],trim:[1.67,1.62,1.38],plume:[.035,.041,.036]},
    {cloak:[.78,.73,.63],trim:[1.5,1.4,1.32],plume:[.64,.61,.48]}
  ];
  function general(B,hand,variant){
    const {style,beard}=variant,{cloak,trim,plume}=regalia[style];
    const helm={limb:12};
    const random=rng(101+style);
    halberd(B,hand,style);
    // Overlapping orbital plates, central ridge, gilt rim and cheek lames.
    const brow=(a,t)=>[Math.sin(a)*(.13+t*.012),2.224-.066*t+.02*Math.sin(2*a)**2-.021*Math.cos(a*3)*t,
      .03-Math.cos(a)*(.151+t*.018)];
    sheet(B,36,4,(a,t)=>brow((a-.5)*2.64,t),U.metal,12,[1.14,1.07,.94]);
    for(const t of [.02,.94])cord(B,Array.from({length:31},(_,i)=>brow((i/30-.5)*2.64,t)),.005,U.gold,12,trim);
    for(let i=-5;i<=5;i++)bead(B,brow(i*.22,.43),.007,U.gold,12,trim);
    for(let i=-3;i<=3;i++){
      const a=i*.86;
      cord(B,[[.12,2.19],[.115,2.229],[.083,2.264],[.052,2.283],[.013,2.293]].map(([r,h])=>
        [r*Math.sin(a),h,.03-1.14*r*Math.cos(a)]),.0055,U.gold,12,trim);
    }
    mask(B,0,2.207,-.13,.43,12,trim);
    B.add(lathe([[.051,2.276],[.058,2.289],[.033,2.298],[.026,2.356],[.036,2.369]],20),
      {m:xf(0,0,.039),rect:U.gold,color:trim,values:helm});
    for(const s of [-1,1]){
      const cheek=(u,t)=>[s*(.112+.016*t+.02*Math.sin(PI*u)-.033*t*(1-u)),
        2.16-.172*t+.042*u,.05-.124*(1-u)-.021*Math.sin(PI*t)];
      sheet(B,10,6,cheek,U.lamellar,12,[1.26,1.11,.98]);
      for(const u of [0,.87])cord(B,Array.from({length:10},(_,i)=>cheek(u,i/9)),.005,U.gold,12,trim);
      for(const t of [.15,.42,.69,.93])bead(B,cheek(.17,t),.007,U.gold,12,trim);
      // Swept plume with a curved quill, dark bars and separate vanes.
      const plumeLine=t=>[s*(.018+.14*Math.sin(t*1.88)),2.348+.42*Math.sin(t*2.64)-.24*t*t,.04+.87*t*t+.21*t];
      const feather=(w,t)=>{
        const [x,y,z]=plumeLine(t),k=(w-.5)*.094*Math.pow(Math.sin(PI*t),.5);
        return [x+s*k*.78,y+k*Math.sin(PI*t),z-k*Math.cos(PI*t)];
      };
      sheet(B,4,32,feather,U.cloth,19,plume);
      cord(B,Array.from({length:29},(_,i)=>plumeLine(i/28)),Array.from({length:29},(_,i)=>.0063-i*.00018),U.linen,19,[.49,.33,.16]);
      for(let i=1;i<18;i++){
        const t=i/19;
        sheet(B,2,1,(u,v)=>feather(u,t+v*.014+Math.abs(.5-u)*.026),U.linen,19,[.57,.42,.24]);
      }
      for(let j=0;j<4;j++){
        const a=.161+j*.012;
        cord(B,[[.105*s,2.168,-.041],[s*(.14+.017*j),2.21-j*.019,.014],[s*a,2.287-j*.028,.115]],
          [.021,.016,.001],U.gold,12,trim,8);
      }
      // Curved lamellar pauldrons, bound on both edges. They ride
      // over the moving sleeve on a separate shoulder joint.
      const L=s<0?23:24;
      for(let j=0;j<4;j++){
        const y=1.928-.049*j,w=.121+j*.008;
        const lam=(u,v)=>{
          const a=(u-.5)*3.58;
          return [s*(.216+(.092+.012*v+.012*j)*Math.cos(a)),y-.084*v-.023*Math.cos(a)+.004*Math.cos(8*a),.04+(w+.009*v)*Math.sin(a)];
        };
        sheet(B,18,3,lam,U.lamellar,L,[1.13,1,.97]);
        cord(B,Array.from({length:21},(_,i)=>lam(i/20,.94)),.006,U.gold,L,trim);
        for(let i=1;i<9;i++)bead(B,lam(i/10,.73),.006,U.gold,L,trim);
      }
      cord(B,[[.076*s,1.965,-.039],[.13*s,1.937,-.076],[.214*s,1.942,-.069],
        [.285*s,1.93,-.044],[.276*s,1.939,.097],[.184*s,1.918,.14]],[.04,.041,.039,.027,.036,.052],U.cloth,0,cloak,9);
      bead(B,[s*.147,1.897,-.1],.037,U.gold,0,trim,[1,1,.53],12);
      for(let j=0;j<2;j++){
        cord(B,[[s*.149,1.9-j*.021,-.11],[s*.09,1.839-j*.025,-.122],[s*.015,1.827-j*.024,-.139]],.006,U.gold,0,trim);
      }
      // A flexible skirt of overlapped lames follows the thigh.
      const skirt=(u,v)=>{
        const a=(u-.5)*1.24;
        return [s*(.213+.142*Math.sin(v*1.86)-.078*a*a),1.541-.306*v+.035*a+.022*a*a,
          .021-.345*a-.071*v];
      };
      sheet(B,12,7,skirt,U.lamellar,0,[1.21,1.16,1.12]);
      for(const v of [.18,.44,.7,.968]){
        cord(B,Array.from({length:13},(_,i)=>skirt(i/12,v)),.007,U.leather,0);
        for(let i=1;i<11;i+=2)bead(B,skirt(i/11,v),.008,U.gold,0,trim);
      }
      for(const u of [.01,.99])cord(B,Array.from({length:8},(_,i)=>skirt(u,i/7)),.007,U.gold,0,trim);
    }
    mask(B,0,1.797,-.141,1,0,trim);
    for(let j=0;j<2;j++)B.add(new T.TorusGeometry(.19,.009,6,28),{m:xf(0,1.514+j*.04,.038,PI/2,0,0,1,.83,1),rect:U.gold,color:trim});
    for(let i=-4;i<=4;i++)bead(B,[.19*Math.sin(.31*i),1.534,.035-.162*Math.cos(.31*i)],.013,U.gold,0,trim);
    // Give the cloth enough clearance to lay over the horse's croup.
    const cape=(u,t)=>{
      const s=2*u-1,w=.225+.185*Math.sin(t*1.68),fold=Math.cos(8.5*PI*u+.83*t);
      return [s*w+.024*t*Math.sin(PI*t),1.947-.38*t-.45*t*t+.045*Math.cos(2.8*s)*t+.022*fold,
        .14+1.12*t-.065*s*s+.031*fold-.074*t*t];
    };
    sheet(B,44,20,cape,U.cloth,20,cloak);
    for(const k of [.008,.042,.958,.992])cord(B,Array.from({length:21},(_,j)=>cape(k,j/20)),.006,U.gold,20,trim);
    for(const k of [.904,.966])cord(B,Array.from({length:45},(_,i)=>cape(i/44,k)),.007,U.gold,20,trim);
    for(let i=0;i<19;i++){
      const a=.059+i*.046;
      cord(B,[[a,.934],[a+.022,.956],[a+.044,.934],[a+.022,.914],[a,.934]].map(q=>cape(...q)),.004,U.gold,20,trim);
    }
    if(beard){
      for(let i=0;i<79;i++){
        const s=i/39-1,r=random(),x=.064*s,y=2.023+.041*s*s+.002*r;
        const z=-.068+.044*s*s-.009*r,drop=(beard===2?.168:.086)*(.74+.36*r)*(1-.48*Math.abs(s));
        const a=v3(x,y,z+.007),b=v3(x*.97,y-.025,z-.012),c=v3(.89*x,y-drop*.7,z-.028);
        const d=v3(x*.68+.006*r,y-drop,z-.03+.013*r);
        B.add(tube([a,b,c,d],[.009,.008,.005,.0003],5),{rect:U.hair,color:[.65+1.3*r,.78+r,.88+r],values:{limb:21}});
      }
      for(const s of [-1,1])for(let j=0;j<11;j++){
        const z=-.087-.007*random();
        cord(B,[[s*.001,2.045+j*.0008,z],[s*.024,2.043+j*.0007,z-.003],[s*.04,2.035+j*.0008,z+.007],[s*(.054+j*.001),2.018-j*.002,z+.016]],[.003,.004,.003,.0004],U.hair,21);
      }
    }
  }

  function barding(B,variant){
    const {cloak,trim}=regalia[variant.style];
    const face=(u,t)=>{
      const s=(u-.5)*2;
      return [.097*s*(1-t*.49),1.749-.302*t-.05*Math.abs(s),-.957-.196*t-.022*Math.sin(Math.PI*t)+.036*s*s];
    };
    sheet(B,12,10,face,U.metal,5,[.94,.86,.76]);
    for(const i of [0,1])cord(B,Array.from({length:11},(_,j)=>face(i,j/10)),.006,U.gold,5,trim);
    mask(B,0,1.644,-1.049,.61,5,trim);
    for(const s of [-1,1]){
      const border=(a,t)=>[s*(.292+.031*Math.sin(PI*t)-.025*(a-.3)**2),1.31-.37*t-.085*Math.sin(a*PI),-.276+.84*a];
      sheet(B,12,6,border,U.cloth,0,cloak);
      for(const t of [.9,1])cord(B,Array.from({length:15},(_,i)=>border(i/14,t)),.009,U.gold,0,trim);
      for(let j=0;j<7;j++)bead(B,border(.06+j*.147,.81),.013,U.gold,0,trim);
      cord(B,[[s*.072,1.401,-1.045],[s*.142,1.344,-.879],[s*.207,1.263,-.621],
        [s*.274,1.157,-.452],[s*.292,1.204,-.157]],[.012,.013,.016,.022,.023],U.gold,5,trim);
      for(let j=0;j<9;j++){
        const f=j/8,x=s*(.27-.11*f),y=1.19-.059*Math.sin(PI*f)-.038*f,z=-.359-.343*f;
        bead(B,[x,y,z],.036,U.gold,0,trim,[1,1,.76],8);
        cord(B,[[x,y-.014,z],[x+s*.023,y-.058,z-.016],[x+s*.034,y-.158,z+.021]],[.029,.027,.006],U.tassel,0,red,6);
      }
      for(let j=0;j<10;j++){
        const p=[s*.052,1.72,-.847],a=.018*j;
        cord(B,[p,[s*(.041+a*.1),1.829,-.84],[s*(.028+a*.09),1.91-a*.421,-.78+a]],[.009,.014,.0007],U.tassel,5,red,5);
      }
    }
  }
  // Fitted to the Meshy horse's barrel, withers and narrow muzzle. Everything
  // above the bit follows the head. Only the four rein links lead to the hand.
  function harness(B,cloth,lod,variant,straps){
    const {trim,cloak}=variant?regalia[variant.style]:{trim:brass,cloak:cloth};
    const dark=[.56,.47,.42],hide=[.92,.76,.61];
    const path=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n));
    for(const s of [-1,1]){
      const rug=(u,t)=>{
        const z=-.267+.596*u+.019*t;
        const lift=z<0?1.32*z*z:.29*z;
        const roll=.032*Math.sin(PI*Math.min(1,t*1.47));
        const x=(.319-(z<0?.64:.28)*z*z)*Math.sin(t*1.88)+t*.016+roll;
        return [s*x,1.382+lift*(1-.82*t)-.437*t*t-.036*t*Math.sin(u*PI),z];
      };
      sheet(B,lod?3:14,lod?3:9,rug,U.cloth,0,cloak);
      const cheek=[[.089,1.401,-1.043],[.073,1.48,-1.007],[.097,1.576,-.939],
        [.101,1.698,-.895],[.074,1.796,-.883],[.041,1.846,-.854],[0,1.853,-.85]];
      const mirror=points=>points.map(([x,y,z])=>[s*x,y,z]);
      cord(B,mirror(lod?[cheek[0],cheek[2],cheek[4]]:cheek),.011,U.leather,5,dark,lod?3:7);
      if(lod)continue;
      // Broad dyed border, inner piping and a line of chased bosses.
      for(const t of [.94,1])cord(B,path(15,u=>rug(u,t)),t===1?.009:.004,t===1?U.leather:U.gold,0,trim);
      for(const u of [0,1])cord(B,path(10,t=>rug(u,t)),.009,U.leather,0,hide);
      for(let j=0;j<7;j++)bead(B,rug(.05+.15*j,.88),.009,U.gold,0,trim);
      if(variant)for(let j=0;j<5;j++){
        const u=.06+j*.2;
        cord(B,[[u,.87],[u+.04,.825],[u+.08,.87],[u+.04,.915],[u,.87]].map(a=>rug(...a)),.004,U.gold,0,trim);
      }
      // Girth, saddle tree, stirrup leather and flattened tread.
      cord(B,mirror([[.19,1.34,-.1],[.264,1.218,-.1],[.296,1.068,-.1],[.277,.904,-.1],
        [.2,.787,-.1],[.076,.746,-.1],[0,.741,-.1]]),.023,U.leather,0,dark,7);
      cord(B,mirror([[.184,1.39,-.105],[.262,1.295,-.151],[.313,1.161,-.18],[.336,1.03,-.193]]),.016,U.leather,0,hide);
      cord(B,mirror([[.336,.851,-.262],[.336,.953,-.253],[.336,1.031,-.197],[.336,.953,-.137],
        [.336,.851,-.131],[.336,.851,-.262]]),.01,U.gold,0,trim,7);
      B.add(new T.BoxGeometry(.108,.019,.122),{m:xf(s*.336,.85,-.196),rect:U.metal});
      bead(B,[0,1.459,s*.215],.12,U.leather,0,hide,[1.63,.54,.55],12);
      cord(B,path(16,f=>[.2*Math.cos(f*PI),1.455+.073*Math.sin(f*PI),s*.216]),.009,U.gold,0,trim,7);
      // Breast strap runs outside the shoulder, below the moving neck.
      const breast=[[0,1.106,-.711],[.093,1.113,-.696],[.177,1.128,-.651],[.226,1.14,-.565],
        [.242,1.155,-.447],[.235,1.177,-.32],[.262,1.217,-.154]];
      cord(B,mirror(breast),.02,U.leather,0,hide,7);
      for(let j=1;j<6;j++){
        const [x,y,z]=breast[j];
        bead(B,[s*x,y,z],variant?.027:.016,U.gold,0,trim);
        if(variant)cord(B,[[s*x,y-.02,z],[s*(x+.015),y-.066,z-.011],[s*(x+.022),y-.136,z+.014]],
          [.008,.024,.008],U.tassel,0,red,7);
      }
      const nose=[[0,1.487,-1.153],[.042,1.48,-1.13],[.063,1.463,-1.073],
        [.069,1.444,-1.025],[.051,1.413,-.991],[0,1.403,-.97]];
      const brow=[[0,1.72,-1.042],[.052,1.738,-1.018],[.086,1.754,-.979],[.09,1.76,-.927],[.083,1.754,-.887]];
      for(const band of [nose,brow])cord(B,mirror(band),.012,U.leather,5,dark,8);
      for(const pt of [cheek[1],cheek[2],cheek[3],brow[1],brow[3],nose[2]])
        bead(B,mirror([pt])[0],.014,U.gold,5,trim,[1,1,1],8);
      B.add(new T.TorusGeometry(.031,.005,7,20),{m:xf(s*.089,1.401,-1.043,0,PI/2),rect:U.gold,values:{limb:5}});
      const strap=straps[s<0?0:1];
      for(let i=0;i<4;i++)B.add(seg(strap[i].toArray(),strap[i+1].toArray(),.007,.007,5),
        {rect:U.leather,values:{limb:(s<0?15:19)+i}});
    }
    if(lod)return;
    bead(B,[0,1.412,0],.2,U.leather,0,hide,[1.05,.276,1.16],16);
    bead(B,[0,1.106,-.716],.053,U.gold,0,trim,[1,1,.36],12);
    bead(B,[0,1.106,-.733],.027,U.leather,0,dark,[1,1,.41],10);
    B.add(seg([-.089,1.401,-1.043],[.089,1.401,-1.043],.007,.007,7),{rect:U.metal,values:{limb:5}});
    if(variant){
      cord(B,[[0,1.724,-1.044],[0,1.645,-1.078],[0,1.568,-1.121],[0,1.487,-1.153]],.01,U.leather,5,hide,7);
      bead(B,[0,1.718,-1.048],.035,U.gold,5,trim,[1,1,.54],12);
      bead(B,[0,1.717,-1.065],.017,U.tassel,5,red,[1,1,.47],9);
    }
  }
  return {dao,shield,grip,tassel,general,barding,harness};
}

// Positions are still in the export's coordinate system. Keep the packed
// UVs and normals until a particular combination of weapons is requested.
function armoryData(buffer){
  const fail=()=>{throw Error('兵器网格数据不完整')};
  if(buffer.byteLength<4)fail();
  const size=new DataView(buffer).getUint32(0,true);
  if(size%4||4+size>buffer.byteLength)fail();
  const header=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,4,size)));
  if(header.version!==1||header.parts?.length!==6)fail();
  let offset=4+size;
  const parts=new Map();
  function read(A,n){
    if(offset+n*A.BYTES_PER_ELEMENT>buffer.byteLength)fail();
    const values=new A(buffer,offset,n);offset+=values.byteLength;return values;
  }
  for(const {name,detail,count,indices} of header.parts){
    const key=name+(detail?'-high':'-mid');
    if(!['saber','shield','spearhead'].includes(name)||parts.has(key)||!Number.isInteger(count)||
      count<=0||count>65535||!Number.isInteger(indices)||indices<=0||indices%3)fail();
    const position=read(Int16Array,3*count),uv=read(Uint16Array,2*count);
    const index=read(Uint16Array,indices),normal=read(Int8Array,3*count);
    if(count%2)offset++;
    if(index.some(i=>i>=count))fail();
    parts.set(key,{position,normal,uv,index,count});
  }
  if(offset!==buffer.byteLength)fail();
  return parts;
}

// Bind at the actual grip or socket, with the tip on the same axis and at
// the same reach used for contact in rig.js.
function armorySlots(T,kind,{handL,handR}){
  const M=()=>new T.Matrix4(),slots=[];
  if(kind==='sword'||kind==='spear'){
    const [x,y,z]=handL,large=kind==='spear';
    const m=M().makeTranslation(x+.03,y-.06,z-.08)
      .multiply(M().makeRotationY(Math.PI))
      .multiply(M().makeScale((large?.61:.54)/1.20797,(large?.91:.79)/1.90372,.35));
    slots.push({name:'shield',limb:6,m});
  }
  if(kind==='sword'||kind==='archer'){
    const short=kind==='archer',length=short?.714:.965;
    const m=M().makeTranslation(...handR).multiply(M().makeRotationX(-.55))
      .multiply(M().makeRotationY(-Math.PI/2))
      .multiply(M().makeScale(.57,length/Math.hypot(1.63491,.046),.57))
      .multiply(M().makeRotationZ(Math.atan2(.046,1.63491)))
      .multiply(M().makeTranslation(0,.684,0));
    slots.push({name:'saber',limb:short?22:5,m});
  }
  if(kind==='spear'||kind==='rider'){
    const [x,y,z]=handR,haft=kind==='rider'?2.2:2.4;
    const m=M().makeTranslation(x,y+haft+.185,z)
      .multiply(M().makeRotationY(Math.PI)).multiply(M().makeScale(.2,.37/1.90392,.2));
    slots.push({name:'spearhead',limb:5,m});
  }
  return slots;
}

function armoryMesh(T,parts,slots,detail){
  const models=slots.map(slot=>parts.get(slot.name+(detail?'-high':'-mid')));
  const count=models.reduce((sum,p)=>sum+p.count,0),v=new T.Vector3();
  const pos=new Float32Array(count*3),normal=new Int8Array(count*3);
  const uv=new Uint16Array(count*2),joint=new Uint8Array(count);
  const index=new Uint16Array(models.reduce((sum,p)=>sum+p.index.length,0));
  if(count>65535)throw Error('兵器顶点数超限');
  let first=0,next=0;
  for(const [i,{m,limb}] of slots.entries()){
    const p=models[i],n=new T.Matrix3().getNormalMatrix(m);
    for(let j=0;j<p.count;j++){
      v.fromArray(p.position,3*j).multiplyScalar(1/32767).applyMatrix4(m).toArray(pos,3*(first+j));
      v.fromArray(p.normal,3*j).applyNormalMatrix(n).multiplyScalar(127).round().toArray(normal,3*(first+j));
    }
    uv.set(p.uv,2*first);joint.fill(limb,first,first+p.count);
    for(const k of p.index)index[next++]=first+k;
    first+=p.count;
  }
  const g=new T.BufferGeometry();
  g.setIndex(new T.BufferAttribute(index,1));
  g.setAttribute('position',new T.BufferAttribute(pos,3));
  g.setAttribute('normal',new T.BufferAttribute(normal,3,true));
  g.setAttribute('uv',new T.BufferAttribute(uv,2,true));
  g.setAttribute('limb',new T.BufferAttribute(joint,1));
  return g;
}

// Isolate saturated vermilion lacquer. Keep worn black wood, brass,
// cream scrolls and metal fittings under the original material response.
const battleLacquer=`
  uniform bool bfSourcePaint;
  vec3 fieldPaint(vec3 texel,vec3 team){
    if(bfSourcePaint)return texel;
    float lacquer=max(0.,texel.r-2.05*texel.g);
    lacquer*=smoothstep(.011,.088,lacquer);
    vec3 tone=team/max(.012,max(team.r,max(team.g,team.b)));
    float value=.54+.31*tone.r-.14*tone.g;
    vec3 paint=value*mix(tone,vec3(.31,.25,.21),.21);
    return max(vec3(0.),texel+lacquer*(paint-vec3(1.,.018,.014)));
  }`;
async function loadArmory(T,troops){
  const url=(key,ext)=>window.HanAssets?.[key]||'assets/'+key+'.'+ext;
  const loader=new T.TextureLoader();
  const [parts,map,normalMap,mr,far]=await Promise.all([battleMeshBytes('battle_arms_mesh').then(armoryData),
    ...['','_n','_mr','_far'].map(s=>loader.loadAsync(url('battle_arms'+s,'webp')))]);
  const textures=[map,normalMap,mr,far];
  await Promise.all(textures.map(t=>t.image.decode?.()));
  for(const t of textures){t.anisotropy=t===map?8:4;t.flipY=false}
  map.colorSpace=far.colorSpace=T.SRGBColorSpace;
  return battleArmory(T,troops,parts,textures);
}
function battleArmory(T,troops,parts,textures){
  const [map,normalMap,mr,far]=textures,cache=new Map();
  const mid=new T.MeshStandardMaterial({map:far,roughness:.56,metalness:.29,envMapIntensity:.78});
  const material=new T.MeshStandardMaterial({map,normalMap,metalnessMap:mr,roughnessMap:mr,
    roughness:1,metalness:1,envMapIntensity:.88,normalScale:new T.Vector2(.84,.84)});
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
  function install(sh){
    sh.uniforms.bfBones={value:troops.rig.texture};
    sh.uniforms.bfRest={value:troops.rig.rest};
    sh.vertexShader=sh.vertexShader.replace('#include <common>',`#include <common>
      #define TROOP 0
      attribute float limb,bfFade;
      attribute vec4 anim,action;
      varying float armFade;
      ${troops.paletteGLSL}`);
  }
  mid.onBeforeCompile=material.onBeforeCompile=sh=>{
    install(sh);
    sh.uniforms.bfWet=troops.wetness;
    sh.uniforms.bfSourcePaint=troops.sourcePaint;
    sh.vertexShader=sh.vertexShader
      .replace('#include <beginnormal_vertex>','vec3 objectNormal=normal,wp=position;skin(wp,objectNormal,int(limb+.5));')
      .replace('#include <begin_vertex>','vec3 transformed=wp;armFade=bfFade;');
    sh.fragmentShader=sh.fragmentShader
      .replace('#include <common>','#include <common>\nvarying float armFade;uniform float bfWet;'+battleLacquer)
      .replace('#include <color_fragment>',`
        if(vMapUv.x<.66667)diffuseColor.rgb=fieldPaint(diffuseColor.rgb,vColor.rgb);`)
      .replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
        if(armFade>0.&&fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))<armFade)discard;`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=max(.19,roughnessFactor-.17*bfWet);`);
  };
  depth.onBeforeCompile=sh=>{
    install(sh);
    sh.vertexShader=sh.vertexShader.replace('#include <begin_vertex>',
      'vec3 transformed=position,dummyN=normal;skin(transformed,dummyN,int(limb+.5));');
  };
  mid.customProgramCacheKey=material.customProgramCacheKey=()=>'field-arms';
  depth.customProgramCacheKey=()=>'field-arms-depth';
  return {material,mid,far,textures,
    attach(man,kind,detail,hex){
      const key=kind+(detail?'-high':'-mid');
      if(!cache.has(key))cache.set(key,armoryMesh(T,parts,armorySlots(T,kind,troops.pivots(kind)),detail));
      const base=cache.get(key),g=new T.BufferGeometry();
      for(const k in base.attributes)g.setAttribute(k,base.attributes[k]);
      g.setIndex(base.index);
      for(const k of ['anim','action','bfFade'])g.setAttribute(k,man.geometry.attributes[k]);
      const gear=new T.InstancedMesh(g,detail?material:mid,man.instanceMatrix.count);
      const dye=new T.Color(hex);
      gear.instanceColor=new T.InstancedBufferAttribute(new Float32Array(dye.toArray()),3,false,man.instanceMatrix.count);
      gear.instanceMatrix=man.instanceMatrix;gear.boundingSphere=man.boundingSphere;
      gear.customDepthMaterial=depth;gear.castShadow=gear.receiveShadow=true;
      gear.name='Meshy arms / '+kind;gear.visible=false;gear.count=0;
      const first=man.geometry.drawRange.start;
      man.geometry.setDrawRange(first,man.geometry.userData.replaceStart-first);
      return gear;
    },
    dispose(){
      for(const g of cache.values())g.dispose();
      material.dispose();mid.dispose();depth.dispose();
      for(const t of textures)t.dispose();
    }
  };
}
if(typeof module!=='undefined')module.exports={battleEquipment,armoryData,armorySlots,armoryMesh,battleArmory};
