// SPDX-License-Identifier: MPL-2.0
/* Survey anchors are geographical. The occupied footprint, architecture
 * and trade districts are period-inspired reconstructions for play. */
(function(root){
  'use strict';
  const sites={
    楼兰:['烽燧台','北道仓','罗布泊驼市','屯田井院','beacon','汉简、粮袋和驮队在驿院交接。东南的阳关道和北去交河的驿道在此分开。'],
    交河:['河洲台堡','台地仓','车师马市','陶坯场','beacon','两河之间的台地决定了城郭的狭长形状。顺长街北行，台堡可望见远处的天山。'],
    龟兹:['龟兹王庭','北道粮仓','乐舞市','绿洲佛塔','court','天山南麓的绿洲城，王庭与商市隔街相望。经楼兰或交河均可东归河西。'],
    于阗:['玉河佛塔','南道仓','白玉市','琢玉院','stupa','玉河出山后流入绿洲。驮队沿沙漠南缘往来于楼兰与疏勒之间。'],
    疏勒:['葱岭望台','关前仓','盘橐马市','行商院','beacon','南北两道在此会合。驮队换马补粮，西越葱岭后分赴粟特与大夏。'],
    撒马尔罕:['粟特高台','河谷粮仓','粟特锦市','商队客院','court','以阿弗拉西阿卜遗址为中心，城内设高台、商院和锦市，西路沿河谷通往布哈拉。'],
    布哈拉:['绿洲堡台','粟麦仓','染布市','织染院','beacon','城郭置于绿洲水网之间，西出荒漠可达木鹿，东行通往撒马尔罕。'],
    木鹿:['绿洲大院','西道仓','木鹿驼市','商团客院','court','以古梅尔夫的绿洲城址为参照。东接粟特和大夏，向西沿山前可入安息。'],
    巴克特拉:['大夏列柱厅','北山仓','大夏马市','山口客院','portico','兴都库什山北的平原城。商旅在此集结，再翻越山道前往迦毕试。'],
    迦毕试:['山麓佛塔','山道仓','贝格拉姆市','象牙工坊','stupa','参照贝格拉姆一带古城和山间商路，在谷地布置商院、仓场和象牙作坊。'],
    富楼沙:['贵霜大塔','河谷粮仓','犍陀罗市','石雕院','stupa','以白沙瓦谷地表现贵霜王庭所在。佛塔的层台与栏楯取犍陀罗建筑意象，塔高为场景推演。'],
    呾叉始罗:['西尔苏克塔院','山口仓','印度河市','片岩工坊','stupa','城址取塔克西拉古城群中的西尔苏克一带。石砌塔基与工坊夹道，西去可达富楼沙。'],
    秣菟罗:['红砂岩塔院','亚穆纳河仓','锦棉市','红石雕坊','stupa','以马图拉一带的红砂岩表现塔门与围栏。南下沿商路可抵毗提舍和乌阇衍那。'],
    曲女城:['恒河木构大厅','河滩谷仓','香料市','织作院','wood','取恒河平原的古城聚落。高台上建木构大厅，低处设谷仓和晒布场。'],
    憍赏弥:['渡津塔院','津仓','亚穆纳渡市','陶器工场','stupa','平原渡口连接南北商道，仓场面向渡市，城中以砖石塔院为地标。'],
    波罗奈:['迦尸会堂','渡口仓','细布市','蓝染院','wood','取恒河沿岸的古城一带，重点表现织工和布商的院落，街旁设成列的染缸。'],
    华氏城:['摩揭陀柱厅','东河大仓','恒河舟市','木作场','wood','取今巴特那附近的长形城址，以高基柱厅与木构防线表现平原大城。'],
    毗提舍:['桑奇式塔门','坡地仓','南道市','石栏工场','stupa','以城郊桑奇大塔的覆钵、围栏与四向塔门为造型参考，将其缩置于城中供近观。'],
    乌阇衍那:['高原商议厅','西道仓','珠玉市','串珠坊','wood','城在高原商路交点。南可赴德干，东经毗提舍进入恒河诸城。'],
    波坦:['德干大会堂','南河仓','棉布市','南道染院','wood','以派坦一带表现德干河谷市镇，南货在此分拨，北上可从两条道路进入高原。'],
    百门城:['古道堡台','驼队仓','百门马市','驿旅院','beacon','采用达姆甘西南的候选位置。东来商队离开木鹿后，经此进入山前道路。'],
    拉伽:['山前拱厅','山道仓','雷伊马市','陶土院','iwan','厄尔布尔士山南的道路经过雷伊绿洲，西去可抵米底山地。'],
    埃克巴坦那:['米底山宫','高地仓','山马市','铸作坊','court','取今哈马丹山麓一带，以高台内院表现山地王城。西去河谷，南下苏萨。'],
    苏萨:['苏萨柱院','平原仓','双河市','釉砖院','portico','取舒什古城群一带，在平原与山地的交界复原商市和列柱庭院。'],
    泰西封:['安息王庭','底格里斯仓','双河驼市','王庭织院','iwan','以底格里斯河畔的安息王庭为中心。券顶敞厅参考安息时期建筑，不采用后世萨珊大拱门的尺度。'],
    哈特拉:['日神拱殿','荒原仓','日神市','石作院','iwan','参照哈特拉厚重的石砌拱厅与塔堡，外围筑防墙，从两条西道通往叙利亚。'],
    埃德萨:['边城列柱厅','边军仓','马具市','织锦院','portico','山麓边城连接安条克、帕尔米拉和哈特拉。城中设军仓和马具市。'],
    安条克:['奥龙特斯柱廊','河口仓','叙利亚市','玻璃工场','portico','依奥龙特斯河谷设城，长柱廊通向阶梯高台。南路入大马士革，东路出荒漠。'],
    帕尔米拉:['绿洲大柱廊','商旅仓','香料驼市','商队客院','portico','取巴尔米拉遗址一带。横穿荒漠的商旅在柱廊旁交易，在棕榈树下歇脚。'],
    大马士革:['古塔柱庭','绿洲仓','果品市','铜作院','portico','山下绿洲供养果园和商市。向北通安条克，沿南路可往佩特拉。'],
    佩特拉:['玫瑰石柱殿','峡谷仓','乳香市','蓄水院','rock','以当地赭红砂岩和雕凿式柱面表现山城。峡谷间设蓄水院，北路接大马士革。']
  };
  function plan(t){
    const entry=sites[t.name];
    if(!entry)return;
    const [hall,store,bazaar,craft,role,note]=entry;
    const s=t.id%2?1:-1,n=t.kind==='tarim'?.411:.458;
    return {western:true,note,corners:[[n,.437],[.443,n],[.468,.424],[n,.456]],
      gates:[[0],[0],[0],[0]],districts:[
        [-s*.19,-.207,.268,.26,'office',hall,role],
        [s*.21,-.201,.21,.2,'granary',store,'store'],
        [-s*.213,.19,.237,.19,'market',bazaar,'market'],
        [s*.18,.2,.199,.214,'craft',craft,/染|织|锦/.test(craft)?'dye':craft.includes('塔')?'stupa':/井|蓄水/.test(craft)?'well':'yard']
      ]};
  }
  const first=13,flat=13,loft=14,indian=15,tile=16,last=16;
  const south=t=>t.kind==='ganges'||t.kind==='gandhara';
  function household(t,rng){
    const k=rng();
    if(t.kind==='ganges'&&k<.73)return indian;
    if(t.kind==='levant'&&k<.54)return tile;
    if(t.kind==='gandhara'&&k<.38)return indian;
    return k>.72?loft:flat;
  }
  function village(t,x,z,r,rand,home,tree,smoke){
    const height=3.8+rand()*1.3;
    home(x,z-6.2*r,15*r,7*r,height,household(t,rand));
    for(const s of [-1,1]){
      if(rand()<.71)home(x+s*8.09*r,z+2.4*r,10*r,5.27*r,height*.8,household(t,rand),-s*Math.PI/2);
      else if(south(t)||rand()<.22)tree(x+s*7.6*r,z+r,4.4+rand()*5);
    }
    if(rand()<.49)home(x,z+8.95*r,12*r,4.3*r,height*.71,household(t,rand),Math.PI);
    if(rand()<.02)smoke.push([x+3*r,height,z-6.2*r]);
  }
  const wood=0x714025,dark=0x402c23,sand=0xc69a67,stone=0xe0bc88,red=0xa65737,ivory=0xe9d6ac;
  const cloth=[0x984637,0xc2893f,0x355d65,0xbd8640,0xa04a30,0xd7bf8d];
  function dwelling(b,kind,detail){
    const pitched=kind===tile||kind===indian,h=pitched?3.42:4.02;
    const tint=kind===tile?ivory:kind===flat?0xc29768:0xd4ad7f;
    b.box(0,-.23,0,13.28,h+.23,6.4,tint,4);
    if(pitched){
      const rise=kind===tile?1.63:2.11;
      for(const s of [-1,1]){
        b.tri([s*6.64,h,-3.2],[s*6.64,h,3.2],[s*6.64,h+rise,0],tint,4);
        b.quad([-7,h-.25,s*3.87],[7,h-.25,s*3.87],[7,h+rise,0],[-7,h+rise,0],
          kind===tile?0xa95537:0xaf773e,kind===tile?0:13);
      }
      b.box(0,h+rise-.06,0,14.3,.24,.27,kind===tile?red:wood,3);
    }else{
      b.box(0,h,0,13.83,.29,6.84,0xae835c,10);
      if(kind===loft)b.box(-2.14,h+.29,-.31,7.6,2.81,5.28,tint,4);
      if(detail)for(const s of [-1,1]){
        b.box(0,h+.28,s*3.15,13.32,.58,.22,tint,4);
        b.box(s*6.52,h+.28,0,.22,.58,6.34,tint,4);
      }
    }
    if(!detail)return;
    for(const s of [-1,1]){
      for(const x of [-4.67,-2.55,2.55,4.67]){
        b.box(x,1.69,s*3.2,.86,1.09,.12,dark,3);
        b.box(x,1.63,s*3.28,1.08,.14,.32,wood,3);
      }
      b.box(0,0,s*3.2,1.59,2.54,.14,dark,3);
      b.box(0,2.47,s*3.21,2.12,.23,.41,wood,3);
      if(!pitched)for(let i=-5;i<=5;i++)b.box(i*1.19,h-.25,s*3.35,.18,.19,.52,wood,3);
    }
    if(kind===loft){
      b.box(-2.14,h+3.1,-.31,8,.33,5.64,stone,10);
      for(let i=-2;i<=2;i++)b.box(-2.14+i*1.28,h+1.3,2.33,.64,1.18,.15,dark,3);
    }
  }
  const pi=Math.PI;
  function palette(t){
    if(t.kind==='gandhara')return [0xa7a39a,0xd2c7ac,0x73695c];
    if(t.kind==='ganges')return [0xb86c45,0xe5c69a,0x943e24];
    if(t.name==='佩特拉')return [0xbf7053,0xe1a079,0x94503c];
    if(t.kind==='levant'||t.name==='哈特拉')return [0xc4ab86,0xead6af,0x906749];
    return [0xbc8c57,0xe0bd8e,0x915933];
  }
  function stairs(b,z,w,rise,steps,c){
    for(let j=0;j<steps;j++)b.box(0,.23,z+(steps-j-.5)*.52,w,(j+1)*rise/steps,.55,c,9);
  }
  function column(b,x,y,z,h,c,r=.65){
    b.box(x,y,z,2.91*r,.31,2.91*r,c,9);
    b.post(x,y+.31,z,1.3*r,.23,c,12,1.11*r,9);
    b.post(x,y+.54,z,r,h-1.38,c,12,.81*r,9);
    b.post(x,y+h-.87,z,.88*r,.54,c,12,1.34*r,9);
    b.box(x,y+h-.33,z,r*3,.33,r*3,c,9);
  }
  // Four stone gateways enclose the hemispherical mound. Leave an
  // uninterrupted circumambulatory path between the drum and the railing.
  function stupa(b,t){
    const [base,light,trim]=palette(t),tier=t.kind==='gandhara';
    b.post(0,.24,0,21,.38,light,48,21,9);
    if(tier){
      for(let j=0;j<4;j++)b.box(0,.58+j*.78,0,26-j,.8,26-j,base,9);
      stairs(b,13,7,3.36,14,light);
    }
    const y=tier?3.7:.6;
    b.post(0,y,0,11.86,3.62,base,48,11.68,9);
    for(const j of [0,.5,3.16,3.68])b.post(0,y+j,0,12,.27,light,48,12,9);
    const r=11.42;
    for(let j=0;j<16;j++){
      const a=j*pi/32,d=(j+1)*pi/32;
      b.post(0,y+3.92+r*Math.sin(a),0,r*Math.cos(a),r*(Math.sin(d)-Math.sin(a)),
        tier?ivory:light,48,r*Math.cos(d),4);
    }
    const top=y+15.16;
    b.box(0,top,0,5.1,.59,5.1,base,9);
    for(let i=-2;i<=2;i++)for(const s of [-1,1]){
      b.box(i,top+.55,2*s,.21,1.49,.21,trim,9);
      if(Math.abs(i)<2)b.box(2*s,top+.55,i,.21,1.49,.21,trim,9);
    }
    for(const j of [1.09,1.86])for(const s of [-1,1]){
      b.box(0,top+j,2*s,4.6,.24,.21,base,9);
      b.box(2*s,top+j,0,.21,.24,4.6,base,9);
    }
    b.post(0,top,0,.22,tier?10:7.7,wood,9,.11,3);
    for(let j=0;j<(tier?5:3);j++){
      const radius=2.62-j*.41;
      b.post(0,top+3+j*1.39,0,radius,.21,trim,24,radius,9);
      b.post(0,top+3.21+j*1.39,0,radius,.5,0xd7aa59,24,.19,9);
    }
    for(let side=0;side<4;side++){
      const at=u=>[Math.sin(u)*19,Math.cos(u)*19];
      for(let i=0;i<=18;i++){
        const a=(side+.095+.81*i/18)*pi/2,[x,z]=at(a);
        b.post(x,.6,z,.26,2.13,base,6,.25,9);
        if(i===18)continue;
        const [u,v]=at(a+.81*pi/36);
        for(const h of [1.21,1.85,2.58])b.beam([x,h,z],[u,h,v],.132,h>2?trim:base,9);
      }
      const a=side*pi/2,x=Math.sin(a),z=Math.cos(a);
      for(const s of [-1,1]){
        const u=20*x+z*s*2.55,v=20*z-x*s*2.55;
        b.box(u,.23,v,1.05,7.33,1.05,base,9);
        b.box(u,6.74,v,1.36,.43,1.36,trim,9);
        b.post(u,7.56,v,.85,.79,light,8,.48,9);
      }
      for(let j=0;j<3;j++){
        const h=8.17+j*1.13,q=5.28-j*.37;
        b.beam([20*x+q*z,h,20*z-q*x],[20*x-q*z,h,20*z+q*x],.37,base,9);
        for(let i=-2;i<=2;i++)b.box(20*x+z*i*1.27,h+.31,20*z-x*i*1.27,.41,.53,.41,trim,9);
        for(const k of [-1,1])b.post(20*x+k*q*z,h-.27,20*z-k*q*x,.45,1.03,base,10,.32,9);
      }
    }
  }
  function sandstone(b){
    // Weathered strata around a recessed facade. The same vertices are
    // reused along course boundaries to keep the outcrop continuous.
    const beds=[0xb77351,0xc17a54,0xb06a4b,0xa36447,0xbe7759,0xba7854,0xd68f65];
    const point=(i,j)=>{
      const u=i/32,v=j/27;
      const x=26*u*(1-.09*v**4)+.5*Math.sin(5*v+11*u);
      const split=1.52*Math.sin(13*u)+.83*Math.cos(28*u)+.37*Math.sin(91*u);
      const y=v*(25+6*u*u+1.55*Math.cos(11*u)+.98*Math.sin(17*u)+split*.76)+
        .39*Math.sin(u*6+j*.39)+.57*Math.sin(2*u);
      const z=-9.17+11*u*u+split+1.68*Math.sin(21*u+v*.93)+.29*Math.sin(j*3.8)+
        Math.cos(v*15+u*4)*.48-4.92*v**6+2.25*Math.exp(-v*12);
      return [x,y,z];
    };
    for(let i=-32;i<32;i++){
      for(let j=0;j<27;j++){
        const tint=beds[(j*5+Math.floor(j/7))%beds.length];
        const a=point(i,j),v=point(i+1,j),u=point(i+1,j+1),w=point(i,j+1);
        b.tri(a,v,u,tint,10);
        b.tri(a,u,w,tint,10);
        if(j===26)b.quad(w,u,[u[0],u[1]-.52,-23],[w[0],w[1]-.52,-23],0xbc7753,10);
        if(j===0)b.quad(a,v,[v[0],0,v[2]+.36],[a[0],0,a[2]+.36],tint,10);
      }
      const a=point(i,27),v=point(i+1,27);
      b.quad([a[0],a[1]-.52,-23],[v[0],v[1]-.52,-23],[v[0],0,-23],[a[0],0,-23],0xaa654b,10);
    }
    for(const i of [-32,32])for(let j=0;j<27;j++){
      const a=point(i,j),v=point(i,j+1);
      b.quad(a,v,[v[0],v[1],-23],[a[0],a[1],-23],beds[j%7],10);
    }
  }
  function portico(b,t,role){
    const [c,light,trim]=palette(t),timber=role==='wood',rock=role==='rock';
    const shade=timber?wood:trim;
    for(let i=0;i<4;i++)b.box(0,.22+i*.44,-6,37-i*.8,.48,24-i*.8,c,9);
    stairs(b,6,17,1.84,9,light);
    if(rock)sandstone(b);
    b.box(0,2,-9,27,8.85,10,light,4);
    for(const x of [-9,0,9]){
      b.box(x,2,-4,3.7,6.15,.3,dark,3);
      b.box(x,8,-4,4.5,.51,.63,shade,9);
    }
    for(let i=-4;i<=4;i++)for(const z of [-1.3,3.94]){
      const x=i*3.65;
      if(timber){
        b.post(x,2,z,.53,9,wood,12,.47,3);
        b.box(x,10.26,z,1.85,.63,1.11,red,3);
        b.box(x,9.7,z,1.22,.57,.89,0xc2893d,3);
      }else column(b,x,2,z,8.84,light);
    }
    for(const y of [10.84,11.78])b.box(0,y,-6,32.7,.43,22.37,c,9);
    b.box(0,11.27,-6,32,.54,21.83,shade,3);
    if(timber){
      // A timber hall with a barrel roof and exposed ribs at the gable.
      for(let i=0;i<18;i++){
        const angle=i*pi/18,next=(i+1)*pi/18;
        const point=(a,z)=>[17*Math.cos(a),12+7.5*Math.sin(a),z];
        b.quad(point(angle,-18),point(next,-18),point(next,6.4),point(angle,6.4),0xad6c38,13);
        b.tri(point(angle,6.2),point(next,6.2),[0,12,6.2],wood,3);
        for(let j=0;j<7;j++)b.beam(point(angle,6.48-j*4.03),point(next,6.48-j*4.03),.14,red,3);
        b.beam([0,12,6.32],point(angle,6.32),.115,sand,3);
      }
    }else{
      if(rock){
        b.box(0,12,-6.85,27,8,8,trim,9);
        b.box(0,12,-2.46,26,.77,8.93,c,9);
        b.post(0,12.5,-.52,3.43,7.33,c,16,3.42,9);
        for(let j=-3;j<=3;j++){
          const angle=j*pi/6;
          column(b,3.84*Math.sin(angle),12.52,-.52+3.84*Math.cos(angle),7.37,light,.41);
        }
        b.post(0,19.86,-.52,4.48,.69,light,24,4.48,9);
        b.post(0,20.55,-.52,4.19,2.89,c,24,.45,9);
        b.post(0,23.44,-.52,.78,1.42,light,12,.33,9);
        for(const s of [-1,1]){
          for(let j=0;j<3;j++)column(b,s*(7+j*2.91),12.65,.32,7.13,light,.42);
          b.box(s*9.82,19.74,-2,7.7,.61,6.59,c,9);
          b.tri([s*13.5,20.32,1.2],[s*5.98,20.32,1.2],[s*5.98,22.88,1.2],c,9);
          b.beam([s*13.5,20.4,1.24],[s*5.98,22.98,1.24],.19,light,9);
        }
      }
      b.tri([-16,12.1,5],[16,12.1,5],[0,16.66,5],c,9);
      b.post(0,12.7,5.05,.66,1.7,light,9,.48,9);
      for(const s of [-1,1]){
        b.quad([0,16.6,5.3],[16.6*s,12,5.3],[16.6*s,12,-17],[0,16.6,-17],rock?trim:red,9);
        b.beam([0,16.6,5.3],[16.6*s,12,5.3],.35,light,9);
        b.post(s*15,12.18,5,.48,1.48,light,9,.17,9);
      }
    }
    for(const s of [-1,1]){
      b.box(s*13.5,.25,17,2.7,.53,23,c,9);
      for(let i=0;i<6;i++)column(b,s*13.5,.78,7.4+i*4.09,7,light,.49);
      b.box(s*13.5,7.78,17.57,1.84,.86,22.16,c,9);
      b.box(s*13.5,8.64,17.57,2.27,.33,22.51,light,9);
    }
  }
  // A brick barrel vault open at the front, with a recessed back wall.
  function vault(b,x,y,z,r,h,d,c,trim){
    b.box(x,y,z-d/2,2*r,h+r,1,c,4);
    b.box(x,y,z-d/2+.52,r*1.24,h*.91,.12,dark,3);
    for(const s of [-1,1]){
      b.box(x+s*(r+.38),y,z,.81,h,d,trim,9);
      b.box(x+s*(r+.39),y+h-.32,z,.97,.33,d+.44,c,9);
    }
    const n=20;
    for(let i=0;i<n;i++){
      const pt=(j,u,w)=>[x+Math.cos(j*pi/n)*u,y+h+Math.sin(j*pi/n)*u,z+w];
      const f=d*.5;
      b.quad(pt(i,r,f),pt(i+1,r,f),pt(i+1,r,-f),pt(i,r,-f),trim,9);
      b.quad(pt(i,r,f+.06),pt(i+1,r,f+.06),pt(i+1,r+.89,f+.06),pt(i,r+.89,f+.06),i%2?c:stone,9);
      const a=pt(i,r+.86,f),v=pt(i+1,r+.86,f),top=y+h+r+1.46;
      b.quad(a,v,[v[0],top,a[2]],[a[0],top,a[2]],c,9);
    }
    b.box(x,y+h+r+1.41,z,2*r+1.89,.54,d+.24,c,9);
  }
  function court(b,t,role){
    const [c,light,trim]=palette(t),vaulted=role==='iwan';
    b.box(0,.21,-4,43,1.29,26,c,9,.98);
    stairs(b,9,15,1.28,6,light);
    if(vaulted){
      vault(b,0,1.5,-5,7.58,9.6,20,c,trim);
      for(const s of [-1,1]){
        b.box(s*14.29,1.5,-7.7,11.8,11.5,15.34,c,9);
        for(const i of [10.48,14.28,18.08]){
          vault(b,s*i,1.5,2.1,1.49,4.53,4.44,light,trim);
          b.box(s*i,9.74,.08,1.4,1.98,.37,dark,3);
        }
        b.box(s*8.54,1.4,-5,1.24,19.11,20.34,c,9);
        b.box(s*8.54,20.51,-5,1.48,.54,20.6,light,9);
        for(const y of [2.16,5.37,10.84,13.2,17.61,19.83])
          b.box(s*8.54,y,-5,1.52,.26,20.58,light,9);
        for(const i of [10.48,14.28,18.08]){
          b.box(s*i,11.68,.24,1.93,.29,.54,light,9);
          b.box(s*i,9.43,.24,1.93,.29,.54,light,9);
          for(const u of [-1,1])b.box(s*i+u*.82,9.58,.15,.19,2.14,.36,light,9);
        }
        b.box(s*14.27,12.87,-7.38,12.22,.66,16.62,light,9);
      }
      for(let i=-4;i<=4;i++)b.box(i*1.81,20.5,4.7,.83,1.14,.79,light,9);
      b.box(0,20.03,5.19,16.6,.48,.51,light,9);
      b.box(0,1.52,-3,5.3,.1,20.85,0x953f31,4);
      for(const s of [-1,1])b.box(s*2.33,1.62,-3,.18,.04,20.85,0xc69b54,4);
    }else{
      for(let j=0;j<3;j++){
        const w=38-j*8,d=21-j*3,y=1.46+j*5.2;
        b.box(0,y,-6,w,5.26,d,c,4,.95);
        b.box(0,y+5,-6,w+.43,.5,d+.49,light,9);
        for(let i=-3;i<=3;i++){
          b.box(i*w/8,y+.26,d/2-6,1.41,3.22,.31,dark,3);
          b.box(i*w/8,y+3.24,d/2-6,1.89,.32,.69,trim,3);
        }
      }
      for(const s of [-1,1])b.post(s*18,1.48,3.35,3.06,11.6,c,8,2.57,9);
      if(role==='beacon'){
        for(const i of [-1,1])for(const j of [-1,1])b.box(i*5.35,17,-6+j*3.5,.61,5.16,.61,wood,3);
        b.box(0,22,-6,14,.62,9.38,trim,3);
        b.post(0,17,-6,1.74,1.84,0x583d2c,8,2.12,9);
      }
    }
    for(const s of [-1,1]){
      b.box(15*s,.29,12.8,2.16,1,2.16,light,9);
      b.post(15*s,1.28,12.8,.24,10.6,wood,8,.17,3);
      b.box(15*s,6.6,12.8,2.3,4.74,.11,s>0?red:0x325e6b,4);
      for(const y of [6.8,10.91])b.box(15*s,y,12.8,2.36,.25,.14,0xe0aa4d,4);
    }
  }
  function market(b,t,role){
    const dye=role==='dye',store=role==='store';
    if(role==='well'){
      for(let j=0;j<4;j++)b.post(0,.27+j*.28,0,8.18-j*.36,.31,sand,24,8.18-j*.36,9);
      b.post(0,1.39,0,6.5,.04,0x407875,24);
    }
    for(const s of [-1,1])for(let i=-2;i<=2;i++){
      const x=i*8.74,z=s*(role==='well'?13:9.87);
      const tint=store?0xb09765:cloth[(i+3+s+t.id)%cloth.length];
      for(const u of [-1,1])for(const v of [-1,1])b.post(x+u*3.66,.27,z+v*2.82,.143,4.1,wood,6,.12,3);
      for(const v of [-1,1]){
        const h=4.32;
        b.quad([x-4.13,h,z+v*3.39],[x+4.13,h,z+v*3.39],[x+4.13,h+1.11,z],[x-4.13,h+1.11,z],tint,store?13:4);
        b.box(x,3.78,z+v*3.4,8.26,.57,.11,tint,4);
        if(!store)for(let j=-4;j<=4;j++)b.box(x+j*.94,3.73,z+v*3.43,.29,.62,.13,ivory,4);
      }
      if(role==='market')continue; // Staffed tables below.
      if(dye)b.box(x,1.03,z+2.54*s,6.9,3.17,.11,tint,4);
      else b.box(x,.28,z,6.67,.81,3.9,wood,3);
      for(let j=-2;j<=2;j++){
        const u=x+j*1.25,y=dye?.27:1.09;
        if(store||role==='yard'){
          for(let k=0;k<3;k++)b.box(u,y+k*.86,z,1.2,.83,3.22,k===2?sand:0x936337,3);
        }else{
          b.post(u,y,z,.47,.8,0x9a5234,9,.57,4);
          b.post(u,y+.8,z,.57,.56,0xb9794d,9,dye?.54:.24,4);
          b.post(u,y+1.36,z,dye?.47:.18,.04,dye?tint:dark,9);
          if(!dye)for(let k=0;k<3;k++)b.box(u,y+k*.18,z-s*1.12,1.13,.174,.75,cloth[(j+2+k)%6],4);
        }
      }
    }
  }
  function palm(b,x,z,h){
    b.place(x,.24,z,0,h/10);
    b.post(0,0,0,.38,9.71,0x765036,7,.24,3);
    for(let i=0;i<15;i++){
      const a=i*2.4,j=i%3,c=[0x4d5d31,0x70803b,0x596f2b][j];
      const point=(v,w=0,drop=0)=>{
        const r=v*(4.42-.77*j),y=9.48+v*(4.45+j*1.83)-v*v*6.33-drop;
        return [Math.cos(a)*r+Math.sin(a)*w,y,Math.sin(a)*r-Math.cos(a)*w];
      };
      for(let k=0;k<11;k++){
        const v=k/11,u=v+1/11,reach=.07+.66*Math.sin(pi*v);
        b.beam(point(v),point(u),.047,0x666229,3);
        for(const s of [-1,1]){
          const tip=point(u+.079,s*reach,reach*.68);
          b.tri(point(v),point(u),tip,c);
          b.tri(point(v),point(u+.043,s*reach*.84,reach*.61),tip,c);
        }
      }
    }
  }
  function precincts(b,p,t,tree,home,smoke,flag,rand){
    const [c,light]=palette(t);
    for(const a of p.districts){
      const {x,z,w,d,role}=a,primary=a.id===0;
      const scale=Math.min(primary?1.65:1.23,w/75,d/73);
      b.place(x,0,z);
      b.box(0,.16,0,w,.11,d,primary?0xbf9f77:0xaf8d65,10);
      for(const s of [-1,1])for(const side of [-1,1]){
        b.box((w/4+2.2)*side,.28,s*d*.49,w*.5-4.4,2.3,1,c,4);
        b.box(s*w*.49,.28,(d/4+2.2)*side,1,2.3,d*.5-4.4,c,4);
      }
      b.place(x,0,z,0,scale);
      if(role==='stupa')stupa(b,t);
      else if(['portico','wood','rock'].includes(role))portico(b,t,role);
      else if(primary)court(b,t,role);
      else{
        market(b,t,role);
        if(role==='market')HanQuarter.rowCounters(b,a,t,p);
      }
      // Keep a clear axial approach. Beyond the central plaza, yards and
      // trees fill the varying lot sizes without scaling up domestic doors.
      const dx=primary?29:27,dz=primary?31:22;
      for(const s of [-1,1])for(const j of [-1,1]){
        const u=x+s*dx*scale,v=z+j*(dz-2)*scale;
        if(t.kind==='tarim'||t.kind==='sogdia')tree(u,v,10*scale);
        else palm(b,u,v,(9+rand()*4)*scale);
      }
      for(let u=-w*.5+12;u<w*.5-11;u+=18)for(let v=-d*.5+9;v<d*.5-8;v+=13){
        if(Math.abs(u)<13||Math.abs(v)<10||(Math.abs(u)<dx*scale+10&&Math.abs(v)<dz*scale+8))continue;
        if(rand()<.63)home(x+u,z+v,12+rand()*3,8,4+rand()*2,household(t,rand),v<0?0:pi,.31);
        else if(rand()<.68)tree(x+u,z+v,5+rand()*6);
      }
      if(primary){
        b.place(x,0,z,0,scale);
        for(const s of [-1,1]){
          b.box(7*s,.3,26,1.4,.68,1.4,light,9);
          b.post(7*s,.98,26,.17,8,wood,6,.097,3);
          flag(b,7*s,8.93,26,1.98*scale,3.14*scale);
        }
      }
    }
  }
  function rampart(b,p,t,flag,rand,far=false){
    const [c,light,trim]=palette(t);
    const h=t.kind==='tarim'?6.77:t.name==='哈特拉'?12.6:8.8;
    for(const {a,b:end} of p.walls){
      const dx=end[0]-a[0],dz=end[1]-a[1],len=Math.hypot(dx,dz);
      const gate=point=>p.gates.some(g=>point[0]===g.x&&point[1]===g.z)?5:0;
      const start=gate(a),width=len-start-gate(end);
      if(width<1)continue;
      const u=(start+width/2)/len;
      b.place(a[0]+u*dx,0,a[1]+u*dz,-Math.atan2(dz,dx));
      b.box(0,-.62,0,width+.6,h+.62,8.33,c,9);
      b.box(0,h,0,width+.27,.82,8.73,light,9);
      const n=Math.ceil(width/54);
      for(let i=0;i<n;i++){
        const x=((i+.5)/n-.5)*width;
        if(south(t)||t.kind==='parthia'){
          b.post(x,-.41,0,7.14,h+4,c,12,6.12,9);
          b.post(x,h+3.58,0,6.42,.61,light,12,6.43,9);
        }else{
          b.box(x,-.4,0,13.25,h+4.3,12.83,c,9,.92);
          b.box(x,h+3.9,0,12.69,.72,12.62,light,9);
        }
      }
      if(far)continue;
      const count=Math.ceil(width/3.56);
      for(let i=0;i<count;i++)b.box(width*((i+.5)/count-.5),h+.81,0,1.89,1.55,7.83,c,9);
    }
    for(const g of p.gates){
      b.place(g.x,0,g.z,g.angle);
      for(const s of [-1,1]){
        b.box(s*10.26,-.4,0,11.3,h+7.76,14.4,c,9,.94);
        b.box(s*10.26,h+7.36,0,11.15,.67,14.13,light,9);
        if(!far){
          for(let i=-2;i<=2;i++){
            b.box(s*10.26+i*2.1,h+8,6,1.14,1.36,1.98,trim,9);
            b.box(s*10.26+i*1.71,h+2.43,6.99,.44,2.24,.31,dark,3);
          }
          b.box(s*10.26,h+8,0,.24,6.6,.24,wood,3);
          flag(b,s*10.26,h+14.55,0,2.34,3.62);
        }
      }
      b.box(0,7.88,0,10.54,h-3.4,9.1,c,9,1,true);
      if(!far)for(let j=-3;j<=3;j++)b.box(j*1.38,8.73,4.55,.32,1.28,.24,dark,9);
      b.box(0,7.48,0,10.68,.52,9.84,trim,3);
      b.box(0,h+4.41,0,11,.68,9.78,light,9);
    }
  }
  const api={plan,first,last,household,village,dwelling,precincts,rampart};
  if(typeof module!=='undefined')module.exports=api;
  root.HanWestern=api;
})(globalThis);
