// SPDX-License-Identifier: MPL-2.0
'use strict';
// One compiled module per subsystem. Each consumer owns its instance and
// scratch memory. The offline copy embeds the same bytes as the hosted site.
async function loadSimulationModule(url,mode,embedded,request=globalThis.fetch){
  if(mode==='js'||typeof WebAssembly==='undefined')return null;
  try{
    let bytes;
    if(embedded)bytes=Uint8Array.from(atob(embedded),c=>c.charCodeAt(0));
    else{
      const res=await request(url);
      if(!res.ok)throw Error('HTTP '+res.status);
      bytes=await res.arrayBuffer();
    }
    return await WebAssembly.compile(bytes);
  }catch(error){
    console.warn(url+' 不可用，使用 JavaScript',error);
    return null;
  }
}
if(typeof module!=='undefined')module.exports={loadSimulationModule};
