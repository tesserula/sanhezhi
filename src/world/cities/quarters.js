// SPDX-License-Identifier: MPL-2.0
/* Everyday architecture. Dimensions are metres. The parcels belong to
 * the same street plan used by the survey panel and the game camera. */
(function(root){
  'use strict';
  const {random,clamp,mix}=HanWorld;
  const {tone}=HanArt;
  const tau=2*Math.PI,timber=0x714629,bark=0x573923,earth=0x998062;
  const kinds=['relay','garden','kiln','craft'];

  const axle=.59,drawbar=2.27;
  function cartWheels(b,y=0){
    for(const side of [-1,1]){
      const x=side*.891;
      for(let j=0;j<12;j++){
        const l=j*tau/12,u=(j+1)*tau/12;
        const p=[x,y+.535*Math.cos(l),.535*Math.sin(l)],q=[x,y+.535*Math.cos(u),.535*Math.sin(u)];
        b.beam(p,q,.062,bark,3);
        b.beam([x,y,0],p,.026,0x925b33,3);
      }
    }
  }
  function cart(b,a,c,heading,rand,y=.27,grip=null){
    b.place(a,y,c,heading);
    for(const side of [-1,1]){
      if(grip){
        const [w,h,z]=grip,u=side*w,v=drawbar+z;
        b.box(side*.53,.634,-.04,.094,.126,2.42,timber,3);
        b.beam([side*.53,.697,1.12],[u,h,v-.17],.046,timber,3,.033);
        b.beam([u,h,v-.2],[u,h,v+.18],.023,timber,3);
        for(const t of [-.12,.12])b.beam([u,h,v+t-.011],[u,h,v+t+.011],.029,bark,3);
      }else b.box(side*.53,.634,.92,.094,.126,4.34,timber,3);
      b.box(side*.74,.82,-.11,.073,.38,2.14,0x8b6239,3);
    }
    if(!grip)cartWheels(b,axle);
    b.box(0,axle-.08,0,2.09,.16,.16,bark,3);
    b.box(0,.718,-.113,1.5,.139,2.14,0xa57d49,3);
    b.box(0,.84,-1.18,1.48,.43,.07,timber,3);
    const n=3+Math.floor(rand()*4);
    for(let k=0;k<n;k++){
      const x=(k%2-.5)*.611,z=-.85+Math.floor(k/2)*.562;
      b.post(x,.854,z,.241,.38+rand()*.54,k%2?0xb09764:0x8c6e45,7,.3,4);
    }
  }
  function well(b,x,z,style,roof){
    b.post(x,.146,z,1.82,.27,earth,9,1.76,1);
    b.post(x,.411,z,1.16,.749,0x897969,10,1.19,1);
    b.post(x,1.158,z,.816,.03,0x262521,11);
    for(const sign of [-1,1])b.post(x+sign*1.41,.391,z,.117,3.17,bark,6,.112,3);
    b.box(x,2.15,z,3.55,.184,.18,0x593a1f,3);
    b.box(x,1.31,z,.043,.82,.043,0xb59a62);
    b.post(x,1.19,z,.249,.291,timber,7,.288,3);
    roof(b,x,3.524,z,4.87,3.25,1.34,style.tile,1,style.trim);
  }
  function store(b,x,z,w,h,hue){
    const r=w*.476;
    b.post(x,.18,z,r+.33,.786,0x908169,12,r+.19,1);
    b.post(x,.922,z,r,h,0xb49568,12,r*.96,4);
    for(const a of [.156,.74,.91])b.post(x,.919+Math.max(0,h-.119)*a,z,r*(1.012-.036*a),.16,timber,12,r*(1.012-.036*a),3);
    b.box(x,1.32,z+r,1.21,1.43,.13,0x563927,3);
    const y=h+.858;
    for(let k=0;k<12;k++){
      const a=tau*k/12,c=tau*(k+1)/12;
      b.tri([x+(r+.76)*Math.sin(a),y,z+(r+.76)*Math.cos(a)],
        [x+(r+.76)*Math.sin(c),y,z+(r+.76)*Math.cos(c)],[x,y+r*.68,z],tone(hue,1-.032*(k%3)),4);
    }
    b.post(x,y+r*.66,z,.251,.519,0x654d31,6,.13);
  }
  function kiln(b,x,z,r){
    b.post(x,.17,z,r*1.11,.77,0x877460,11,r*1.04,1);
    b.post(x,.94,z,r,1.57,0x8f6145,11,r,9);
    b.post(x,2.46,z,r,r*.561,0x966a4e,11,r*.72,9);
    b.post(x,2.32+r*.56,z,r*.716,r*.23,0x805236,11,r*.35,9);
    b.post(x,2.23+r*.79,z,r*.39,1.72,0x463832,9,r*.301,1);
    b.box(x,.76,z+r,1.39,1.135,.35,0x39231a,3);
    b.box(x,.292,z+1+r,1.725,.27,2.71,0x81634b,1);
  }
  function draw(b,a,t,style,rand,plant,home,art){
    const {x,z,w,d,kind}=a,{roof,pavilion,surface,market,lantern}=art;
    const stock=kind==='relay',garden=kind==='garden',ceramic=kind==='kiln';
    const sx=w*.5-7,sz=d*.5-7;
    const unit=clamp(Math.min(w,d)/85,.45,1);
    const cw=Math.min(w*.41,33),cz=-d*.317;
    if(garden){
      // Paved cross paths with cultivated plots and shade trees.
      const m=clamp(Math.floor(w/21),3,18),n=clamp(Math.floor(d/19),3,19);
      const s=(w-8)/m,q=(d-8)/n;
      for(let j=0;j<n;j++)for(let k=0;k<m;k++){
        const u=(k+.5-m/2)*s,v=(j+.5-n/2)*q;
        if(Math.abs(u)<5||Math.abs(v)<5)continue;
        if(a.ponds.some(o=>o.blocked(u,v,s*.5+7,q*.5+7)))continue;
        const orchard=rand()<.58;
        surface(b,u,v,s*.872,q*.869,.308,tone(orchard?0x747446:0x7e8650,.77+rand()*.35),10);
        if(orchard){
          for(let dx=0;dx<3;dx++)for(let dz=0;dz<3;dz++){
            const du=(dx-1)*s*.293+rand()*.91,dv=(dz-1)*q*.284+rand()*.87;
            plant(x+u+du,z+v+dv,4+rand()*5.167);
          }
        }else{
          for(let r=-4;r<=4;r++)b.box(u+s*r*.087,.33,v,s*.064,.24,q*.768,tone(0x687941,.79+rand()*.48),10);
        }
      }
      if(!a.ponds.some(o=>o.blocked(0,0,9,8))){
        b.place(x,.238,z,0,unit);
        pavilion(b,0,.22,0,11.65,7.69,4.81,style,1);
      }
      return;
    }
    // The north hall faces a lane for carts. Work sheds have open sides.
    b.place(x,.147,z);
    const platform=Math.min(d*.166,15);
    b.box(0,.118,cz,cw+1.63,.782,platform+2.33,earth,9);
    pavilion(b,0,.887,cz,cw,platform,stock?5.74:4.6,style,1);
    for(const side of [-1,1]){
      b.place(x+side*(cw*.48),.146,z+cz+platform*.5,0,unit);
      b.box(0,.271,0,.16,3.71,.16,bark,3);
      lantern(b,0,3.297,.39,.291);
      if(w>89)home(x+side*Math.min(sx*.746,cw*.847),z+cz,cw*.48,platform*.747,4.62,stock?0:3);
    }
    const eaves=stock?0x54493e:0x8b744d;
    const rows=Math.max(1,Math.min(8,Math.round(d*.56/29)));
    for(const side of [-1,1]){
      const bays=Math.max(1,Math.min(6,Math.floor(sx/25)));
      for(let j=0;j<rows;j++)for(let k=0;k<bays;k++){
        const u=side*(6.5+(sx-6.5)*(k+.6)/bays),v=-d*.13+d*.515*(j+.5)/rows;
        const depth=Math.min(d*.428/rows,24);
        if(ceramic&&k%2===0){
          b.place(x+u,.111,z+v,0,unit);kiln(b,0,0,3.5+rand()*1.5);
          for(let q=0;q<6;q++)b.post(-6,.14,q*1.219-3,.64,.71+rand()*.91,0x995e38,8,.367,9);
          continue;
        }
        if(k>0&&rand()<.31){
          home(x+u,z+v,depth,7.83,4.28+rand()*2,stock?1:3,-side*Math.PI/2);
          continue;
        }
        b.place(x+u,0,z+v,-side*Math.PI/2,unit);
        const length=depth/unit;
        for(const dir of [-1,1]){
          for(let q=-2;q<=2;q++){
            b.box(q*length*.221,.29,dir*2.84,.242,3.83,.239,bark,3);
            if(stock&&dir<0)b.box(q*length*.22,.34,0,.12,1.32,5.87,woodTone(q),3);
          }
          b.box(0,3.926,dir*2.84,length,.233,.28,timber,3);
        }
        b.box(0,.23,0,length,.26,7.05,earth,10);
        b.box(0,.49,-3.01,length*.91,2.73,.19,stock?0x916545:0xb79c7d,4);
        roof(b,0,4.15,0,length+1.66,8.3,3.22,eaves,0);
        for(let q=-1;q<=1;q++){
          if(stock){
            for(const h of [.62,1.69])b.box(.33*q*length,h,3.13,length*.324,.182,.192,0x6d482e,3);
            b.post(q*length*.332,.46,1.29,.988,1.74,0xb49654,7,.84,4);
          }else{
            const color=[0xa15c3e,0x997948,0x6b7272,0x9a9887][Math.floor(rand()*4)];
            b.box(q*length*.268,.38,.763,length*.19,1.11,1.86,timber,3);
            b.box(q*length*.268,1.493,.79,length*.172,.48,1.75,color,4);
          }
        }
        if(k===0)plant(x+u-side*5.2,z+v+depth*.46,5.16+rand()*4.5);
      }
    }
    b.place(x+sx*.455,0,z+sz*.862,0,unit);
    well(b,0,0,style,roof);
    if(w>68&&d>82){
      cart(b,x-4.59,z+sz*.756,.453,rand);
      if(!stock){b.place(x-8,0,z+sz*.839);market(b,0,0,3.84,rand)}
    }
  }
  // The centre lanes of a market stay open. The same positions used by
  // shop fronts are passed to the pedestrian and lettering systems.
  function fair(b,area,t,art,plant){
    const {w,d,x,z}=area;
    const {lantern,roof,style}=art;
    const rand=random(4987+t.id*58541+area.id*257);
    const shops=['酒肆','布帛','粟米','陶器','鱼盐','药草'];
    const covers=[0xa4482b,0xb48852,0xe7c994,0x526859,0xb18652,0x693827,0xa98669];
    const fruit=[0x855035,0xbb8e55,0xb89752,0x95634b,0x6d633e,0x78804b];
    const sign=(u,h,v,title,red)=>{
      const [x,y,z]=b.transform(u,h,v);
      (b.shopSigns??=[]).push({x,y,z,title,red,angle:Math.atan2(b.b,b.a)});
    };
    const walk=(u,v,len,facing,task)=>{
      const [x,,z]=b.transform(u,0,v);
      const a=Math.atan2(b.b,b.a);
      (b.footpaths??=[]).push({x,z,length:len,angle:a+facing,floor:.279,
        stall:task?a+(task==='sell'?0:Math.PI):null,task});
    };
    function jar(u,y,v,r,color){
      b.post(u,y,v,.61*r,r*1.17,color,8,r,4);
      b.post(u,y+r*1.17,v,r,r*.83,color,8,.57*r,4);
      b.post(u,y+2*r,v,.61*r,r*.2,bark,8,.63*r);
      b.post(u,y+2.19*r,v,r*.49,.022,0x251c13,7);
    }
    // Hanging strips of dyed cloth mark the trade along the lane. The
    // little poles face down the street, at right angles to the stall.
    // Use an independent stream so decoration cannot move a shop or path.
    const trim=random(1779+t.id*829+area.id*373);
    const dyes=[0x903426,0x315264,0xc08941,0x89442e,0x49625e,0x9b5428];
    function streamer(u,h,goods){
      const z=1.29,top=h+1.73+trim()*.59,len=top-2.24;
      b.post(u,h-.33,z,.056,top-h+.5,bark,5,.041,3);
      b.box(u,top,z+.45,.104,.091,1.27,timber,3);
      const cloth=(a,t)=>[u+(.047+.116*a)*Math.sin(t*7.1+goods*.62)*t,
        top-.02-len*t+.075*t*t*Math.sin(a*9.),z+.12+a*.86-.21*t*t];
      for(let i=0;i<4;i++)for(let j=0;j<9;j++){
        const a=i/4,c=(i+1)/4,l=j/9,r=(j+1)/9;
        const mark=j===1||j===7||((j===3||j===5)&&(i===1||i===2));
        b.quad(cloth(a,l),cloth(c,l),cloth(c,r),cloth(a,r),
          mark?tone(0xe8c993,j===1||j===7?.89:.68):dyes[goods],17);
      }
    }
    function booth(goods,shade){
      const h=2.22+rand()*.96,w=3.52+rand()*1.38;
      const r=w*.5;
      const cloth=covers[shade],store=goods===0||goods===3;
      for(const s of [-1,1]){
        for(const t of [-1,1]){
          b.post(s*(r-.17),0,t*1.21,.078,h-.182*t,bark,5,.061,3);
        }
        b.beam([s*(r-.17),h+.16,-1.52],[s*(r-.17),h-.194,1.59],.086,timber,3);
      }
      b.box(0,h+.091,-1.33,w,.163,.143,bark,3);
      b.box(0,h-.255,1.31,w,.161,.14,darkWood,3);
      b.box(0,.11,-1.191,w-.27,h,.094,0x8e7653,4);
      // A draped canopy, a narrow hanging hem and visible stitched panels.
      const edge=(k,v)=>[w*(k/6-.5),h+.292-.378*v-.14*Math.sin(pi*k/6)-.108*Math.sin(pi*v),(v-.5)*3.27];
      for(let k=0;k<6;k++){
        const col=tone(cloth,(k%3===0?.845:1.01)+.12*rand());
        for(let j=0;j<3;j++){
          const a=j/3,c=(j+1)/3;
          b.quad(edge(k,a),edge(k+1,a),edge(k+1,c),edge(k,c),col,17);
        }
        const a=edge(k,1),c=edge(k+1,1),drop=p=>[p[0],p[1]-.22,p[2]+.022];
        b.quad(a,c,drop(c),drop(a),col,17);
        b.beam(drop(a),drop(c),.024,k%3===0?0xc9a866:0x764d31);
      }
      b.box(0,.23,.811,w-.33,.562,.836,0x8c613a,3);
      b.box(0,.791,.811,w-.162,.094,.91,0x70411e,3);
      for(let j=-2;j<=2;j++){
        const u=j*(w-.35)/5.08;
        if(store){
          jar(u,.88,.791,.194+rand()*.132,goods===0?0x513425:0x7d5d43);
        }else if(goods===1){
          for(let k=0;k<2;k++)b.box(u,.88+k*.211,.809,.61,.195,.59,covers[Math.floor(rand()*covers.length)],4);
        }else{
          b.post(u,.88,.81,.231,.129,0x956439,7,.309,3);
          b.post(u,1.003,.81,.284,.074+.137*rand(),tone(fruit[goods],.714+.61*rand()),7,.082,4);
        }
      }
      const s=rand()<.5?-1:1;
      if(store)jar(s*(r+.21),0,.352,.405,0x7c4830);
      else{
        b.box(s*r,0,.152,.741,.679,.864,timber,3);
        b.box(s*r,.65,.152,.78,.063,.89,bark,3);
      }
      if(trim()<.47)streamer(s*(r-.17),h,goods);
      if(rand()<.276||trim()<.56){
        b.box(-s*(r-.24),h-.156,1.26,.119,.157,1.48,darkWood,3);
        lantern(b,-s*(r-.24),h-.731,1.99,.237);
      }
      if(goods===1){
        // Spare bolts stacked away from the counter and foot traffic.
        for(let q=0;q<4;q++){
          const dx=-s*(r-.57+q*.026),base=.16+.283*q;
          b.beam([dx-.41,base,-.728],[dx+.41,base,-.728],.138,dyes[(goods+q)%6],17);
        }
      }
      walk(.11,-.041,2.24,pi/2,'sell');
      walk(-.32,2.08,2.58,-pi/2,'shop');
      if(rand()<.45)walk(.91,2.48,3.27,pi/2,'shop');
      if(rand()<.44){
        for(const k of [-1,1])b.box(k*1.38,h-.23,-.24,.127,1.81,.128,bark,3);
        b.box(0,h+1.53,-.23,3.52,.127,.51,darkWood,3);
        sign(0,h+.411,-.16,shops[goods],goods%2===0);
      }
    }
    const darkWood=0x4a2b18,pi=Math.PI;
    for(const axis of [0,1])for(const s of [-1,1]){
      const limit=Math.min((axis?w:d)*.5-5.1,83.3);
      const span=axis?d:w;
      if(span<44)continue;
      const angle=axis?(s===1?pi:0):-s*pi/2;
      for(let k=-Math.floor(limit/5.86);k<=Math.floor(limit/5.86);k++){
        if(Math.abs(k)<3)continue;
        const along=k*5.86+(rand()-.5)*.72,off=s*(7.78+rand()*2.74);
        const u=x+(axis?along:off),v=z+(axis?off:along);
        if(k===4&&s>0){
          if(axis)cart(b,u,v,angle+.29,rand);
          else {b.place(u,.22,v,angle);well(b,0,0,style,roof)}
          continue;
        }
        if(rand()<.16){plant(u,v,5.3+rand()*5.66);continue}
        b.place(u,.28,v,angle+(rand()-.5)*.244);
        booth(Math.floor(rand()*shops.length),Math.floor(rand()*covers.length));
        if(rand()<.66){
          const pos=b.transform(-.1,0,-3.91-rand()*.8);
          const back=rand();
          if(back<.21)plant(pos[0],pos[2],5.24+rand()*6.21);
          else if(back<.41)cart(b,pos[0],pos[2],angle+1.41+rand()*.23,rand);
          else{
            for(let j=0;j<3;j++){
              const x=rand()*2-1,z=-j*.81-2.28;
              if(rand()<.41)jar(x,0,z,.297+rand()*.27,0x7a5336);
              else b.box(x,0,z,.74+rand()*.74,.67+rand()*.61,.73,
                rand()<.5?0x714a2c:0xa37244,3);
            }
          }
        }
      }
    }
    if(Math.min(w,d)>55){
      for(const s of [-1,1])for(const k of [-1,1]){
        const u=x+s*9.77,v=z+k*9.77;
        b.place(u,.273,v,Math.atan2(-s,-k));
        b.post(0,0,0,.26,5.24,timber,7,.146,3);
        b.post(0,5.18,0,.24,.27,0xb78e52,7,.065);
        b.box(0,4.83,0,2.19,.148,.196,bark,3);
        for(const j of [-1,1])lantern(b,j*.853,4.31,0,.359);
        b.post(0,0,0,.57,.34,0x9a8a76,8,.44,1);
      }
      // Each line spans a pair of the existing poles. Leave cart
      // clearance beneath the lowest tassel at the centre of the span.
      for(const axis of [0,1])for(const side of [-1,1]){
        b.place(x,.273,z,axis*pi*.5);
        const point=f=>[(2*f-1)*9.77,5.14-3.06*f*(1.-f),side*9.77];
        for(let j=0;j<12;j++){
          const a=point(j/12);
          b.beam(a,point((j+1)/12),.023,0x754d2b);
          if(j%2===1){
            const r=j%4===1?.268:.206;
            lantern(b,a[0],a[1]-2.53*r,a[2],r);
          }
        }
      }
    }
  }
  function woodTone(q){return q%2?0x715233:0x624934}
  root.HanQuarter={draw,kinds,cart,cartWheels,axle,drawbar,well,store,fair};

})(window);
