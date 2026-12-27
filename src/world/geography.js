// SPDX-License-Identifier: MPL-2.0
/* Lambert conformal conic grid. One map unit is one kilometre.
 * Origin is the north-west corner. Input points are WGS 84. */
(function(root){
  'use strict';
  const clamp=(x,a,b)=>x<a?a:x>b?b:x;
  const mix=(a,b,t)=>a+(b-a)*t;
  const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
  const random=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const rand=random(985112);
  const values=Float32Array.from({length:256*256},()=>rand()*2-1);
  function noise(x,z){
    const u=Math.floor(x),v=Math.floor(z),a=x-u,b=z-v;
    const w=a*a*(3-2*a),t=b*b*(3-2*b);
    const l=u&255,r=(u+1)&255,top=(v&255)<<8,bot=((v+1)&255)<<8;
    return mix(mix(values[top+l],values[top+r],w),mix(values[bot+l],values[bot+r],w),t);
  }
  const dist=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z);

  const isNode=typeof module!=='undefined'&&!!module.exports;
  const records=isNode?require('../../data/gazetteer.js'):root.HanRecords;
  const W=records.width,H=records.height,R=129;
  const rad=Math.PI/180,e=.081819190842622,a=6378.137;
  const m=phi=>Math.cos(phi)/Math.sqrt(1-(e*Math.sin(phi))**2);
  const t=phi=>Math.tan(Math.PI*.25-phi*.5)/Math.pow((1-e*Math.sin(phi))/(1+e*Math.sin(phi)),e*.5);
  const n=Math.log(m(23*rad)/m(39*rad))/Math.log(t(23*rad)/t(39*rad));
  const f=m(23*rad)/(n*t(23*rad)**n),rho0=a*f*t(31*rad)**n;
  function project(lon,lat){
    const angle=n*(lon-110.4)*rad,rho=a*f*t(lat*rad)**n;
    return {x:W/2+rho*Math.sin(angle),z:H/2-rho0+rho*Math.cos(angle)};
  }
  function coordinates(x,z){
    const dx=x-W/2,dy=z-H/2+rho0,r=Math.hypot(dx,dy);
    const lon=110.4+Math.atan2(dx,dy)/(n*rad),c=(r/(a*f))**(1/n);
    let phi=Math.PI/2-2*Math.atan(c);
    for(let i=0;i<6;i++){
      const v=e*Math.sin(phi);
      phi=Math.PI/2-2*Math.atan(c*((1-v)/(1+v))**(e*.5));
    }
    return {lon,lat:phi/rad};
  }
  // The last reach in tools/streams.tsv is a single coarse chord. It puts
  // Hecang and the eastern beacon line on the wrong bank. The inventory
  // places them south of the river (see the Yumen Pass heritage record).
  // https://www.silkroads.org.cn/portal.php?aid=1273&mod=topic&topicid=26
  // Follow the trough in the Mapzen relief between the existing endpoints.
  // [Lambert x, z (km), water level (m)]. The channel and stages are a
  // reconstruction, not surveyed Han banks. No road or ferry is moved.
  const lowerShule=[
    [540.726,588.215,1045],[540,588.017,1043],[539.21,586.84,1038],[538.64,585.723,1034],
    [537.57,585.323,1030],[536.61,585.08,1029],[535.49,585.136,1028],[534.61,584.984,1027],
    [533.13,585.289,1026],[532.16,585.263,1026],[531.01,584.955,1026],[529.612,584.863,1026],
    [528.3,584.584,1026],[527.59,584.85,1026],[526.71,584.5,1025],[525.721,584.51,1025],
    [524.973,585.085,1024],[524.25,584.763,1023],[523.61,584.809,1023],[523.02,584.954,1022],
    [522.27,584.688,1022],[521.916,584.339,1022],[521.33,584.093,1021],[520.6,583.48,1020],
    [519.96,583.39,1020],[519.4,583.464,1019],[518.82,583.396,1018],[518.12,583.72,1018],
    [517.47,583.572,1017],[516.78,583.66,1016],[515.83,583.61,1015],[515.01,583.535,1014],
    [514.18,583.634,1012],[513.37,583.59,1011],[512.65,583.81,1010],[511.84,583.744,1009],
    [511.15,583.697,1008],[510.412,583.815,1008],[509.788,583.622,1008],[508.95,583.508,1007],
    [508.164,584.016,1007],[507.2,583.905,1007],[506.88,584.42,1007],[505.41,585.29,1007],
    [504.968,585.282,1007],[504.15,586.107,1006],[503.477,586.919,1004],[502.421,587.176,1000],
    [501.21,587.253,994],[500.477,587.14,992],[499.866,587.386,990]
  ];
  function refineShule(network,earth,fine){
    const river=network.rivers.find(([name])=>name==='疏勒水');
    const town=records.places.find(t=>t.name==='玉门');
    if(!river||!town)return;
    const points=river[2],reach=lowerShule;
    const start=points.findIndex((x,i)=>!(i%2)&&x===540726&&points[i+1]===588215);
    // Only amend the bundled coarse reach. A future regenerated river
    // survey should not be overwritten by this in-memory correction.
    if(start<0||points.length-start!==20||points.at(-2)!==499866||points.at(-1)!==587386)return;
    const bed=[];
    for(let i=0;i<reach.length-1;i++){
      const a=reach[i],b=reach[i+1],l=reach[i-1]||a,r=reach[i+2]||b;
      // Smooth the banks, but interpolate the downstream fall linearly
      // so there is no overshoot between level pools.
      const slopeA=(b[1]-l[1])/(b[0]-l[0]),slopeB=(r[1]-a[1])/(r[0]-a[0]);
      for(let j=0;j<6;j++){
        const t=j/6,x=mix(a[0],b[0],t);
        const z=mix(a[1],b[1],smooth(0,1,t))+slopeA*(x-a[0])*(1-t)**2+slopeB*(x-b[0])*t*t;
        bed.push([x,z,mix(a[2],b[2],t)]);
      }
    }
    bed.push(reach.at(-1));
    river[2]=points.slice(0,start).concat(bed.flatMap(([x,z])=>[Math.round(x*1000),Math.round(z*1000)]));

    // The terrain mesh, boat crews and reflections all sample the same
    // three integer grids. Keep a level strip under both banks and feather
    // it into the relief. Only visit columns that intersect the new reach.
    function grade(values,size,x0,z0,step,offset=0){
      let k=0;
      const margin=.053+step*1.09,fade=.14+step*.51;
      for(let i=Math.min(size-1,Math.floor((bed[0][0]-x0)/step));i>=0;i--){
        const x=x0+step*i;
        if(x<bed.at(-1)[0])break;
        while(bed[k+1][0]>x)k++;
        const [u,v,h]=bed[k],[nextX,nextZ,nextLevel]=bed[k+1],t=(x-u)/(nextX-u);
        const z=mix(v,nextZ,t),y=mix(h,nextLevel,t),radius=margin+fade;
        const last=Math.min(size-1,Math.floor((z+radius-z0)/step));
        for(let j=Math.max(0,Math.ceil((z-radius-z0)/step));j<=last;j++){
          const p=offset+j*size+i,d=Math.abs(z0+j*step-z);
          values[p]=Math.round(mix(y,values[p],smooth(margin,radius,d)));
        }
      }
    }
    grade(earth,W+1,0,0,1);
    grade(fine,R,Math.round(town.x*4)/4-16,Math.round(town.z*4)/4-16,.25,town.id*R*R);
    return (site,values)=>{
      if(site.name===town.name)grade(values,site.size,site.x-11,site.z-11,1/site.step);
    };
  }

  let data;
  function decodeSurvey(packet,adjust){
    const bytes=new DataView(packet.buffer,packet.byteOffset,4).getUint32(0,true);
    const info=JSON.parse(new TextDecoder().decode(packet.subarray(4,bytes+4)));
    const {step,size,starts,vistas}=info;
    if(info.encoding!=='delta4')throw Error('局部高程版本不一致，请刷新页面');
    let offset=bytes+4,samples=0;
    const sites=starts.map(([name,x,z,density,tails,high],id)=>{
      const width=1+(size-1)*density/step,len=width*width;
      const escape=offset+Math.ceil(len/2),wide=escape+tails;
      const site={id,name,x,z,step:density,size:width,offset,escape,wide,end:wide+high*2};
      offset=site.end;samples+=len;
      return site;
    });
    if(packet.length!==offset)throw Error('局部高程资料不完整');
    // Only the active grid and its two most recent neighbours are decoded.
    // The low nibble stores the first difference of a pair. Code 15 reads
    // from the 8-bit tail and code 255 escapes to the 16-bit tail.
    const cache=new Map();
    function read(site){
      const {id,size:n,offset,escape,wide,end}=site;
      if(cache.has(id)){
        const v=cache.get(id);cache.delete(id);cache.set(id,v);
        return v;
      }
      const values=new Int16Array(n*n);
      let low=escape,large=wide;
      for(let j=0;j<n;j++){
        let sum=0;
        const limit=(j+1)*n;
        for(let i=limit-n;i<limit;i++){
          const pair=packet[offset+(i>>1)];
          let zz=(i&1)?pair>>4:pair&15;
          if(zz===15){
            zz=packet[low++];
            if(zz===255){zz=packet[large]+(packet[large+1]<<8);large+=2}
          }
          sum+=(zz>>>1)^-(zz&1);
          values[i]=sum+(j?values[i-n]:0);
        }
      }
      if(low!==wide||large!==end)throw Error(site.name+' 地形解码异常');
      adjust?.(site,values);
      if(cache.size>=3)cache.delete(cache.keys().next().value);
      cache.set(id,values);
      return values;
    }
    return {step,size,samples,sites,read,get resident(){return cache.size},lakes:info.lakes||[],
      vistas:vistas.map(([name,x,z,degrees],i)=>({name,x,z,i,heading:degrees==null?null:degrees*rad}))};
  }
  // The surrounding survey has its own sampling interval. Keep the original
  // kilometre grid, city IDs and campaign percentages independent of it.
  function decodeEurasia(packet){
    const offset=4+new DataView(packet.buffer,packet.byteOffset,4).getUint32(0,true);
    const {west,north,cols,rows,step,streams}=JSON.parse(new TextDecoder().decode(packet.subarray(4,offset)));
    const length=cols*rows;
    if(offset+4*length!==packet.length)throw Error('外围地形资料不完整');
    const pixels=new Uint8Array(4*length);
    for(let i=0,k=offset;i<length;i++,k++){
      pixels[4*i]=packet[k];pixels[4*i+1]=packet[k+length];
      pixels[4*i+2]=packet[k+2*length];pixels[4*i+3]=packet[k+3*length];
    }
    // Flatten only the coarse cells supporting the western walls. The two
    // finer surveys already carry the corresponding graded platform.
    for(const t of records.places){
      if(t.x>=0&&t.z>=0&&t.x<=W&&t.z<=H)continue;
      const u=(t.x-west)/step,v=(t.z-north)/step,r=Math.hypot(t.w,t.d)/(2*step);
      for(let j=Math.floor(v-r);j<=Math.ceil(v+r);j++)for(let i=Math.floor(u-r);i<=Math.ceil(u+r);i++){
        pixels[4*(j*cols+i)]=Math.round(Math.sqrt(7*t.elev));
      }
    }
    function sample(x,z,channel){
      const u=clamp((x-west)/step,0,cols-1.001),v=clamp((z-north)/step,0,rows-1.001);
      const i=Math.floor(u),j=Math.floor(v),k=4*(i+cols*j)+channel,b=k+4*cols;
      return mix(mix(pixels[k],pixels[k+4],u-i),mix(pixels[b],pixels[b+4],u-i),v-j);
    }
    return {west,north,east:west+(cols-1)*step,south:north+(rows-1)*step,step,cols,rows,pixels,
      streams:streams.map(([rank,pts])=>({...line(pts,10),rank})),
      elevation:(x,z)=>sample(x,z,0)**2/7,aridity:(x,z)=>sample(x,z,1)/255,wet:(x,z)=>sample(x,z,2)>84};
  }
  function decode(raw,survey,outer,mapModule=null){
    let offset=0;
    function heights(w,h){
      const length=w*h,v=new Int16Array(length);
      let prev=0;
      for(let i=0;i<length;i++){
        const delta=raw[offset+i]+(raw[offset+i+length]<<8);
        if(i%w===0)prev=0;
        v[i]=prev+=(delta>>>1)^-(delta&1);
      }
      offset+=2*length;return v;
    }
    const earth=heights(W+1,H+1);
    const coast=raw.slice(offset,offset+earth.length);offset+=earth.length;
    const fine=heights(R,R*records.places.length);
    const network=JSON.parse(new TextDecoder().decode(raw.subarray(offset)));
    if(network.roads.length!==records.roads.length)throw Error('舆图和道路数据版本不一致');
    const adjust=refineShule(network,earth,fine);
    return data={earth,coast,fine,network,survey:decodeSurvey(survey,adjust),outer,mapModule,noiseTable:values};
  }
  async function load(launch){
    if(data)return data;
    if(isNode)return local();
    const mode=new URLSearchParams(location.search).get('engine');
    const [raw,survey,outer,mapModule]=await Promise.all([
      unpack('terrain','HanRelief'),unpack('detail','HanDetail'),unpack('eurasia','HanEurasia'),
      loadSimulationModule('assets/atlas.wasm',mode,root.HanAtlasWasm)
    ]);
    launch.put('world',.1);
    await launch.yieldTask();
    const rim=decodeEurasia(outer);
    launch.put('world',.2);
    await launch.yieldTask();
    return decode(raw,survey,rim,mapModule);

    async function unpack(name,key){
      const stream=await launch.stream('data/'+name+'.bin',name,root[key]);
      if(root[key])root[key]=undefined;
      const inflated=stream.pipeThrough(new DecompressionStream('deflate'));
      return new Uint8Array(await new Response(inflated).arrayBuffer());
    }
  }
  function local(){
    const read=name=>require('node:zlib').inflateSync(require('node:fs').readFileSync(require('node:path').join(__dirname,'../../data/'+name+'.bin')));
    return data||decode(read('terrain'),read('detail'),decodeEurasia(read('eurasia')));
  }
  function grid(v,w,x,z,offset=0){
    const i=x|0,j=z|0,k=offset+i+j*w;
    return mix(mix(v[k],v[k+1],x-i),mix(v[k+w],v[k+w+1],x-i),z-j);
  }
  function line(values,units=1000){
    const pts=[];
    let total=0,left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
    for(let i=0;i<values.length;i+=2){
      const x=values[i]/units,z=values[i+1]/units;
      const p={x,z};
      if(i)total+=dist(pts[pts.length-1],p);
      left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,z);bottom=Math.max(bottom,z);
      p.s=total;pts.push(p);
    }
    function sample(s){
      s=clamp(s,0,total);
      let lo=0,hi=pts.length-1;
      while(hi-lo>1){
        const m=(hi+lo)>>1;
        if(pts[m].s>s)hi=m;else lo=m;
      }
      const a=pts[lo],b=pts[hi],u=clamp((s-a.s)/Math.max(.00001,b.s-a.s),0,1);
      return {x:mix(a.x,b.x,u),z:mix(a.z,b.z,u),s,angle:Math.atan2(b.x-a.x,b.z-a.z),
        width:a.width?mix(a.width,b.width,u):0};
    }
    function contains(x,z,margin){return x>=left-margin&&x<=right+margin&&z>=top-margin&&z<=bottom+margin}
    return {pts,total,sample,contains,left,top,right,bottom};
  }
  function index(lines){
    const buckets=new Map();
    for(const l of lines){
      for(let i=1;i<l.pts.length;i++){
        if(l.sea&&i>l.sea.first&&i<=l.sea.last)continue;
        const a=l.pts[i-1],b=l.pts[i];
        const dx=b.x-a.x,dz=b.z-a.z,lengthSq=dx*dx+dz*dz;
        const r={a,b,dx,dz,lengthSq,line:l};
        for(let j=Math.floor((Math.min(a.z,b.z)-2)/12);j<=Math.floor((Math.max(a.z,b.z)+2)/12);j++){
          for(let k=Math.floor((Math.min(a.x,b.x)-2)/12);k<=Math.floor((Math.max(a.x,b.x)+2)/12);k++){
            const key=j*2048+k;
            if(!buckets.has(key))buckets.set(key,[]);
            buckets.get(key).push(r);
          }
        }
      }
    }
    function query(x,z,limit=2){
      const list=buckets.get(Math.floor(z/12)*2048+Math.floor(x/12));
      if(!list)return null;
      let best=limit*limit,found=null,weight;
      for(const r of list){
        const dx=x-r.a.x,dz=z-r.a.z;
        const u=clamp((dx*r.dx+dz*r.dz)/(r.lengthSq||1),0,1);
        const d=(dx-u*r.dx)**2+(dz-u*r.dz)**2;
        if(d<best){best=d;found=r;weight=u}
      }
      if(!found)return null;
      return {line:found.line,distance:Math.sqrt(best),s:mix(found.a.s,found.b.s,weight),x:found.a.x+weight*found.dx,z:found.a.z+weight*found.dz,angle:Math.atan2(found.dx,found.dz),
        width:found.a.width?mix(found.a.width,found.b.width,weight):found.line.width};
    }
    query.segments=(x,z)=>buckets.get(Math.floor(z/12)*2048+Math.floor(x/12))||[];
    return query;
  }
  function crossings(tracks,river){
    const built=[];
    for(const path of tracks){
      for(let i=1;i<path.pts.length;i++){
        const a=path.pts[i-1],b=path.pts[i],dx=b.x-a.x,dz=b.z-a.z;
        const n=Math.max(1,Math.ceil((b.s-a.s)*.31)),seen=new Set();
        for(let k=0;k<=n;k++)for(const r of river.segments(a.x+dx*k/n,a.z+dz*k/n)){
          if(seen.has(r))continue;
          seen.add(r);
          const det=dx*r.dz-dz*r.dx;
          if(Math.abs(det)<.000001)continue;
          const rx=r.a.x-a.x,rz=r.a.z-a.z;
          const t=(rx*r.dz-rz*r.dx)/det,u=(rx*dz-rz*dx)/det;
          if(t<=0||t>1||u<0||u>1)continue;
          const s=mix(a.s,b.s,t),x=a.x+dx*t,z=a.z+dz*t,angle=Math.atan2(dx,dz);
          const at=mix(r.a.s,r.b.s,u),bearing=Math.atan2(r.dx,r.dz);
          const span=mix(r.a.width,r.b.width,u)/Math.max(.24,Math.abs(Math.sin(angle-bearing)));
          const ferry=span>.256;
          const cross={x,z,s,span,angle,bearing,at,ferry,riverId:r.line.id,roadId:path.id};
          if(path.bridges.some(e=>Math.abs(e.s-s)<.039))continue;
          path.bridges.push(cross);
          if(!built.some(e=>Math.abs(e.x-x)+Math.abs(e.z-z)<(ferry?.142:.072)))built.push(cross);
        }
      }
      path.bridges.sort((a,b)=>a.s-b.s);
    }
    return built;
  }
  function create(){
    const raw=isNode?local():data;
    if(!raw)throw Error('地形尚在载入');
    const {earth,coast,fine,network,survey,outer}=raw;
    const towns=records.places.map(c=>({...c,royal:c.rank===5,angle:c.angle*rad,ix:Math.round(c.x*4)/4,iz:Math.round(c.z*4)/4,co:Math.cos(c.angle*rad),si:Math.sin(c.angle*rad)}));
    const rivers=network.rivers.map(([name,width,pts],id)=>Object.assign(line(pts),{id,name,width}));
    const tracks=network.roads.map((v,id)=>{
      const [a,b]=records.roads[id],path=Object.assign(line(v),{a,b,id,bridges:[],width:.014});
      const ferry=records.ferries?.[id];
      if(ferry){
        const [first,last]=ferry;
        path.sea={first,last,start:path.pts[first].s,end:path.pts[last].s};
      }
      return path;
    });
    const river=index(rivers),road=index(tracks);
    let scale=1,weight=1,panel=null,station=null,highWeight=0;
    const {sites,vistas}=survey;
    let micro=null;
    const lakeIndex=new Map();
    const lakeKey=(x,z)=>Math.floor(z/16)*512+Math.floor(x/16);
    const lakes=survey.lakes.map(o=>{
      const bounds=o.pts.reduce(([w,n,e,s],[x,z])=>[Math.min(w,x),Math.min(n,z),Math.max(e,x),Math.max(s,z)],[W,H,0,0]);
      const [w,n,e,s]=bounds;
      const l={...o,w,n,e,s,inside(x,z){
        if(x<w||x>e||z<n||z>s)return false;
        let result=false;
        for(const line of this.rings)for(let j=1;j<line.length;j++){
          const a=line[j-1],b=line[j];
          if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])result=!result;
        }
        return result;
      }};
      l.rings=[l.pts,...(l.islands||[])];
      for(let j=n;j<s+16;j+=16)for(let i=w;i<e+16;i+=16){
        const key=lakeKey(i,j);
        if(!lakeIndex.has(key))lakeIndex.set(key,[]);
        lakeIndex.get(key).push(l);
      }
      return l;
    });
    function lake(x,z){return lakeIndex.get(lakeKey(x,z))?.find(l=>l.inside(x,z))}
    function base(x,z){
      // Keep the full-resolution surface beneath northern Kyushu, 84 km
      // from the eastern edge. The other three seams retain their 96 km fade.
      const rim=Math.min(x,z,(W-x)*4/3,H-z);
      if(rim<=0)return outer.elevation(x,z);
      const value=grid(earth,W+1,x,z);
      return rim>=96?value:mix(outer.elevation(x,z),value,smooth(0,96,rim));
    }
    // The recorded widths are a visual baseline, not historical surveys.
    // Use cross-valley relief to contract the channel between mountain spurs.
    for(const r of rivers){
      const n=r.pts.length;
      for(let i=0;i<n;i++){
        const p=r.pts[i],a=r.pts[Math.max(0,i-1)],b=r.pts[Math.min(i+1,n-1)];
        const d=1.25/(Math.hypot(a.x-b.x,a.z-b.z)||1);
        const u=(a.z-b.z)*d,v=(b.x-a.x)*d;
        const relief=(base(p.x+u,p.z+v)+base(p.x-u,p.z-v))*.5-base(p.x,p.z);
        const shift=.145*noise(p.s*.65,r.id*9)+.064*noise(p.s*3.33,r.id*6);
        p.width=r.width*(1.+shift-.31*smooth(73,395,relief));
      }
    }
    function sampleLocal(x,z,c){
      const u=(x-c.ix)*4+64,v=(z-c.iz)*4+64;
      return grid(fine,R,clamp(u,0,127.999),clamp(v,0,127.999),R*R*c.id);
    }
    function nearest(x,z){
      let best=Infinity,which;
      for(const c of towns){
        const d=(x-c.x)**2+(z-c.z)**2;
        if(d<best){best=d;which=c}
      }
      return which;
    }
    function elevation(x,z){
      let h=base(x,z);
      if(panel&&weight){
        const d=Math.max(Math.abs(x-panel.ix),Math.abs(z-panel.iz));
        if(d<15.5)h=mix(h,sampleLocal(x,z,panel),weight*(1-smooth(11,15.5,d)));
      }
      if(station&&highWeight){
        const dx=x-station.x,dz=z-station.z;
        const d=Math.max(Math.abs(dx),Math.abs(dz));
        if(d<10.91){
          const {size,step}=station;
          const mid=(size-1)*.5;
          h=mix(h,grid(micro,size,dx*step+mid,dz*step+mid),highWeight*(1-smooth(7.4,10.91,d)));
        }
      }
      return h;
    }
    const surface=(x,z)=>elevation(x,z)*scale*.001;
    function configure(x,z,width){
      // A bounded, continuous vertical exaggeration keeps relief legible
      // on the atlas while restoring natural scale at ground level.
      scale=1.18+smooth(4,61,width)*.49+smooth(35,325,width)*1.8+smooth(230,3300,width)*7.4;
      weight=1-smooth(18,49,width);
      const t=weight>0?nearest(x,z):null;
      panel=t&&Math.hypot(x-t.x,z-t.z)<25?t:null;
      const previous=station;
      station=null;
      highWeight=1-smooth(17,43,width);
      if(highWeight){
        let best=19*19;
        for(const c of sites){
          const d=(x-c.x)**2+(z-c.z)**2;
          if(d<best){station=c;best=d}
        }
        highWeight*=1-smooth(10,19,Math.sqrt(best));
      }
      if(previous!==station)micro=station?survey.read(station):null;
    }
    function shore(x,z){
      if(x<0||z<0||x>W||z>H)return outer.wet(x,z)?-1:2;
      const n=coast[clamp(Math.round(z),0,H)*(W+1)+clamp(Math.round(x),0,W)];
      if(n>1||n===1&&lakes.length<2||lake(x,z))return -1;
      const p=river(x,z);
      return p?p.distance-p.width/2:2;
    }
    function townDistance(c,x,z){
      const dx=x-c.x,dz=z-c.z;
      return Math.max(Math.abs(dx*c.co-dz*c.si)-c.w*.5,Math.abs(dz*c.co+dx*c.si)-c.d*.5);
    }
    for(const path of tracks){
      path.point=s=>{
        const p=path.sample(s);
        p.sailing=!!path.sea&&p.s>=path.sea.start&&p.s<=path.sea.end;
        p.y=p.sailing?0:surface(p.x,p.z);
        return p;
      }
    }
    const geo={W,H,towns,tracks,rivers,outer,raw,base,river,road,nearest,shore,sampleLocal,townDistance,surface,elevation,configure,
      crossings:crossings(tracks,river),vistas,lakes,lake,get highWeight(){return highWeight},get station(){return station},
      get exaggeration(){return scale},get localWeight(){return weight},get panel(){return panel},
      track:(a,b)=>tracks.find(r=>(r.a===a&&r.b===b)||(r.a===b&&r.b===a))};
    return geo;
  }
  const api={W,H,R,random,clamp,mix,smooth,noise,project,coordinates,create,load,records};
  if(isNode)module.exports=api;
  root.HanWorld=api;

})(globalThis);
