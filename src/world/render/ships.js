// SPDX-License-Identifier: MPL-2.0
/* Local boatyard. One unit is a metre. The keel runs along +Z and y=0
 * is the waterline in both world space and the city canals. All fittings
 * and moving parts share a single draw, including on instanced craft. */
(function(root,T){
  'use strict';
  const {Batch,tone}=HanArt;
  const {mix,random,clamp}=HanWorld;
  const tau=Math.PI*2;
  const specs={
    skiff:    ['载货划子',7.6,1.98,.57,0x825131,0xc89555],
    sampan:   ['乌篷客舟',8.6,2.16,.66,0x673e25,0x9e7348],
    fisher:   ['罾网渔舟',10.8,2.6,.79,0x794428,0x96622c],
    grain:    ['漕运粮驳',16.2,4.38,1.14,0x774028,0xc4914c],
    trader:   ['单桅商船',19.6,4.86,1.45,0x693823,0x98452c],
    seagoing: ['双桅海船',26.4,6.18,1.82,0x583020,0x246158],
    strait:   ['海峡渡船',15.4,3.6,1.06,0x754629,0x3a514a],
    patrol:   ['蒙冲快舰',16.6,3.34,1.08,0x59291e,0x902b1e],
    tower:    ['水师楼船',27.8,6.48,1.84,0x4d281d,0x932719],
    transport:['运兵舟',13.6,3.36,1.22,0x683a25,0x8d321f]
  };
  const types=Object.fromEntries(Object.entries(specs).map(([id,[name,length,beam,deck,hull,trim]])=>
    [id,{id,name,length,beam,deck,hull,trim}]));
  // The flag itself takes its colour from the current garrison.
  types.tower.ensign={z:-8.83,y:13.79,w:3.97,h:2.63};
  types.patrol.ensign={z:-4.53,y:4.82,w:2.23,h:1.49};
  const oak=0x82502b,rail=0x492916,wood=0xb9854f,plank=0xba8852,iron=0x352e2a,
    bronze=0xbf8843,rope=0xa17c51,coir=0x634525,straw=0xc69c5f,canvas=0xe0c598,
    ink=0x293333,vermilion=0xa52316,teal=0x386666;
  const woodMat=3,linen=4,lit=8,roofMat=2;
  // The wharf and the hull must agree on the exact deck fittings.
  function station(id,t){
    const {length:L,beam:W,deck:h}=types[id];
    const free=id==='grain'||id==='skiff';
    const a=Math.abs(t),tip=t<0?(free?.6:.41):free?.24:.061;
    const x=W*.5*(1-(1-tip)*Math.pow(a,t<0?3.65:2.92));
    const rise=h*(W<3?.65:.56)*(t<0?.93:1.26)*Math.pow(a,3.25);
    return {x,y:h+rise,z:t*L*.5,t};
  }
  function bollard(id,end){
    const p=station(id,end*.7);
    return {x:p.x*.85,y:p.y+.127,z:p.z};
  }
  function build(id,detail,moored){
    const {length:L,beam:W,deck:h,hull,trim}=types[id];
    const b=new Batch(),half=W/2,rand=random(97+Math.round(L*7771));
    const armed=['tower','patrol','transport'].includes(id);
    const big=L>17,free=id==='grain'||id==='skiff',small=W<3;
    const sides=[-1,1],motions=[],contacts=[],planks=[];
    // Bake soft contact under the cabin, feet and cargo into the near
    // deck. It moves with the keel without refreshing land shadows.
    function contact(x,z,w,d,spread=.29,dark=.61){
      if(detail)contacts.push({x,z,w:w*.5,d:d*.5,spread,dark});
    }
    function moving(data,draw,weight){
      const start=b.xyz.length/3;
      draw();
      motions.push({start,end:b.xyz.length/3,data,weight});
    }
    function cord(a,c,r=.017,col=coir,sag=0){
      if(!detail&&r<.025)return;
      const n=detail&&sag?5:1;
      let prev=a;
      for(let j=1;j<=n;j++){
        const t=j/n,p=[mix(a[0],c[0],t),mix(a[1],c[1],t)-sag*4*t*(1-t),mix(a[2],c[2],t)];
        b.beam(prev,p,r,col);prev=p;
      }
    }
    // Separate waterline, bilge and sheer curves. End sections rake out
    // above the water and flare into a broader stern than bow.
    const section=t=>station(id,t);
    function timber(t,side,f){
      const {x,y,z}=section(t);
      const depth=(small?.46:h*.68);
      return [side*x*(.39+.61*Math.sqrt(f)),mix(-depth,y+.07,f),z*(.86+.14*Math.pow(f,1.43))];
    }
    const n=detail?24:10,m=detail?(big?9:6):3;
    for(let i=0;i<n;i++){
      const a=i*2/n-1,d=(i+1)*2/n-1,p=section(a),q=section(d);
      const floor=t=>h+.063*Math.abs(t)**3;
      const lay=(t,x)=>[x,floor(t),t*L*.5];
      const shade=.88+.18*rand();
      if(detail)planks.push(shade);
      else b.quad(lay(a,-p.x),lay(d,-q.x),lay(d,q.x),lay(a,p.x),tone(plank,shade),woodMat);
      for(const s of sides){
        for(let j=0;j<m;j++){
          const f=j/m,g=(j+1)/m;
          const color=f<.23?0x33251e:j===m-2?trim:tone(hull,.86+.13*(j%2)+.07*rand());
          const P=timber(a,s,f),Q=timber(d,s,f);
          b.quad(P,Q,timber(d,s,g),timber(a,s,g),color,woodMat);
          if(detail&&j>1)b.beam(P,Q,j===m-2?.044:.015,j===m-2?wood:rail);
        }
        const end=t=>timber(t,s,1);
        b.beam(end(a),end(d),big?.098:.065,rail,woodMat);
        if(detail){
          b.beam([s*p.x,p.y+.14,p.z],[s*q.x,q.y+.14,q.z],.029,wood,woodMat);
          if(i%2===0){
            b.beam([s*p.x*.81,h*.02,p.z*.915],[s*p.x,p.y+.1,p.z],.041,rail,woodMat);
            b.post(s*p.x,p.y+.109,p.z,.042,.045,bronze,6);
          }
        }
        // Short uprights and rails leave the working deck below the sheer.
        if(!small&&!armed&&Math.abs(a)<.89&&!(moored&&a>=-.085&&a<.001)){
          if(i%(detail?2:1)===0)b.post(s*p.x,p.y+.05,p.z,.062,.54,oak,5,.056,woodMat);
          b.beam([s*p.x,p.y+.58,p.z],[s*q.x,q.y+.58,q.z],.038,trim,woodMat);
        }
        const e=[s*p.x,p.y+.07,p.z],f=[s*q.x,q.y+.07,q.z];
        b.quad(lay(a,s*p.x),e,f,lay(d,s*q.x),oak,woodMat);
      }
    }
    for(const t of sides){
      const o=section(t);
      for(let i=0;i<m;i++){
        const f=i/m,g=(i+1)/m;
        b.quad(timber(t,-1,f),timber(t,1,f),timber(t,1,g),timber(t,-1,g),hull,woodMat);
      }
      b.beam([-o.x,o.y+.08,o.z],[o.x,o.y+.08,o.z],.096,trim,woodMat);
      b.box(0,h,o.z,o.x*2,.07+o.y-h,.1,hull,woodMat);
    }
    if(detail){
      for(let i=1;i<Math.ceil(W/.28);i++){
        const x=W*i/Math.ceil(W/.28)-half;
        const start=section(-.98).x>Math.abs(x)?-.98:-Math.pow((1-Math.abs(x)/half)/(1-(free?.6:.41)),1/3.65);
        const end=Math.min(.98,Math.pow((1-Math.abs(x)/half)/(1-(free?.24:.061)),1/2.92));
        for(let j=0;j<4;j++){
          const at=t=>[x,h+.006+.063*Math.abs(t)**3,t*L*.5];
          cord(at(mix(start,end,j/4)),at(mix(start,end,(j+1)/4)),.008,coir);
        }
      }
      for(const s of sides)for(const k of sides){
        const a=bollard(id,k),x=a.x*s;
        b.post(x,h,a.z,.083,a.y-h+.26,rail,6,.104,woodMat);
        for(let j=0;j<3;j++)b.post(x,a.y-.082+j*.046,a.z,.11,.036,rope,8);
      }
    }
    // Stem, steering sweep and tiller.
    const stern=section(-1),bow=section(1);
    b.beam([0,.02,L*.46],[0,bow.y+.39,L*.5+.12],.12,rail,woodMat);
    b.beam([0,-.65,-L*.52],[0,stern.y+.34,-L*.5],.095,oak,woodMat);
    b.box(0,-.66,-L*.522,.153,.98,big?.78:.48,rail,woodMat);
    const tiller=small?-.244:armed?.14:id==='grain'?0:-.191;
    b.beam([0,stern.y+.25,stern.z],[W*tiller,h+.82,-L*.331],.054,wood,woodMat);
    if(detail){
      // Bound stem and bronze straps. The marks on the bow follow the
      // flare of the planking rather than floating on a vertical plate.
      for(let i=0;i<3;i++)b.post(0,bow.y+.131+i*.076,bow.z+.116,.146,.043,bronze,8);
      for(const s of sides){
        if(big||armed||id==='strait'){
          const ring=(angle,r,depth)=>{
            const t=.909+r*Math.cos(angle)*.038;
            const u=timber(t,s,.823+r*Math.sin(angle)*.117);
            u[0]+=s*depth;return u;
          };
          for(let i=0;i<16;i++){
            const a=i*tau/16,c=(i+1)*tau/16;
            b.quad(ring(a,1.1,.059),ring(c,1.1,.059),ring(c,.82,.069),ring(a,.82,.069),bronze);
            b.tri(ring(a,.82,.069),ring(c,.82,.069),ring(0,0,.089),0xdac89d);
            b.tri(ring(a,.54,.099),ring(c,.54,.099),ring(0,0,.134),ink);
          }
        }
        for(const t of [-.98,.971]){
          const a=section(t),x=a.x*s*.88;
          b.post(x,h,a.z,.095,a.y-h+.38,trim,7,.078,3);
          b.post(x,a.y+.355,a.z,.114,.067,bronze,8,.088);
        }
        // Tied-up oars stay visible along the bulwark.
        if(moored&&(small||armed||id==='grain')){
          const u=half*s*.894,w=L*.247;
          b.beam([u,h+.211,-w],[u,h+.221,w*.72],.054,wood,3);
          b.beam([u,h+.206,w*.65],[u,h+.211,w],.069,oak,3,.108);
          for(const z of [-w*.69,w*.39]){
            b.post(u,h,z,.044,.32,coir,6);
            b.beam([u-.075,h+.28,z],[u+.075,h+.28,z],.032,rope);
          }
        }
      }
    }

    function coil(x,y,z,r){
      if(!detail)return;
      for(let i=0;i<34;i++){
        const p=n=>[x+Math.cos(n*.63)*(r-.004*n),y+.024+n*.001,z+Math.sin(n*.63)*(r-.004*n)];
        cord(p(i),p(i+1),.022,rope);
      }
    }
    function cargo(x,z,row=0,sack=false){
      if(!row)contact(x,z,sack?.53:.802,sack?.53:.85);
      const y=h+row*.78;
      if(sack){
        b.post(x,y,z,.29,.51,straw,detail?10:5,.38,linen);
        b.post(x,y+.51,z,.382,.19,straw,detail?10:5,.17,linen);
        if(detail){
          b.post(x,y+.68,z,.091,.111,wood,7,.14);
          for(const v of [.16,.39])b.post(x,y+v,z,.31+.18*v,.031,coir,10);
        }
      }else{
        b.box(x,y,z,.84,.72,.88,tone(wood,.71+rand()*.36),woodMat);
        if(detail)for(const s of sides){
          b.box(x+s*.255,y-.014,z,.046,.76,.918,rail);
          b.box(x,y-.014,z+s*.257,.872,.746,.043,rope);
        }
      }
    }
    function crew(x,z,y=h,hat=true,shirt=teal,stroke=null){
      if(!detail)return;
      // Stand perpendicular to the handle. Hands use the very same pin
      // and rotation as the timber, fading to fixed feet down the body.
      const start=b.xyz.length/3;
      if(stroke){
        const {grip,yaw}=stroke;
        b.place(grip[0]-.424*Math.sin(yaw),y,grip[2]-.424*Math.cos(yaw),yaw);
        x=z=y=0;
      }
      if(y<h+.14){
        const [u,,v]=b.transform(x,y,z);
        contact(u,v,.29,.26,.27,.72);
      }
      const knee=.63;
      for(const s of sides){
        b.beam([x+s*.118,y+.023,z+s*.061],[x+s*.08,y+knee,z],.085,ink);
        b.box(x+s*.118,y,z+s*.061+.037,.16,.117,.27,rail);
      }
      const Y=y+knee;
      b.post(x,Y-.13,z,.25,.49,shirt,8,.151,linen);
      b.post(x,Y+.34,z,.166,.48,shirt,8,.218,linen);
      b.post(x,Y+.283,z,.19,.115,rail,8);
      b.box(x,Y+.304,z+.176,.088,.061,.029,bronze);
      b.beam([x-.144,Y+.789,z+.152],[x+.116,Y+.444,z+.158],.031,canvas);
      b.beam([x+.146,Y+.78,z+.154],[x-.013,Y+.621,z+.196],.026,tone(canvas,.87));
      b.post(x,Y+.77,z,.12,.124,0xbd875f,8,.107);
      b.post(x,Y+.788,z,.107,.291,0xbb8356,9,.13);
      b.post(x,Y+1.046,z,.145,.105,ink,8,.127);
      b.post(x,Y+.966,z,.143,.062,0x402b1b,8,.141);
      b.box(x,Y+.866,z+.115,.041,.061,.039,0xb77c54);
      for(const s of sides){
        b.box(x+s*.056,Y+.93,z+.11,.055,.012,.017,0x3e2921);
        b.post(x+s*.121,Y+.878,z,.023,.068,0xaa6d45,5);
      }
      if(hat){
        b.post(x,Y+1.066,z,.351,.036,coir,12,.341);
        b.post(x,Y+1.092,z,.35,.218,straw,12,.029,linen);
        b.post(x,Y+1.247,z,.136,.043,coir,9,.067);
      }
      else{
        b.post(x,Y+1.12,z,.149,.13,armed?iron:ink,7,.087);
        b.post(x,Y+1.089,z,.157,.05,vermilion,8);
      }
      if(stroke){
        const foot=b.y;
        motions.push({start,end:b.xyz.length/3,data:stroke.rig,
          weight:p=>.23*clamp((p.y-foot-.41)/.84,0,1)});
      }
      for(const s of sides){
        const X=x+s*.247;
        if(stroke){
          const {rig,grip,grade}=stroke;
          const wrist=[s*.128,grip[1]-b.y-s*.128*grade,.424];
          const shoulder=[s*.153,Y+.732,0],elbow=[s*.266,wrist[1]-.011,.149];
          function sleeve(a,c,r,t,lo,hi){
            const origin=new T.Vector3(...b.transform(...a));
            const axis=new T.Vector3(...b.transform(...c)).sub(origin);
            axis.multiplyScalar(1/axis.lengthSq());
            moving(rig,()=>b.beam(a,c,r,shirt,linen,t),p=>mix(lo,hi,clamp(p.sub(origin).dot(axis),0,1)));
          }
          sleeve(shoulder,elbow,.112,.094,.23,.54);
          sleeve(elbow,wrist,.097,.064,.54,1);
          moving(rig,()=>b.post(wrist[0],wrist[1]-.07,wrist[2],.08,.14,0xbd855a,7),()=>1);
          continue;
        }
        b.beam([x+s*.14,Y+.747,z],[X,Y+.428,z+.085],.108,shirt,linen,.081);
        b.beam([X,Y+.428,z+.085],[x+s*.17,Y+.55,z+.321],.083,shirt,linen,.059);
        b.post(x+s*.17,Y+.496,z+.348,.059,.12,0xbf8b65,6);
      }
      if(stroke)b.place(0,0,0);
    }
    function pennant(x,y,z,length,color){
      const height=.32*length;
      b.post(x,y-height-.22,z,.042,height+.37,oak,6);
      b.post(x,y+.16,z,.091,.16,bronze,7,.023);
      const p=(u,v)=>[x+length*(u*.35+.044*Math.sin(u*7)),y-height*(v*(1-u*.61)+u*.37)-u*.18,z-u*length];
      moving([3,x,y,z],()=>{
        const n=detail?11:3;
        for(let i=0;i<n;i++){
          const a=i/n,c=(i+1)/n;
          b.quad(p(a,0),p(c,0),p(c,1),p(a,1),i===1&&detail?bronze:color,linen);
        }
      });
    }
    function awning(mid,len,rise,r,shade){
      contact(0,mid,r*1.92,len,.39,.53);
      const n=detail?14:6;
      const point=(i,a,k=1)=>{
        const q=i*Math.PI/n;
        return [Math.cos(q)*r*k,h+.06+Math.sin(q)*rise*k,mid+a*len];
      };
      for(let i=0;i<n;i++){
        b.quad(point(i,-.5),point(i,.5),point(i+1,.5),point(i+1,-.5),tone(shade,.78+rand()*.29),linen);
        if(detail)for(const v of [-.5,-.25,0,.25,.5])b.beam(point(i,v,1.012),point(i+1,v,1.012),.036,rail,3);
      }
      if(detail)for(let i=1;i<n;i+=2)b.beam(point(i,-.5,1.016),point(i,.5,1.016),.019,coir,3);
    }
    function cabin(z,length,width,height,y=h,fort=false){
      if(y===h)contact(0,z,width,length,.49,.71);
      const r=width/2,k=length/2,roof=y+height;
      b.box(0,y,z,width,height,length,fort?0x93553a:0xb48353,woodMat);
      for(const s of sides){
        b.box(0,y+.23,z+s*(k+.012),width*.49,height*.76,.06,rail);
        if(!detail)continue;
        const n=Math.ceil(length/1.26);
        for(let i=0;i<n;i++){
          const pos=z-k+(i+.5)*length/n;
          b.box(r*s,y+.38*height,pos,.067,height*.41,.69*length/n,0x231e18);
          b.box((r+.058)*s,y+.37*height,pos,.13,.074,.81*length/n,wood,3);
          for(const t of [-1,0,1])b.box(s*(r+.055),y+.38*height,pos+t*length/n*.185,.06,height*.42,.045,oak);
        }
        for(let i=0;i<=n;i++)b.box(s*(r+.03),y,z-k+i*length/n,.155,height,.143,fort?trim:rail,3);
        for(const q of [y+.16,roof-.17])b.box(s*(r+.04),q,z,.151,.153,length+.23,trim,3);
      }
      if(fort){
        b.box(0,roof,z,width+.86,.26,length+.73,rail,woodMat);
        for(const s of sides){
          b.box(s*(r+.31),roof+.86,z,.1,.12,length+.61,vermilion,3);
          b.box(0,roof+.86,z+s*(k+.27),width+.58,.12,.12,vermilion,3);
          for(let j=0;j<=6;j++)b.post(s*(r+.3),roof+.09,z+(k+.29)*(j/3-1),.076,.97,vermilion,5);
        }
        return;
      }
      const tile=(s,u,v)=>[s*(r+.44)*u,roof+(.66-u*.84+u*u*.26)*width*.36+Math.pow(Math.abs(v),5)*u*.21,z+v*(k+.41)];
      for(const s of sides){
        const n=detail?5:2;
        for(let j=0;j<n;j++)for(let i=0;i<n;i++){
          const a=j/n,c=(j+1)/n,l=i*2/n-1,o=(i+1)*2/n-1;
          b.quad(tile(s,a,l),tile(s,a,o),tile(s,c,o),tile(s,c,l),armed?0x394045:0x574335,roofMat);
          if(j===n-1)b.beam(tile(s,c,l),tile(s,c,o),.077,armed?vermilion:oak,3);
        }
        if(detail)for(let v=-1;v<=1.001;v+=.09)for(let j=0;j<n;j++)
          b.beam(tile(s,j/n,v),tile(s,(j+1)/n,v),.03,armed?0x484b49:0x675343);
      }
      b.beam(tile(1,0,-1.08),tile(1,0,1.08),.112,rail,3);
    }

    function mast(z,H,span,color,angle=.46){
      contact(0,z,.43,.43,.32,.65);
      const tall=h+H,short=H*.185,n=detail?8:5,panels=detail?9:4;
      const cloth=moored?H*.121:H*.705;
      const start=h+short;
      b.post(0,h,z,.13,H,oak,detail?9:5,.061,woodMat);
      b.post(0,h,z,.234,.31,rail,7,.188);
      const square=id==='strait';
      const at=(j,u)=>{
        const k=j/n;
        const dx=span*((u-.5)*(square?.93:1-.39*k)+k*.146);
        const belly=span*Math.sin(u*Math.PI)*(moored?.011:.093+.023*k);
        return [dx*Math.cos(angle),start+cloth*k+.057*span*(u-.16),
          z+.174+Math.sin(angle)*dx+belly];
      };
      for(let j=0;j<n;j++){
        for(let k=0;k<panels;k++){
          const l=k/panels,r=(k+1)/panels;
          const a=at(j,l),d=at(j,r),c=at(j+1,r),q=at(j+1,l);
          const tint=(square&&k===0||!moored&&id==='seagoing'&&j===n-2)?trim:tone(color,.83+.13*rand()+.066*(j%2));
          if(!moored&&detail){
            const bend=(p,q,t)=>[mix(p[0],q[0],.5),mix(p[1],q[1],.5),mix(p[2],q[2],.5)+.134*Math.sin(t*Math.PI)];
            const u=bend(a,q,l),w=bend(d,c,r);
            // Only the belly moves. Shared seams at the battens and the
            // outer leeches must stay exactly on their wooden spars.
            const base=b.xyz.length/3;
            b.quad(a,d,w,u,tint,linen);b.quad(u,w,c,q,tint,linen);
            const animate=i=>motions.push({start:base+i,end:base+i+1,data:[2,0,0,0]});
            if(k>0){animate(3);animate(4)}
            if(k+1<panels){animate(2);animate(5)}
          }else b.quad(a,d,c,q,tint,linen);
          if(j===0||!square&&!moored)b.beam(a,d,j?.034:.066,j?oak:rail,3);
          if(j===n-1)b.beam(q,c,.07,rail,3);
        }
        if(detail)for(const u of [0,1])cord(at(j,u),at(j+1,u),.032,coir);
      }
      const peak=[0,tall-.36,z];
      for(const s of sides){
        const sheet=[s*half*.86,h+.23,z-L*.106];
        cord(peak,sheet,.033,coir,.073);
        cord(peak,[s*half*.84,h+.35,z+L*.091],.025,coir,.063);
        cord(peak,at(n,s>0?1:0),.027);
        cord(at(0,s>0?1:0),[s*half*.71,h+.24,z-L*.215],.023,rope,.069);
      }
      cord(peak,[0,bow.y+.26,bow.z],.029,coir,.14);
      cord(peak,[0,stern.y+.22,stern.z],.026,coir,.23);
      if(detail){
        for(let i=0;i<4;i++)b.post(0,h+.18+.075*i,z,.15,.047,coir,8);
        const a=[-half*.82,h+.26,z+.21],c=[-half*.88,h+.26,z+1.2];
        const pt=(a,t)=>a.map((v,i)=>mix(v,peak[i],t));
        for(const v of [a,c])cord(v,peak,.021,coir);
        for(let i=1;i<H*1.39;i++)cord(pt(a,i/(H*1.79)),pt(c,i/(H*1.79)),.014,rope);
        if(moored)for(let i=1;i<8;i++)cord(at(0,i/8),at(n,i/8),.027,coir);
      }
      pennant(0,tall,z,Math.min(3.3,H*.25),armed?vermilion:id==='seagoing'?teal:0xbe3820);
    }
    function oar(s,z,span,pin,long=false){
      const a=section(z*2/L);
      const x=a.x*s*.978;
      pin=Math.max(pin,a.y+.235);
      b.post(x,h,z,.062,pin-h+.088,rail,6);
      if(detail){
        b.post(x,pin-.117,z,.107,.196,coir,7,.087);
        b.post(x,pin+.084,z,.092,.036,bronze,7);
      }
      // Split the shaft about a real pin on the flared side. A steering
      // sweep points aft while the banks of shorter oars reach athwartships.
      const v=long?-2.62:-.57;
      const at=t=>[x+s*t*span,pin-(pin+.115)*t,z+v*t];
      const handle=long?-.283:-Math.min(.39,.74/span);
      moving([long?4:1,x,pin,z],()=>{
        b.beam(at(handle),at(.84),.052,wood,3,.042);
        b.beam(at(.78),at(1.055),.083,oak,3,.147);
        if(!detail)return;
        b.beam(at(.787),at(.817),.092,rail);
        b.beam(at(handle-.111),at(handle+.111),.054,coir,3);
        b.beam(at(.962),at(1.003),.146,armed?trim:rail);
        b.beam(at(1.054),at(1.091),.146,oak,3,.084);
      });
      if(detail)return {rig:[long?8:5,x,pin,z],grip:at(handle),yaw:Math.atan2(-s*v,span),
        grade:s*(pin+.115)/Math.hypot(v,span)};
    }
    function screen(s,z,r){
      const side=s*half*.976;
      b.post(side,h+.24,z,.06,r*2.64,oak,5);
      const p=(radius,t,dx)=>[side+dx*s,h+r+.23+Math.cos(t)*radius,z+Math.sin(t)*radius];
      const count=detail?10:6;
      for(let i=0;i<count;i++){
        const a=i*tau/count,c=(i+1)*tau/count;
        b.tri(p(r,a,.06),p(r,c,.06),p(0,0,.165),i%2?0x772116:0x8e301f);
        if(detail){
          b.beam(p(r,a,.068),p(r,c,.068),.023,bronze);
          b.tri(p(.115,a,.141),p(.115,c,.141),p(0,0,.237),bronze);
          const stud=p(r*.786,a,.092);
          b.beam(stud,[stud[0]+s*.039,stud[1],stud[2]],.023,bronze,0,.011);
          b.beam(p(r*.571,a,.116),p(r*.571,c,.116),.012,0x421e13);
          if(!(i%2))b.tri(p(.113,a,.16),p(.113,c,.16),p(.333,(a+c)*.5,.14),0xd09046);
        }
      }
    }

    if(id==='skiff'||id==='sampan'){
      if(id==='sampan'){
        awning(-.18,3.87,1.58,1.025,0x384043);
        b.box(0,h+.07,.42,1.56,.26,.32,oak,woodMat);
        b.box(0,h+.07,-.87,1.56,.26,.32,oak,woodMat);
        if(detail)for(const s of sides)b.post(s*.92,h+1.12,1.721,.114,.272,0xd54d28,8,.129,lit);
      }else{
        for(let i=-2;i<=2;i++)for(const s of sides)cargo(s*.409,i*.89,0,true);
      }
      coil(0,h+.068,L*.33,.252);
      crew(0,-L*.317,h+.019,true,teal,!moored&&oar(1,-L*.402,1.26,h+.61,true));
    }
    if(id==='fisher'){
      awning(-1.91,2.66,1.27,1.19,0x8b663a);
      crew(-.39,.62,h,true,0x466a70);
      crew(.27,-3.75,h+.024,true,0x593932,!moored&&oar(1,-4.51,1.33,h+.65,true));
      for(const s of sides){
        b.beam([s*1.024,h,1.17],[0,h+3.17,2.24],.067,oak,3);
        b.beam([s*.85,h+.17,1.73],[s*2.42,h+.95,6.88],.046,wood,3);
        cord([0,h+3.17,2.24],[s*2.42,h+.95,6.88],.022,rope);
        cargo(.46*s,1.26,0,true);
      }
      // Dip net with a sagging belly and lashed bamboo spars.
      if(detail){
        b.beam([-2.42,h+.95,6.88],[2.42,h+.95,6.88],.043,wood,3);
        for(let j=-3;j<=3;j++)b.post(j*.656,h+.874,6.88,.074,.146,j%2?straw:vermilion,7,.062);
        b.post(0,h+2.81,2.24,.123,.29,coir,7,.146);
        cord([0,h+3.13,2.24],[-.32,h+.99,.82],.027);
      }
      if(detail)for(let i=0;i<=14;i++){
        const p=(u,t)=>[(u-.5)*(4.84-2.94*t),h+.95-.73*t-1.16*Math.sin(u*Math.PI)*Math.sin(t*Math.PI),6.88-t*4.38];
        for(let k=0;k<5;k++){
          cord(p(i/14,k/5),p(i/14,(k+1)/5),.016,coir);
          cord(p(k/5,i/14),p((k+1)/5,i/14),.016,coir);
        }
      }
      coil(.43,h+.026,-.12,.38);
    }
    if(id==='grain'){
      awning(-3.97,4.41,2.07,1.67,0x806443);
      for(let i=-1;i<5;i++)for(let j=-1;j<=1;j++){
        cargo(j*.97,i*.99,0);
        if(i<4&&(j===0||i!==2))cargo(j*.91,i*.99,1,true);
      }
      if(detail)for(let i=-1;i<5;i+=2)for(const s of sides)
        cord([1.75*s,h+.28,i*.99],[0,h+1.64,i*.99],.031,coir);
      crew(-1.51,.75);
      if(moored)crew(0,-6.66,h+.034,true,0x6a5545);
      coil(.34,h+.054,5.42,.44);
      if(!moored)for(const s of sides)
        crew(0,0,h+.038,true,s<0?0x6a5545:ink,oar(s,-7.29,1.64,h+.601,true));
    }
    if(id==='trader'||id==='seagoing'||id==='strait'){
      const island=id==='strait';
      if(island)awning(-3.29,4.1,1.81,1.37,0x766346);
      else cabin(-.236*L,L*.278,W*.624,big?2.21:1.76);
      mast(L*.048,island?9.12:W*2.91,W*1.683,island?0xf1dcb2:canvas,.61);
      if(id==='seagoing')mast(L*.284,11.63,6.92,0xd5a773,-.273);
      for(const s of sides){
        for(let i=0;i<(island?2:3);i++)cargo(s*W*.16,2.36+i*1.07,0,i!==1);
        if(detail&&!island){
          for(let i=0;i<3;i++){
            b.post(s*W*.337,h+.055,-L*.187-i,.242,.704,oak,9,.255,3);
            for(const y of [.18,.64])b.post(s*W*.337,h+y,-L*.187-i,.26,.053,iron,9);
          }
          b.post(s*W*.279,h+1.71,-L*.079,.162,.435,0xff8035,10,.174,lit);
          cord([s*W*.279,h+2.14,-L*.079],[s*W*.279,h+2.39,-L*.115]);
        }
      }
      crew(-W*.307,L*.199);
      if(!island)crew(W*.393,-L*.12,h,true,ink);
      crew(0,-L*.417,h+.035,false,0x61392a);
      coil(W*.146,h+.065,L*.307,.452);
      if(!moored&&island)for(const s of sides)
        crew(0,0,h,true,s>0?0x665346:ink,oar(s,-.42,1.75,h+.56));
    }
    if(armed){
      const tower=id==='tower',fast=id==='patrol';
      if(tower){
        cabin(-3.46,9.74,4.58,2.63,h,true);
        cabin(-4.21,5.72,3.35,2.41,h+2.89);
        crew(1.44,.265,h+2.89,false,0x91281a);crew(-1.16,.386,h+2.89,false,ink);
        mast(4.81,14.07,8.22,0xc08752,.338);
        for(const s of sides){
          b.post(s*1.88,h,-7.31,.099,9.23,oak,7);
          pennant(s*1.88,h+9.16,-7.31,3.32,vermilion);
        }
        const ensign=types.tower.ensign;
        b.post(0,h,ensign.z,.123,ensign.y-h+.13,oak,8,.066,woodMat);
        b.post(0,ensign.y+.12,ensign.z,.119,.42,bronze,7,.013);
        for(const s of sides)cord([0,ensign.y-.41,ensign.z],[s*1.97,h+.36,-10.27],.023,coir,.046);
      }else if(fast){
        awning(-.68,6.07,1.61,1.431,0x4a3630);
        b.post(0,h,types.patrol.ensign.z,.095,5.28,oak,7);
        pennant(0,h+5.23,types.patrol.ensign.z,3.72,vermilion);
      }
      if(tower||fast){
        b.post(0,h,.312*L,.46,.86,vermilion,10,.46,3);
        b.post(0,h+.85,.312*L,.466,.07,canvas,10);
        crew(.11,.258*L,h,false,ink);
        crew(-.79,-L*.356,h,false,0x993029);
        for(const s of sides)for(let i=0;i<4;i++){
          const x=s*half*.83,z=L*(.12-i*.077);
          b.beam([x,h+.24,z],[x*1.25,h+2.99,z+.41],.035,wood,3);
          b.post(x*1.25,h+2.96,z+.41,.092,.397,iron,5,.004);
        }
      }
      const count=tower?10:fast?6:5;
      for(const s of sides)for(let j=0;j<count;j++){
        const z=(j-(count-1)/2)*(tower?1.57:1.39);
        if(!moored)oar(s,z,tower?3.56:2.18,h+.39);
        if(id!=='transport')screen(s,z+.48,tower?.58:.446);
      }
      if(id==='transport'){
        // Keep the two central files clear for the campaign's passengers.
        crew(-.533,-5.19,h+.028,false,ink);
        crew(.32,3.89,h+.011,false,0x84432e);
        if(detail){
          b.post(.49,h,4.23,.035,2.77,wood,6,.028,woodMat);
          b.post(.49,h+2.77,4.23,.079,.41,iron,5,.003);
          pennant(.49,h+2.67,4.23,.816,vermilion);
        }
        for(const s of sides){
          if(detail){
            const x=1.17*s;
            for(let i=-1;i<=1;i++){
              const u=x+i*.071;
              b.beam([u,h+.211,-3.87],[u,h+.23,-.38],.028,wood,3);
              b.beam([u,h+.23,-.38],[u,h+.23,.035],.074,iron,0,.006);
            }
            for(const z of [-2.83,-1.22])b.box(x,h+.09,z,.313,.246,.045,coir,4);
          }
          b.box(1.36*s,h+.386,0,.14,.14,7.22,oak,3);
          for(let i=-2;i<=2;i++)b.post(1.354*s,h,i*1.675,.069,.49,rail,5);
          cargo(.46*s,-4.07,0,true);
        }
      }
    }
    if(detail&&big){
      // Bower anchor and winch on the foredeck.
      const z=.382*L;
      contact(0,z,1.23,.38,.31,.56);
      for(const s of sides){
        b.box(s*.54,h,z,.19,.97,.22,rail,3);
        b.beam([s*.764,h+.527,z-.34],[s*.764,h+1.08,z+.34],.043,wood,3);
      }
      b.beam([-.82,h+.69,z],[.82,h+.69,z],.132,oak,3);
      for(let i=-3;i<=3;i++)b.beam([i*.093,h+.69,z],[i*.093+.068,h+.69,z],.16,rope);
      const a=section(.76),x=a.x+.074;
      b.beam([x,h+.68,z],[x,h-.85,z-.23],.059,iron);
      for(const s of sides)b.beam([x,h-.85,z-.23],[x,h-.42,z-.23+s*.57],.061,iron);
      cord([0,h+.8,z],[x,h+.64,z],.043,rope,.092);
    }
    if(detail){
      // All rows end exactly on the hull sections. Shared vertices keep
      // this grid cheap, and grain runs along the full length of the deck.
      const cols=Math.ceil(W/.174),steps=Math.ceil(L/(n*.183));
      const start=b.xyz.length/3;
      for(let row=0;row<=n*steps;row++){
        const i=Math.min(n-1,Math.floor(row/steps)),u=row/steps-i;
        const a=section(2*i/n-1),c=section(2*(i+1)/n-1);
        const r=mix(a.x,c.x,u),z=mix(a.z,c.z,u);
        const y=h+.063*mix(Math.abs(a.t)**3,Math.abs(c.t)**3,u);
        const near=contacts.filter(o=>Math.abs(o.z-z)<o.d+o.spread);
        for(let j=0;j<=cols;j++){
          const x=r*(2*j/cols-1);
          let light=1-.47*Math.max(0,1-(r-Math.abs(x))/.36)**2;
          for(const o of near){
            const dx=Math.max(0,Math.abs(o.x-x)-o.w),dz=Math.max(0,Math.abs(o.z-z)-o.d);
            const t=Math.min(1,(dx*dx+dz*dz)/(o.spread*o.spread));
            light=Math.min(light,1-o.dark*(1-t)**2);
          }
          b.vertex([x,y,z],tone(plank,light*planks[i]),z+L*.5,x+half,woodMat);
          if(row&&j){
            const k=start+row*(cols+1)+j;
            b.indices.push(k-cols-2,k-1,k);b.indices.push(k-cols-2,k,k-cols-1);
          }
        }
      }
    }
    const g=b.geometry(),rig=new Float32Array(g.attributes.position.count*4);
    const vertex=new T.Vector3();
    for(const m of motions)for(let i=m.start;i<m.end;i++){
      rig.set(m.data,i*4);
      if(m.weight)rig[i*4]+=m.weight(vertex.fromBufferAttribute(g.attributes.position,i));
    }
    g.setAttribute('rig',new T.BufferAttribute(rig,4));
    g.computeBoundingBox();
    g.name=types[id].name;g.userData={type:id,detail,moored};
    g.boundingSphere.radius+=.92;
    return g;
  }

  function material(ctx){
    const m=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true});
    m.name='舟楫 · 油木与帆布';
    m.onBeforeCompile=shader=>{
      const u=ctx.uniforms;
      Object.assign(shader.uniforms,{timber:{value:ctx.tex.rough_wood},grain:{value:ctx.tex.grain},
        localWind:u.localWind,clock:u.clock,localAir:u.localAir,lamps:u.lamps,winter:u.winter});
      shader.vertexShader=`
        attribute vec3 surface;
        attribute vec4 rig;
        varying vec3 skin,woodPoint;
        varying float up;
        uniform float clock;
        uniform vec2 localWind;
      `+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        skin=surface;woodPoint=position;up=normal.y;
        float breeze=length(localWind);
        if(rig.x==1.||rig.x>=4.){
          // Two rotations about a fixed rowlock. Lift the blade on the
          // recovery stroke, lowering it before the next power stroke.
          vec3 arm=position-rig.yzw;
          float beat=clock*2.69+rig.w*.058;
          // 1 and 4 drive timber. Ranges [5,6] and [8,9] encode the
          // corresponding short- and long-oar crew weights.
          bool sweep=rig.x==4.||rig.x>=8.;
          float weight=rig.x<5.?1.:rig.x-(sweep?8.:5.);
          float lean=-sign(rig.y)*(sweep?.263:.172)*sin(beat);
          float stroke=sign(rig.y)*(sweep?.258:.399)*cos(beat);
          arm.xy=mat2(cos(lean),sin(lean),-sin(lean),cos(lean))*arm.xy;
          arm.xz=mat2(cos(stroke),sin(stroke),-sin(stroke),cos(stroke))*arm.xz;
          transformed=mix(position,rig.yzw+arm,weight);
        }else if(rig.x==2.){
          transformed.z+=sin(1.91*clock-position.y*.86+position.x*.41)*(.013+.055*breeze);
        }else if(rig.x==3.){
          float d=rig.w-position.z;
          transformed.x+=d*(.073+.114*breeze)*sin(clock*4.31-d*3.61);
          transformed.y+=d*.052*cos(clock*3.58-d*3.46);
        }
      `);
      shader.fragmentShader=`
        varying vec3 skin,woodPoint;
        varying float up;
        uniform sampler2D timber,grain;
        uniform float lamps,winter;
        uniform vec4 localAir;
      `+shader.fragmentShader.replace('#include <map_fragment>',`
        vec2 uv=skin.xy;
        float age=texture2D(grain,woodPoint.xz*.021+woodPoint.xy*.013).g;
        float rain=localAir.y-localAir.w;
        if(skin.z>2.5&&skin.z<3.5){
          vec3 fibre=texture2D(timber,uv*vec2(.114,.53)).rgb;
          float crude=.71+.29*age;
          diffuseColor.rgb*=crude*clamp(.47+3.6*dot(fibre,vec3(.26,.62,.12)),.59,1.68);
          diffuseColor.rgb*=1.-.45*(1.-smoothstep(.04,.43,woodPoint.y-.069*age));
          diffuseColor.rgb*=1.-.176*rain;
        }else if(skin.z>3.5&&skin.z<4.5){
          float thread=texture2D(grain,uv*.263).r;
          diffuseColor.rgb*=.802+.23*age+.136*thread;
          diffuseColor.rgb*=vec3(1.,.979,.921)*(1.-rain*.097);
        }else if(skin.z>1.5&&skin.z<2.5){
          diffuseColor.rgb*=.76+.33*age;
        }
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.63,.74,.78),winter*max(up,0.)*.63);
      `).replace('#include <opaque_fragment>',`
        if(skin.z>7.5)outgoingLight+=vec3(1.6,.48,.071)*lamps;
        if(skin.z>3.5&&skin.z<4.5)outgoingLight+=diffuseColor.rgb*.178;
        #include <opaque_fragment>
      `);
    };
    return m;
  }
  function install(ctx){
    const shapes=new Map(),mat=material(ctx);
    function geometry(id,detail=true,moored=false){
      const key=id+'-'+Number(detail)+'-'+Number(moored);
      if(!shapes.has(key))shapes.set(key,build(id,detail,moored));
      return shapes.get(key);
    }
    function mesh(id,moored=false,detail=false){
      const hull=new T.Mesh(geometry(id,detail,moored),mat);
      hull.name=types[id].name;hull.receiveShadow=true;
      hull.userData={shared:true,type:id,moored};
      ctx.mirror.vessel?.(hull);
      return hull;
    }
    return {geometry,mesh,mat,types};
  }
  root.HanShips={install,types,bollard};
})(window,THREE);
