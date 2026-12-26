// SPDX-License-Identifier: MPL-2.0
'use strict';
// Times include copying terrain bands and the completed textures across
// the JS/Wasm boundary, excluding fetch, decoding, shaders and GPU upload.
const G=require('../src/game.js');
const geo=require('../src/world/geography.js').create();
const raster=require('../src/world/raster.js');
const {load,atlas}=require('./site.cjs');
const cities=G.create().cities;
const compiled=new WebAssembly.Module(load(atlas));
const steps=['surface','partition','paint'];
const samples={js:[],moonbit:[]};
for(let i=0;i<6;i++){
  for(const useMoon of (i%2?[true,false]:[false,true])){
    const boot=useMoon?raster.instantiate(compiled):null;
    if(useMoon&&!boot)throw Error('atlas.wasm unavailable');
    const m=raster.create(geo,boot,G.palette,e=>{throw e});
    const times=steps.map(method=>{
      const t=performance.now();
      m[method](cities);
      return performance.now()-t;
    });
    if(i)samples[m.backend].push([...times,times.reduce((x,y)=>x+y)]);
  }
}
const median=(key,j)=>samples[key].map(t=>t[j]).sort((a,b)=>a-b)[2];
console.log('Full map, median of 5 runs after warm-up, ms');
console.table([...steps,'total'].map((task,j)=>{
  const js=median('js',j),moon=median('moonbit',j);
  return {task,JS:js.toFixed(2),MoonBit:moon.toFixed(2),speedup:(js/moon).toFixed(2)+'x'};
}));
