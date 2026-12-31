// SPDX-License-Identifier: MPL-2.0
/* Han soldiers and horses for the field battle. Meshes face local −z with
 * the right hand at +x and feet on y = 0, the frame yawFromHeading in
 * battlefield.js expects. The same palette drives the near and far meshes,
 * their shadow passes, and the collision surfaces of the equipment. */
function battleTroops(T,K,faces,gear,models){
  'use strict';
  models??={};
  const {v3,xf,seg,lathe,tube,Builder,rng}=K;
  const S=1024,drawPeriod=1.55,clock={value:0},wetness={value:0};
  const {RIG,HORSE,pivots}=battleAnatomy();
  const rig=battleRig(T);
  const KIND={spear:0,sword:1,archer:2,rider:3,horse:4};
  const R={
    lamellar:[0,0,512,256],cloth:[512,0,256,256],leather:[768,0,256,128],wood:[768,128,256,128],
    metal:[0,256,256,128],skin:[256,256,128,128],gold:[640,256,128,128],
    tassel:[768,256,128,128],hair:[896,256,128,128],shield:[0,384,256,256],coat:[256,384,512,256],
    lacquer:[768,384,256,128],linen:[768,512,256,128],steel:[0,640,256,128]
  };
  const U=Object.fromEntries(Object.entries(R).map(([k,[x,y,w,h]])=>[k,[(x+3)/S,(y+3)/S,(x+w-3)/S,(y+h-3)/S]]));

  const equipment=battleEquipment(T,K,U);
  const shieldViews={value:null},haveViews={value:false},sourcePaint={value:false};

  /* One atlas for every troop surface: albedo, height → normal, and
   * occlusion/roughness/metalness in the R/G/B channels three.js reads. */
  function paint(){
    const make=()=>{const c=document.createElement('canvas');c.width=c.height=S;return c};
    const A=make(),H=make(),O=make(),a=A.getContext('2d'),h=H.getContext('2d'),o=O.getContext('2d'),r=rng(9157);
    a.fillStyle='#8a8580';a.fillRect(0,0,S,S);h.fillStyle='#808080';h.fillRect(0,0,S,S);o.fillStyle='rgb(255,220,0)';o.fillRect(0,0,S,S);
    const dots=(c,x,y,w,hh,n,size,styles)=>{for(let i=0;i<n;i++){c.fillStyle=styles[i%styles.length];c.fillRect(x+r()*w,y+r()*hh,size,size)}};
    const strokes=(c,x,y,w,hh,n,len,styles,width=1,vertical=true)=>{
      c.lineWidth=width;
      for(let i=0;i<n;i++){
        const px=x+r()*w,py=y+r()*hh,l=len*(.5+r());c.strokeStyle=styles[i%styles.length];c.beginPath();c.moveTo(px,py);
        c.lineTo(vertical?px+(r()-.5)*2:px+l,vertical?py+l:py+(r()-.5)*2);c.stroke();
      }
    };
    function region(key,albedo,rough,metal,fn){
      const [x,y,w,hh]=R[key];
      for(const c of [a,h,o]){c.save();c.beginPath();c.rect(x,y,w,hh);c.clip()}
      a.fillStyle=albedo;a.fillRect(x,y,w,hh);h.fillStyle='#808080';h.fillRect(x,y,w,hh);
      o.fillStyle='rgb(255,'+rough+','+metal+')';o.fillRect(x,y,w,hh);
      if(fn)fn(x,y,w,hh);
      for(const c of [a,h,o])c.restore();
    }
    // The detailed colours for these four materials live in battle_gear.
    region('lamellar','#646570',138,154);
    region('cloth','#cfc4b0',242,0);
    region('metal','#6e7274',136,172);
    region('shield','#ddd4c4',171,30);
    region('leather','#6a4a31',172,0,(x,y,w,hh)=>{
      dots(a,x,y,w,hh,2600,2,['rgba(30,18,10,.18)','rgba(160,120,80,.14)']);
      dots(h,x,y,w,hh,2600,2,['rgba(0,0,0,.2)','rgba(255,255,255,.18)']);
      a.strokeStyle='rgba(220,190,140,.35)';a.setLineDash([3,3]);
      for(let yy=y+10;yy<y+hh;yy+=28){a.beginPath();a.moveTo(x,yy);a.lineTo(x+w,yy);a.stroke()}
      a.setLineDash([]);
    });
    region('wood','#7b5536',192,0,(x,y,w,hh)=>{
      strokes(a,x,y-20,w,hh+20,520,30,['rgba(40,22,10,.28)','rgba(170,120,72,.2)']);
      strokes(h,x,y-20,w,hh+20,520,30,['rgba(0,0,0,.3)','rgba(255,255,255,.2)']);
    });
    region('steel','#949ca1',102,213,(x,y,w,hh)=>{
      strokes(a,x,y-20,w,hh+20,680,45,['rgba(225,235,250,.14)','rgba(18,31,35,.09)']);
      a.fillStyle='#d4d7d5';a.fillRect(x+w*.92,y,w*.08,hh);
    });
    region('skin','#c4a07e',168,0,(x,y,w,hh)=>dots(a,x,y,w,hh,1400,1,['rgba(120,70,48,.12)','rgba(240,210,180,.1)']));
    region('gold','#b28a4c',132,169,(x,y,w,hh)=>dots(a,x,y,w,hh,900,2,['rgba(170,140,80,.18)','rgba(40,26,8,.36)']));
    region('tassel','#6e221c',246,0,(x,y,w,hh)=>{
      strokes(a,x,y-10,w,hh+10,700,24,['rgba(40,8,6,.5)','rgba(150,60,48,.28)']);
      strokes(h,x,y-10,w,hh+10,700,24,['rgba(0,0,0,.4)','rgba(255,255,255,.22)']);
    });
    region('hair','#231b16',222,0,(x,y,w,hh)=>strokes(a,x,y-10,w,hh+10,600,26,['rgba(90,70,56,.4)','rgba(0,0,0,.4)']));
    region('coat','#dad3c8',206,0,(x,y,w,hh)=>{
      const g=a.createLinearGradient(x,0,x+w,0);
      g.addColorStop(0,'rgba(40,28,20,.35)');g.addColorStop(.3,'rgba(0,0,0,0)');g.addColorStop(.7,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(40,28,20,.35)');
      a.fillStyle=g;a.fillRect(x,y,w,hh);
      strokes(a,x,y-14,w,hh+14,2800,12,['rgba(255,255,255,.1)','rgba(40,30,20,.12)']);
      strokes(h,x,y-14,w,hh+14,2800,12,['rgba(255,255,255,.12)','rgba(0,0,0,.12)']);
    });
    region('lacquer','#4c2018',118,0,(x,y,w,hh)=>strokes(a,x,y-20,w,hh+20,260,40,['rgba(255,190,150,.08)','rgba(0,0,0,.2)']));
    region('linen','#d9d0ba',240,0,(x,y,w,hh)=>dots(a,x,y,w,hh,1500,1,['rgba(0,0,0,.1)','rgba(255,255,255,.2)']));

    const hd=h.getImageData(0,0,S,S).data,N=make(),nc=N.getContext('2d'),img=nc.createImageData(S,S),d=img.data,k=3.2;
    for(let y=0;y<S;y++)for(let x=0;x<S;x++){
      const at=(xx,yy)=>hd[(Math.min(S-1,Math.max(0,yy))*S+Math.min(S-1,Math.max(0,xx)))*4]/255;
      const nx=(at(x-1,y)-at(x+1,y))*k,ny=(at(x,y-1)-at(x,y+1))*k,len=Math.hypot(nx,ny,1),i=(y*S+x)*4;
      d[i]=(nx/len*.5+.5)*255;d[i+1]=(ny/len*.5+.5)*255;d[i+2]=(1/len*.5+.5)*255;d[i+3]=255;
    }
    nc.putImageData(img,0,0);
    const tex=(c,srgb)=>{
      const t=new T.CanvasTexture(c);t.flipY=false;t.anisotropy=8;
      if(srgb&&T.SRGBColorSpace)t.colorSpace=T.SRGBColorSpace;
      return t;
    };
    return {map:tex(A,true),normal:tex(N,false),orm:tex(O,false)};
  }
  const atlas=paint();

  function shieldPanel(w,hgt,nx,ny,back,curve=1.1){
    const pos=[],nrm=[],uv=[],idx=[];
    for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
      const s=i/nx-.5,t=j/ny,ang=s*w/curve;
      const y=-hgt/2+t*hgt*(1-(nx===4?.14*(2*s)**4:.1*(2*s)**2*t));
      pos.push(Math.sin(ang)*curve,y,(1-Math.cos(ang))*curve+(back?.022:0));
      const f=back?-1:1;nrm.push(Math.sin(ang)*f,0,-Math.cos(ang)*f);uv.push(i/nx,nx===4?y/hgt+.5:t);
    }
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
      const A=j*(nx+1)+i,B=A+1,C=A+nx+2,D=A+nx+1;
      if(back)idx.push(A,B,C,A,C,D);else idx.push(A,C,B,A,D,C);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nrm,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);return g;
  }

  // Horizontal skull and jaw sections, from the chin to the crown.
  // Use more samples around the nose, eyes and lips than behind the ears.
  function headMesh(hi){
    const pos=[],uv=[],idx=[];
    const profile=[
      [0,.025,.037,-.045],[.044,.044,.068,-.033],[.108,.062,.079,-.022],
      [.152,.069,.084,-.016],[.19,.074,.087,-.015],[.213,.076,.089,-.014],
      [.24,.079,.088,-.014],[.278,.082,.086,-.014],[.308,.083,.085,-.014],
      [.34,.084,.088,-.012],[.37,.085,.088,-.012],[.42,.086,.09,-.01],
      [.478,.088,.092,-.008],[.502,.088,.091,-.007],[.52,.088,.091,-.007],
      [.541,.089,.092,-.007],[.568,.09,.096,-.007],
      [.62,.092,.098,-.005],[.73,.094,.1,-.004],[.84,.087,.09,.002],
      [.936,.061,.071,.004],[1,.006,.009,.002]
    ];
    const rings=hi?profile:[profile[0],profile[4],profile[9],profile[14],profile[18],profile[21]];
    const angles=hi?[0,.07,.136,.21,.285,.374,.46,.55,.68,.84,1.03,1.28,1.57,1.92,2.35,2.76,Math.PI]:
      [0,.43,.99,1.66,2.42,Math.PI];
    const n=angles.length-1,gauss=(x,w)=>Math.exp(-x*x/(w*w));
    for(let j=0;j<rings.length;j++){
      const [v,w,d,o]=rings[j];
      for(let k=-n;k<=n;k++){
        const a=angles[Math.abs(k)],x=Math.sign(k)*Math.sin(a)*w;
        const nose=gauss(a,.147)*(.022*gauss(v-.367,.061)+.012*gauss(v-.44,.128));
        const wing=.009*gauss(a-.152,.086)*gauss(v-.342,.032);
        const lips=.004*gauss(a,.27)*gauss(v-.22,.057);
        const orbit=.008*gauss(a-.377,.203)*gauss(v-.527,.047);
        const eyelid=.004*gauss(a-.377,.135)*gauss(v-.52,.023);
        const cheek=.007*gauss(a-.6,.33)*gauss(v-.44,.106);
        const brow=.004*gauss(a-.36,.33)*gauss(v-.603,.045);
        pos.push(x,(v-.5)*.24,o-Math.cos(a)*d-nose-wing-lips+orbit-eyelid-cheek-brow);
        // Spend the last quarter of each cheek on the side of the
        // jaw. A clamped front projection streaks the beard to the ear.
        const temple=a<.68?.32*Math.sin(a*1.272):.2435+.12*(Math.min(a,1.75)-.68);
        uv.push(.5+Math.sign(k)*temple*(.52+.48*Math.min(1,v*3.02)),v);
        if(k>-n&&j){
          const i=pos.length/3-1;
          idx.push(i-2*n-2,i-1,i,i-2*n-2,i,i-2*n-1);
        }
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;
  }

  // Nested contours for the helix, antihelix and concha. Local UVs
  // address the ear in the same portrait as the adjacent cheek.
  function earMesh(side){
    const edge=[[-.76,.64],[-.48,.96],[.12,1],[.68,.86],[.94,.49],[.9,.03],
      [.58,-.46],[.32,-.94],[-.02,-1],[-.39,-.91],[-.48,-.54],[-.92,-.14]];
    const layers=[[1,.083],[.91,.101],[.77,.104],[.64,.1],[.43,.101],[.23,.099],[.01,.098]];
    const pos=[],uv=[],indices=[],n=edge.length;
    layers.forEach(([r,x],j)=>edge.forEach(([z,y],i)=>{
      pos.push(side*(x+.004*y),.032*r*y,.018*r*z+.004*r*y);
      uv.push(.5+.5*z*r,.5+.5*y*r);
      if(j){
        const a=(j-1)*n+i,b=(j-1)*n+(i+1)%n;
        if(side>0)indices.push(a,b,b+n,a,b+n,a+n);
        else indices.push(a,b+n,b,a,a+n,b+n);
      }
    }));
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();
    return g;
  }

  // Per portrait: centre, eyes, nose base and mouth, measured in texels
  // within its 418px cell. The full-resolution map is sampled only on skin.
  const FACE_UV=`
    attribute vec3 surface;varying vec3 bfGear;varying vec3 bfFaceUv;
    vec3 portrait(vec2 coord,float z){
      const vec4 marks[9]=vec4[9](
        vec4(214,167,265,316),vec4(211,164,255,308),vec4(213,161,258,315),
        vec4(212,157,248,306),vec4(212,161,256,310),vec4(213,163,257,310),
        vec4(216,160,252,310),vec4(212,159,256,310),vec4(216,158,257,317));
      int id=min(8,int(floor(anim.w*9.)));
      vec4 m=marks[id];
      vec2 face=(coord*1024.-vec2(259.))/122.;
      float x=m.x+(face.x-.5)*418.;
      float v=face.y;
      float y=v<.217?mix(397.,m.w,v/.217):
              v<.327?mix(m.w,m.z,(v-.217)/.11):
              v<.52?mix(m.z,m.y,(v-.327)/.193):mix(m.y,12.,min(1.,(v-.52)/.39));
      if(limb==18.){
        const vec2 ears[9]=vec2[9](vec2(47,373),vec2(33,390),vec2(33,384),
          vec2(25,388),vec2(39,380),vec2(46,377),vec2(34,395),vec2(40,383),vec2(38,381));
        x=(position.x<0.?ears[id].y:ears[id].x)-sign(position.x)*(surface.x-.5)*32.;
        y=209.-(surface.y-.5)*112.;
        z=-.097;
      }
      vec2 px=vec2(float(id%3),float(id/3))*418.+vec2(x,y);
      return vec3(px.x/1254.,1.-px.y/1254.,1.-smoothstep(-.074,-.002,z));
    }`;

  function human(B,kind,cloth,lod){
    const P=pivots(kind),o=P.o,hi=!lod,cs=hi?18:6,ls=hi?9:4,white=[1,1,1];
    const at=(x,y,z)=>[x+o[0],y+o[1],z+o[2]],M=(x,y,z,...r)=>xf(x+o[0],y+o[1],z+o[2],...r);
    const trousers=[.22,.21,.19],wraps=[.36,.32,.26],archer=kind==='archer';
    for(const s of [-1,1]){
      const x=s*RIG.hipX;
      if(kind==='rider'){
        const knee=at(s*.32,.76,-.3),ankle=at(s*.335,.42,-.2);
        B.add(seg(at(x,RIG.hip+.02,0),knee,.085,.065,ls),{rect:U.cloth,color:trousers,values:{limb:25}});
        B.add(seg(knee,ankle,.062,.046,ls),{rect:U.cloth,color:wraps,values:{limb:25}});
        if(hi){
          B.add(new T.SphereGeometry(.061,10,6),{m:M(s*.335,.389,-.246,0,0,0,.92,.72,2.08),rect:U.leather,values:{limb:25}});
          B.add(seg(ankle,at(s*.331,.596,-.254),.053,.066,9),{rect:U.leather,values:{limb:25}});
          B.add(seg(at(s*.331,.565,-.248),at(s*.33,.593,-.253),.068,.069,10),{rect:U.metal,values:{limb:25}});
          B.add(new T.SphereGeometry(.068,9,6),{m:M(s*.319,.756,-.299),rect:U.leather,values:{limb:25}});
        }
      }else{
        const L=s<0?1:2,Sh=s<0?7:8;
        B.add(seg(at(x,RIG.hip+.03,0),at(x*1.03,RIG.knee,-.012),.08,.062,ls),{rect:U.cloth,color:trousers,values:{limb:L}});
        B.add(seg(at(x*1.03,RIG.knee,-.012),at(x*1.05,hi?.085:0,.01),.06,.045,ls),{rect:U.cloth,color:wraps,values:{limb:Sh}});
        if(hi){
          const values={limb:Sh},boot={limb:s<0?26:27};
          B.add(new T.SphereGeometry(.059,10,6),{m:M(x*1.05,.052,-.043,0,0,0,.98,.72,2.02),rect:U.leather,values:boot});
          B.add(new T.SphereGeometry(.059,9,5),{m:M(x*1.05,.026,-.043,0,0,0,1.01,.36,2.1),rect:U.hair,values:boot});
          B.add(new T.SphereGeometry(.065,8,4),{m:M(x*1.03,RIG.knee,-.012),rect:U.cloth,color:trousers,values:{limb:L}});
          for(let i=0;i<4;i++){
            const y=.125+i*.077,r=.051+i*.0035;
            B.add(lathe([[r,y],[r+.004,y+.02],[r+.001,y+.028]],8),{m:M(x*1.04,0,.002,0,0,0,1,1,1.06),rect:i===0?U.leather:U.linen,color:wraps,values});
          }
        }
      }
    }
    const skirt=kind==='rider'?[[.27,.84],[.23,.92],[.19,.99],[.165,1.04]]:[[.25,.6],[.236,.7],[.208,.86],[.172,.99],[.158,1.04]];
    B.add(lathe(hi?skirt:[skirt[0],skirt[skirt.length-1]],cs),{m:M(0,0,0,0,0,0,1,1,.82),rect:U.cloth,color:cloth,values:{tint:1}});
    if(!archer&&hi&&kind!=='rider')B.add(lathe([[.253,.7],[.224,.86],[.195,.98],[.175,1.03]],cs),{m:M(0,0,0,0,0,0,1,1,.8),rect:U.lamellar});
    const torso=[[.158,.99],[.166,1.08],[.174,1.18],[.188,1.28],[.194,1.35],[.177,1.42],[.11,1.465],[.06,1.475]];
    B.add(lathe(hi?torso:[torso[0],torso[4],torso[6]],cs),{m:M(0,0,0,0,0,0,1.09,1,.81),
      rect:archer?U.cloth:U.lamellar,color:archer?cloth:white,values:{tint:archer?1:0}});
    if(hi){
      B.add(new T.TorusGeometry(.18,.024,5,cs+4),{m:M(0,1.03,0,Math.PI/2,0,0,1,.78,1),rect:U.leather});
      B.add(new T.BoxGeometry(.067,.048,.02),{m:M(0,1.03,-.16),rect:U.gold});
      B.add(seg(at(0,1.42,0),at(0,1.54,0),.052,.047,ls),{rect:U.skin});
      B.add(lathe([[.11,1.43],[.08,1.49],[.062,1.52]],cs),{m:M(0,0,0,0,0,0,1,1,.85),rect:U.cloth,color:cloth,values:{tint:1}});
      // The crossed collar, sash and brass fasteners break up the cuirass.
      B.add(lathe([[.192,.959],[.195,.978],[.186,1.022]],cs),{m:M(0,0,0,0,0,0,1,1,.82),rect:U.cloth,color:cloth,values:{tint:1}});
      for(const s of [-1,1]){
        const lapel=[v3(s*.086,1.477,-.057),v3(s*.079,1.442,-.119),v3(s*.03,1.396,-.153),v3(-s*.089,1.306,-.153)];
        B.add(tube(lapel,[.023,.024,.025,.019],6),{m:M(0,0,0),rect:U.cloth,color:cloth.map(c=>c*.42),values:{tint:1}});
        B.add(tube(lapel,[.006,.006,.006,.005],4),{m:M(0,.008,-.022),rect:U.leather});
        B.add(seg(at(s*.144,1.416,.08),at(s*.134,1.032,.12),.02,.018,4),{rect:U.leather});
        B.add(new T.BoxGeometry(.036,.062,.024),{m:M(s*.133,1.106,.124),rect:U.gold});
        if(!archer){
          B.add(seg(at(s*.145,1.429,-.065),at(s*.125,1.278,-.134),.022,.021,5),{rect:U.leather});
          B.add(new T.SphereGeometry(.018,6,4),{m:M(s*.125,1.294,-.139),rect:U.gold});
        }
      }
      if(kind!=='rider')B.add(lathe([[.253,.592],[.255,.619]],cs),{m:M(0,0,0,0,0,0,1,1,.83),rect:U.leather});
      if(archer){
        B.add(new T.TorusGeometry(.17,.018,4,cs+2),{m:M(0,1.08,0,Math.PI/2,0,0,1,.8,1),rect:U.leather});
        B.add(new T.BoxGeometry(.046,.03,.02),{m:M(0,1.08,-.145),rect:U.gold});
        for(const sign of [-1,1]){
          const band=[v3(-.136,1.432,sign*.1),v3(-.042,1.302,sign*.164),v3(.067,1.16,sign*.144),v3(.157,1.02,sign*.096)];
          B.add(tube(band,[.021,.021,.021,.018],6),{m:M(0,0,0),rect:U.leather});
          B.add(new T.BoxGeometry(.043,.064,.025),{m:M(.065,1.16,sign*.155,0,0,.578),rect:U.gold});
        }
      }
    }
    const head={limb:11},helm={limb:12};
    B.add(headMesh(hi),{m:M(0,1.605,-.019),rect:U.skin,values:head});
    if(!archer){
      const rim=hi?32:cs;
      const dome=[[.128,1.658],[.119,1.681],[.113,1.717],[.094,1.75],[.054,1.778],[.018,1.791],[0,1.791]];
      B.add(lathe(hi?dome:[dome[0],dome[2],dome[5]],rim),{m:M(0,0,-.008,0,0,0,1,1,1.1),rect:U.metal,values:helm});
      B.add(lathe(hi?[[.155,1.468],[.144,1.54],[.12,1.666]]:[[.153,1.468],[.119,1.668]],cs,-2.25,4.5),
        {m:M(0,0,0,0,0,0,.92,1,1.05),rect:U.lamellar,values:helm});
      if(hi){
        B.add(lathe([[.114,1.668],[.125,1.548],[.143,1.477]],cs,-2.25,4.5),
          {m:M(0,0,0,0,0,0,.92,1,1.05),rect:U.hair,values:helm});
        B.add(new T.RingGeometry(.072,.13,rim),{m:M(0,1.656,-.008,Math.PI/2,0,0,1,1.12,1),rect:U.leather,values:helm});
        B.add(lathe([[.13,1.656],[.125,1.669],[.122,1.678]],rim),{m:M(0,0,-.008,0,0,0,1,1,1.12),rect:U.gold,values:helm});
        B.add(lathe([[.143,1.646],[.129,1.658]],rim,2.14,2),{m:M(0,0,-.006,0,0,0,1,1,1.15),rect:U.metal,values:helm});
        B.add(lathe([[.152,1.462],[.155,1.484]],cs,-2.25,4.5),{m:M(0,0,0,0,0,0,.935,1,1.065),rect:U.cloth,color:cloth,values:helm});
        for(const s of [-1,1]){
          B.add(seg(at(s*.087,1.667,-.083),at(s*.11,1.473,-.101),.009,.01,7),{rect:U.leather,values:helm});
          const chin=[v3(s*.094,1.607,-.088),v3(s*.078,1.578,-.089),v3(s*.065,1.549,-.096),
            v3(s*.047,1.513,-.095),v3(s*.031,1.491,-.086),v3(0,1.485,-.078)];
          B.add(tube(chin,[.009,.008,.007,.007,.006,.006],7,5),{m:M(0,0,0),rect:U.leather,values:helm});
          B.add(new T.SphereGeometry(.0065,8,5),{m:M(s*.095,1.606,-.096),rect:U.gold,values:helm});
          for(let i=0;i<3;i++){
            const a=s*(.18+i*.52);
            B.add(new T.SphereGeometry(.0065,8,5),{m:M(Math.sin(a)*.129,1.666,-.008-Math.cos(a)*.142),rect:U.gold,values:helm});
          }
        }
        B.add(tube([v3(0,1.667,-.15),v3(0,1.722,-.134),v3(0,1.766,-.093),v3(0,1.79,-.034),v3(0,1.778,.057)], [.011,.009,.008,.008,.008],5),
          {m:M(0,0,0),rect:U.gold,values:helm});
        B.add(seg(at(0,1.78,0),at(0,1.831,0),.027,.019,10),{rect:U.gold,values:helm});
        const r=rng(473);
        for(let i=0;i<12;i++){
          const x=(r()-.5)*.072,drop=.066+r()*.081,h=1.89+r()*.03,reach=.14+r()*.085;
          const pts=new T.CatmullRomCurve3([v3(x*.23,1.817,0),v3(x*.58,h-.028,.019),
            v3(x*.88,h,.066),v3(x,h-.011,reach*.65),v3(x*1.21,h-drop,reach)]).getPoints(9);
          B.add(tube(pts,[.008,.01,.011,.011,.01,.009,.008,.007,.004,.0007],4,3),
            {m:M(0,0,0),rect:U.tassel,color:[1.04+r()*.74,.82,.68],values:{limb:17}});
        }
      }
    }else{
      B.add(lathe([[.109,1.64],[.115,1.667],[.098,1.69],[.065,1.723],[0,1.732]],cs),
        {m:M(0,0,-.009,0,0,0,1,1,1.12),rect:U.hair,values:helm});
      if(hi){
        B.add(lathe([[.075,1.523],[.088,1.573],[.091,1.62],[.101,1.657]],cs,-1.91,3.82),{m:M(0,0,-.013,0,0,0,1,1,1.13),rect:U.hair,values:helm});
        B.add(new T.SphereGeometry(.047,8,5),{m:M(0,1.731,.035),rect:U.hair,values:helm});
        B.add(lathe([[.113,1.64],[.117,1.66],[.114,1.678]],cs),{m:M(0,0,-.009,0,0,0,1,1,1.13),rect:U.cloth,color:cloth,values:helm});
        for(const s of [-1,1]){
          B.add(earMesh(s),{m:M(0,1.599,-.036),rect:U.skin,values:{limb:18}});
          for(let i=0;i<4;i++){
            const start=-.062+i*.005;
            B.add(tube([v3(s*(.084+.002*i),1.651,start),v3(s*(.086+.002*i),1.625,start+.002),
              v3(s*(.083+.002*i),1.606-i*.004,start+.006)], [.005,.004,.0006],4,14),{m:M(0,0,0),rect:U.hair,values:helm});
          }
        }
      }
    }
    for(const s of [-1,1]){
      const L=s<0?3:4,sh=s<0?P.shL:P.shR,hand=s<0?P.handL:P.handR;
      const elbow=s<0?P.elbowL:P.elbowR,lower=L+6;
      B.add(seg(sh,elbow,.076,.062,ls),{rect:U.cloth,color:cloth,values:{limb:L,tint:1}});
      B.add(seg(elbow,hand,.062,.039,ls),{rect:U.leather,values:{limb:lower}});
      if(hi){
        const a=v3(...elbow),b=v3(...hand);
        B.add(new T.SphereGeometry(.062,7,4),{m:xf(...elbow),rect:U.cloth,color:cloth,values:{limb:L,tint:1}});
        for(const k of [.16,.82]){
          const r=.067-.024*k;
          B.add(seg(a.clone().lerp(b,k).toArray(),a.clone().lerp(b,k+.11).toArray(),r,r-.002,6),{rect:U.metal,values:{limb:lower}});
        }
      }
      if(hi){
        const grip={limb:L+10},skin=[.78,.64,.56];
        B.add(new T.SphereGeometry(.041,8,5),{m:xf(...hand,0,0,0,1.04,1.31,.88),rect:U.leather,values:grip});
        for(let j=0;j<4;j++){
          const y=hand[1]+.032-.021*j,z=hand[2]-.026;
          B.add(tube([v3(hand[0]+s*.027,y,z+.018),v3(hand[0]+s*.021,y,z-.004),v3(hand[0]-s*.006,y-.002,z-.011),v3(hand[0]-s*.025,y-.003,z+.002)],
            [.012,.0115,.0105,.009],5),
            {rect:U.skin,color:skin,values:grip});
        }
        B.add(seg([hand[0]-s*.026,hand[1]+.04,hand[2]+.019],[hand[0]-s*.032,hand[1]+.012,hand[2]-.023],.016,.012,6),
          {rect:U.skin,color:skin,values:grip});
        if(archer){
          B.add(new T.SphereGeometry(.087,10,7),{m:xf(...sh),rect:U.cloth,color:cloth,values:{limb:L,tint:1}});
          B.add(seg(sh,elbow,.084,.076,10),{rect:U.cloth,color:cloth.map(c=>c*.87),values:{limb:L,tint:1}});
        }
        const start=v3(...sh),a=v3(...elbow);
        for(let k=0;k<3;k++){
          const f=.57+k*.115,r=.083-.002*k;
          B.add(seg(start.clone().lerp(a,f).toArray(),start.clone().lerp(a,f+.087).toArray(),r,r-.005,9),
            {rect:k===2?U.leather:U.cloth,color:k===2?white:cloth,values:{limb:L}});
        }
        B.add(new T.SphereGeometry(.052,8,5),{m:xf(...hand,0,0,0,.87,.94,.78),rect:U.leather,values:grip});
        if(!archer)B.add(lathe([[.116,-.134],[.112,-.06],[.111,.005],[.086,.05],[.018,.079]],10),
          {m:xf(sh[0]+s*.012,sh[1]-.005,sh[2],0,0,-s*.38,1.02,1,1.22),rect:U.lamellar,values:{limb:s<0?23:24}});
      }
    }
  }

  function arms(B,kind,lod,variant){
    const P=pivots(kind),hi=!lod,hr=P.handR,hl=P.handL;
    if(variant){equipment.general(B,hr,variant);return}
    let b1;
    if(kind==='spear'||kind==='rider'){
      const len=kind==='rider'?3.1:3.35,below=kind==='rider'?.9:.95;
      const b0=[hr[0],hr[1]-below,hr[2]];b1=[hr[0],hr[1]+len-below,hr[2]];
      B.add(seg(b0,b1,.023,.017,hi?7:4),{rect:U.lacquer,values:{limb:5}});
      equipment.tassel(B,b1,hi);
      if(hi){
        B.add(new T.ConeGeometry(.02,.07,5),{m:xf(b0[0],b0[1]-.03,b0[2],Math.PI,0,0),rect:U.metal,values:{limb:5}});
        for(const dh of [-.6,-.24])B.add(seg([b1[0],b1[1]+dh-.025,b1[2]],[b1[0],b1[1]+dh,b1[2]],.021,.021,5),{rect:U.gold,values:{limb:5}});
      }
    }
    if(kind==='archer'){
      const pts=[],rad=[];
      for(let k=0;k<=12;k++){
        const s=k/6-1,curl=Math.max(0,Math.abs(s)-.8)/.2;
        pts.push(v3(hl[0],hl[1]+s*.64,hl[2]+.12*s*s-.07*curl));rad.push(.016-.008*Math.abs(s));
      }
      B.add(tube(pts,rad,hi?5:3,1),{rect:U.wood,values:{limb:6}});
      const t=pts[12],b=pts[0];
      const notch=[hl[0],hl[1],hl[2]+.18];
      for(const tip of [b,t])B.add(seg(tip.toArray(),notch,.002,.002,3),{rect:U.linen,values:{limb:tip===t?28:15}});
      if(hi){
        B.add(seg(notch,[hl[0],hl[1],hl[2]-.64],.0055,.005,4),{rect:U.wood,values:{limb:16}});
        for(const s of [-1,1])B.add(seg([hl[0]+s*.006,hl[1],hl[2]+.06],[hl[0]+s*.009,hl[1],hl[2]+.166],.005,.01,4),{rect:U.linen,values:{limb:16}});
        B.add(new T.ConeGeometry(.014,.063,4),{m:xf(hl[0],hl[1],hl[2]-.664,-Math.PI/2),rect:U.metal,values:{limb:16}});
      }
      B.add(seg([.17,.78,.13],[.21,1.28,.2],.05,.056,hi?8:4),{rect:U.leather});
      if(hi)for(let k=0;k<7;k++){
        const a=k*2.4,x=.21+.036*Math.sin(a),z=.207+.036*Math.cos(a),y=1.43+.024*Math.cos(a);
        B.add(seg([.21,1.036,.168],[x,y,z],.004,.005,5),{rect:U.wood});
        for(const side of [-1,1])B.add(seg([x+side*.007,y-.088,z],[x+side*.006,y-.01,z],.007,.009,4),{rect:U.linen});
      }
    }

    // Keep the working grip, haft, tassel, bow and quiver in both versions.
    // Replacements occupy the tail so cutting the draw range is atomic.
    if(hi&&(kind==='sword'||kind==='spear'))equipment.grip(B,hl);
    B.replaceStart=B.i.length;
    if(hi&&models.arms)return;
    if(b1){
      if(hi&&kind==='rider')B.add(new T.BoxGeometry(.008,.03,.17),{m:xf(b1[0],b1[1]+.06,b1[2]-.085),rect:U.metal,values:{limb:5}});
      B.add(lathe([[.019,0],[.049,.07],[.036,.18],[0,.37]],hi?6:4),{m:xf(...b1,0,0,0,1,1,.41),rect:U.metal,color:[1.48,1.53,1.64],values:{limb:5}});
    }
    if(kind==='sword'||kind==='archer')equipment.dao(B,hr,hi,kind==='archer');
    if(kind==='spear'||kind==='sword'){
      const w=kind==='spear'?.61:.54,hgt=kind==='spear'?.91:.79,c=[hl[0]+.03,hl[1]-.06,hl[2]-.07],n=hi?6:4;
      B.add(shieldPanel(w,hgt,n,hi?n:1,false),{m:xf(...c),rect:U.shield,color:[1,1,1],values:{limb:6,tint:2}});
      B.add(shieldPanel(w,hgt,n,hi?n:1,true),{m:xf(...c),rect:U.wood,shieldBack:true,values:{limb:6,tint:2}});
      if(hi)equipment.shield(B,c,w,hgt,kind==='spear');
      if(hi)B.add(new T.SphereGeometry(.07,10,6,0,Math.PI*2,0,Math.PI/2),{m:xf(c[0],c[1],c[2]-.004,-Math.PI/2,0,0,1,.55,1),rect:U.gold,values:{limb:6}});
    }
  }

  function horse(B,cloth,lod,dressed){
    const hi=!lod,cs=hi?14:6,coat={tint:1};
    const body=[[.02,-.72],[.15,-.68],[.25,-.58],[.3,-.38],[.315,-.1],[.31,.2],[.3,.42],[.26,.58],[.15,.69],[.02,.73]];
    B.add(lathe(hi?body:[body[0],body[2],body[4],body[6],body[8],body[9]],cs),{m:xf(0,1.06,0,Math.PI/2,0,0,.84,1,1.12),rect:U.coat,values:coat});
    // Narrow through the barrel, fuller at the shoulder and the croup.
    if(hi)for(const s of [-1,1]){
      B.add(new T.SphereGeometry(.22,13,9),{m:xf(s*.103,1.026,-.466,.356,0,0,.786,1.32,.966),rect:U.coat,values:coat});
      B.add(new T.SphereGeometry(.24,15,9),{m:xf(s*.106,1.069,.46,.214,0,0,.775,1.262,1.068),rect:U.coat,values:coat});
      B.add(new T.SphereGeometry(.172,12,7),{m:xf(s*.066,1.271,-.526,-.516,0,0,.818,1.4,1.29),rect:U.coat,values:coat});
    }
    const head={tint:1,limb:5},tack={limb:5};
    B.add(tube([v3(0,1.07,-.4),v3(0,1.29,-.57),v3(0,1.51,-.67),v3(0,1.665,-.795),v3(0,1.69,-.884)],
      [.244,.228,.18,.13,.102],hi?16:6),{m:xf(0,0,0,0,0,0,.89,1,1),rect:U.coat,values:head});
    B.add(tube([v3(0,1.718,-.83),v3(0,1.645,-.907),v3(0,1.55,-.974),v3(0,1.445,-1.044),v3(0,1.355,-1.082)],
      [.099,.129,.117,.083,.073],hi?15:5),{rect:U.coat,values:head});
    B.add(new T.SphereGeometry(.083,hi?10:6,hi?6:4),{m:xf(0,1.359,-1.084,.53,0,0,.95,.91,1.15),rect:U.coat,color:[.48,.42,.37],values:head});
    if(hi){
      B.add(new T.SphereGeometry(.074,12,7),{m:xf(0,1.35,-1.047,.37,0,0,.94,.92,1.11),rect:U.coat,color:[.61,.54,.49],values:head});
      for(const s of [-1,1]){
        // Brow, eyelid, muzzle with separate lower lip, and recessed ear.
        const lock=(rows,rad,rect,values=head,color)=>B.add(tube(rows.map(([x,y,z])=>v3(s*x,y,z)),rad,7),{rect,values,color});
        lock([[.056,1.58,-.917],[.126,1.641,-.955],[.092,1.654,-.983],[.067,1.653,-.997]],
          [.034,.018,.013,.006],U.coat,head,[.75,.69,.63]);
        lock([[.113,1.629,-.921],[.129,1.643,-.948],[.11,1.639,-.972],[.086,1.622,-.988]],
          [.008,.009,.006,.005],U.hair,tack);
        lock([[.011,1.323,-1.15],[.053,1.321,-1.119],[.078,1.341,-1.082],[.081,1.379,-1.035]],
          [.003,.005,.006,.001],U.hair,tack);
        lock([[.065,1.755,-.885],[.069,1.8,-.881],[.079,1.849,-.878]],
          [.004,.017,.0004],U.hair,tack,[2.3,1.96,1.71]);
        lock([[.061,1.341,-1.133],[.072,1.359,-1.14],[.062,1.383,-1.146],[.044,1.398,-1.141]],
          [.004,.006,.008,.001],U.coat,head,[.57,.49,.46]);
        B.add(new T.TorusGeometry(.033,.006,6,18),{m:xf(s*.089,1.401,-1.043,0,Math.PI/2),rect:U.gold,values:tack});
        B.add(new T.SphereGeometry(.09,8,5),{m:xf(.047*s,1.568,-.894,0,0,0,.79,1.19,1.11),rect:U.coat,values:head});
        B.add(new T.SphereGeometry(.023,8,5),{m:xf(.125*s,1.624,-.953,.38,0,0,.68,.72,1.18),rect:U.hair,values:tack});
        B.add(new T.SphereGeometry(.0034,5,3),{m:xf(.139*s,1.628,-.962),rect:U.linen,values:tack});
        B.add(new T.SphereGeometry(.017,7,4),{m:xf(.054*s,1.37,-1.148,.33,.39*s,0,.79,1.46,.91),rect:U.hair,values:tack});
        B.add(tube([v3(s*.055,1.725,-.861),v3(s*.065,1.803,-.852),v3(s*.091,1.878,-.871)],[.023,.033,.004],6),{rect:U.coat,values:head});
        B.add(seg([s*.112,1.714,-.845],[s*.082,1.406,-1.04],.015,.012,5),{rect:U.leather,values:tack});
        for(const [y,z,x] of [[1.682,-.873,.11],[1.413,-1.033,.084]]){
          B.add(new T.SphereGeometry(.021,6,4),{m:xf(s*x,y,z),rect:U.gold,values:tack});
        }
        const strap=rig.straps[s<0?0:1];
        for(let i=0;i<4;i++)B.add(seg(strap[i].toArray(),strap[i+1].toArray(),.008,.008,5),
          {rect:U.leather,values:{limb:(s<0?15:19)+i}});
      }
      for(const [y,z,r] of [[1.43,-1.046,.091],[1.66,-.888,.128]]){
        B.add(new T.TorusGeometry(r,.014,5,15),{m:xf(0,y,z,.98),rect:U.leather,values:tack});
      }
      for(let i=0;i<28;i++){
        const u=i/27,x=.026*Math.sin(i*1.83),y=1.774-.375*u*u,z=-.814+.47*u;
        B.add(tube([v3(0,y-.081,z),v3(x,y+.022+x,z+.04),v3(x*2+.06,y-.052,z+.128),v3(x*2+.099,y-.189+x*2.,z+.15)],[.033,.029,.014,.0007],5),
          {rect:U.hair,values:tack});
      }
      B.add(new T.TorusGeometry(.31,.018,4,16),{m:xf(0,1.06,-.2,0,0,0,.86,1.13,1),rect:U.leather});
      for(const s of [-1,1]){
        B.add(new T.TorusGeometry(.084,.01,4,10),{m:xf(s*.326,.944,-.186,0,Math.PI/2,0,.94,1.27,1),rect:U.gold});
        B.add(seg([s*.258,1.371,-.152],[s*.326,1.046,-.186],.016,.012,5),{rect:U.leather});
        B.add(new T.SphereGeometry(.15,10,5),{m:xf(0,1.454,.214*s,0,0,0,1.46,.56,.54),rect:U.leather});
      }
    }
    B.add(new T.BoxGeometry(.38,.09,.46),{m:xf(0,1.42,0),rect:U.leather});
    if(!dressed)for(const s of [-1,1])B.add(new T.BoxGeometry(.025,.38,.56),{m:xf(s*.26,1.22,.034,0,0,s*.12),rect:U.cloth,color:cloth});
    for(const s of [-1,1]){
      const x=s*.15,fr=s<0?[1,7]:[2,8],bk=s<0?[3,9]:[4,10];
      const muscle=(limb,points,rad,sx,sz,rect=U.coat)=>{
        const shape=tube(points.map(([y,z])=>v3(x,y,z)),rad,hi?10:5);
        shape.scale(sx,1,sz);
        shape.translate(x*(1-sx),0,points[0][1]*(1-sz));
        B.add(shape,{rect,values:{tint:rect===U.coat?1:0,limb}});
      };
      if(hi){
        muscle(fr[0],[[1.173,-.452],[1.027,-.438],[.919,-.408],[.799,-.417],[.672,-.467],[.552,-.5]],
          [.088,.118,.105,.087,.057,.049],.82,1.18);
        muscle(bk[0],[[1.226,.45],[1.076,.426],[.894,.406],[.806,.433],[.702,.52],[.59,.604]],
          [.091,.169,.151,.114,.076,.048],.8,1.08);
      }else{
        B.add(seg([x,1.01,-.46],[x,.55,-.5],.107,.054,5),{rect:U.coat,values:{tint:1,limb:fr[0]}});
        B.add(seg([x,1.02,.46],[x,.59,.6],.141,.058,5),{rect:U.coat,values:{tint:1,limb:bk[0]}});
      }
      for(const [leg,y,z,toe] of [[fr,HORSE.kneeF,-.5,-.5],[bk,HORSE.hockB,.6,.517]]){
        const limb=leg[1];
        if(hi){
          B.add(new T.SphereGeometry(.059,9,6),{m:xf(x,y,z,0,0,0,.96,1.22,1.16),rect:U.coat,values:{tint:1,limb}});
          muscle(limb,[[y+.022,z],[y-.034,z],[y-.116,z],[.263,toe+.04],[.19,toe+.049],[.145,toe+.037],[.085,toe]],
            [.041,.053,.041,.033,.048,.039,.042],1,1);
          B.add(lathe([[.068,0],[.069,.015],[.054,.072],[.043,.094]],11),{m:xf(x,.006,toe-.012,.096,0,0,1,1,1.24),rect:U.hair,values:{limb:leg[0]+10}});
        }else B.add(seg([x,y,z],[x,.01,toe],.056,.038,5),{rect:U.coat,values:{tint:1,limb}});
      }
    }
    for(let i=hi?-2:0;i<=(hi?2:0);i++){
      B.add(tube([v3(0,1.232,.61),v3(i*.019,1.12,.79),v3(i*.022,.72,.849),v3(i*.028,.38+i*.033,.84+i*.03)],
        [.048,.061,.042,.008],hi?6:4),{rect:U.hair,values:{limb:6}});
    }
  }

  // A second set of UVs lets us keep full resolution on the shield,
  // textiles and plate edges while reusing the packed roughness map.
  class TroopBuilder extends Builder{
    constructor(){super(['limb','tint']);this.surface=[]}
    add(g,options){
      const rect=options.rect;
      const id=options.shieldBack?5:rect===U.lamellar?1:rect===U.shield?2:rect===U.metal?3:rect===U.cloth?4:0;
      const uv=g.attributes.uv;
      // Tubes measure V in metres. Contain long blade bindings and reins
      // inside their own atlas tile instead of bleeding into its neighbour.
      let maxV=1;
      for(let i=0;i<uv.count;i++)maxV=Math.max(maxV,uv.getY(i));
      if(maxV>1)for(let i=0;i<uv.count;i++)uv.setY(i,uv.getY(i)/maxV);
      for(let i=0;i<uv.count;i++)this.surface.push(uv.getX(i),uv.getY(i),id);
      return super.add(g,options);
    }
    build(){
      const geo=super.build();
      geo.setAttribute('surface',new T.Float32BufferAttribute(this.surface,3));
      return geo;
    }
  }
  const cache=new Map();
  function geometry(kind,hex,lod,variant){
    const key=kind+':'+hex+':'+lod+(variant?':'+variant.style+':'+variant.beard+':'+variant.weapon:'');
    if(cache.has(key))return cache.get(key);
    /* Banner colours are UI-bright; vegetable dyes and field paint are not. */
    const c=new T.Color(hex),l=c.r*.2126+c.g*.7152+c.b*.0722;
    const dye=(sat,k,warm)=>[(l+(c.r-l)*sat)*k*warm,(l+(c.g-l)*sat)*k,(l+(c.b-l)*sat)*k/warm];
    const cloth=dye(.78,1.39,1.04),paint=dye(.72,1.75,1.02),B=new TroopBuilder();
    if(kind==='horse'){
      if(models.horse){
        B.tackStart=0;
        equipment.harness(B,cloth,lod,variant,rig.straps);
      }else{
        horse(B,cloth,lod,!!variant);
        if(variant)equipment.barding(B,variant);
      }
    }else{
      // The imported body owns every distance tier. Only build the
      // parts still needed by the rig, including grips, bow and quiver.
      if(kind==='rider'||!(kind==='archer'?models.archers:models.infantry))human(B,kind,cloth,lod);
      B.weaponStart=B.i.length;
      arms(B,kind,lod,variant);
    }
    const g=B.build();
    g.userData.tackStart=B.tackStart;
    g.userData.weaponStart=B.weaponStart;
    g.userData.replaceStart=B.replaceStart;
    /* Shield faces take the faction colour but not the per-man cloth
     * variation: tint 2 marks them, tint 1 cloth and coat. */
    const tint=g.attributes.tint.array,col=g.attributes.color.array;
    for(let i=0;i<tint.length;i++)if(tint[i]===2){tint[i]=0;col[i*3]=paint[0];col[i*3+1]=paint[1];col[i*3+2]=paint[2]}
    cache.set(key,g);return g;
  }
  function instance(kind,hex,lod,anim,action,variant){
    const base=geometry(kind,hex,lod,variant),g=new T.BufferGeometry();
    g.userData={...base.userData};
    if(action)g.setAttribute('action',action);
    for(const k in base.attributes)g.setAttribute(k,base.attributes[k]);
    g.setIndex(base.index);g.setAttribute('anim',anim);return g;
  }

  const vec=a=>'vec3('+a.map(n=>Number(n).toFixed(4)).join(',')+')';
  const paletteGLSL=`      uniform highp sampler2D bfBones,bfRest;
      vec4 palette(ivec2 uv){
        if(anim.y<0.)return texelFetch(bfRest,uv,0);
        return texelFetch(bfBones,uv,0);
      }
      void skin(inout vec3 p,inout vec3 n,int index){
        int row=int(action.x+.5);
        #if TROOP==4
          row++;
        #endif
        ivec2 uv=ivec2((row%4)*72+3*index,row/4);
        vec4 a=palette(uv),b=palette(uv+ivec2(1,0)),c=palette(uv+ivec2(2,0));
        mat3 r=mat3(a.xyz,b.xyz,c.xyz);
        p=r*p+vec3(a.w,b.w,c.w);
        n=normalize(r*n);
      }
`;
  function rigGLSL(kind){
    const P=pivots(kind),id=KIND[kind];
    return `
      #define TROOP ${id}
      attribute vec4 anim;
      // Palette row, charge blend, command gesture progress, attack phase.
      attribute vec4 action;
      uniform float uTime;
      mat3 bfRx(float a){float c=cos(a),s=sin(a);return mat3(1.,0.,0.,0.,c,s,0.,-s,c);}
      void bfSpin(inout vec3 p,inout vec3 n,vec3 o,float a){mat3 m=bfRx(a);p=m*(p-o)+o;n=m*n;}
      ${paletteGLSL}
      mat3 bfRy(float a){float c=cos(a),s=sin(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);}
      mat3 bfRz(float a){float c=cos(a),s=sin(a);return mat3(c,s,0.,-s,c,0.,0.,0.,1.);}
      void bfFall(inout vec3 p,inout vec3 n,int L);
      void pose(inout vec3 p,inout vec3 n,int L){
        bool falling=anim.y<0.;
        float t=falling?action.z:anim.x,gait=falling?action.w:anim.y,fight=falling?0.:abs(anim.z),seed=anim.w*6.2832;
        float charge=falling?0.:action.y;
        #if TROOP==4
          if(L==6)p.x+=max(0.,1.24-p.y)*.1*sin(3.1*uTime+seed+p.z*3.);
          skin(p,n,L);
        #else
          int joint=L;
          if(L==11||L==12||L==17||L==18||L==19||L==21){
            float strike=smoothstep(.19,.39,action.w)*(1.-smoothstep(.42,.72,action.w));
            float cry=falling?0.:max(0.,action.w-1.);
            strike=max(strike,cry);
            vec3 neck=${vec(P.o)}+vec3(0.,1.486,0.);
            vec3 h=p-neck;
            if(L==11||L==21){
              float lower=(1.-smoothstep(.043,.064,h.y))*(1.-smoothstep(-.082,-.027,h.z));
              h.y-=.012*cry*lower;
              h.z+=.004*cry*lower;
            }
            if(L==11){
              float jaw=1.-smoothstep(.0,.124,h.y);
              h.x*=.95+.1*fract(anim.w*4.4)+jaw*(fract(anim.w*19.1)-.5)*.23;
              float eyes=1.-smoothstep(.009,.036,abs(abs(h.x)-.032));
              float blink=1.-smoothstep(.01,.085,abs(mod(uTime+seed*1.33,3.4+anim.w*1.1)-.11));
              float lids=eyes*blink*(1.-smoothstep(.006,.016,abs(h.y-.124)))*step(h.z,-.074);
              // Contract the inside of the brow and lift the cheek
              // on exertion. Leave the skull and chin strap rigid.
              float tense=fight*(.35+.65*strike)*step(h.z,-.079);
              float knit=(1.-smoothstep(.008,.031,abs(h.y-.148)))*(1.-smoothstep(.012,.057,abs(h.x)));
              h.y+=tense*(.0023*eyes*(1.-smoothstep(.002,.013,abs(h.y-.113)))-.004*knit);
              h.x*=1.-.064*tense*knit;
              h.y=mix(h.y,.122,lids*.91);
              h.y*=.971+fract(anim.w*17.)*.053;
              h.z+=.005*(fract(anim.w*7.3)-.5)*(1.-smoothstep(.0,.03,abs(h.x)));
            }
            if(L==17){
              vec3 anchor=vec3(0.,.33,0.);
              float lengthK=step(.31,fract(anim.w*8.7))*(.61+.65*fract(anim.w*5.5));
              h=anchor+(h-anchor)*lengthK;
              h.x+=sin(uTime*4.2+seed)*h.z*.22;
            }
            if(L==19){
              float trail=smoothstep(.0,1.08,h.z);
              float wind=4.9*uTime+seed-trail*5.1;
              h.x+=trail*(.048*sin(wind)+.06*gait*sin(t-trail));
              h.y+=trail*(.043*cos(wind)+.072*gait*sin(2.*t-trail)-.077*charge);
            }
            if(L==21)h.z+=max(0.,-h.y)*(.24*charge+.14*sin(uTime*3.5+seed));
            p=h+neck;joint=11;
          }else if(L==20){
            float order=smoothstep(.0,.22,action.z)*(1.-smoothstep(.52,1.,action.z));
            float f=smoothstep(.14,1.19,p.z);
            float wave=uTime*4.6+seed-f*6.+p.x*3.;
            p.x+=f*f*(.053*sin(wave)+.106*gait*sin(wave*.55));
            p.y+=f*f*(.055*cos(wave)+.223*gait+.104*order+.057*gait*sin(t*2.-4.*f));
            p.z+=f*f*(.108*gait+.037*cos(wave));n=bfRx(.18*f*sin(wave))*n;joint=0;
          }else if(L==23||L==24)joint=L-3;
          else if(L==25)joint=12;
          else if(L==26||L==27)joint=L-8;
          else if(L==28)joint=17;
          else if(L==29)joint=5;
          else if(L==30||L==31)joint=15;
          #if TROOP==2
            float cyc=fract(action.z);
            if(L==6){
              float tip=min(1.,abs(p.y-${P.handL[1].toFixed(3)})/.64);
              p.z+=.107*tip*tip*smoothstep(.225,.635,cyc)*(1.-smoothstep(.69,.727,cyc))*max(0.,anim.z);
            }
            if(L==16&&(falling||cyc<.211||cyc>=.69||anim.z<.45))p=${vec(P.handL)};
          #endif
          if(L==0&&p.y<1.07+${P.o[1].toFixed(2)}){
            float w=smoothstep(.87,1.07,p.y-${P.o[1].toFixed(2)});
            vec3 k=p,m=n;skin(k,m,12);skin(p,n,0);
            #if TROOP<3
              if(position.y<.93){
                // Follow the loaded thigh on each side of the skirt.
                // Blend across the centre seam and let the hem ride up
                // over a lifted knee, without tilting the breastplate.
                vec3 left=vec3(-.1,.49,0.),right=vec3(.1,.49,0.),unused=m;
                skin(left,unused,1);skin(right,unused,2);
                vec3 delta=mix(left-vec3(-.1,.49,0.),right-vec3(.1,.49,0.),smoothstep(-.081,.081,position.x));
                delta-=k-position;
                float edge=1.-smoothstep(.202,.266,abs(position.x));
                float hem=1.-smoothstep(.575,.93,position.y);
                float side=sign(position.z);
                float load=hem*edge*smoothstep(-.04,.155,side*delta.z);
                k.z+=side*max(0.,side*delta.z*.82-.042)*load;
                k.y+=max(0.,delta.y)*.72*load;
                k.x+=.67*hem*delta.x;
              }
            #endif
            p=mix(k,p,w);n=mix(m,n,w);
          }else skin(p,n,joint);
          #if TROOP==3
            if(L==20||L==19){
              vec3 loose=position,ln=normal;
              skin(loose,ln,L==20?17:22);
              float f=smoothstep(.135,L==20?.86:1.07,position.z);
              // Preserve small wave motion on the loose end while
              // blending to the separately anchored cloth or crest.
              vec3 rigid=position,rn=normal;
              skin(rigid,rn,joint);
              p+=f*(loose-rigid);n=normalize(mix(n,ln,f));
              if(L==20){
                float onBack=(1.-smoothstep(.15,.43,abs(p.x)))*(1.-smoothstep(.66,1.12,p.z));
                p.y+=onBack*max(0.,1.405-p.y);
              }
            }
            if(L==30||L==31){
              float d=${P.handR[1].toFixed(3)}+(L==30?1.909:1.779)-position.y;
              vec3 tip=position,tn=normal;
              skin(tip,tn,16);
              float free=smoothstep(.062,.182,d);
              p=mix(p,tip,free);n=normalize(mix(n,tn,free));
              p.x+=free*d*.043*sin(8.2*uTime+seed-19.*d+position.z*16.);
            }
          #endif
          #if TROOP==0 || TROOP==3
            if(L==29){
              // Let the loose ends fall below the shaft as it levels.
              vec3 root=${vec(P.handR)}+vec3(0.,${kind==='rider'?'2.2':'2.4'},0.);
              float d=max(0.,root.y-position.y-.029);
              vec3 axis=vec3(0.,1.,0.);
              skin(root,axis,5);
              float ripple=sin(uTime*6.+seed-d*28.);
              vec3 hang=normalize(axis*.52+vec3(.064*ripple,.79,-.07-.16*gait-.11*charge));
              p+=d*smoothstep(.0,.13,d)*(axis-hang);
            }
          #endif
        #endif
        if(falling)bfFall(p,n,L);
      }
      void bfFall(inout vec3 p,inout vec3 n,int L){
          float age=max(0.,uTime-anim.x),s=anim.z;
          float collapse=smoothstep(.025,.34,age),slide=1.-exp(-age*4.);
          float f=smoothstep(.107,.74+.174*anim.w,age);
          float settle=sin(3.14159*smoothstep(.71,1.,age))*.033;
          #if TROOP==4
            // The knees buckle first. Roll around the barrel, keeping
            // the hocks under it instead of pivoting about the hooves.
            if((L>=1&&L<=4)||(L>=7&&L<=14)){
              int leg=L<=4?L:L<=10?L-6:L-10;
              float x=(leg==1||leg==3)?-.15:.15;
              bool fore=leg<3;
              vec3 knee=vec3(x,fore?.56:.6,fore?-.5:.6);
              if(L>=7)bfSpin(p,n,knee,(fore?-1.:1.)*1.21*collapse);
              bfSpin(p,n,vec3(x,1.,fore?-.46:.46),(fore?.69:-.66)*collapse);
            }
            if(L==5)bfSpin(p,n,${vec(HORSE.neck)},-.32*collapse);
            mat3 drop=bfRz(s*1.541*f)*bfRx(-.11*collapse+.12*f);
            float y=1.06-.29*collapse-.475*f+settle;
            p=drop*(p-vec3(0.,1.06,0.))+vec3(-.16*s*f,y,-action.y*slide);n=drop*n;
          #elif TROOP==3
            // The saddle carries the rider for the beginning of the
            // fall, then he comes off on the low side of the horse.
            float thrown=smoothstep(.123,.87+.095*anim.w,age);
            mat3 drop=bfRy(.57*s*thrown)*bfRz(s*1.55*thrown)*bfRx(-.18*collapse+.24*thrown);
            vec3 at=vec3(-s*1.19*thrown,1.45-.16*collapse-1.074*thrown+settle,-action.y*slide-.34*thrown);
            p=drop*(p-vec3(0.,1.45,0.))+at;n=drop*n;
          #else
            vec3 hip=vec3(0.,.91,0.);
            if(L==1||L==2||L==7||L==8||L==26||L==27){
              bool left=L==1||L==7||L==26;
              vec3 k=left?${vec(P.kneeL)}:${vec(P.kneeR)};
              if(L==7||L==8||L==26||L==27)bfSpin(p,n,k,-.92*collapse+.65*f);
              bfSpin(p,n,hip,.55*collapse-(left?.57:.31)*f);
            }
            float roll=(anim.w-.5)*.64*f;
            mat3 drop=bfRy(roll)*bfRx(s*1.537*f)*bfRz(roll);
            vec3 at=vec3(.14*roll,.91-.204*collapse-.525*f+settle,s*(.29*f+.23*collapse)-action.y*slide);
            p=drop*(p-hip)+at;n=drop*n;
          #endif
          #if TROOP<4
            // Release the weapon as the arm opens. It comes to rest
            // along the ground independently of the torso roll.
            if(L==5||L==22||L==30||L==31){
              float dropWeapon=smoothstep(.204,.835,age);
              vec3 rel=position-${vec(P.handR)};
              #if TROOP==1 || TROOP==2
                rel=bfRx(.55)*rel;
              #endif
              vec3 rest=bfRy(s*.49)*bfRx(-1.57)*rel+vec3(.47*s,.057,-action.y*slide);
              p=mix(p,rest,dropWeapon);
            }
          #endif
          p.y=max(p.y,-.017);
      }`;
  }
  const COLOR=`
    #if defined(USE_COLOR)||defined(USE_INSTANCING_COLOR)
      vColor=vec3(1.);
    #endif
    #ifdef USE_COLOR
      vColor*=color;
    #endif
    #ifdef USE_INSTANCING_COLOR
      vColor*=mix(vec3(.86+.2*fract(anim.w*4.7)),instanceColor.rgb,tint);
    #endif
    #if TROOP<4&&(defined(USE_COLOR)||defined(USE_INSTANCING_COLOR))
      float bfL=dot(vColor,vec3(.2126,.7152,.0722));
      vColor=mix(vColor,vec3(bfL)*vec3(1.1,1.,.84),tint*fract(anim.w*7.13)*.45);
    #endif
    bfFadeOut=bfFade;bfY=position.y;bfSeed=anim.w;bfGear=surface;
    bfFaceUv=vec3(0.);
    #if TROOP<4
    if(limb==11.||limb==18.){
      vColor*=vec3(.63,.44,.385);
      #if TROOP==3
        bfFaceUv=portrait(uv,position.z-.04);
      #else
        bfFaceUv=portrait(uv,position.z);
      #endif
    }
    #endif
    #if TROOP==3
      bfY-=.5;
    #endif`;
  /* Mud climbs from the feet, and packed ranks hide each other's legs from the sky. */
  const EQUIPMENT=`
    float bfRelief=0.;
    if(bfHaveViews&&(bfGear.z==2.||bfGear.z==5.)){
      vec2 st=clamp(vec2(bfGear.x,1.-bfGear.y),.004,.996);
      st.x=(st.x+(bfGear.z==5.?1.:0.))/3.;
      vec4 texel=texture2D(bfShieldViews,st);
      if(texel.a<.44)discard;
      diffuseColor.rgb=fieldPaint(texel.rgb,vColor.rgb);
    }else if(bfGear.z>.5&&bfGear.z<4.5){
      vec2 offset=vec2(mod(bfGear.z-1.,2.),1.-floor((bfGear.z-1.)*.5));
      vec2 tile=bfGear.xy;
      if(bfGear.z==1.)tile.x=fract(tile.x*2.);
      vec2 st=(offset+mix(vec2(.009),vec2(.991),tile))*.5;
      vec3 texel=texture2D(bfEquipment,st).rgb;
      if(bfGear.z==2.){
        float bronze=smoothstep(.05,.146,texel.r-texel.b);
        diffuseColor.rgb=texel*mix(vColor*1.63,vec3(1.22,1.13,1.),bronze);
      }else{
        diffuseColor.rgb=texel*vColor;
      }
      bfRelief=dot(texel,vec3(.28,.6,.12))*(bfGear.z==1.?.006:.0022);
    }`;
  const DETAIL_NORMAL=`
    #include <normal_fragment_maps>
    vec3 rx=dFdx(-vViewPosition),ry=dFdy(-vViewPosition);
    vec3 ax=cross(ry,normal),ay=cross(normal,rx);
    float det=dot(rx,ax);
    vec3 grad=dFdx(bfRelief)*ax+dFdy(bfRelief)*ay;
    normal=normalize(normal-sign(det)*grad/max(abs(det),1.e-7));`;
  const GROUND=`
    float bfMud=(1.-smoothstep(.02,.6,bfY))*(.35+.5*fract(bfSeed*3.7));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.15,.11,.08)*(.8+.4*fract(bfSeed*9.1)),bfMud*.75);
    float moisture=0.;
    if(bfFaceUv.z>0.){
        vec3 face=texture2D(bfPortraits,bfFaceUv.xy,-.46).rgb;
        float tone=.91+.18*fract(bfSeed*3.19);
        // Highlights are strongest on the bridge of the nose and the
        // lower eyelids. Preserve matte hair and the shadows in stubble.
        vec2 p=fract(bfFaceUv.xy*3.);
        float bridge=(1.-smoothstep(.035,.134,abs(p.x-.51)))*smoothstep(.35,.44,p.y);
        float eye=(1.-smoothstep(.026,.09,abs(abs(p.x-.51)-.151)))*(1.-smoothstep(.007,.036,abs(p.y-.614)));
        moisture=(.11+.16*bridge+.22*eye+bfWet*.21)*smoothstep(.045,.28,face.r);
        bfRelief=dot(face,vec3(.25,.6,.15))*.00031*bfFaceUv.z;
        diffuseColor.rgb=mix(diffuseColor.rgb,face*tone,bfFaceUv.z);
        // Occlusion in the brow and under the lip. Keep colour in the
        // midtones even in the shadow of the helmet.
        diffuseColor.rgb*=1.-.23*smoothstep(1.617,1.652,bfY)*bfFaceUv.z;
    }
    diffuseColor.rgb*=1.-bfWet*mix(.18,.035,bfFaceUv.z);
    float bfFold=smoothstep(.72,1.02,bfY)*(1.-smoothstep(1.32,1.46,bfY));
    diffuseColor.rgb*=1.-.1*bfFold*(.5+.5*sin(bfY*42.+bfSeed*7.));`;
  const CROWD=`
    float bfOcc=mix(.8,1.,smoothstep(.04,1.55,bfY));
    float bfFace=bfFaceUv.z;
    reflectedLight.indirectDiffuse*=bfOcc*(1.+.55*bfFace);reflectedLight.indirectSpecular*=mix(.6,1.,bfOcc);
    reflectedLight.directDiffuse+=diffuseColor.rgb*bfFace*.13;`;
  const materials=new Map();
  function material(kind){
    if(materials.has(kind))return materials.get(kind);
    const glsl='attribute float limb,tint;\n'+rigGLSL(kind);
    const m=new T.MeshStandardMaterial({map:atlas.map,normalMap:atlas.normal,roughnessMap:atlas.orm,metalnessMap:atlas.orm,
      roughness:1,metalness:1,vertexColors:true,envMapIntensity:.55});
    m.onBeforeCompile=sh=>{
      sh.uniforms.uTime=clock;sh.uniforms.bfBones={value:rig.texture};sh.uniforms.bfRest={value:rig.rest};sh.uniforms.bfWet=wetness;sh.uniforms.bfPortraits={value:faces};sh.uniforms.bfEquipment={value:gear};
      sh.uniforms.bfShieldViews=shieldViews;sh.uniforms.bfHaveViews=haveViews;sh.uniforms.bfSourcePaint=sourcePaint;
      sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nattribute float bfFade;varying float bfFadeOut,bfY,bfSeed;\n'+glsl+FACE_UV)
        .replace('#include <color_vertex>',COLOR)
        .replace('#include <beginnormal_vertex>','vec3 objectNormal=normal;vec3 rigPos=position;pose(rigPos,objectNormal,int(limb+.5));')
        .replace('#include <begin_vertex>','vec3 transformed=rigPos;');
      sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying float bfFadeOut,bfY,bfSeed;varying vec3 bfGear,bfFaceUv;uniform float bfWet;uniform sampler2D bfPortraits,bfEquipment,bfShieldViews;uniform bool bfHaveViews;'+battleLacquer)
        .replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
          if(bfFadeOut>0.&&fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))<bfFadeOut)discard;`)
        .replace('#include <color_fragment>','#include <color_fragment>\n'+EQUIPMENT+GROUND)
        .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=max(.25,roughnessFactor-mix(.19*bfWet,moisture,bfFaceUv.z));')
        .replace('#include <normal_fragment_maps>',DETAIL_NORMAL)
        .replace('#include <aomap_fragment>','#include <aomap_fragment>\n'+CROWD);
    };
    m.customProgramCacheKey=()=>'troop-'+kind;
    const d=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
    d.onBeforeCompile=sh=>{
      sh.uniforms.uTime=clock;sh.uniforms.bfBones={value:rig.texture};sh.uniforms.bfRest={value:rig.rest};
      sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\n'+glsl)
        .replace('#include <begin_vertex>','vec3 transformed=position;vec3 rigN=vec3(0.,1.,0.);pose(transformed,rigN,int(limb+.5));');
    };
    d.customProgramCacheKey=()=>'troop-depth-'+kind;
    const out={m,d};materials.set(kind,out);return out;
  }
  return {rig,clock,wetness,paletteGLSL,rigGLSL,shieldViews,haveViews,sourcePaint,drawPeriod,geometry,instance,material,pivots,atlas};
}
if(typeof module!=='undefined')module.exports={battleTroops};
