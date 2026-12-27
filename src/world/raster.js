// SPDX-License-Identifier: MPL-2.0
// CPU raster preparation is independent of Three.js and can be replayed
// against the original JS implementation with the game data in Node.
(function(root){
  'use strict';
  const world=typeof module==='undefined'?root.HanWorld:require('./geography.js');
  const {noise,clamp}=world;
  const w=630,h=567;
  function instantiate(compiled){
    if(!compiled)return null;
    try{
      const e=new WebAssembly.Instance(compiled).exports;
      const required=['version','rows','dem','shore','surface','pixels','centers','noise','partition','owners','houses','palette','paint'];
      if(!e.memory||!required.every(key=>typeof e[key]==='function')||e.version()!==1)throw Error('地图模块版本不匹配');
      return e;
    }catch(error){
      console.warn('地图模块初始化失败，使用 JavaScript',error);
      return null;
    }
  }

  function jsSurface(geo,v){
    const {W,H}=geo,{earth,coast}=geo.raw,stride=(W+1)*5;
    for(let i=0,k=0;i<earth.length;i++,k+=4){
      const height=earth[i];
      v[k]=height>>8;v[k+1]=height&255;
      v[k+2]=coast[i]===1&&geo.lakes.length<2?124:coast[i]>1?Math.min(255,132+coast[i]):0;
      const mid=(earth[i-5]+earth[i+5]+earth[i+stride]+earth[i-stride])*.25;
      v[k+3]=i<stride||i>=earth.length-stride?126:clamp(125+(height-mid)*.217,0,255);
    }
    const width=W+1,weights=[1,2,3,2,1],horizontal=new Uint8Array(earth.length);
    for(let z=0;z<=H;z++)for(let x=0;x<=W;x++){
      let sum=0;
      for(let dx=-2;dx<=2;dx++)sum+=(coast[z*width+clamp(x+dx,0,W)]>1?1:0)*weights[dx+2];
      horizontal[z*width+x]=sum;
    }
    for(let z=0;z<=H;z++)for(let x=0;x<=W;x++){
      let sum=0;
      for(let dz=-2;dz<=2;dz++)sum+=horizontal[clamp(z+dz,0,H)*width+x]*weights[dz+2];
      const i=z*width+x,k=i*4;
      if(sum||coast[i]>1){
        if(coast[i]<=1)v[k+2]=112;
        v[k+3]=Math.round(255*(.56*sum/81+(coast[i]>1?.44:0)));
      }
    }
  }
  function jsOwners(geo,id){
    const {W,H,towns}=geo;
    for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k++){
      const x=i*W/w+noise(i*.046,j*.046)*21+noise(i*.16,j*.16)*7-14;
      const z=j*H/h+noise(j*.046,i*.046)*21+noise(j*.17,i*.17)*7-14;
      let d=Infinity;
      for(let l=0;l<towns.length;l++){
        const c=towns[l],dd=(x-c.x)**2+(z-c.z)**2;
        if(dd<d){id[k]=l;d=dd}
      }
      if(d>290*290)id[k]=65535;
    }
  }
  function jsPaint(id,cities,hues,buffer,stride=w){
    const f=Uint8Array.from(id,i=>cities[i]?.f??255);
    for(let k=0;k<f.length;k++){
      const edge=(k%stride&&f[k]!==f[k-1])||(k>=stride&&f[k]!==f[k-stride]);
      const col=edge?[253,192,103]:hues[f[k]]||[50,51,55];
      buffer.set(col,k*4);buffer[k*4+3]=edge?255:f[k]===255?49:148;
    }
  }
  function create(geo,kernel,palette,onFallback=error=>console.warn('地图计算切换到 JavaScript',error)){
    const {W,H,towns}=geo,{earth,coast}=geo.raw;
    const hues=palette.map(hex=>hex.slice(1).match(/../g).map(v=>parseInt(v,16)));
    const ids=new Uint16Array(w*h),colors=new Uint8Array(w*h*4);
    function fail(error){
      kernel=null;
      onFallback(error);
    }
    function surface(){
      const result=new Uint8Array(earth.length*4);
      if(kernel)try{
        const rows=kernel.rows(),width=W+1,mem=kernel.memory.buffer;
        if(width>4096||rows<=0)throw RangeError('地形网格尺寸超限');
        const dem=new Int16Array(mem,kernel.dem(),(rows+10)*width);
        const mask=new Uint8Array(mem,kernel.shore(),dem.length);
        const rgba=new Uint8Array(mem,kernel.pixels(),4*rows*width);
        for(let first=0;first<=H;first+=rows){
          const count=Math.min(rows,H+1-first),start=Math.max(0,first-5)*width;
          const end=Math.min(H+1,first+count+5)*width,offset=start-(first-5)*width;
          dem.set(earth.subarray(start,end),offset);
          mask.set(coast.subarray(start,end),offset);
          if(!kernel.surface(width,H+1,first,count,+(geo.lakes.length<2)))throw RangeError('地形分块无效');
          result.set(rgba.subarray(0,4*width*count),4*width*first);
        }
        return result;
      }catch(error){fail(error)}
      jsSurface(geo,result);
      return result;
    }
    function partition(){
      if(kernel)try{
        const mem=kernel.memory.buffer;
        if(towns.length>512)throw RangeError('城池数量超限');
        const centers=new Float64Array(mem,kernel.centers(),towns.length*2);
        towns.forEach((t,i)=>{centers[i*2]=t.x;centers[i*2+1]=t.z});
        new Float32Array(mem,kernel.noise(),65536).set(geo.raw.noiseTable);
        const palette=new Uint8Array(mem,kernel.palette(),768);
        for(let i=0;i<256;i++)palette.set(hues[i]||[50,51,55],i*3);
        if(!kernel.partition(towns.length,w,h,W,H))throw RangeError('势力图网格无效');
        // Keep a completed ownership snapshot even if a later repaint fails.
        ids.set(new Uint16Array(mem,kernel.owners(),ids.length));
        return ids;
      }catch(error){fail(error)}
      jsOwners(geo,ids);
      return ids;
    }
    function paint(cities){
      if(kernel)try{
        const mem=kernel.memory.buffer;
        const houses=new Uint8Array(mem,kernel.houses(),towns.length);
        for(let i=0;i<towns.length;i++)houses[i]=cities[i]?.f??255;
        if(!kernel.paint(w,h))throw RangeError('势力图绘制失败');
        colors.set(new Uint8Array(mem,kernel.pixels(),colors.length));
        return colors;
      }catch(error){fail(error)}
      jsPaint(ids,cities,hues,colors);
      return colors;
    }
    // Preserve the MoonBit sheet and its pixel alignment. Only evaluate
    // additional cells in the vicinity of an outlying settlement. Offset
    // both axes by whole pixels so the same noise crosses the old seam.
    function political(){
      const dx=W/w,dz=H/h;
      const left=Math.ceil((320-Math.min(...towns.map(t=>t.x)))/dx);
      const top=Math.ceil((320-Math.min(...towns.map(t=>t.z)))/dz);
      const cols=w+left,rows=h+top;
      const western=new Uint16Array(cols*rows).fill(65535);
      const image=new Uint8Array(cols*rows*4),best=new Float32Array(cols*rows).fill(290**2);
      partition();
      for(const t of towns){
        if(t.x>320&&t.z>320)continue;
        const start=Math.max(-left,Math.floor((t.x-310)/dx)),end=Math.min(w,Math.ceil((t.x+310)/dx));
        for(let j=Math.max(-top,Math.floor((t.z-310)/dz));j<Math.min(h,(t.z+310)/dz);j++){
          for(let i=start;i<end;i++){
            if(i>=0&&j>=0)continue;
            const x=i*dx+noise(i*.046,j*.046)*21+noise(i*.16,j*.16)*7-14;
            const z=j*dz+noise(j*.046,i*.046)*21+noise(j*.17,i*.17)*7-14;
            const k=(j+top)*cols+i+left,d=(x-t.x)**2+(z-t.z)**2;
            if(d<best[k]){best[k]=d;western[k]=t.id}
          }
        }
      }
      // Draw only the two extension rectangles in JS on sovereignty changes.
      const northEnd=cols*top,side=new Uint16Array(left*h),sidePixels=new Uint8Array(left*h*4);
      for(let j=0;j<h;j++)side.set(western.subarray(northEnd+j*cols,northEnd+j*cols+left),j*left);
      function draw(cities){
        jsPaint(western.subarray(0,northEnd),cities,hues,image,cols);
        jsPaint(side,cities,hues,sidePixels,left);
        const core=paint(cities);
        for(let j=0;j<h;j++){
          const k=4*(northEnd+j*cols);
          image.set(sidePixels.subarray(4*j*left,4*(j+1)*left),k);
          image.set(core.subarray(4*j*w,4*(j+1)*w),k+left*4);
        }
      }
      return {image,draw,cols,rows,x:-left*dx,z:-top*dz,width:cols*dx,height:rows*dz};
    }
    return {get backend(){return kernel?'moonbit':'js'},surface,partition,paint,political,colors,w,h};
  }
  const api={instantiate,create};
  if(typeof module!=='undefined')module.exports=api;
  else root.HanRaster=api;
})(globalThis);
