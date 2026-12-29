// SPDX-License-Identifier: MPL-2.0
// Basket rims, handles and loads share the wearer's pose palette. Their
// support points are the chest, the shoulder pole, or the palm of a hand.
function hanCargo(B,F,grips){
  'use strict';
  const {sin,cos,PI}=Math,TAU=PI*2;
  const rim=F.paint(F.straw,0x82522f),cane=F.paint(F.straw,0xb68b52);
  function produce(d,b,x,y,z,r){
    const tones=[0xbf6c22,0x849040,0x9c5031,0xbb913d,0x99803e];
    if(!d.hi){
      if(!d.mid){d.oval([x,y-.02,z],[r*.84,.067,r*.84],b,tones[1],6,3);return}
      for(let i=0;i<6;i++){
        const a=i*TAU/6;
        d.oval([x+.57*r*sin(a),y-.003,z+.57*r*cos(a)],[.048,.046,.048],b,tones[i%5],6,4);
      }
      return;
    }
    // Alternate two layers of pears and citrus. In the closest view
    // the dimple, calyx, stems and folded leaves break up the rim.
    function fruit(a,spread,h,size,i){
      const cx=x+spread*sin(a),cy=y+h,cz=z+spread*cos(a);
      const pear=i%3===1,top=cy+size*(pear?1.3:.9);
      d.grid(11,9,(u,j)=>{
        const t=u*TAU,v=(j/8-.5)*PI,k=sin(v);
        const w=size*cos(v)*(1+.033*cos(5*t+i)-(pear?.29*k:0));
        const dy=size*((pear?1.3:.9)*k-.17*k**13);
        d.vertex([cx+w*sin(t),cy+dy,cz+w*cos(t)],b,tones[i%5],u,j/8,
          (.78+.3*k+.06*cos(t+i))*(.84+.13*sin(i)));
      });
      const stem=[cx+.01*sin(i),top+.009,cz+.011*cos(i)];
      d.cord([[cx,top-size*.25,cz],stem],[.0033,.0021],b,F.wood,5);
      if(i%3===0||i===1){
        const s=sin(a+2.5),f=cos(a+2.5);
        d.band([0,.35,.62,1].map(u=>{
          const w=.015*sin(PI*u);
          return [[stem[0]+u*.061*s,top+.004+.015*sin(4*u),stem[2]+u*.061*f],
            [w*f,.37*w,-w*s],[0,w*.37,0]];
        }),b,i%2?0x5a6727:0x667235);
      }
    }
    const n=r>.18?11:8;
    for(let i=0;i<n;i++)fruit(i*TAU/n,r-.052,-.013+.008*sin(5*i),.042+.004*cos(i*4),i);
    for(let i=0;i<(n===8?4:6);i++)fruit(i*2.39,.026*Math.sqrt(i),.042+.009*cos(i),.04,i+3);
  }
  function basket(d,b,x,y,z,r,height,greens=false){
    const n=d.cuts(24,11,6,5),p=r*.76;
    const profile=[[y,.001,.001,z,x,.62],[y,p,p,z,x,.75],
      [y+.049,p+.018,p+.018,z,x],[y+height*.63,r,r,z,x],[y+height,r,r,z,x,.92]];
    d.lathe(d.hi?profile:[profile[0],profile[1],profile[4]],n,b,cane,null,TAU*r);
    d.lathe([[y+height-.026,r+.003,r+.003,z,x],[y+height,r+.009,r+.009,z,x],[y+height+.008,r-.007,r-.007,z,x],
      [y+height-.047,r-.026,r-.026,z,x,.6],[greens===null?y+.02:y+height-.061,.003,.003,z,x,.39]],n,b,rim,null,TAU*r);
    if(d.hi){
      for(let i=0;i<19;i++){
        const t=i*TAU/19,s=sin(t),f=cos(t);
        d.cord(profile.slice(1).map(([u,w])=>[x+w*s,u,z+w*f]),.003,b,F.string,4);
        // Cross lashings around the heavier cane at the mouth.
        d.cord([[x+(r-.008)*s,y+height+.002,z+(r-.008)*f],
          [x+(r+.01)*s,y+height+.011,z+(r+.01)*f],
          [x+(r+.012)*s,y+height-.021,z+(r+.012)*f]],.0035,b,cane,4);
      }
      for(const a of [.13,.45,.86]){
        const r1=Math.min(r,p+(r-p)*a/.63)+.004,u=y+a*height;
        d.lathe([[u,r1,r1,z,x,.69],[u+.007,r1+.002,r1+.002,z,x],[u+.011,r1,r1,z,x]],
          n,b,rim,null,TAU*r);
      }
    }
    if(greens===null)return;
    if(greens)produce(d,b,x,y+height,z,r);
    else{
      d.oval([x,y+height-.05,z],[r*.87,.112,r*.85],b,F.lining,d.cuts(14,8,5),d.hi?7:4);
      if(d.hi){
        d.oval([x+.02,y+height+.067,z-.011],[.032,.021,.032],b,F.string);
        for(const s of [-1,1])d.cord([[x,y+height+.067,z],[x+.055*s,y+height+.085,z],
          [x+.079*s,y+height+.056,z]],[.011,.016,.009],b,F.lining);
      }
    }
  }
  function sack(d){
    const b=B.load;
    basket(d,b,0,.827,-.327,.213,.505);
    for(const s of [-1,1]){
      const path=[
        [[s*.172,.972,-.267],[s*.017,0,.012]],[[s*.196,1.051,-.038],[s*.012,-.011,.017]],
        [[s*.174,1.105,.098],[s*.019,-.004,-.013]],[[s*grips.porter[0],grips.porter[1],grips.porter[2]],[s*.024,0,-.01]],
        [[s*.153,1.334,.091],[s*.023,0,-.011]],[[s*.148,1.392,.056],[s*.023,-.005,-.006]],
        [[s*.15,1.425,.015],[s*.023,-.006,0]],[[s*.15,1.435,-.028],[s*.023,-.006,0]],
        [[s*.152,1.431,-.062],[s*.021,-.008,.002]],[[s*.143,1.406,-.114],[s*.022,-.008,.002]],
        [[s*.135,1.361,-.144],[s*.024,-.006,.002]],[[s*.13,1.274,-.167],[s*.02,0,-.005]]
      ];
      d.band(path,B.chest,F.hide);
      if(d.hi)for(const e of [-1,1])d.cord(path.map(([p,u])=>p.map((a,j)=>a+e*u[j]*.93)),.0035,B.chest,F.string,5);
    }
  }
  function market(d,empty){
    const b=B.bag;
    const x=empty?.121:-.042;
    basket(d,b,x,-.397,0,empty?.166:.152,.197,empty?null:true);
    const p=[];
    for(let i=0;i<11;i++){
      const t=i*PI/10;
      p.push([x*(1-sin(t)),-.199+.206*sin(t),.147*cos(t)]);
    }
    d.cord(p,d.hi?.011:.015,b,rim);
  }
  // All three wares sit on the same base and share two carrying loops.
  // The ends of the loops meet the two palms during the handover.
  function parcel(d,kind){
    const b=B.load,n=d.cuts(24,12,7);
    if(kind==='jug'){
      d.lathe([[-.163,.001],[-.163,.047],[-.155,.049],[-.138,.062],[-.098,.074],
        [-.069,.071],[-.041,.048],[-.036,.031],[-.026,.028],[-.021,.034]],n,b,0x8d5136);
      d.lathe([[-.031,.036],[-.014,.039],[-.008,.029],[-.007,.001]],n,b,F.coat);
      if(d.hi||d.mid){
        for(const y of [-.102,-.095,-.088])d.lathe([[y,.075],[y+.003,.075]],n,b,0x432b24);
        for(const s of [-1,1])d.cord([[s*.051,-.049,0],[s*.075,-.039,0],
          [s*.088,-.064,0],[s*.067,-.079,0]],.008,b,0x6d4127);
      }
    }else if(kind==='silk'){
      for(const y of [-.124,-.049]){
        // The first segment sets the cross-section normal. Give the
        // folded edges a small bevel instead of coincident endpoints.
        const row=[-.094,-.093,-.091,.091,.093,.094].map(z=>[0,y,z]);
        d.cord(row,[.001,.031,.039,.039,.031,.001],b,y<-.1?F.coat:F.lining,n);
        if(d.hi)for(const s of [-1,1]){
          const edge=[];
          for(let i=0;i<38;i++){
            const r=.003+.00077*i;
            edge.push([r*sin(i*.56),y+r*cos(i*.56),s*.095]);
          }
          d.cord(edge,.0017,b,0x8b573d,4);
        }
      }
      for(const z of [-.046,.046]){
        d.cord([[0,-.019,z],[-.032,-.026,z],[-.042,-.053,z],[-.042,-.123,z],
          [-.03,-.148,z],[0,-.158,z],[.03,-.148,z],[.042,-.123,z],
          [.042,-.053,z],[.032,-.026,z],[0,-.019,z]],.006,b,0x9d3921);
      }
    }else d.lathe([[-.163,.002],[-.163,.055],[-.142,.08],[-.084,.086],[-.043,.064],
      [-.019,.029],[-.009,.022],[.014,.046],[.018,.011]],n,b,F.coat,(p,j,u,t)=>{
      const fold=cos(8*t+j*.21)*.104+.064*sin(3*t);
      p[0]*=1+fold;p[2]*=1+fold;
      p[1]+=(j>4?.005:.001)*sin(5*t);
      return {shade:.92+fold};
    },.555);
    if(d.hi||d.mid){
      d.lathe([[-.022,.035],[-.01,.031]],n,b,F.string);
      for(const s of [-1,1]){
        d.cord([[.023,-.012,0],[.02,.007,s*.058],[0,.01,s*.083],[-.025,0,s*.063],[-.022,-.01,0]],
          .008,b,F.string);
        d.cord([[.022,-.009,0],[.045,-.02,s*.035],[.068,-.068,s*.063]],.004,b,F.lining);
      }
    }
  }
  function coins(d){
    const b=B.panier;
    const red=0x942d1a;
    d.cord([[0,0,-.075],[0,-.004,-.058],[0,-.025,0],[0,-.004,.058],[0,0,.075]],.0046,b,red);
    d.cord([[0,-.021,-.008],[0,-.03,0],[0,-.098,.003],[.006,-.112,.019]],.004,b,red);
    const n=d.cuts(14,8,5),count=d.hi?15:6;
    for(let i=0;i<count;i++){
      const y=-.097+i*.065/count,r=.0185+.001*cos(i),w=.058/count;
      d.lathe([[y,.005],[y,r],[y+w,r],[y+w,.005]],n,b,i%3?0xb37f39:0xdbaa5a);
    }
    if(d.hi)d.oval([0,-.099,0],[.008,.007,.009],b,red,8,5);
  }
  function yoke(d){
    const p=[[.155,1.429,0],grips.yoke,[.157,1.393,.53],[.158,1.355,1.001]];
    for(const s of [-1,1]){
      d.cord(p.map(([x,y,z])=>[x,y,z*s]),[.024,.021,.02,.016],B.chest,F.wood,d.hi?9:5);
      const z=.92*s,b=B.panier+(s>0?1:0);
      if(d.hi){
        d.oval([.158,1.355,1.001*s],[.016,.016,.006],B.chest,cane,9,4);
        for(let i=-2;i<=2;i++){
          const tie=[];
          for(let j=0;j<=9;j++)tie.push([.158+.021*sin(j*TAU/9),1.362+.022*cos(j*TAU/9),z+i*.009]);
          d.cord(tie,.005,B.chest,F.string,4);
        }
      }
      for(const k of [-1,1])d.cord([[.158,1.36,z],[.158+k*.216,.658,z]],.009,b,F.string,4);
      basket(d,b,.158,.36,z,.218,.308,s<0);
    }
  }
  function bundle(d){
    const b=B.chest,[x,y,z]=grips.bundle,n=d.cuts(18,9,6);
    for(const [r,w,h,v,c] of [
      [.061,.269,y+.044,z-.109,F.skirt],[.056,.281,y+.051,z-.017,F.lining],
      [.054,.247,y+.144,z-.059,F.belt]
    ]){
      d.cord([[-w,h,v],[w,h,v]],r,b,c,n);
      for(const s of [-1,1]){
        d.oval([s*w,h,v],[.005,r,r],b,c,n,d.hi?9:4);
        if(!d.hi)continue;
        const spiral=[];
        for(let j=0;j<=42;j++){
          const t=j*.44,f=r*(.07+.89*j/42);
          spiral.push([s*(w+.005),h+sin(t)*f,v+cos(t)*f]);
        }
        d.cord(spiral,.0024,b,F.string,3);
      }
    }
    for(const side of [-1,1]){
      const yoke=[[.198,-.067],[.19,-.103],[.072,-.166],[.025,-.17],[-.009,-.142],
        [-.013,-.094],[-.008,-.003],[.028,.037],[.074,.041],[.174,-.014],[.198,-.044],[.198,-.067]];
      const band=yoke.map(([dy,dz])=>[side*x*.69,y+dy,z+dz]);
      d.cord(band,.006,b,F.string,6);
    }
  }
  function umbrella(d){
    const b=B.cover,n=d.cuts(20,14,9,6);
    function pt(a,r){
      return [sin(a)*r,1.223-.322*r-.198*r*r,cos(a)*r];
    }
    d.cord([[0,-.179,0],[0,1.271,0]],.012,b,F.wood,7);
    d.cord([[0,-.218,0],[0,-.202,0],[0,.024,0]],[.009,.02,.018],b,rim,8);
    d.oval([0,1.237,0],[.03,.044,.03],b,F.wood,7,4);
    const rays=d.hi?6:2;
    d.grid(n*rays,4,(u,j,i)=>{
      const r=[.656,.629,.338,.009][j],a=u*TAU,p=pt(a,r);
      p[1]-=.014*r*sin(PI*(i%rays)/rays);
      d.vertex(p,b,j?F.coat:F.belt,p[0],p[2],1.31+.16*sin(PI*(i%rays)/rays));
    });
    if(d.hi||d.mid){
      for(let i=0;i<n;i++){
        const a=i/n*TAU;
        d.cord([[0,1.198,0],pt(a,.336),pt(a,.665)],.005,b,cane,4);
        if(d.hi)d.cord([[0,.907,0],pt(a,.336)],.004,b,F.wood,4);
      }
      d.oval([0,.918,0],[.026,.036,.026],b,F.wood);
    }
  }
  function props(d,style){
    if(style.porter)sack(d);
    if(style.market)market(d,style.empty);
    if(style.goods)parcel(d,style.goods);
    if(style.cash)coins(d);
    if(style.bundle)bundle(d);
    if(style.yoke)yoke(d);
  }
  return {props,umbrella};
}
if(typeof module!=='undefined')module.exports=hanCargo;
