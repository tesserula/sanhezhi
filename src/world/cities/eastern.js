// SPDX-License-Identifier: MPL-2.0
/* East coast, Samhan and late Yayoi settlements. The first enclosure is
 * the public gathering place. The other three lots follow the local economy.
 * Only the centres are georeferenced. Footprints and buildings are conjectural. */
(function(root){
  'use strict';
  const sites={
    沃沮:[0,'谷地大会屋','谷仓','鱼盐场','麻布作坊',
      '取咸兴平原一带作东沃沮聚落。低矮的草顶长屋依木栅而建，院中晒鱼、积谷，谷地开向东海。'],
    不耐:[0,'不耐侯庭','山谷粮仓','海滨市','织麻场',
      '东濊诸邑散布在山海之间。不耐的具体位置有争议，这里采用江陵一带的说法，沿山脚设木围与望台。'],
    伯济:[9,'汉水大屋','河谷仓','汉水市','制陶场',
      '以汉江南岸风纳土城附近表现马韩伯济国。突出长形土垒和河谷市集，未将后世城墙的完整规模前推到汉末。'],
    目支:[0,'辰王议场','稻粟仓','诸邑会市','苏涂祭场',
      '目支国所在尚无定论，本图暂取天安稷山一带。议场外另辟苏涂，以高木悬铃鼓，四方聚落在此会市。'],
    斯卢:[0,'斯卢大屋','六部谷仓','盆地集市','陶工场',
      '取庆州盆地表现辰韩斯卢国。土围内聚集低檐草屋和烧陶作坊，沿谷道向南可达狗邪。'],
    狗邪:[0,'津市大会屋','海运仓','铁市','冶铁场',
      '弁韩狗邪国取今金海一带。铁料成束，炉火与海市相邻。从南面的津口渡海，经对马、一支通往北九州。'],
    对马:[0,'海峡望楼','渡海仓','鱼贝市','晒鱼架',
      '以对马岛南部的山湾作海峡津口。可耕地少，栅内布置望楼、渔具和储货的高床仓，渡船北通狗邪、南至一支。'],
    一支:[8,'原之辻大屋','津仓','舟货市','渔具场',
      '参照壹岐岛原之辻环壕遗址与船着场遗迹。谷地中设仓群和舟货市，往来船只在此等候风向。'],
    末卢:[6,'松浦大屋','松浦仓','滨海市','海产晒场',
      '取唐津平原一带。沿海采捕与平地稻作并存，圈壕内外以木桥相接，东行经丘陵抵达伊都。'],
    伊都:[9,'伊都议殿','高床仓群','使者市','使节客舍',
      '取糸岛平原三云、井原一带。台地上建高架议殿与接待使节的客舍，往来使者由此东赴奴国。'],
    奴国:[7,'须玖大屋','谷物仓群','交换市','铜器工房',
      '以春日须玖冈本遗址群一带表现奴国。聚落间设铸铜场、陶范和储粮仓，围壕外接福冈平原的田地。'],
    吉野里:[12,'北内郭祭殿','南仓群','南集市','内郭望楼',
      '沿用现代遗址名，参照吉野里弥生晚期环壕聚落。南聚民居与仓群，北设高床祭殿、内栅和望楼。']
  };
  function plan(t){
    const item=sites[t.name];
    if(!item)return;
    const [moat,hall,store,market,trade,note]=item;
    const island=t.kind==='yayoi',mirror=t.id%2?1:-1;
    const corners=island?[[.30,.43],[.40,.34],[.32,.46],[.388,.36]]:
      t.name==='伯济'?[[.472,.42],[.451,.48],[.438,.46],[.49,.41]]:
      [[.41,.38],[.377,.457],[.435,.35],[.32,.433]];
    const craft=trade.includes('望楼')?'tower':trade.includes('陶')?'kiln':
      trade.includes('冶铁')||trade.includes('铜')?'forge':trade.includes('祭')?'ritual':
      trade.includes('客舍')?'guest':trade.includes('麻')?'loom':'fish';
    return {moat,note,corners,eastern:true,districts:[
      [-.158*mirror,-.206,.268,.253,'office',hall,t.name==='对马'?'tower':'hall'],
      [.207*mirror,-.162,.224,.209,'granary',store,'store'],
      [-.199*mirror,.184,.227,.181,'market',market,'market'],
      [.176*mirror,.214,.208,.21,craft==='kiln'?'kiln':'craft',trade,craft]
    ]};
  }

  const oak=0x654128,log=0x8b6038,bark=0x452d20,straw=0xbf985b,reed=0x947046;
  // A thick roof of overlapping straw courses, with a short hip or a full
  // ridge. The local UVs let rain streaks run from the ridge down the slope.
  function roof(b,y,w,d,h,tint,hip,detail){
    const l=w/2,r=d/2,peak=y+h,k=l-hip;
    const ridge=0.23;
    for(const s of [-1,1]){
      const a=[-l,y,r*s],q=[l,y,r*s],c=[k,peak,s*ridge],e=[-k,peak,s*ridge];
      b.quad(a,q,c,e,tint,13,w,Math.hypot(r,h));
      b.box(0,y-.31,s*(r-.12),w,.33,.34,reed,13);
      if(hip>.01)b.quad([l*s,y,r],[l*s,y,-r],[k*s,peak,-ridge],[k*s,peak,ridge],tint,13,d,h);
      else b.tri([l*s,y,r],[l*s,y,-r],[l*s,peak,0],log,3);
      if(!detail)continue;
      const ties=h>4?3:2;
      for(let j=1;j<=ties;j++){
        const t=j/(ties+1),half=l-t*hip,z=s*(r*(1-t)+ridge*t);
        b.box(0,y+h*t,z,2*half,.085,.139,0x785534,3);
        if(hip)b.box(half*s,y+h*t,0,.13,.086,Math.abs(z)*2,0x785534,3);
      }
      const n=Math.ceil(k/2.71);
      for(let j=-n;j<=n;j++){
        const x=k*j/n;
        b.beam([x,y-.06,r*s],[x,peak+.07,s*ridge],.052,0x765138,3);
      }
      if(!hip)for(const side of [-1,1]){
        b.beam([l*s,y-.26,r*side],[l*s,peak+h*.22,-side*r*.22],.17,oak,3);
      }
    }
    b.box(0,peak-.1,0,2*k+.39,.37,.66,reed,13);
    if(detail)for(let x=-k+.25;x<k;x+=1.64)b.box(x,peak+.09,0,.18,.25,1.01,oak,3);
  }
  // Four instanced dwelling types share the 14 by 7 metre house envelope.
  const pit=9,longhouse=10,store=11,cottage=12;
  function dwelling(b,kind,detail){
    const raised=kind===store,low=kind===pit;
    const floor=raised?1.94:.07,h=low?.92:raised?2.14:2.37;
    const w=low?11.1:raised?9.87:12.3,d=5.86;
    if(raised){
      for(const x of [-4.18,0,4.18])for(const s of [-1,1]){
        b.box(x,-.23,2.33*s,.41,floor+.25,.41,oak,3);
        if(detail)b.box(x,1.48,2.33*s,1.28,.13,1.18,log,3);
      }
      b.box(0,floor-.23,0,w+.8,.27,d+.47,oak,3);
    }
    b.box(0,floor,0,w,h,d,raised?log:low?0x9a7650:0xc2a575,raised?3:4);
    const y=floor+h;
    roof(b,y,13.9,7.32,low?3.07:raised?2.8:2.27,low?straw:kind===cottage?0xad8859:reed,raised?0:3.1,detail);
    b.box(0,floor,d/2,1.86,low?1.47:h*.9,.128,0x352416,3);
    if(!detail)return;
    for(const s of [-1,1])for(let i=-2;i<=2;i++)if(i||s<0)b.box(i*w*.248,floor,s*d*.501,.137,h,.143,oak,3);
    if(raised){
      for(let i=0;i<7;i++)b.box(0,.19+i*.264,4.47-.2*i,1.29,.14,.28,oak,3);
    }else{
      b.box(0,.08,3.38,2.28,.26,1.87,0x886544,4);
      if(low){
        b.box(0,.13,3.52,1.81,1.36,1.81,bark,3);
        b.box(0,1.42,3.83,2.39,.3,1.86,reed,13);
      }else for(const s of [-1,1]){
        b.box(3.46*s,.88,2.98,1.51,.84,.07,0xb67b36,5);
        for(let i=-2;i<=2;i++)b.box(3.46*s+i*.25,.88,3.03,.079,.85,.08,bark,3);
      }
    }
  }
  function household(t,rng){
    const roll=rng();
    if(t.kind==='yayoi')return roll<.22?store:pit;
    if(t.kind==='haedong')return roll<.7?longhouse:pit;
    return roll<.44?pit:roll<.88?cottage:store;
  }
  function village(t,x,z,r,rand,home,plant,smoke){
    const type=household(t,rand),island=t.kind==='yayoi';
    const w=r*(island?10:13)*(1+rand()*.29),d=r*(island?8.7:7.31),h=(3.9+rand())*r;
    const angle=(rand()-.5)*(island?1.27:.68);
    home(x,z,w,d,h,type,angle);
    if(rand()<.23)home(x+r*6.94,z-r*6.57,5.07*r,4.28*r,3.35*r,island?store:cottage,.25);
    if(rand()<.66)plant(x-r*7.95,z+r*6.27,5+rand()*6.4);
    if(type!==store&&rand()<.058)smoke.push([x,h+.31,z]);
  }

  function ladder(b,z,height,width){
    const steps=Math.ceil(height/.28),length=height*.82;
    for(const s of [-1,1])b.beam([width*.49*s,0,z+length],[width*.49*s,height+.21,z],.12,oak,3);
    for(let k=0;k<steps;k++)b.box(0,height*(k+.5)/steps,z+length*(1-(k+.5)/steps),width,.134,.33,log,3);
  }
  function deck(b,y,w,d,watch){
    const bays=watch?2:4;
    for(let i=0;i<=bays;i++)for(const s of [-1,1]){
      const x=w*(i/bays-.5)*.88,z=s*d*.426;
      b.post(x,-.28,z,.33,y+.56,oak,7,.26,3);
      if(!watch)b.box(x,y-.83,z,1.26,.14,1.25,log,3);
      if(i===bays)continue;
      const x2=x+w*.88/bays;
      b.beam([x,.77,z],[x2,y-.34,z],.137,log,3);
      if(watch)b.beam([x2,.77,z],[x,y-.34,z],.13,log,3);
    }
    b.box(0,y-.42,0,w+.24,.46,d+.36,oak,3,1,true);
    for(const s of [-1,1]){
      const gap=s>0?(watch?1.45:4.52):0;
      for(const k of [-1,1])b.box(k*(w+gap)*.25,y+.94,s*d*.5,(w-gap)*.5+.17,.16,.19,log,3);
      b.box(s*w*.5,y+.94,0,.19,.16,d+.4,log,3);
      for(let i=-4;i<=4;i++)if(!gap||Math.abs(w*i*.124)>gap/2)b.box(w*i*.124,y,s*d*.5,.138,1.18,.137,oak,3);
    }
  }
  function tower(b){
    deck(b,8,7.3,6.1,true);
    for(const i of [-1,1])for(const j of [-1,1])b.box(3*i,8,2.42*j,.26,3.9,.26,oak,3);
    ladder(b,3.12,8,1.22);
    roof(b,11.65,8.16,7.3,3.9,straw,0,true);
  }
  // Elevated assembly hall with an open undercroft, or an earthen plinth
  // with timber uprights. The gallery has a second short eave at the entry.
  function hall(b,island,festival){
    const y=island?4.3:1.26,h=island?4.36:4.78;
    if(island)deck(b,y,28,15,false);
    else b.box(0,-.35,0,29.5,y+.36,16.4,0x947553,4,.94);
    ladder(b,7.64,y,4.32);
    b.box(0,y,0,23.1,h,10.5,island?log:0xd1ae7a,island?3:4);
    for(const s of [-1,1]){
      for(let i=0;i<8;i++){
        const x=(i-3.5)*3.57;
        b.post(x,y,s*6.15,.28,h+.33,oak,9,.245,3);
        b.box(x,y+h-.38,s*6.15,.43,.26,2.02,log,3);
        if(i===3||i===4)continue;
        const u=(i-3.5)*2.87;
        b.box(u,y+1.34,s*5.275,2.48,1.67,.13,0x4e3320,3);
        for(let j=-4;j<=4;j++)b.box(u+j*.26,y+1.34,s*5.38,.121,1.72,.085,log,3);
      }
      b.box(0,y+h-.29,s*6.16,27.6,.3,.32,oak,3);
      b.box(0,y,s*5.32,3.11,3.68,.18,0x291d13,3);
    }
    roof(b,y+h+.29,29.4,16.5,island?7.6:5.84,island?straw:reed,island?0:6.21,true);
    if(festival){
      // A screen around the upper platform and a pair of tall ridge posts.
      for(const s of [-1,1]){
        for(let i=-5;i<=5;i++)b.box(2.22*i,y+3.45,s*5.46,1.91,.55,.12,i%2?0xa05c37:0xd7ad66,3);
        b.box(s*13.88,y+4.68,0,1.06,.42,16.8,oak,3);
      }
      for(const s of [-1,1]){
        b.box(s*13.88,y,0,.45,14.68,.45,oak,3);
        b.box(s*13.88,y+13.95,0,.63,.37,2.08,reed,3);
        // Carved birds on the ridge.
        b.post(s*9,y+12.5,0,.12,2.3,oak,6,.1,3);
        b.beam([s*9,y+14.57,-1.11],[s*9,y+14.8,.47],.26,0xe5cd98,3,.19);
        b.beam([s*9,y+14.78,.47],[s*9,y+15.39,.71],.134,oak,3);
        b.box(s*9,y+15.34,1.02,.19,.14,.68,oak,3);
      }
    }
  }
  function fence(b,x,z,length){
    for(const y of [.79,1.72])b.box(x,y,z,length,.16,.14,oak,3);
    const n=Math.ceil(length/1.43);
    for(let i=0;i<=n;i++)b.box(x+length*(i/n-.5),.09,z,.21,2.12,.22,log,3);
  }
  function market(b,t){
    const iron=t.name==='狗邪';
    for(let i=-1;i<=1;i++)for(const side of [-1,1]){
      const x=i*8.71,z=side*6.74;
      for(const u of [-1,1])for(const v of [-1,1])b.post(x+u*3.13,.17,z+v*1.92,.137,3.7,oak,6,.136,3);
      for(const s of [-1,1]){
        const fabric=[0x9f472f,0xc0a46a,0x526964][i+1];
        b.quad([x-3.82,3.62,z+s*2.61],[x+3.82,3.62,z+s*2.61],[x+3.82,4.78,z],[x-3.82,4.78,z],fabric,4);
      }
      b.box(x,.18,z-side*1.35,6.08,1.03,1.47,log,3);
      for(let j=-2;j<=2;j++){
        if(iron)for(let k=0;k<4;k++)b.box(x+j*1.1,1.21+k*.12,z-side*1.35,.8,.1,.49,k%2?0x474444:0x363339,1);
        else b.post(x+j*1.1,1.21,z-side*1.35,.382,.675,[0x925034,0xad8152,0x67432e][i+1],9,.27,4);
      }
    }
  }
  function workshop(b,t,role,smoke){
    if(role==='ritual'){
      b.post(0,0,0,.54,15,oak,9,.27,3);
      for(const s of [-1,1]){
        b.beam([0,12.34,0],[s*3.72,14.1,0],.14,log,3);
        for(let j=1;j<=3;j++){
          b.post(s*j,10.6,0,.04,1.81+j*.47,bark,5);
          b.post(s*j,10.12,0,.335,.54,0xb58b46,7,.15,3);
        }
        b.post(s*3,.2,0,1.24,1.45,0x8a3a1f,12,1.24,3);
        b.post(s*3,1.65,0,1.26,.135,0xe0c088,12);
      }
    }else if(role==='forge'||role==='kiln'){
      // Soot bed, fuel stack and a sheltered bench for moulds and ingots.
      b.post(0,.22,0,10.81,.093,0x615242,15,10.45,10);
      for(const s of [-1,1]){
        for(const j of [-1,1]){
          const u=s*13+j*2.42;
          for(const k of [-1,1])b.box(u,.29,k*5.12,.31,4.59,.31,oak,3);
          b.box(u,4.62,0,.41,.28,11.46,log,3);
          b.box(s*13,4.57,j*5.12,6.28,.24,.28,log,3);
        }
        for(const k of [-1,1])b.quad([s*13+k*3.33,4.39,-6.11],[s*13+k*3.33,4.39,6.11],
          [s*13,6.08,6.11],[s*13,6.08,-6.11],reed,13);
        b.box(s*13,.44,0,3.54,.63,9.36,oak,3);
        for(let i=-3;i<=3;i++)b.post(s*12.21,1.07,i*1.2,.47,.77,0x7f4c30,8,.32,4);
        for(let j=0;j<4;j++)for(let i=-3;i<=3-j;i++){
          const z=i*.42+j*.21;
          b.beam([s*12,.5+j*.34,z+3.12],[s*7,.5+j*.34,z+3.12],.195,log,3);
        }
      }
      for(let i=-1;i<=1;i++){
        const x=i*6.7;
        b.post(x,.16,0,2.01,2.4,0x995532,12,1.49,4);
        b.post(x,2.56,0,1.49,1.57,0x733c29,12,.61,4);
        b.post(x,4.1,0,.57,.14,0x32231e,9);
        b.box(x,.46,1.69,1.11,1.08,.51,0x40221a,3);
        b.box(x,.48,1.96,.89,.67,.13,0xee7325,8);
        for(let k=0;k<12;k++){
          const theta=k*Math.PI/6;
          if(k)b.post(x+2.12*Math.sin(theta),.27,2.12*Math.cos(theta),.48,.56+(k%3)*.13,0x524844,6,.39,1);
        }
        smoke.push(b.transform(x,4.18,0));
        for(let k=0;k<4;k++)for(let j=0;j<4-k;j++){
          const u=x+1.61+j*.47+k*.22;
          if(role==='kiln')b.post(u,.29+k*.37,4.79,.22,.36,0x964628,8,.19,4);
          else b.box(u,.31+k*.185,4.79,.41,.16,1.72,t.name==='奴国'?0x8a7647:0x454344,1);
        }
      }
    }else{
      for(const i of [-1,0,1])for(const j of [-1,1]){
        const x=i*7.85,z=j*4.64;
        for(const s of [-1,1])b.box(x+s*3.15,.16,z,.18,3.4,.21,oak,3);
        b.box(x,3.29,z,7.13,.21,.26,log,3);
        if(role==='loom')b.box(x,1.06,z,5.26,2.36,.08,j<0?0xa36249:0xcbae7f,4);
        else for(let k=-5;k<=5;k++)b.post(x+k*.49,2.02,z,.122,1.27,0xa99c78,5,.027,3);
      }
    }
  }
  function precincts(b,p,t,tree,home,smoke,flag,rand){
    const island=t.kind==='yayoi';
    for(const a of p.districts){
      const {x,z,w,d,role}=a,half=w*.47,deep=d*.47;
      b.place(x,0,z);
      b.box(0,.16,0,w,.122,d,role==='hall'?0xb79a73:0xa88b61,10);
      fence(b,0,-deep,w*.94);
      for(const s of [-1,1]){
        fence(b,s*(half*.5+1.53),deep,half-3.1);
        b.place(x+half*s,0,z,Math.PI/2);fence(b,0,0,d*.94);
        tree(x+s*(half-4.5),z+deep-5,7.71+rand()*4.3);
      }
      const large=role==='hall'||role==='guest';
      const scale=Math.min(1.38,w/(large?55:54),d/48);
      const localZ=z-(large?d*.108:0);
      b.place(x,0,localZ,0,scale);
      if(large){
        hall(b,island,t.name==='吉野里');
        if(role==='hall'){
          b.box(-17.1,0,7.41,.21,10.5,.21,oak,3);
          flag(b,-17.1,10.38,7.41,2.8,4.1);
        }
      }else if(role==='tower')tower(b);
      else if(role==='market')market(b,t);
      else if(role!=='store')workshop(b,t,role,smoke);
      // Perimeter storehouses and a clear path from the entrance.
      const nx=Math.max(1,Math.floor((half-6)/17)),nz=Math.max(1,Math.floor((deep-5)/15));
      for(let i=-nx;i<=nx;i++)for(let j=-nz;j<=nz;j++){
        const u=i*(half-8)/nx,v=j*(deep-7)/nz;
        if(Math.abs(u)<7&&v>0)continue;
        if(role!=='store'&&Math.abs(u)<scale*(large?26:20)+5&&Math.abs(z+v-localZ)<scale*16+5)continue;
        if(role==='store'&&Math.abs(u)<6)continue;
        if(t.name==='吉野里'&&role==='hall'&&Math.abs(Math.abs(u)-half*.81)<12&&Math.abs(v-deep*.71)<14)continue;
        if(rand()<(role==='store'?.16:.44)){
          if(rand()<.63)tree(x+u,z+v,4+rand()*6);
        }else home(x+u+rand()*1.5-.75,z+v+rand()*1.75-.875,9.5+rand()*1.81,6.78,role==='store'?5.34+rand()*1.17:4.21,
          role==='store'?store:household(t,rand),.15*(rand()-.5),.29);
      }
      if(t.name==='吉野里'&&role==='hall')for(const s of [-1,1]){
        b.place(x+s*half*.81,0,z+deep*.71,0,1.08);tower(b);
      }
    }
  }
  function rampart(b,p,t,flag,rand,far=false){
    const island=t.kind==='yayoi',high=t.name==='伯济',base=high?5.8:island?1.12:2.86;
    for(const {a,b:end} of p.walls){
      const dx=end[0]-a[0],dz=end[1]-a[1],length=Math.hypot(dx,dz);
      const gap=point=>p.gates.some(g=>g.x===point[0]&&g.z===point[1])?5.55:0;
      const start=gap(a),width=length-start-gap(end),yaw=-Math.atan2(dz,dx);
      if(width<=0)continue;
      const u=(start+width/2)/length;
      b.place(a[0]+dx*u,0,a[1]+dz*u,yaw);
      const depth=high?15:island?4.4:8.3;
      const edge=width*.5,foot=depth*.5,crown=depth*.215;
      for(const s of [-1,1]){
        b.quad([-edge,-.47,s*foot],[edge,-.47,s*foot],[edge,base,s*crown],[-edge,base,s*crown],0x9d7952,4);
        b.quad([s*edge,-.47,foot],[s*edge,-.47,-foot],[s*edge,base,-crown],[s*edge,base,crown],0x886648,4);
      }
      b.box(0,base-.09,0,width,.12,crown*2,0x887953,10);
      b.box(0,base,0,width,far?2.4:1.92,.62,oak,3);
      if(far)continue;
      const n=Math.ceil(width/(island?.63:1.48));
      for(let i=0;i<n;i++){
        const x=width*((i+.5)/n-.5),h=(island?2.77:2.19)+rand()*.68;
        b.box(x,base-.28,0,island?.49:.46,h,.75,rand()<.5?log:oak,3);
        if(island)b.post(x,base+h-.28,0,.25,.58,log,4,0,3);
      }
      b.box(0,base+1.64,.4,width,.17,.18,bark,3);
    }
    for(const g of p.gates){
      b.place(g.x,0,g.z,g.angle);
      for(const s of [-1,1]){
        for(const z of [-2.35,2.35])b.box(s*4.71,-.21,z,.61,6.55,.61,oak,3);
        b.box(s*4.82,0,0,.48,4.87,4.74,log,3);
        b.box(0,5.69,s*2.31,11.47,.49,.53,oak,3);
      }
      b.box(0,6.13,0,12.46,.47,6.24,log,3);
      if(island){
        for(const s of [-1,1])for(const k of [-1,1])b.box(s*4.73,6.42,k*2.31,.39,3.71,.4,oak,3);
        b.box(0,6.61,2.81,11.88,1.14,.22,oak,3);
      }
      roof(b,island?10.17:6.76,14.42,8.46,island?4.5:3.91,island?straw:reed,island?0:3.31,!far);
      if(far)continue;
      for(const s of [-1,1]){
        b.box(s*6.58,0,1.9,.21,10.29,.21,oak,3);
        flag(b,s*6.58,10.17,1.9,2.23,3.35);
        if(island||g.central){
          const [x,,z]=b.transform(s*17,0,-(high?12:8));
          b.place(x,0,z,g.angle,high?1.23:.91);
          tower(b);b.place(g.x,0,g.z,g.angle);
        }
      }
    }
    b.place(0,0,0);
  }
  const api={plan,dwelling,household,village,precincts,rampart,pit,cottage};
  if(typeof module!=='undefined')module.exports=api;
  root.HanEastern=api;
})(globalThis);
