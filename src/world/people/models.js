// SPDX-License-Identifier: MPL-2.0
// The offline importer, page manifest and renderer all use this order.
(function(root){
  'use strict';
  const cast=[
    {key:'commoner',name:'短褐布衣',short:true},
    {key:'weaver',name:'青襦织妇',female:true},
    {key:'porter',name:'码头脚夫',short:true},
    {key:'merchant',name:'绛袍行商',long:true},
    {key:'vendor',name:'包巾市贩',female:true},
    {key:'elder',name:'乡里老丈',elder:true},
    {key:'matron',name:'黛裙老妇',female:true,elder:true},
    {key:'silk',name:'藕色绢衣',female:true}
  ];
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
  const api={cast,maps,key,decode,load};
  if(typeof module!=='undefined')module.exports=api;
  else root.HanTownsfolk=api;
})(globalThis);
