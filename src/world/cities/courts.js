// SPDX-License-Identifier: MPL-2.0
/* Ground-level fittings and movable lettered panels. Every inscription is
 * attached to the 3D facade so the roof and trees can hide it. */
(function(root,T){
  'use strict';
  const {random,clamp}=HanWorld;
  const {tone}=HanArt;
  const pi=Math.PI,dark=0x422719,post=0x743722,stone=0xa99d87,brass=0x997643;

  // Simple stepped brackets, with a transverse arm carried on the cap
  // of each column. The exposed ends project beyond the lintel.
  function brackets(b,x,y,z,side,trim){
    b.box(x,y-.963,z,.51,.244,.47,0x623025,3,1.46);
    b.box(x,y-.74,z,1.34,.218,.38,0x88452e,3,1.15);
    b.box(x,y-.73,z+side*.228,.39,.237,1.23,dark,3);
    for(const s of [-1,1]){
      b.box(x+s*.54,y-.529,z,.264,.18,.54,trim,3,1.26);
      b.box(x+s*.54,y-.391,z+side*.078,.219,.224,.96,0x673224,3);
    }
    b.box(x,y-.532,z+side*.685,.427,.263,.369,0x846043,3,1.31);
    b.box(x,y-.327,z+side*.621,1.43,.261,.226,post,3);
  }
  // The metal handles are real rings which stand proud of the door.
  function pull(b,x,y,z,r){
    const a=0x977445,shadow=0x3d3022;
    b.box(x,y-r*.71,z,r*2.04,2*r,.084,shadow,3);
    b.box(x,y-r*.65,z+.049,r*1.52,r*1.54,.096,a,0,.93);
    b.box(x,y-r*.61,z+.112,r*1.15,1.01*r,.12,0x77552e);
    b.box(x,y+.116*r,z+.146,r*.41,r*.48,r,0xc5964f);
    const point=t=>[x+r*.711*Math.sin(t),y+r*(.82*Math.cos(t)-.51),z+.143+r*.566];
    for(let i=0;i<10;i++)b.beam(point(i*pi*.2),point((i+1)*pi*.2),r*.122,0xb89356);
  }
  function threshold(b,x,y,z,w,height,trim){
    const span=Math.min(4.68,w*.337),h=Math.min(4.12,height*.723);
    b.box(x,y,z,span+.48,h+.27,.29,dark,3);
    b.box(x,y+h+.13,z,span+1.04,.21,.64,trim,3);
    b.box(x,y+.085,z+.275,span+.56,.21,.94,stone,1);
    b.box(x,y+.17,z+.188,span+.136,.206,.45,post,3);
    for(const s of [-1,1]){
      const u=x+span*.25*s;
      b.box(u,y+.28,z+.16,span*.485,h-.31,.137,0x7b3121,3);
      b.box(u,y+h*.55,z+.235,span*.428,h*.402,.037,0xa27f59,5);
      b.box(u,y+h*.186,z+.245,span*.362,h*.295,.04,0x593120,3);
      for(const k of [.144,.492,.915]){
        b.box(u,y+h*k,z+.251,span*.47,.084,.071,0x42271c,3);
      }
      b.box(x+s*span*.531,y+.16,z+.111,.227,h,.38,0x843525,3);
      pull(b,x+s*.239,y+h*.446,z+.313,.141);
    }
  }
  function passage(b,x,w,h,open,style,lantern){
    for(const side of [-1,1]){
      const u=x+side*(w*.5+.213);
      b.box(u,.08,7.39,.75,.731,.814,stone,1,.89);
      b.box(u,.78,7.499,.557,h-1.141,.493,post,3);
      b.box(u,1.007,7.499,.612,.126,.563,0x443429,3);
      b.box(u,h-.85,7.56,.695,.359,.688,0x573126,3,1.4);
      b.box(u,h-.469,7.6,1.47,.247,.737,0x563025,3);
      if(side>0)for(const v of [-6.19,-.16,4.71]){
        b.box(x,.086,v,w+.046,.072,.57,stone,1);
        b.box(x,h-.57,v,w+.046,.492,.493,dark,3);
      }
      for(let k=0;k<5;k++){
        const v=7.41-k*3.47;
        b.box(x+side*(w*.5-.092),.076,v,.237,h-.49,.291,post,3);
      }
      if(!open){
        const width=w*.48;
        for(let k=0;k<5;k++){
          const offset=(.5+k)*width/5+.008;
          b.box(x+offset*side,.122,4.261,width/5-.012,h-.533,.066,k%2?0x6a3222:0x57291b,3);
        }
        for(const v of [.098,.33,.665,.856]){
          b.box(x+side*w*.242,v*h,4.296,w*.469,.17,.087,0x3d3026,3);
        }
        pull(b,x+.504*side,h*.37,4.347,.29);
      }else{
        b.box(u,h-1.057,8.06,.196,.194,1.9,0x614021,3);
        b.beam([u,h-1.114,8.627],[u,h-1.927,7.615],.081,post,3);
        lantern(b,u,h-1.877,8.849,.416);
        for(let j=0;j<3;j++){
          const p=x+side*(w*.5-.46);
          b.box(p,.08,2.134+j*2.16,.289,.169,2.12,stone,1);
        }
      }
    }
    b.box(x,h-.339,7.568,w+1.357,.316,.488,dark,3);
    b.box(x,h-.316,7.826,w+1.373,.073,.068,style.trim);
    for(let i=-2;i<=2;i++)b.box(x+i*w*.235,h-.204,7.822,.113,.128,.207,brass);
  }
  function inscriptions(group,b,t,p){
    const panel=[],names=[];
    function mount(title,x,y,z,a,w,h,red=false){
      const i=names.findIndex(s=>s.title===title&&s.red===red);
      const index=i<0?names.push({title,red})-1:i;
      b.place(x,y,z,a);
      b.box(0,0,0,w+.43,h+.32,.32,red?0x632c1a:0x3f2a20,3);
      b.box(0,h+.3,.08,w+.58,.19,.48,0x694026,3);
      const world=(r,v)=>b.transform(r*w*.5,.17+v*h,.174);
      panel.push({index,corners:[world(-1,0),world(1,0),world(1,1),world(-1,1)]});
    }
    const height=6.35+t.rank*1.14;
    for(const g of p.gates){
      const base=Math.min(height*.71,6.62),h=clamp((height-base)*.599,1.17,2.62);
      const title=g.name||t.name;
      mount(title,g.x+Math.sin(g.angle)*7.593,base+(height-base-h)*.5-.12,
        g.z+Math.cos(g.angle)*7.593,g.angle,Math.min(8.96,Math.max(4.12,h*(title.length+.56))),h);
    }
    for(const a of p.districts){
      const wide=a.w>62;
      if(!wide||a.kind==='terraces')continue;
      const major=a.kind==='palace'||a.kind==='office'||a.kind==='estate';
      const h=a.kind==='palace'?6.6:major?4.3:2.4;
      const title=a.title;
      if(major){
        mount(title,a.x,h+2.31,a.z+a.d*.5+6.81,0,Math.min(6.67,(title.length+.42)*1.34),1.51,true);
      }else{
        const door=Math.min(17,a.w*.13);
        b.place(a.x,0,a.z+a.d*.5);
        for(const k of [-1,1])b.box(k*(door*.5-.32),.18,0,.34,3.25,.37,post,3);
        b.box(0,3.15,0,door,.23,.42,dark,3);
        mount(title,a.x,2.65,a.z+a.d*.5+1.863,0,Math.min(5.8,(title.length+.54)*1.32),1.16);
      }
    }
    for(const {title,x,y,z,angle,red} of b.shopSigns||[])mount(title,x,y,z,angle,2.8,.84,red);
    if(!panel.length)return;
    const canvas=document.createElement('canvas'),g=canvas.getContext('2d');
    const cols=3,rows=Math.ceil(names.length/cols),W=336,H=112;
    canvas.width=cols*W;canvas.height=rows*H;
    const map=new T.CanvasTexture(canvas);
    map.anisotropy=4;map.colorSpace=T.SRGBColorSpace;
    function draw(){
      const rand=random(883+t.id);
      names.forEach(({title,red},i)=>{
        g.save();g.translate((i%cols)*W,Math.floor(i/cols)*H);
        g.fillStyle=red?'#612c1b':'#26221c';g.fillRect(0,0,W,H);
        g.strokeStyle='#ad8144';g.lineWidth=4;g.strokeRect(4,4,W-8,H-8);
        g.strokeStyle='#d7b271';g.lineWidth=1.4;g.strokeRect(10,10,W-20,H-20);
        g.font='81px Brush, "Kaiti SC", "STKaiti", "Songti SC", serif';
        g.textAlign='center';g.textBaseline='middle';g.fillStyle='#f1d497';
        const step=(W-32)/title.length;
        for(let j=0;j<title.length;j++)g.fillText(title[j],W-16-step*(j+.5),H*.541,step*.94);
        for(let j=0;j<326;j++){
          g.fillStyle=rand()<.55?'#d4a26020':'#16070146';
          g.fillRect(rand()*W,rand()*H,.4+rand()*7,.51+rand()*.8);
        }
        g.restore();
      });
      map.needsUpdate=true;
    }
    draw();
    const pos=[],uv=[],idx=[];
    for(const {index,corners} of panel){
      const i=pos.length/3;
      const u=index%cols,v=Math.floor(index/cols);
      for(const q of corners)pos.push(...q);
      for(const [x,y] of [[0,1],[1,1],[1,0],[0,0]])uv.push((u+.009+x*.982)/cols,1-(v+.015+y*.97)/rows);
      idx.push(i,i+1,i+2,i,i+2,i+3);
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geometry.setIndex(idx);geometry.computeVertexNormals();
    const material=new T.MeshLambertMaterial({map,emissive:0x291907,emissiveMap:map});
    const plates=new T.Mesh(geometry,material);
    plates.receiveShadow=true;
    plates.userData.privateMaterial=true;
    material.addEventListener('dispose',()=>map.dispose());
    group.add(plates);
  }


  // The main audience forecourt, lamp standards, bronze vessels, paving,
  // raised walkways and an avenue of trees, all scaled to the hall itself.
  function apron(b,a,t,style,rand,plant,art,measures){
    const {x,z,w,d}=a,{surface,lantern,pavilion}=art;
    const {width,depth,middle,big,rise}=measures;
    const reach=Math.min(d*.472,d*.5-middle-12);
    const edge=width*.5+9,front=middle+depth/2+6+rise*1.59;
    if(Math.min(w,d)<98)return;
    b.place(x,0,z);
    const span=Math.min(w*.696,width+32.72);
    const xx=width*(big?.172:.218);
    surface(b,0,front-5.73,span,23,.323,0x948573,6);
    surface(b,0,middle+reach*.51,2*xx,reach,.336,0xab9d85,6);
    const track=Math.min(d*.423,middle+reach);
    for(const s of [-1,1]){
      if(2*edge<w-16){
        surface(b,s*(edge-1.39),middle,4.08,depth+33,.329,0x9b8e78,6);
        surface(b,0,middle-s*(depth*.5+10),width+17,5.7,.331,0x9b8e78,6);
      }
      const pathLength=track-front;
      if(pathLength>4){
        b.box(s*(xx+.42),.321,front+pathLength*.5,.75,.187,pathLength,stone,1);
        const n=clamp(Math.ceil(pathLength/15.9),2,14);
        for(let i=0;i<n;i++){
          const u=s*(xx+.9),v=front+3.7+(pathLength-5)*i/n;
          b.box(u,.312,v,.97,.3,.97,stone,1,.86);
          b.post(u,.56,v,.154,big?3.35:2.85,post,6,.121,3);
          const y=big?3.87:3.37;
          b.box(u,y,v,1.71,.11,.16,dark,3);
          lantern(b,u-.492*s,y-.61,v,.316);
          if(i%2===0&&d>94)plant(x+u+s*(5.6+rand()*3.58),z+v,5.8+rand()*(big?8.84:5.2));
        }
      }
      // Three-footed ritual vessels on individual flagstones.
      const bx=s*(width*.259),bz=front+1.89,bronze=0x454a35;
      b.box(bx,.32,bz,2.73,.339,2.67,stone,1,.96);
      for(let i=0;i<3;i++){
        const theta=i*2*pi/3,dx=Math.sin(theta),dz=Math.cos(theta);
        b.beam([bx+dx*.812,.65,bz+dz*.812],[bx+dx*.65,1.62,bz+dz*.65],.132,bronze,3,.211);
      }
      b.post(bx,1.431,bz,.628,.58,bronze,12,1.046);
      b.post(bx,2.009,bz,1.046,.67,bronze,12,1.128);
      for(const y of [2.172,2.56,2.71])b.post(bx,y,bz,1.194,.072,0x8a7b4d,12);
      b.post(bx,2.784,bz,.933,.02,0x201f18,12);
      for(const r of [-1,1]){
        for(const q of [-1,1])b.box(bx+r*.928,2.654,bz+q*.261,.128,.747,.134,bronze);
        b.box(bx+r*.928,3.401,bz,.128,.119,.644,bronze);
      }
      if(w>209&&d>203){
        for(const dir of [-1,1]){
          const cx=s*(edge+12.52),cz=middle+dir*(depth*.5+9.71);
          const sw=Math.min(21.7,w*.083),sz=Math.min(26,d*.094);
          surface(b,cx,cz,sw,sz,.349,tone(0x6d723f,.94+rand()*.32),10);
          for(let i=0;i<7;i++)plant(x+cx+(rand()-.5)*sw*.861,z+cz+(rand()-.5)*sz*.88,3+rand()*10.19);
          for(const h of [-1,1]){
            b.box(cx+sw*h*.488,.34,cz,.386,.47,sz,stone,1);
            b.box(cx,.34,cz+sz*h*.486,sw,.47,.387,stone,1);
          }
        }
        if(w>388){
          const px=s*(edge+13.26);
          b.box(px,.137,middle,19.32,1.26,17.2,stone,1);
          pavilion(b,px,1.39,middle,13.32,9.81,4.95,style,1);
        }
      }
    }
  }
  root.HanCourts={inscriptions,apron,brackets,threshold,passage};

})(window,THREE);
