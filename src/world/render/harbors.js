// SPDX-License-Identifier: MPL-2.0
/* Port architecture is batched per shoreline. Moving vessels, pedestrians
 * and standards retain their own shared geometry and animation clocks. */
(function(root,T){
  'use strict';
  const {Batch,tone}=HanArt;
  const {clamp,mix,random,smooth}=HanWorld;
  const {point,level}=HanPorts;
  const sides=[-1,1],wood=0x895837,rail=0x573821,timber=0x653c25,oak=0xa0764e,
    coir=0xad8552,hemp=0x845835,iron=0x383431,bronze=0xc59855,stone=0x998674,
    roof=0x455051,red=0x8b3524,reed=0xb58c54,plaster=0xd3bc91;

  function mooring(a){return a.edge+HanShips.types[a.type].beam*.5+1.09}
  function line(b,start,end,r=.025,sag=0,color=hemp){
    let prev=start;
    const n=sag?7:1;
    for(let i=1;i<=n;i++){
      const t=i/n,next=start.map((x,k)=>mix(x,end[k],t)-(k===1?4*t*(1-t)*sag:0));
      b.beam(prev,next,r,color);
      prev=next;
    }
  }

  function cargo(b,x,y,z,kind,rand,n){
    for(let i=0;i<n;i++){
      const a=x+i%3*1.04,v=z+Math.floor(i/3)*.98;
      const bundle=kind==='grain'||(kind!=='fish'&&rand()<.22);
      const pot=rand()<(kind==='fish'?.85:.28);
      const color=tone(bundle?0xc2a06b:pot?0x904b2c:oak,.73+.38*rand());
      const high=rand()>.54?2:1;
      if(pot&&!bundle){
        // Salt-glazed storage jars and woven fish baskets.
        const woven=kind==='fish',tint=woven?reed:color;
        b.post(a,y,v,.23,.51,tint,10,.396,3);
        b.post(a,y+.51,v,.396,.13,tint,10,woven?.388:.19,3);
        b.post(a,y+.64,v,woven?.401:.22,.067,hemp,10);
        b.post(a,y+.705,v,woven?.34:.164,.01,woven?0x4f584e:0x382719,10);
        if(woven)for(let j=0;j<4;j++)b.post(a,y+.085+j*.12,v,.268+j*.039,.026,rail,10);
      }else if(bundle){
        for(let j=0;j<high+1;j++){
          const h=y+.32*j;
          b.box(a,h,v,.78,.15,.63,color,4,1.21);
          b.box(a,h+.15,v,.945,.184,.763,color,4,.75);
          for(const s of sides)b.box(a+s*.24,h+.03,v,.038,.31,.73,hemp);
        }
      }else for(let j=0;j<high;j++){
        const h=y+.762*j;
        b.box(a,h,v,.88,.76,.8,color,3);
        for(const s of sides){
          b.box(a+s*.31,h,v,.094,.777,.84,rail,3);
          b.beam([a-.27,h+.045,v+s*.409],[a+.27,h+.7,v+s*.409],.035,wood,3);
        }
      }
    }
  }

  // An A-frame, stayed jib, winding drum and suspended wooden sling.
  function derrick(b,x,y,z,dir){
    b.place(x,y,z,dir*.24);
    b.box(0,0,0,1.47,.23,1.13,rail,3);
    for(const s of sides){
      b.beam([s*.55,.23,0],[s*.16,5.64,0],.134,wood,3,.106);
      b.beam([s*.08,.7,.14],[s*.08,4.94,3.64],.103,oak,3,.068);
      line(b,[0,5.48,0],[s*1.7,.05,-1.5],.036,0,coir);
      b.box(s*.215,.22,-.41,.097,.97,.32,wood,3);
    }
    b.beam([-.56,5.49,0],[.56,5.49,0],.148,rail);
    b.beam([-.7,1.12,-.49],[.74,1.12,-.49],.142,rail);
    for(let i=-3;i<=3;i++)b.beam([i*.043,1.12,-.49],[i*.043+.037,1.12,-.49],.177,coir);
    b.box(.68,.71,-.54,.09,.48,.105,iron);
    b.beam([.71,.72,-.54],[1.12,.72,-.54],.056,wood);
    const a=[0,5.59,0],q=[0,5.02,3.57],hook=[0,2.03,3.57];
    line(b,[0,1.12,-.57],a,.041);line(b,a,q,.05,.056);
    b.beam([-.24,4.93,3.61],[.24,4.93,3.61],.137,bronze);
    line(b,q,hook,.032);line(b,[.138,4.98,3.54],hook,.024);
    b.post(0,1.96,3.57,.108,.26,iron);
    for(const s of sides)for(const v of sides)line(b,hook,[s*.591,.76,3.57+v*.482],.025);
    b.box(0,.68,3.57,1.27,.098,1.03,rail,3);
    b.box(0,.78,3.57,.82,.82,.82,oak,3);
    for(const s of sides)b.box(s*.24,.78,3.57,.052,.84,.84,hemp);
    b.place(0,0,0);
  }

  function netRack(b,x,y,z){
    const w=4.13;
    for(const s of sides)b.post(x+s*w*.5,y,z,.091,3.16,wood,6,.07,3);
    b.beam([x-w*.57,y+2.82,z],[x+w*.57,y+2.82,z],.079,oak,3);
    const at=(i,j)=>[x+w*(i/20-.5),y+2.77-j*.172-.34*Math.sin(i*Math.PI/20),z+.163*Math.sin(i*.7)+j*.029];
    for(let i=0;i<=20;i++){
      line(b,at(i,0),at(i,11),.014,0,hemp);
      if(!(i%3)){
        const [u,h,v]=at(i,11);b.post(u,h-.062,v,.066,.149,iron,5);
      }
      if(i>0)for(let j=0;j<=11;j++)line(b,at(i-1,j),at(i,j),j?.012:.034,0,coir);
    }
  }

  function store(b,x,y,z,w,d,h,kind,color,detail){
    const raised=kind==='grain'||kind==='strait',naval=kind==='naval';
    const thatch=kind==='fish'||kind==='strait';
    const foot=raised?1.41:.43,front=z+d/2;
    const tint=naval?red:timber;
    if(raised){
      for(const s of sides)for(let i=-2;i<=2;i++){
        b.post(x+w*.215*i,y,z+s*d*.41,.226,foot,timber,7,.185,3);
        b.post(x+w*.215*i,y+foot-.32,z+s*d*.41,.43,.13,rail,8,.346);
      }
    }else b.box(x,y,z,w+.64,foot,d+.63,stone,1);
    b.box(x,y+foot-.16,z,w+.27,.25,d+.39,wood,3);
    b.box(x,y+foot,z,w,h,d,raised?oak:plaster,raised?3:4);
    for(const s of sides){
      b.box(x,y+foot-.03,z+s*d*.5,w+.13,.48,.21,timber,3);
      b.box(x,y+foot+h-.28,z+s*d*.5,w+.45,.29,.24,tint,3);
      for(let i=-2;i<=2;i++)b.post(x+i*w*.247,y,z+s*d*.5,.158,h+foot,tint,6,.129,3);
    }
    const top=y+foot+h;
    if(thatch){
      const rise=.274*d+.71;
      for(const s of sides){
        const last=z+s*(d/2+1.17);
        b.quad([x-w/2-1,top-.26,last],[x+w/2+1,top-.26,last],
          [x+w/2+.64,top+rise,z],[x-w/2-.64,top+rise,z],color,13);
        b.tri([x+s*w/2,top,z-d/2],[x+s*w/2,top+rise,z],[x+s*w/2,top,z+d/2],wood,3);
        b.box(x,top-.46,last,w+2.04,.24,.18,tone(color,.72),13);
        if(detail){
          for(let a=-1;a<=1;a+=.25)b.beam([x+a*w*.53,top-.3,last],[x+a*w*.53,top+rise,z],.066,wood,3);
          for(const v of sides)b.beam([x+v*w*.43,top+rise-.89,z+s*1.87],[x+v*w*.43,top+rise+.77,z-s*.93],.088,rail,3);
        }
      }
      b.box(x,top+rise-.08,z,w+2,.32,.54,timber,3);
    }else HanCities.roof(b,x,top,z,w+2.27,d+2.3,Math.min(3.19,d*.33),color,detail?1:0);
    if(!detail)return;
    const steps=Math.ceil(foot/.18);
    for(let j=0;j<steps;j++)b.box(x,y,front+.22+.295*j,3.1,foot*(1-j/steps),.33,stone,1);
    b.box(x,y+foot,front+.117,2.75,h*.79,.123,rail,3);
    for(const s of sides){
      b.box(x+s*.661,y+foot,front+.18,1.26,h*.731,.17,wood,3);
      for(const u of [.16,.63])b.box(x+s*.66,y+foot+h*u,front+.29,1.28,.094,.06,rail,3);
      b.post(x+s*.126,y+foot+1,front+.31,.072,.121,bronze,8);
      const a=x+s*w*.353;
      b.box(a,y+foot+h*.362,front+.12,w*.156,h*.388,.063,0x4b3728,5);
      for(let i=-2;i<=2;i++)b.box(a+i*w*.031,y+foot+h*.34,front+.18,.072,h*.414,.077,rail,3);
      b.box(a,y+foot+h*.54,front+.19,w*.17,.074,.079,timber,3);
      b.beam([x+s*w*.47,top-.93,front],[x+s*w*.47,top,front+.88],.104,tint,3);
      if(!thatch)HanCities.lantern(b,x+s*1.94,top-.81,front+.72,.33);
    }
  }

  function lookout(b,x,y,z,high,naval,detail){
    const trim=naval?red:wood;
    for(const s of sides)for(const v of sides){
      b.box(x+2.07*s,y,z+2.07*v,.82,.61,.82,stone,1,.79);
      b.post(x+2.07*s,y+.56,z+2.07*v,.252,high+2.75,trim,8,.182,3);
      b.beam([x+2.07*s,y+.65,z+2.07*v],[x-2.07*s,y+high,z+2.07*v],.128,rail,3);
      b.beam([x+2.07*s,y+.65,z+2.07*v],[x+2.07*s,y+high,z-2.07*v],.128,rail,3);
    }
    b.box(x,y+high-.48,z,6.54,.51,6.54,timber,3,1,true);
    const top=y+high;
    for(const s of sides){
      for(const a of [0,.94]){
        b.box(x+3*s,top+a,z,.168,.18,6.17,trim,3);
        b.box(x,top+a,z+3*s,6.17,.18,.168,trim,3);
      }
      if(detail)for(let a=-3;a<3;a+=.75){
        b.post(x+3*s,top,z+a*s,.073,1.23,trim,5);
        b.post(x+a*s,top,z-3*s,.073,1.23,trim,5);
      }
      b.box(x+2.07*s,top+2.75,z,.29,.39,5.97,trim,3);
      if(detail)HanCities.lantern(b,x+s*2.44,top+2.17,z+2.46,.39);
    }
    if(detail){
      for(const s of sides)b.beam([x+s*.54,y,z-4.27],[x+s*.54,top,z-1.88],.082,wood);
      for(let k=0;k<high;k+=.39)b.box(x,y+k,z-4.27+2.39*k/high,1.05,.106,.2,oak,3);
    }
    b.box(x,top+3.09,z,5.99,.23,5.99,wood,3);
    HanCities.roof(b,x,top+3.24,z,8.22,8.22,2.78,naval?roof:0x665343,detail?2:0);
    b.post(x,top+5.77,z,.16,4.27,wood,6,.092,3);
    return {x,y:top+10,z,w:4.58,h:3.03};
  }

  // Join the stone edge to the landscape. Stores sit on graded foundations
  // behind the quay. Leave a wagon alley through the middle of the yards.
  function backshore(ctx,group,b,p,y,detail){
    const rand=random(p.id*5737+9106),trees=[],R=p.radius;
    const height=(x,z)=>{
      const q=point(p,x,z);
      const top=ctx.geo.surface(q.x,q.z)*1000;
      if(!p.sea)return top-group.position.y*1000;
      const d=ctx.landscape.coastDistance(q.x,q.z)*1000;
      return mix(top,Math.min(top,Math.max(0,d*.039)),smooth(-55,0,-d))*(1-smooth(-155,-4,-d));
    };
    const add=(x,z,h,pine=false)=>{
      const ground=height(x,z);
      if(ground<.03||Math.abs(x-p.access)<4.8&&z< -25)return;
      trees.push({x,z,h,pine,y:ground-.32,understory:h<4.2});
    };
    const count=p.kind==='fish'?2:p.kind==='strait'?3:4;
    const wh=(R-4)*2/count;
    for(let i=0;i<count;i++){
      const x=wh*(i+.5-count/2)+(rand()-.5)*4;
      const z=-42-rand()*11,base=height(x,z);
      const w=12.5+rand()*5.7,d=8.1+rand()*2.04,a=(rand()-.5)*.42;
      if(Math.abs(x-p.access)<12||base<.08||rand()<.21)continue;
      const high=Math.max(...sides.flatMap(s=>sides.map(v=>height(x+w*s*.5,z+d*v*.5))));
      if(high-base>1.37)continue;
      b.place(x,high+.19,z,a);
      b.box(0,-3,0,w+.62,3.02,d+.51,0x74624c,1,1);
      if(p.kind==='grain'){
        for(const s of sides){
          const a=s*3.57;
          b.post(a,0,0,3.16,1.47,rail,12,3.29,3);
          b.post(a,1.43,0,3.34,5.21,reed,16,3.2,3);
          for(const h of [1.41,3,4.82,6.52])b.post(a,h,0,3.42,.184,timber,16,3.42,3);
          b.post(a,6.52,0,3.95,3.67,tone(reed,1.16),16,.26,13);
          b.post(a,10.08,0,.38,.59,rail,7,.146);
        }
      }else{
        const kind=p.kind==='strait'?'strait':p.kind==='fish'||i%3===0?'fish':'grain';
        store(b,0,0,0,w,d,2.64+i*.36,kind,kind==='grain'?0x545a55:0xa18351,false);
      }
      b.place(0,0,0);
      for(const s of sides){
        add(x+s*w*.61,z+4.81,5.41+rand()*4.28);
        add(x+s*w*.52,z-6.71,9.43+rand()*5.24);
      }
    }
    for(let i=0;i<43;i++){
      const x=(rand()*2-1)*(R+3),z=-62-rand()*12;
      add(x,z,rand()<.46?1.76+rand()*2.4:5.68+rand()*10.72,p.sea&&i%4===0);
    }
    for(const s of sides){
      for(let i=0;i<10;i++)add(s*(R+2+rand()*3),-7-rand()*45,i%3===0?11+rand()*5:2+rand()*3,p.sea);
      for(let i=0;i<16;i++){
        const x=s*(R-5+rand()*12),z=rand()*12-8;
        const size=.55+rand()*2.73;
        b.place(x,-1.75,z,rand()*4.7);
        b.post(0,0,0,size,Math.min(y+1.74,2.34+size*.79),tone(stone,.54+rand()*.39),5,size*.53,1);
        b.place(0,0,0);
      }
    }
    for(let i=0;i<12;i++){
      const x=(rand()*2-1)*(R-2);
      add(x,-27-rand()*5,5.65+rand()*8.72);
    }
    const target=clamp(height(p.access,-34),.05,y);
    for(let j=0;j<20;j++){
      const f=j/19;
      b.box(p.access,-2,-25.19-j*.469,6.25,2+mix(y,target,f),.486,stone,1);
    }
    if(detail)for(const s of sides){
      for(let i=0;i<4;i++){
        const z=-33.1+i*2.35;
        b.box(p.access+s*3.21,-.62,z,.28,mix(target,y,i/3)+1.52,.28,stone,1);
      }
      b.beam([p.access+s*3.21,target+.69,-33.1],[p.access+s*3.21,y+.69,-25],.111,stone,1);
    }
    if(trees.length)ctx.foliage.plant(group,trees,403+p.id,{far:!detail,shadow:detail});
  }

  // A painted horizontal tablet above the cart gate.
  function nameGate(group,b,p,y,detail){
    const x=p.access,z=-9.75;
    const tint=p.kind==='naval'?red:timber;
    for(const s of sides){
      b.post(x+s*3.18,y,z,.34,.72,stone,8,.28,1);
      b.post(x+s*3.18,y+.7,z,.226,4.9,tint,8,.199,3);
      b.beam([x+3.15*s,y+3.46,z],[x+2.03*s,y+4.51,z],.123,wood,3);
      if(detail)HanCities.lantern(b,x+3.83*s,y+3.49,z,.34);
    }
    b.box(x,y+4.27,z,9.6,.367,.49,tint,3);
    b.box(x,y+5.31,z,9.45,.24,.71,wood,3);
    if(p.kind==='strait'||p.kind==='fish'){
      b.box(x,y+5.58,z,10,.38,.87,rail,3);
    }else HanCities.roof(b,x,y+5.51,z,10.6,2.84,1.27,roof,detail?1:0);
    b.box(x,y+4.02,z+.486,4.98,1.59,.19,0x492c18,3);
    if(!detail)return;
    const canvas=document.createElement('canvas');
    canvas.width=512;canvas.height=156;
    const g=canvas.getContext('2d');
    g.fillStyle='#261b13';g.fillRect(0,0,512,156);
    g.strokeStyle='#d5a75a';g.lineWidth=5;g.strokeRect(4,4,504,148);
    g.lineWidth=1.4;g.strokeRect(12,12,488,132);
    g.fillStyle='#f7d692';g.textAlign='center';g.textBaseline='middle';
    g.font='700 109px Brush, Songti SC, serif';
    g.fillText([...p.name].reverse().join(''),256,84,454);
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
    const mat=new T.MeshLambertMaterial({map,emissiveMap:map,emissive:0x777777});
    mat.addEventListener('dispose',()=>map.dispose());
    const board=new T.Mesh(new T.PlaneGeometry(4.82,1.47),mat);
    board.userData.privateMaterial=true;
    board.position.set(x,y+4.806,z+.588);group.add(board);
  }

  function landing(b,p,y,detail,rand){
    const R=p.radius,naval=p.kind==='naval';
    // Broad steps down to the tidal stairs, away from the loaded ramps.
    for(const s of sides){
      const x=s*R*.295;
      for(let i=0;i<13;i++)b.box(x,-.72,1.61+i*.37,5.64,.72+y*(1-i/12),.41,stone,1);
      for(const j of sides){
        b.box(x+j*2.98,-.32,3.26,.51,y+.43,4.04,stone,1);
        b.post(x+j*2.96,-1.29,6.3,.182,y+.94,wood,7,.139,3);
      }
      if(p.sea||naval){
        const u=s*(R-2.6),d=naval?p.reach*.97:s>0?34:22;
        b.box(u,-1.52,d*.5,2.86,3.12,d,0x726757,1,.91);
        b.box(u,-1.58,d,6.2,3.85,6.11,stone,1,.84);
        for(let q=1;q<d-2;q+=1.26){
          const a=naval?u:u+s*(1.62+rand()*.59);
          if(naval)b.post(a,1.48,q,.243,2.06,timber,6,.046,3);
          else b.post(a,-.74,q,1+rand()*.89,1.17+rand()*1.16,tone(stone,.62+rand()*.32),6,.69,1);
        }
        for(const a of sides)for(const v of sides)b.post(u+a*1.67,2.21,d+v*1.67,.162,4.52,naval?red:wood,6,.16,3);
        HanCities.roof(b,u,6.53,d,5.51,5.51,2.33,roof,detail?1:0);
        b.post(u,2.23,d,.57,1.69,rail,8,.81);
        b.post(u,3.92,d,.72,1.44,0xff8c36,9,.58,8);
        b.post(u,5.36,d,.68,.174,iron,8);
        if(detail)for(let j=0;j<8;j++){
          const a=j*Math.PI/4;
          b.post(u+.714*Math.sin(a),3.78,d+.714*Math.cos(a),.054,1.75,iron,5);
        }
      }
    }
    if(!detail)return;
    if(naval){
      for(const s of sides)for(let j=0;j<2;j++){
        const x=s*R*.48;
        for(let l=0;l<4;l++)b.beam([x-1.31,y+.67+j*.24,-1.5+l*.21],[x+1.31,y+.67+j*.24,-1.5+l*.21],.1,rail,3);
        b.box(x,y,-1.17,1.65,.64,1.14,wood,3);
      }
    }else{
      HanQuarter.cart(b,p.access+4.91,-8.0,.55,rand,y-.022);
      HanQuarter.cart(b,-R*.52,-7.48,-.68,rand,y-.022);
      b.place(0,0,0);
    }
  }


  function yard(b,p,y,detail,flags,rand){
    const R=p.radius,fish=p.kind==='fish',isles=p.kind==='strait',naval=p.kind==='naval';
    const color=fish||isles?reed:naval?0x39434a:tone(roof,.83+rand()*.34);
    // Extend the foundation below the bank so that the back wall meets
    // the land on tidal flats as well as in the cut bed of a river.
    b.box(0,-3,-12,R*2,y+2.81,26,0x736450,1);
    b.box(0,y-.21,-12,R*2+.36,.21,26.74,stone,1);
    if(detail){
      for(let i=-R;i<R;i+=2){
        b.box(i+1,y-.41,1.24,1.98,.397,.59,tone(stone,.84+.27*rand()),1);
        if(i%4===0)b.box(i+.15,-.71,1.26,.41,y+.71,.46,0x797062,1,.82);
      }
    }
    const watch=naval||p.sea||p.kind==='trade';
    const side=p.id%3===1?-1:1;
    const places=fish?[-.67,-.258,.25,.66]:[-.76,-.376,0,.376,.76];
    for(let i=0;i<places.length;i++){
      const x=places[i]*R*side;
      if(watch&&i===places.length-1){
        flags.push(lookout(b,x,y,-12,naval?10.2:7,naval,detail));
        continue;
      }
      if(naval&&i===0){
        flags.push(lookout(b,x,y,-12,7.22,true,detail));
        continue;
      }
      const large=(!fish&&i===2);
      const w=(fish?10:isles?13.32:large?19:14.45)+Math.sin(7*p.id+i*2)*1.06;
      const rise=(large?6.23:fish?3.34:4.17)+.752*Math.cos(p.id*2+i*1.72);
      const type=!naval&&!large&&i===0&&p.kind==='trade'?'grain':p.kind;
      store(b,x,y,-18.54+(5*p.id+i)%3*.97,w,large?9.55:7.54,rise,type,
        tone(color,.91+.08*((p.id+i)%3)),detail);
    }
    if(naval){
      // Spiked boom fence with a central gate to the garrison.
      for(const s of sides){
        const end=R-s*p.access;
        b.box(p.access+s*(end*.5+2),y,-23.94,end-4,2.03,.39,rail,3);
        if(detail)for(let i=5;i<end;i+=.64)b.post(p.access+s*i,y,-23.94,.27,3.47,wood,5,.071,3);
        b.post(p.access+s*2.46,y,-23,.23,10.8,red,7,.128,3);
        flags.push({x:p.access+s*2.46,y:y+10.65,z:-23,w:3.14,h:2.01});
      }
    }
    if(!detail)return;
    for(let k=0;k<places.length;k++){
      const x=R*places[k]*side;
      if(!naval&&p.kind!=='grain'&&(fish||isles||k%2===0)){
        b.place(0,y,0);
        for(let j=-1;j<=1;j++)HanCities.market(b,x+j*3.54,-7.8,3.18,rand);
        b.place(0,0,0);
      }else cargo(b,x-3,y,-8.34,p.kind,rand,8);
      cargo(b,x+3.2,y,-1.67,p.kind,rand,5);
      if(fish||isles)netRack(b,x-2.13,y,-.61);
      else if(naval){
        b.box(x-2,y+.49,-.77,4.6,.19,.21,timber,3);
        for(let a=0;a<8;a++){
          const u=x-a*.5;
          b.post(u,y,-.68,.046,2.68,wood,6,.04,3);
          b.post(u,y+2.67,-.68,.092,.4,iron,5,0);
        }
      }
    }
  }

  function pier(b,berth,p,y,k,detail,rand){
    const {x,edge,dir,type}=berth;
    const {length:L,deck}=HanShips.types[type];
    const w=L+7.6,d=k?3.81:5.36,neck=k?2.85:4.11,h=clamp(deck+.14,1.14,2.05);
    const start=1.05,end=edge-d;
    const height=z=>mix(y,h,clamp((z-start)/(end-start),0,1));
    const post=(a,z,top)=>{
      b.post(a,-3.28,z,.19,top+3.93,rail,detail?8:4,.146,3);
      if(!detail)return;
      b.post(a,top+.52,z,.171,.066,iron,8);
      b.post(a,-.53,z,.202,1.27,0x3b3526,8,.173,3);
      for(let u=0;u<4;u++)b.post(a,top+.082+u*.065,z,.176,.047,u===0?hemp:coir,8);
    };
    // Sloping approach, with a cord rail on the landward section.
    for(const s of sides){
      const u=x+(neck*.5-.18)*s;
      b.beam([u,y-.219,start],[u,h-.219,end+.26],.18,timber,3);
      const n=Math.max(1,Math.ceil((end-start)/4.08));
      for(let j=0;j<n;j++){
        const z=mix(start,end,j/n),v=mix(start,end,(j+1)/n);
        post(u,z,height(z));
        if(detail){
          b.beam([u,height(z)-1.36,z],[u,height(v)-.24,v],.097,wood,3);
          line(b,[u,height(z)+.56,z],[u,height(v)+.56,v],.034,.166,coir);
        }
      }
      post(u,end,h);
    }
    if(detail){
      const n=Math.ceil((end-start)/.325);
      for(let j=0;j<n;j++){
        const z=mix(start,end,j/n),v=mix(start,end,(j+1)/n);
        const a=x-neck*.5-.052*rand(),u=x+neck*.5+.052*rand();
        const c=height(z),f=height(v);
        b.quad([a,c,z],[a,f,v],[u,f,v],[u,c,z],tone(oak,.83+.27*rand()),3);
        b.box(x,f-.14,(z+v)/2,neck,.129,v-z-.006,wood,3);
      }
    }else b.quad([x-neck/2,y,start],[x-neck/2,h,end],[x+neck/2,h,end],[x+neck/2,y,start],oak,3);
    b.box(x,h-.36,edge-d*.5,w,.316,d,wood,3,1,true);
    if(detail){
      const n=Math.ceil(w/.344);
      for(let j=0;j<n;j++){
        const u=x+w*((j+.5)/n-.5);
        b.box(u,h-.088,edge-d*.5,w/n-.007,.088,d+rand()*.122,tone(oak,.847+.276*rand()),3);
      }
    }
    const count=Math.ceil(w/4.81);
    for(let i=0;i<=count;i++){
      const u=x+w*(i/count-.5);
      for(const z of [end+.25,edge-.22]){
        if(z<edge-1&&Math.abs(u-x)<neck*.5)continue;
        post(u,z,h);
      }
      if(!detail)continue;
      b.box(u,h-.59,edge-d*.5,.252,.28,d+.47,rail,3);
      if(i<count)b.beam([u,h-.55,edge-.22],[u+w/count,-.12,edge-.22],.11,wood,3);
    }
    const z=mooring(berth);
    if(detail){
      for(const s of sides){
        const v=x+s*L*.274;
        // A rope fender sits between the planking and the broadside.
        line(b,[v,h+.06,edge-.41],[v,h*.45,edge+.194],.049);
        for(let j=0;j<6;j++)b.post(v,h*.45+j*.087,edge+.15,.225,.078,hemp,9);
      }
      if(p.kind==='fish'||p.kind==='strait'){
        netRack(b,x-w*.31,h,edge-d+.31);
      }else if(!k||p.kind==='sea'&&k===1)derrick(b,x-w*.402,h,edge-d*.66,-1);
      cargo(b,x+w*.222,h,edge-d+.54,p.kind,rand,k?3:6);
      if(!k&&p.kind!=='fish'){
        b.post(x+w*.439,h,edge-d+.23,.112,3.78,rail,7,.09,3);
        b.beam([x+w*.439-.12,h+3.58,edge-d+.23],[x+w*.439+.94,h+3.58,edge-d+.23],.084,wood);
        HanCities.lantern(b,x+w*.439+.71,h+2.84,edge-d+.23,.32);
      }
    }
    return {x,z,angle:dir*Math.PI/2,h,edge,dir,d,w,type,route:height};
  }

  // One small dynamic mesh joins the fixed piles to the moving mooring
  // posts. Interpolate the displacement along the slack line, so the tide
  // only lifts the vessel's end. Reuse the same buffers on every frame.
  function moorings(ctx,group,piers,fleet){
    const b=new Batch(),anchors=[];
    for(const [i,a] of piers.entries()){
      const ship=fleet[i],{x,z,angle,type,h,w,edge,dir}=a;
      const {beam,deck}=HanShips.types[type];
      const anchor=(local,draw)=>{
        const rest=local.clone().applyAxisAngle(new T.Vector3(0,1,0),angle);
        rest.x+=x;rest.z+=z;
        const first=b.xyz.length/3;
        const weight=draw(rest.toArray());
        anchors.push({ship,local,rest,first,end:b.xyz.length/3,weight});
      };
      for(const s of sides){
        const pin=HanShips.bollard(type,s*dir);
        const pile=[x+s*w/2,h+.34,edge-.23];
        anchor(new T.Vector3(dir*pin.x,pin.y,pin.z),end=>{
          line(b,pile,end,.038,.29,coir);
          return u=>clamp((u-pile[0])/(end[0]-pile[0]),0,1);
        });
      }
      if(!['trader','seagoing','grain','strait'].includes(type))continue;
      anchor(new T.Vector3(dir*(beam*.5-.36),deck+.286,0),([u,top,v])=>{
        const start=edge-1.24;
        for(let i=-3;i<=3;i++){
          const x=u+i*.131;
          b.beam([x,h+.076,start],[x,top,v],.064,oak,3);
        }
        for(const s of sides)b.beam([u+s*.48,h+.12,start],[u+s*.48,top+.039,v],.059,timber,3);
        for(let i=0;i<7;i++){
          const f=(i+.5)/7;
          b.box(u,mix(h+.141,top+.061,f),mix(start,v,f),.93,.051,.065,wood,3);
        }
        return (_,depth)=>clamp((depth-start)/(v-start),0,1);
      });
    }
    const mesh=b.mesh(group,ctx.mat,false);
    mesh.name='缆绳与跳板';ctx.mirror.vessel?.(mesh);
    const pos=mesh.geometry.attributes.position,rest=pos.array.slice(),weights=new Float32Array(pos.count);
    pos.setUsage(T.DynamicDrawUsage);
    for(const a of anchors)for(let j=a.first;j<a.end;j++)weights[j]=a.weight(rest[3*j],rest[3*j+2]);
    const d=new T.Vector3();
    return ()=>{
      for(const a of anchors){
        d.copy(a.local).applyEuler(a.ship.rotation).add(a.ship.position).sub(a.rest);
        for(let i=a.first;i<a.end;i++){
          const w=weights[i],j=i*3;
          pos.setXYZ(i,rest[j]+d.x*w,rest[j+1]+d.y*w,rest[j+2]+d.z*w);
        }
      }
      pos.needsUpdate=true;
    };
  }

  function baskets(){
    const b=new Batch();
    for(const s of sides){
      b.beam([.147,1.42,0],[.147,1.29,s*1.02],.036,oak,3);
      for(const dx of sides)line(b,[.147,1.29,s*.915],[.147+dx*.235,.69,s*.915],.017);
      b.post(.147,.36,s*.915,.19,.33,reed,9,.25,3);
      for(let i=0;i<3;i++)b.post(.147,.38+i*.145,s*.915,.21+i*.027,.025,hemp,9);
      b.post(.147,.69,s*.915,.199,.09,0xdbc084,7,.09,4);
    }
    return b.geometry();
  }


  function hands(ctx,p,group,y,piers){
    const people=HanTraffic.walkers(ctx,group,[8,8,8]);
    const loads=new T.InstancedMesh(ctx.portBaskets??=baskets(),ctx.mat,6);
    loads.name='挑担';loads.userData.shared=true;loads.frustumCulled=false;
    loads.instanceMatrix.setUsage(T.DynamicDrawUsage);group.add(loads);
    const pole=new T.Object3D();
    return (t,visible)=>{
      people.begin(visible);loads.visible=visible;loads.count=0;
      if(!visible)return;
      function lane(i,x,z,length,angle,speed,height){
        const step=(.761*i+t*speed/length)%2;
        const turn=smooth(.965,1,step)+smooth(1.965,2,step);
        const f=Math.min(step,2-step),q=(f-.5)*length;
        const u=x+Math.sin(angle)*q,v=z+Math.cos(angle)*q;
        const foot=Math.sin(t*5.33+i)*speed;
        const h=typeof height==='function'?height(v):height;
        const size=.94+.037*(i%4),yaw=angle+turn*Math.PI;
        people.person(u,h,v,yaw,size,foot,foot*.327,i%3,(i*7+p.id)%10);
        if(i<3||i>=9&&i%2){
          pole.position.set(u,h-.034*size*foot*foot,v);
          pole.rotation.set(.045*foot,yaw,.027*foot,'YXZ');pole.scale.setScalar(size);pole.updateMatrix();
          loads.setMatrixAt(loads.count++,pole.matrix);
        }
      }
      for(const [i,a] of piers.entries()){
        const d=a.edge-a.d;
        lane(i,a.x-.34,d*.5,d+1.9,0,1.1,a.route);
        lane(i+3,a.x+.34,d*.5,d+.87,0,.74,a.route);
        lane(i+6,a.x,a.edge-.69,a.w*.63,Math.PI/2,.41,a.h);
      }
      for(let j=0;j<6;j++)lane(j+9,p.radius*((j%3)-1)*.59,j>2?-5.18:-3.71,
        p.radius*.55,Math.PI/2,.81+j*.088,y);
      people.finish();loads.instanceMatrix.needsUpdate=true;
    };
  }

  function build(ctx,p,detail){
    const {geo,ships}=ctx;
    const group=new T.Group(),b=new Batch(),rand=random(19127+5731*p.id);
    const y=p.sea?2.42:3.03,flags=[];
    group.name=p.name;
    group.position.set(p.x,level(geo,p),p.z);
    group.rotation.y=p.yaw;group.scale.setScalar(.001);
    backshore(ctx,group,b,p,y,detail);
    yard(b,p,y,detail,flags,rand);
    landing(b,p,y,detail,random(3091+p.id));
    nameGate(group,b,p,y,detail);
    const piers=p.berths.map((o,i)=>pier(b,o,p,y,i,detail,rand));
    b.mesh(group,ctx.mat,detail).name='仓栈与码头';
    const colors=[];
    let owner=ctx.game.cities[p.town].f;
    if(flags.length){
      ctx.standards??=HanTraffic.standards(ctx);
      colors.push(ctx.standards.make(flags.map(flag=>({...flag,id:p.town})),group));
    }
    const fleet=piers.map(a=>ships.mesh(a.type,true,detail));
    for(const type of p.sailing)fleet.push(ships.mesh(type,false,detail));
    for(const mesh of fleet){
      mesh.rotation.order='YXZ';group.add(mesh);
      const ensign=ships.types[mesh.userData.type].ensign;
      if(detail&&ensign){
        const {z,y,w,h}=ensign;
        const flag=ctx.standards.make([{x:0,y:0,z:0,w,h,id:p.town}],mesh);
        flag.mesh.position.set(0,y,z);
        flag.mesh.rotation.y=-2.19;
        ctx.mirror.vessel?.(flag.mesh);
        colors.push(flag);
      }
    }
    const workers=detail?hands(ctx,p,group,y,piers):null;
    const ropes=detail?moorings(ctx,group,piers,fleet):null;
    const contacts=piers.flatMap(o=>sides.map(s=>point(p,o.x+s*o.w*.49,o.edge-.23)));
    function tick(t,close){
      const base=group.position.y=level(geo,p);
      if(colors.length&&ctx.game.cities[p.town].f!==owner){
        owner=ctx.game.cities[p.town].f;
        for(const flag of colors)flag.change(ctx.game);
      }
      workers?.(t,close);
      if(close)for(const v of contacts)ctx.water.hit(v.x,v.z,p.yaw,.00068,.51,.0023,p.id);
      for(let i=0;i<fleet.length;i++){
        const mesh=fleet[i],{type,moored}=mesh.userData;
        const {length:L}=HanShips.types[type];
        const q=moored?piers[i]:HanPorts.passage(p,t,i-piers.length);
        const r=point(p,q.x,q.z),phase=i*2.24+p.id*.7;
        const water=p.sea||moored?base:geo.surface(r.x,r.z)-geo.exaggeration*.00188;
        const wave=p.sea?.117:.045;
        mesh.position.set(q.x,(water-base)*1000+.065+wave*Math.sin(1.26*t+phase),q.z);
        mesh.rotation.set(.004*Math.sin(t*.94+phase),q.angle,(p.sea?.024:.012)*Math.sin(1.41*t+phase),'YXZ');
        if(close)ctx.water.boat(r.x,r.z,p.yaw+q.angle,moored?0:.92,L*.0005,phase,moored?.58:.92);
      }
      ropes?.();
    }
    ctx.scene.add(group);
    return {group,fleet,tick,detail,piers};
  }
  function install(ctx){
    const {view,geo}=ctx,sites=HanPorts.chart(geo),cache=new Map(),rivers=new Map();
    for(const p of sites)if(!p.sea){
      if(!rivers.has(p.river))rivers.set(p.river,[]);
      rivers.get(p.river).push(p);
    }
    function update(t){
      const {x,z,width}=view;
      if(width>14&&!cache.size)return;
      let dirty=false;
      for(const p of sites){
        const current=cache.get(p.id);
        const d=Math.hypot(x-p.x,z-p.z);
        const visible=width<14&&d<Math.max(.39,width*1.72);
        const close=width<1.26&&d<Math.max(.25,width*1.64);
        const detail=close||(current?.detail&&width<1.55&&d<Math.max(.31,width*1.84));
        if(current&&(!visible||current.detail!==!!detail)){
          HanCities.clearGroup(current.group);
          cache.delete(p.id);dirty=true;
        }
        if(!visible)continue;
        if(!cache.has(p.id)){
          cache.set(p.id,build(ctx,p,!!detail));dirty=true;
        }
        cache.get(p.id).tick(t,close);
      }
      if(dirty){ctx.renderer.shadowMap.needsUpdate=true;ctx.mirror.invalidate(true)}
    }
    function nearby(x,z,reach=.24){
      return sites.find(p=>Math.abs(x-p.x)<reach&&Math.abs(z-p.z)<reach&&Math.hypot(x-p.x,z-p.z)<reach);
    }
    function aim(p,x,z){
      const off=((x-p.x)*p.si+(z-p.z)*p.co)*1000;
      if(p.sailing.length&&off>p.reach+23){
        const type=p.sailing[0],h=ctx.ships.geometry(type,true,false).boundingBox.max.y;
        const water=p.sea?0:geo.surface(x,z)-geo.exaggeration*.00188;
        const height=mix(4.7,h*.38+HanShips.types[type].deck*.19,smooth(p.reach+23,79,off));
        return water+height*.001;
      }
      let lift=4.7;
      for(const a of p.berths){
        const v=point(p,a.x,mooring(a)),dist=1000*Math.hypot(x-v.x,z-v.z);
        const hull=HanShips.types[a.type],span=Math.min(hull.length*.88,17);
        if(dist>=span)continue;
        const height=ctx.ships.geometry(a.type,true,true).boundingBox.max.y;
        lift=mix(lift,.365*height+hull.deck*.17,1-smooth(span*.26,span,dist));
      }
      return level(geo,p)+lift*.001;
    }
    return {sites,rivers,cache,update,nearby,aim};
  }
  // Keep vertical clearance for the mainmast on ultrawide displays.
  // A small landscape phone may still need two rows of controls.
  function frameScale(aspect,h){
    const compact=h*aspect<640?1+.384*(1-smooth(310,472,h)):1;
    return Math.max(1,aspect/1.71)*compact;
  }
  function view(ctx,p,shot='all'){
    const {aspect,h}=ctx.size(),fit=frameScale(aspect,h);
    const index=shots.indexOf(shot);
    const a=p.berths[Math.max(0,index)],hull=HanShips.types[a.type];
    let x=0,z=(p.reach-17)*.46,angle=-.4,elevation=.371,width=p.radius*.00295;
    if(shot==='all'&&p.sea){
      z+=(p.nearLane-80)*.75;
      angle=-.303;width*=1.055;
    }
    if(shot==='sail'&&p.sailing.length){
      const type=p.sailing[0],q=course(p,ctx.uniforms.clock.value);
      const top=ctx.ships.geometry(type,true,false).boundingBox.max.y;
      const span=Math.max(HanShips.types[type].length*1.93,top*2.79);
      return {...q,width:.001*span*fit,elevation:.248};
    }
    if(shot==='pier'){
      x=a.x-3;z=a.edge*.48;angle=-.76;elevation=.281;width=Math.max(.062,.0018*p.reach);
    }else if(index>=0){
      // A dip net extends beyond the stem and towards the camera.
      const bounds=ctx.ships.geometry(a.type,true,true).boundingBox.max;
      x=a.x;z=mooring(a);angle=a.dir*.397;elevation=bounds.y>9?.224:.286;
      width=.001*Math.max(13.4,hull.length*1.52,bounds.z*2.73,bounds.y*2.533);
      if(p.sailing.length){
        // A low camera can look through a passing sail, especially in
        // portrait. Set the initial sightline above it, leaving orbit free.
        const peak=ctx.ships.geometry(p.sailing[0],true,false).boundingBox.max.y;
        elevation=Math.max(elevation,Math.atan2(peak,p.nearLane-z-6));
      }
    }
    return {...point(p,x,z),width:width*fit,yaw:p.yaw+angle,elevation};
  }
  function course(p,time){
    const q=HanPorts.passage(p,time);
    return {...point(p,q.x,q.z),yaw:p.yaw+q.angle-1.01};
  }
  const shots=['ship','left','right'];
  root.HanHarbors={install,view,course,shots,frameScale};
})(window,THREE);
