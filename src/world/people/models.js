// SPDX-License-Identifier: MPL-2.0
// The offline importer, page manifest and renderer all use this order.
(function(root){
  'use strict';
  // The road worker and the renderer need the same residents on a route.
  // Send only this deterministic factory to the worker, without meshes.
  function townRoster(){
    const cast=[
      {key:'commoner',name:'短褐布衣',short:true,pace:1.095},
      {key:'weaver',name:'青襦织妇',female:true,pace:1.042},
      {key:'porter',name:'码头脚夫',short:true,pace:1.015},
      {key:'merchant',name:'绛袍行商',long:true,pace:.95},
      {key:'vendor',name:'包巾市贩',female:true,pace:.995},
      {key:'elder',name:'乡里老丈',elder:true,pace:.737},
      {key:'matron',name:'黛裙老妇',female:true,elder:true,pace:.697},
      {key:'silk',name:'藕色绢衣',female:true,pace:.969}
    ];
    const extras=[
      {name:'背篓',porter:true},{name:'菜篮',market:true},{name:'肩挑',yoke:true},
      {name:'布匹',bundle:true},{name:'竹伞',umbrella:true},
      {name:'提篮',market:true,empty:true},{name:'布囊',goods:'bag'},{name:'钱串',cash:true},
      {name:'陶壶',goods:'jug'},{name:'绢卷',goods:'silk'}
    ];
    const pack=cast.length,basket=pack+1,yoke=pack+2,rolls=pack+3;
    function resident(id,outfit,shade,size,speed,task,partner,companion){
      let state=3713+id*4571+shade*251;
      const rng=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
      const pick=ids=>ids[Math.floor(rng()*ids.length)];
      const other=ids=>pick(partner==null?ids:ids.filter(i=>i!==partner&&i!==companion));
      let kind,gear=null;
      if(task==='talk'){
        kind=other([0,1,2,3,4,5,6,7]);
        if(rng()<.23)gear=basket;
      }else if(task==='buy'){
        kind=other([0,1,3,4,5,6,7]);
        gear=pack+5;
      }else if(task==='sell')kind=pick([4,3,0,4,5,6,1]);
      else if(task==='shop'){
        kind=pick([0,1,3,4,5,6,7]);
        if(rng()<.42)gear=basket;
      }else if(task==='yoke'||task==='plough'||task==='cart'||task==='dyke'){
        kind=pick([0,2,2]);
        if(task==='yoke')gear=yoke;
      }else if(outfit===1){
        gear=pick([pack,pack,rolls,basket,null]);
        if(gear===pack)kind=pick([0,2,2]);
        else if(gear===rolls)kind=pick([0,1,2,3,4]);
        else kind=pick([0,1,2,4,5,6]);
      }else{
        kind=pick(outfit===2?[0,1,3,3,5,6,7,7]:[0,0,1,1,2,3,4,5,6,7]);
        if(rng()<(cast[kind].female?.39:.08))gear=basket;
      }
      const carried=gear==null?null:extras[gear-pack];
      const look={...carried,...cast[kind],task};
      const height=size*(look.female?.938:1)*(look.elder?.956:1)*(kind===2?1.027:1);
      const width=height*(.944+.112*rng());
      const seed=rng()*500,dye=(Math.floor(rng()*16)+shade)%16;
      // A vehicle or fixed work cycle sets the pace. On foot, apply the
      // walking speed before choosing a stride, including on a return trip.
      if(task!=='cart'&&task!=='plough'&&task!=='dyke'){
        speed*=look.pace*(look.porter||look.yoke?.94:look.bundle?.97:1);
      }
      return {id,kind,gear,look,width,height,seed,dye,speed};
    }
    function traveller(id,outfit,cart){
      return resident(id,outfit,id%10,.944+id%13*.009,cart?.94:.98+(id*13%41)*.014,cart?'cart':null);
    }
    return {cast,extras,resident,traveller};
  }
  const roster=townRoster(),{cast}=roster;
  const maps=cast.flatMap(({key})=>['town_'+key,'town_'+key+'_surface']);
  const key='town_mesh';
  // All levels share the same rig. The two closest levels keep the original
  // texture coordinates, the smaller three carry a sampled sRGB albedo.
  // Only positions need expansion, all other attributes view the pack.
  function decode(buffer,T){
    const view=new DataView(buffer),length=view.getUint32(0,true);
    const header=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,4,length)));
    if(header.version!==1||header.actors?.length!==cast.length)throw Error('行人资源版本不符');
    let offset=4+length;
    function take(Type,n){
      const array=new Type(buffer,offset,n);
      offset+=array.byteLength;
      return array;
    }
    const actors=header.actors.map(({key,levels,contact},id)=>{
      if(key!==cast[id].key||levels?.length!==5||contact?.length!==2||
        contact.some(foot=>foot?.length!==47||foot.some(p=>p?.length!==2||!p.every(Number.isFinite))))
        throw Error('行人资料不符 '+key);
      const meshes=levels.map(({vertices:n,indices:q,colored,offset:start},level)=>{
        if(start!==offset-length-4||!Number.isInteger(n)||n<3||n>65535||
          !Number.isInteger(q)||q<3||q%3||colored!==(level>1))
          throw Error('行人网格不符 '+key);
        const geo=new T.BufferGeometry();
        geo.name=cast[id].name+' · '+level;
        const xyz=take(Int16Array,3*n),position=new Float32Array(3*n);
        for(let i=0;i<xyz.length;i++)position[i]=xyz[i]/16384;
        geo.setAttribute('position',new T.BufferAttribute(position,3));
        const shading=new T.InterleavedBuffer(take(Int8Array,4*n),4);
        geo.setAttribute('normal',new T.InterleavedBufferAttribute(shading,3,0,true));
        geo.setAttribute('occlusion',new T.InterleavedBufferAttribute(shading,1,3,true));
        geo.setAttribute('joint',new T.BufferAttribute(take(Uint8Array,4*n),4));
        if(colored)geo.setAttribute('pigment',new T.BufferAttribute(take(Uint8Array,4*n),4,true));
        else geo.setAttribute('uv',new T.BufferAttribute(take(Uint16Array,2*n),2,true));
        geo.setIndex(new T.BufferAttribute(take(Uint16Array,q),1));
        return geo;
      });
      return {key,contact,meshes};
    });
    if(offset!==buffer.byteLength)throw Error('行人资源长度不符');
    return actors;
  }
  async function load(T,launch,signal){
    const inline=root.HanAssets?.[key];
    let stream=await launch.stream('assets/'+key+'.bin','people',inline?.slice(inline.indexOf(',')+1),signal);
    if(inline)stream=stream.pipeThrough(new DecompressionStream('deflate'));
    const bytes=await new Response(stream).arrayBuffer();
    signal.throwIfAborted?.();
    return decode(bytes,T);
  }
  const api={...roster,townRoster,maps,key,decode,load};
  if(typeof module!=='undefined')module.exports=api;
  else root.HanTownsfolk=api;
})(globalThis);
