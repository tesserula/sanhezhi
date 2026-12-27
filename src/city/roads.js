// SPDX-License-Identifier: MPL-2.0
/* The relief renderer and the campaign use the same polylines. The compressed
 * map stores projected metres. Keep that precision, even for roads far from
 * the selected town. Terrain textures and the DEM stay on the render side. */
function liveRoadSurvey(geo,plans){
  if(!geo){
    if(liveRoadSurvey.cache)return liveRoadSurvey.cache;
    geo=require('../world/geography.js').create();
    return liveRoadSurvey.cache=liveRoadSurvey(geo);
  }
  const P=typeof module==='undefined'?HanPlans:require('../world/cities/plans.js');
  const seats=geo.towns.map(t=>{
    const p=plans?.[t.id]||P.plan(t),d=p.moat?p.moat+36:23;
    return {x:t.x*1000,z:t.z*1000,c:t.co,s:t.si,name:t.name,
      wall:P.parallel(p.nodes,Math.max(3,d-15)),ring:P.parallel(p.nodes,d),
      gates:p.gates.map(g=>[g.x,g.z,g.angle,d,g.main])};
  });
  // Only the collision mask is needed off the render thread. Keep the coast
  // at its native resolution (one bit per sample) and the actual river
  // widths after the renderer's local terrain corrections.
  const {coast}=geo.raw,sea=new Uint8Array(Math.ceil(coast.length/8));
  for(let i=0;i<coast.length;i++)if(coast[i]>1||coast[i]===1&&geo.lakes.length<2)sea[i>>3]|=1<<(i&7);
  // Retain fractional coverage around the western survey. Clipping the
  // outer grid to the playable area avoids cloning the full raster per Worker.
  const {west,north,cols,step,pixels}=geo.outer;
  const left=Math.floor((Math.min(...geo.towns.map(t=>t.x))-400-west)/step);
  const top=Math.floor((Math.min(...geo.towns.map(t=>t.z))-400-north)/step);
  const width=Math.ceil((geo.W-west)/step)-left+1,height=Math.ceil((geo.H-north)/step)-top+1;
  const mask=new Uint8Array(width*height);
  for(let j=0,k=0;j<height;j++)for(let i=0;i<width;i++)mask[k++]=pixels[4*((j+top)*cols+i+left)+2];
  const outer={x:west+left*step,z:north+top*step,step,width,mask};
  const lakes=geo.lakes.map(({w,n,e,s,rings})=>({w,n,e,s,rings}));
  const streams=geo.rivers.map(({pts})=>{
    const values=new Float64Array(3*pts.length);
    pts.forEach(({x,z,width},i)=>{values[i*3]=x;values[i*3+1]=z;values[i*3+2]=width});
    return values;
  });
  return {seats,tracks:geo.raw.network.roads,ends:geo.tracks.map(t=>[t.a,t.b]),w:geo.W*1000,h:geo.H*1000,
    ferries:geo.tracks.map(t=>t.sea),water:{sea,lakes,streams,outer}};
}

// Shared, deterministic geometry for the pointer preview and the Worker.
// All points passed to a district are in its own (unquantised) metre axes.
function liveRoads(atlas,shore){
  'use strict';
  const {seats,tracks,ends}=atlas;
  const {tools}=(typeof module==='undefined'?chengduCatalog:require('./catalog.js').chengduCatalog)();
  const roadSpec=k=>tools[k]?.group==='road'?tools[k]:null;
  const length=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
  const round=v=>Math.round(v*100)/100;
  const clean=p=>({x:round(p.x),z:round(p.z)});
  const valid=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z);
  function line(a,b,kind,id,width,peer,k=1){
    const len=length(a,b);
    const spec=kind==='road'&&(roadSpec(k)||tools[1]);
    return {a,b,len,dx:(b.x-a.x)/(len||1),dz:(b.z-a.z)/(len||1),kind,id,
      width:spec?.width||width,speed:spec?.speed||(kind==='official'?1.2:kind==='ring'?.85:1),k:spec?.id||1,peer};
  }
  const along=(l,d,off=0)=>({x:l.a.x+l.dx*d-l.dz*off,z:l.a.z+l.dz*d+l.dx*off});
  function project(p,l){
    const at=clamp((p.x-l.a.x)*l.dx+(p.z-l.a.z)*l.dz,0,l.len);
    const q=along(l,at);
    return {...q,at,d:length(p,q),l};
  }
  const curves=(typeof module==='undefined'?liveCurves:require('./curves.js').liveCurves)(
    {line,along,project,length,clamp,clean,valid});
  function intersects(l,r,margin=.01){
    const det=l.dx*r.dz-l.dz*r.dx;
    if(Math.abs(det)<1e-8)return;
    const x=r.a.x-l.a.x,z=r.a.z-l.a.z;
    const a=(x*r.dz-z*r.dx)/det,b=(x*l.dz-z*l.dx)/det;
    if(a>=-margin&&a<=l.len+margin&&b>=-margin&&b<=r.len+margin)return {a,b};
  }
  function inside(p,poly){
    let yes=false;
    for(let i=0,j=poly.length-1;i<poly.length;j=i++){
      const [x,z]=poly[i],[u,v]=poly[j];
      if((z>p.z)!==(v>p.z)&&p.x<(u-x)*(p.z-z)/(v-z)+x)yes=!yes;
    }
    return yes;
  }
  function frame(o){
    const c=Math.cos(o.a),s=Math.sin(o.a);
    return (x,z)=>({x:o.x+x*c+z*s,z:o.z+z*c-x*s});
  }
  function corners(o,extra=0){
    const p=frame(o),r=o.w/2+extra;
    return [p(-r,-r),p(r,-r),p(r,r),p(-r,r)];
  }
  function covers(o,p,pad=0){
    const x=p.x-o.x,z=p.z-o.z,r=o.w/2+pad;
    if(Math.abs(x)>1.42*r||Math.abs(z)>1.42*r)return false;
    const c=Math.cos(o.a),s=Math.sin(o.a);
    return Math.abs(x*c-z*s)<=r&&Math.abs(x*s+z*c)<=r;
  }
  function overlap(l,r){
    const x=l.x-r.x,z=l.z-r.z;
    if(Math.abs(x)+Math.abs(z)>l.w+r.w+2)return false;
    const t=l.a-r.a,k=Math.abs(Math.sin(t))+Math.abs(Math.cos(t));
    return covers(l,r,(k*r.w)/2-.15)&&covers(r,l,(k*l.w)/2-.15);
  }
  // Segment vs oriented square. All four axes must overlap.
  function cuts(l,o,pad){
    if(project(o,l).d>o.w*.71+pad)return false;
    const c=Math.cos(o.a),s=Math.sin(o.a),x=o.x-l.a.x,z=o.z-l.a.z,r=o.w/2+pad;
    const u=l.dx*c-l.dz*s,v=l.dx*s+l.dz*c;
    return Math.abs(x*l.dz-z*l.dx)<r*(Math.abs(u)+Math.abs(v))&&
      Math.abs(x*c-z*s-u*l.len/2)<r+Math.abs(u)*l.len/2&&
      Math.abs(x*s+z*c-v*l.len/2)<r+Math.abs(v)*l.len/2;
  }
  // Clip a long atlas segment before projecting it through a perspective
  // camera. A single mountain pass can extend well past the near plane.
  function clip(l,p,r){
    let a=0,b=l.len;
    for(const [x,d] of [[l.a.x-p.x,l.dx],[l.a.z-p.z,l.dz]]){
      if(Math.abs(d)<1e-8){if(Math.abs(x)>r)return null;continue}
      const i=(-r-x)/d,j=(r-x)/d;
      a=Math.max(a,Math.min(i,j));b=Math.min(b,Math.max(i,j));
      if(b<=a)return null;
    }
    return [a,b];
  }
  // A sparse lookup avoids scanning all the inter-city routes on a pointer
  // move. This index is shared across all districts in a simulation.
  const stride=8192,bins=new Map(),tileId=(i,j)=>j*2048+i;
  function tiles(x,z,u,v,fn){
    for(let i=Math.floor(Math.min(x,u)/stride);i<=Math.floor(Math.max(x,u)/stride);i++)
      for(let j=Math.floor(Math.min(z,v)/stride);j<=Math.floor(Math.max(z,v)/stride);j++)fn(tileId(i,j));
  }
  // The UI can query the existing terrain directly. The Worker checks the
  // same shorelines independently, including in saved and offline games.
  let rivers;
  function waterAt(q){
    const x=q.x*.001,z=q.z*.001;
    if(shore)return shore(x,z)<.001;
    if(!atlas.water)return false;
    const {sea,lakes,streams,outer}=atlas.water;
    if(x<0||z<0){
      if(!outer||x<outer.x||z<outer.z)return true;
      const {mask,width,step}=outer;
      const u=(x-outer.x)/step,v=(z-outer.z)/step,i=Math.floor(u),j=Math.floor(v),k=j*width+i;
      const row=n=>mask[n]*(1-u+i)+mask[n+1]*(u-i);
      return row(k)*(1-v+j)+row(k+width)*(v-j)>84;
    }
    const pixel=Math.round(z)*(atlas.w*.001+1)+Math.round(x);
    if(sea[pixel>>3]&(1<<(pixel&7)))return true;
    for(const l of lakes){
      if(x<l.w||x>l.e||z<l.n||z>l.s)continue;
      let wet=false;
      for(const polygon of l.rings)if(inside({x,z},polygon))wet=!wet;
      if(wet)return true;
    }
    if(!rivers){
      rivers=new Map();
      for(const v of streams)for(let i=3;i<v.length;i+=3){
        const a=v[i-3],b=v[i-2],u=v[i],w=v[i+1];
        const key={v,i};
        tiles((Math.min(a,u)-2)*1000,(Math.min(b,w)-2)*1000,(Math.max(a,u)+2)*1000,(Math.max(b,w)+2)*1000,id=>{
          if(!rivers.has(id))rivers.set(id,[]);
          rivers.get(id).push(key);
        });
      }
    }
    let best=4,width=0;
    for(const {v,i} of rivers.get(tileId(Math.floor(q.x/stride),Math.floor(q.z/stride)))||[]){
      const a=x-v[i-3],b=z-v[i-2],dx=v[i]-v[i-3],dz=v[i+1]-v[i-2];
      const u=clamp((a*dx+b*dz)/(dx*dx+dz*dz||1),0,1),d=(a-u*dx)**2+(b-u*dz)**2;
      if(d<best){best=d;width=v[i-1]*(1-u)+v[i+2]*u}
    }
    return Math.sqrt(best)<width*.5+.001;
  }
  tracks.forEach((v,id)=>{
    const sea=atlas.ferries?.[id];
    for(let j=2;j<v.length;j+=2){
      if(sea&&j>2*sea.first&&j<=2*sea.last)continue;
      const segment={id,j};
      tiles(v[j-2],v[j-1],v[j],v[j+1],key=>{
        if(!bins.has(key))bins.set(key,[]);
        bins.get(key).push(segment);
      });
    }
  });
  function district(land){
    const id=land.cityId,t=seats[id];
    const world=p=>({x:t.x+p.x*t.c+p.z*t.s,z:t.z+p.z*t.c-p.x*t.s});
    const local=(x,z)=>({x:(x-t.x)*t.c-(z-t.z)*t.s,z:(z-t.z)*t.c+(x-t.x)*t.s});
    const roads=new Map(),ring=[],walls=[];
    function perimeter(list,output,kind){
      list.forEach(([x,z],i)=>{
        const [u,v]=list[(i+1)%list.length];
        if(Math.hypot(x-u,z-v)>.1)output.push(line({x,z},{x:u,z:v},kind,i,4.3));
      });
    }
    perimeter(t.ring,ring,'ring');perimeter(t.wall,walls,'wall');
    // These approaches follow the same lines and quadratic shoulders as
    // the gate roads in src/world/render/landscape.js.
    for(const [x,z,a,d,main] of t.gates){
      const at=frame({x,z,a});
      ring.push(line(at(0,-4),at(0,d+21),'gate',ring.length,main?8.7:5.6));
      for(const sign of [-1,1]){
        let prev=at(0,d+7);
        for(let i=1;i<=4;i++){
          const f=i/4,g=1-f;
          const q=at(sign*(34*f*g+43*f*f),d+7*g*g+54*f*g+3*f*f);
          ring.push(line(prev,q,'gate',ring.length,3.82));prev=q;
        }
      }
    }
    function official(p,r){
      const {x,z}=world(p),span=r*1.42,all=new Set();
      tiles(x-span,z-span,x+span,z+span,key=>{
        for(const item of bins.get(key)||[]){
          let l=roads.get(item);
          if(!l){
            const {id,j}=item,v=tracks[id];
            l=line(local(v[j-2],v[j-1]),local(v[j],v[j+1]),'official',id,11,j);
            roads.set(item,l);
          }
          if(l.len&&clip(l,p,r))all.add(l);
        }
      });
      for(const l of ring)if(clip(l,p,r))all.add(l);
      return [...all];
    }
    function label(l){
      if(l.kind==='official'){
        const [a,b]=ends[l.id];
        return '官道 · '+seats[a].name+'—'+seats[b].name;
      }
      return l.kind==='road'?tools[l.k].name:{gate:'城门引道',ring:'环城道',lane:'街道'}[l.kind];
    }
    function legal(p){
      const q=world(p);
      const outer=atlas.water?.outer;
      if(q.x<(outer?.x??0)*1000||q.z<(outer?.z??0)*1000||q.x>atlas.w||q.z>atlas.h)return false;
      const d=p.x*p.x+p.z*p.z;
      return !seats.some((o,i)=>i!==id&&(o.x-q.x)**2+(o.z-q.z)**2<d-.1);
    }
    function protectedPath(l){
      return inside(l.a,t.wall)||inside(l.b,t.wall)||walls.some(w=>intersects(l,w));
    }
    const cell=i=>land.point(i%land.width,Math.floor(i/land.width));
    const relay=cell(land.gates[1].id);
    function plan(grid,built=[],parcels=[]){
      const N=land.size,first=N+land.vacant.length,lanes=[],lots=[],nodes=new Map(),custom=[];
      for(let i=0;i<N;i++)if(grid[i]===1)nodes.set(i,cell(i));
      for(const [i,a] of nodes){
        let count=0;
        for(const j of [i-1,i+1,i-land.width,i+land.width]){
          if(!nodes.has(j)||Math.abs(i-j)===1&&Math.floor(i/land.width)!==Math.floor(j/land.width))continue;
          if(j>i)lanes.push(line(a,nodes.get(j),'lane',i,i%land.width===6||Math.floor(i/land.width)===7?10.35:7.17,j));
          count++;
        }
        const entry=land.gates.find(g=>g.id===i);
        if(entry)lanes.push(line(a,entry,'lane',i,7.8,i));
        if(!count&&!entry)lanes.push(line(a,{x:a.x+.1,z:a.z},'lane',i,7.17,i));
      }
      for(let i=0;i<N;i++){
        if(grid[i]>1)lots.push({...cell(i),id:i,k:grid[i],w:47.7,a:land.angle});
      }
      const paths=built.map((r,j)=>curves.shape(r.a,r.b,r.controls,j,r.k));
      for(const path of paths)custom.push(...curves.parts(path));
      parcels.forEach((o,j)=>{if(o)lots.push({...o,id:first+j})});
      const localLines=[...lanes,...custom];
      // A curve may have dozens of edges. Index these once per edit instead
      // of scanning every street on every pointer move or graph crossing.
      const cells=new Map();
      function buckets(p,q,visit){
        for(let x=Math.floor(Math.min(p.x,q.x)/256);x<=Math.floor(Math.max(p.x,q.x)/256);x++)
          for(let z=Math.floor(Math.min(p.z,q.z)/256);z<=Math.floor(Math.max(p.z,q.z)/256);z++)visit(x+z*65536);
      }
      for(const l of localLines){
        const n=Math.ceil(l.len/256);
        for(let i=0;i<n;i++)buckets(along(l,l.len*i/n),along(l,l.len*(i+1)/n),key=>{
          if(!cells.has(key))cells.set(key,new Set());
          cells.get(key).add(l);
        });
      }
      function localNear(p,r){
        if(r>=750)return localLines.filter(l=>clip(l,p,r));
        const result=new Set();
        buckets({x:p.x-r,z:p.z-r},{x:p.x+r,z:p.z+r},key=>{
          for(const l of cells.get(key)||[])if(clip(l,p,r))result.add(l);
        });
        return [...result];
      }
      const nearby=(p,r)=>localNear(p,r).concat(official(p,r));
      const roadList=l=>nearby(along(l,l.len/2),l.len/2+16);
      function nearest(p,r=12,filter=null){
        let result=null;
        for(const l of nearby(p,r)){
          if(filter&&!filter(l))continue;
          const q=project(p,l);
          if(q.d<r){result=q;r=q.d}
        }
        return result;
      }
      function pick(p,r=0){
        return lots.find(o=>covers(o,p,r));
      }
      let knots;
      // Snap only to real branches, corners and terminals. Neither the
      // starter street's old survey cells nor a curve's tessellation points
      // should pull the pointer away from an arbitrary point on a road.
      function junctions(){
        if(knots)return knots;
        const nodes=new Map();
        function add(p,l,turn=false){
          const key=round(p.x)+','+round(p.z);
          const node=nodes.get(key);
          if(node){
            node.count++;
            node.turn||=turn||Math.abs(l.dx*node.l.dz-l.dz*node.l.dx)>.02;
          }else nodes.set(key,{x:p.x,z:p.z,l,count:1,turn});
        }
        for(const l of lanes){add(l.a,l);add(l.b,l)}
        for(const path of paths){
          const edges=curves.parts(path);
          add(path.a,edges[0]);add(path.b,edges.at(-1));
        }
        for(const l of custom){
          for(const r of roadList(l)){
            if(r.kind==='road'&&r.id>=l.id)continue;
            const hit=intersects(l,r,.05);
            if(hit)add(along(l,hit.a),l,true);
          }
        }
        knots=[...nodes.values()].filter(n=>n.count!==2||n.turn);
        return knots;
      }
      function snap(p,r=10,relayAllowed=true){
        if(!r)return p;
        const q=nearest(p,r);
        let node=null;
        for(const a of junctions()){
          const d=length(p,a);
          if(d<r){node={x:a.x,z:a.z,l:a.l,junction:true};r=d}
        }
        if(relayAllowed&&length(p,relay)<r)return {...relay,relay:true};
        return node||q||p;
      }
      function anchor(p){
        const q=nearest(p,.2);
        if(!q)return;
        const l=curves.whole(q.l);
        const end=length(p,l.a)<.2||length(p,l.b)<.2;
        const deadEnd=end&&l.kind!=='official'&&!nearest(p,.2,r=>curves.whole(r)!==l);
        return {...q,deadEnd};
      }
      function segment(a,b,unit,style,k=1){
        if(!valid(a)||!valid(b))return {error:'请选择地面'};
        const design=curves.design(a,b,style,anchor),{controls,mode}=design;
        const l=curves.shape(clean(a),clean(b),controls,built.length,k);
        // Quote and charge the same displayed metre count. Centimetre
        // rounding of a snapped endpoint must not flip a half-gold tie.
        const cost=Math.max(1,Math.round(Math.round(l.len)*unit/48));
        const result={l,cost,mode,points:[l.a,l.b],junctions:[]};
        const fail=error=>({...result,error});
        if(design.error)return fail(design.error);
        if(length(l.a,l.b)<8)return fail('拉长路段，至少 8 米');
        if(!legal(l.a)||!legal(l.b))return fail('已越过本城辖界');
        if(curves.tight(l))return fail('弯道过急，请拉开转向点');
        const edges=curves.parts(l);
        for(const [i,edge] of edges.entries()){
          if(!legal(edge.a))return fail('已越过本城辖界');
          if(protectedPath(edge))return fail('城墙与旧街受保护');
          if(lots.some(o=>cuts(edge,o,l.width*.5)))return fail('路上已有建筑，请绕行');
          for(let j=0;j<i-1;j++)if(intersects(edge,edges[j]))return fail('弯道回折，请调整方向');
          for(const other of roadList(edge)){
            const hit=intersects(edge,other,.05);
            if(hit){
              const p=along(edge,hit.a);
              if(length(p,l.a)>6&&length(p,l.b)>6&&!result.junctions.some(q=>length(p,q)<4))result.junctions.push(p);
            }
            const cross=Math.abs(edge.dx*other.dz-edge.dz*other.dx);
            if(cross>.115)continue;
            const u=project(edge.a,other),v=project(edge.b,other);
            const clearance=(edge.width+other.width)*.46;
            if(Math.abs(u.at-v.at)>Math.min(5,edge.len*.52)&&
               Math.abs((edge.a.x-other.a.x)*other.dz-(edge.a.z-other.a.z)*other.dx)<clearance&&
               Math.abs((edge.b.x-other.a.x)*other.dz-(edge.b.z-other.a.z)*other.dx)<clearance)
              return fail('此处已有道路');
          }
        }
        const profile=curves.profile(l);
        for(const p of profile)for(const off of [0,-l.width/2,l.width/2]){
          if(waterAt(world({x:p.x-p.dz*off,z:p.z+p.dx*off})))return fail('请避开水面与河道');
        }
        result.profile=profile;
        return result;
      }

      function vacant(o,prior=[]){
        const pts=corners(o);
        if(pts.some(p=>!legal(p)))return '已越过本城辖界';
        if(pts.some(p=>inside(p,t.wall))||walls.some(l=>cuts(l,o,0)))return '城墙与旧街受保护';
        if(lots.some(u=>overlap(o,u))||prior.some(u=>overlap(o,u)))return '此处已有建筑';
        if(nearby(o,46).some(l=>cuts(l,o,l.width*.5+.45)))return '不可占用道路';
        const at=frame(o);
        for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)
          if(waterAt(world(at(o.w*i/4,o.w*j/4))))return '请避开水面与河道';
        return '';
      }
      // A pre-existing street has surveyed plots along its kerbs. Reuse their
      // ids for old saves. A new road never snaps to these survey positions.
      function legacy(p){
        const v=land.local(p.x,p.z),x=Math.round(v.x),y=Math.round(v.y);
        if(x<0||y<0||x>=land.width||y>=land.height)return;
        const i=y*land.width+x;
        if(grid[i])return;
        const o={...cell(i),w:47.7,a:land.angle,id:i};
        let best=Infinity;
        for(const j of [i+land.width,i-1,i+1,i-land.width]){
          const q=nodes.get(j);
          if(!q||length(q,o)>land.step+.1||length(q,p)>=best)continue;
          o.foot=q;o.entry=j;o.a=Math.atan2(q.x-o.x,q.z-o.z);o.front=land.step;
          best=length(q,p);
        }
        if(o.foot)return o;
      }
      // Set back the inside of a bend until both corners clear the verge.
      // A courtyard is always a rigid square with its own street entrance.
      function bendLot(path,s,side,prior){
        const p=curves.pose(path,s),a=Math.atan2(side*p.dz,-side*p.dx);
        let error,o;
        for(const extra of [0,3,7,11]){
          const front=25.5+path.width/2+extra;
          o={...clean({x:p.x-side*front*p.dz,z:p.z+side*front*p.dx}),a,w:44,front,foot:clean(p)};
          error=vacant(o,prior);
          if(error!=='不可占用道路')break;
        }
        return {o,l:p.l,s,side,error};
      }
      function plot(p,prior=[]){
        if(!valid(p))return {error:'请选择地面'};
        const old=legacy(p),nearestRoad=nearest(p,65);
        let error;
        if(old&&(nearestRoad?.l.kind==='lane'||!nearestRoad?.l.curve&&length(old,p)<9)){
          error=vacant(old,prior);
          if(!error)return {o:old,l:nearestRoad?.l};
        }
        if(pick(p,-.5))return {error:'此处已有建筑',o:pick(p,-.5)};
        if(!nearestRoad)return {error:'须临路，先铺道路或靠近路边'};
        const choices=nearby(p,65).map(l=>project(p,l)).filter(q=>q.d<65)
          .sort((a,b)=>a.d-b.d);
        let rejected;
        const checked=new Set();
        for(const q of choices){
          const l=q.l,side=((p.z-q.z)*l.dx-(p.x-q.x)*l.dz)<0?-1:1;
          if(l.curve){
            if(checked.has(l.curve))continue;
            checked.add(l.curve);
            const candidate=bendLot(l.curve,l.s+q.at,side,prior);
            if(!candidate.error&&length(candidate.o,p)<47)return candidate;
            rejected??={...candidate,error:candidate.error||'请选择路旁空地'};
            continue;
          }
          const w=44,front=w/2+l.width/2+3.5;
          const a=Math.atan2(side*l.dz,-side*l.dx);
          // Align to the sides of neighbouring frontages without imposing
          // a world grid, even for an oblique road or the far side of a bend.
          let at=q.at;
          const options=[at];
          for(const u of [...lots,...prior]){
            if(Math.abs(Math.cos(a-u.a))<.996||length(p,u)>86)continue;
            const v=project(u,l);
            if((u.z-v.z)*l.dx*side-(u.x-v.x)*l.dz*side<0)continue;
            for(const dir of [-1,1]){
              const next=v.at+dir*((u.w+w)/2+1);
              if(next>=0&&next<=l.len&&Math.abs(next-at)<18)options.unshift(next);
            }
          }
          for(const n of options){
            const o={...clean(along(l,n,side*front)),a,w,front,foot:clean(along(l,n))};
            const fail=vacant(o,prior);
            if(!fail&&length(o,p)<47)return {o,l};
            rejected??={error:fail||'请选择路旁空地',o,l};
          }
        }
        return rejected||{error:error||'须临路，先铺道路或靠近路边'};
      }
      function row(start,end,k){
        const firstPlot=plot(start),{o,l,error}=firstPlot;
        if(error)return {...firstPlot,items:[]};
        const items=[o];
        if(!end||!l||k>5)return {...firstPlot,items};
        if(l.curve){
          // Spacing along the outer verge is shorter in centreline metres.
          // Search from the preceding gate, not from a straight projection
          // of the drag. Stop rather than jumping across an obstruction.
          const to=curves.nearest(end,l.curve).s,dir=Math.sign(to-firstPlot.s);
          let at=firstPlot.s;
          for(let d=24;d<=144&&dir;d+=2){
            const s=at+dir*d;
            if(s<0||s>l.curve.len||dir*(to-at)<d/2)break;
            const next=bendLot(l.curve,s,firstPlot.side,items);
            const prev=items.at(-1);
            if(overlap({...prev,w:prev.w+1.4},next.o))continue;
            if(next.error)break;
            items.push(next.o);at=s;d=22;
          }
          return {...firstPlot,items};
        }
        const dist=(end.x-start.x)*l.dx+(end.z-start.z)*l.dz;
        const spacing=o.id!==undefined?land.step:o.w+1;
        const count=Math.round(Math.abs(dist)/spacing),step=spacing*Math.sign(dist);
        // Stop at a junction, obstruction or the end of the drag. Revalidate
        // each frontage so a row never spills into a second, roadless row.
        for(let i=1;i<=count;i++){
          const p={x:o.x+i*step*l.dx,z:o.z+i*step*l.dz};
          const next=plot(p,items);
          if(next.error||length(next.o,p)>8||Math.cos(next.o.a-o.a)<.97)break;
          items.push(next.o);
        }
        return {...firstPlot,items};
      }
      function target(p,r=8){
        const o=pick(p);
        if(o)return {o,id:o.id,k:o.k};
        const q=nearest(p,r);
        if(!q)return null;
        const {l}=q;
        const id=l.kind==='lane'&&q.at>l.len/2?l.peer:l.id;
        return {l,id,k:l.k,fixed:l.kind!=='lane'&&l.kind!=='road'||l.kind==='lane'&&id===land.gate};
      }
      // Index only the extensions to the original suburb. Rural scenery is
      // streamed independently of the city and may still be cached at edit
      // time. A stable footprint lets the renderer refresh affected cells
      // without rebuilding scenery on every construction or economic tick.
      function clearance(){
        const cells=new Map(),bounds=[];
        function add(a,b,r,signature,test){
          const x=Math.min(a.x,b.x)-r,z=Math.min(a.z,b.z)-r;
          const u=Math.max(a.x,b.x)+r,v=Math.max(a.z,b.z)+r;
          const p=world(a),q=world(b);
          bounds.push({p,q,r,signature});
          for(let i=Math.floor(x/128);i<=Math.floor(u/128);i++)
            for(let j=Math.floor(z/128);j<=Math.floor(v/128);j++){
              const key=i+j*65536;
              if(!cells.has(key))cells.set(key,[]);
              cells.get(key).push(test);
            }
        }
        for(const l of custom){
          const {a,b}=l;
          add(a,b,28+l.width/2,[a.x,a.z,b.x,b.z,l.width].join(','),(p,r)=>project(p,l).d<l.width/2+r);
        }
        for(const o of parcels)if(o){
          add(o,o,70,[o.x,o.z,o.a].join(','),(p,r)=>covers(o,p,r));
        }
        function near(x,z,pad){
          const entries=cells.get(Math.floor(x/128)+Math.floor(z/128)*65536);
          return entries?.some(check=>check({x,z},pad))||false;
        }
        return {near,bounds};
      }
      // Split segments at every real crossing, entrance and junction. Only
      // the edited city's graph is expanded. Official approaches are roots,
      // so an isolated farm road can be connected from either end later.
      function connect(){
        const joins=new Map(),junctions=new Map(),stops=new Map(),front=new Map();
        const alternatives=new Map(),refront=new Map();
        let num=0;
        function touch(l,at){
          at=clamp(at,0,l.len);
          const p=along(l,at),key=round(p.x)+','+round(p.z);
          if(!junctions.has(key))junctions.set(key,{...p,index:num++,edges:[],dist:Infinity});
          const n=junctions.get(key);
          if(!joins.has(l))joins.set(l,[]);
          joins.get(l).push({at,n});
          if(l.kind!=='road'&&l.kind!=='lane')n.dist=0;
          return n;
        }
        function link(a,b,d,road){
          if(a===b)return;
          a.edges.push([b,d,road]);b.edges.push([a,d,road]);
        }
        function meet(l,r){
          const cross=intersects(l,r,.05);
          if(cross){link(touch(l,cross.a),touch(r,cross.b),0);return}
          for(const [a,b] of [[l,r],[r,l]])for(const at of [0,a.len]){
            const q=project(at?a.b:a.a,b);
            if(q.d<=.15)link(touch(a,at),touch(b,q.at),q.d);
          }
        }
        for(const l of localLines){
          const a=touch(l,0),b=touch(l,l.len);
          if(l.kind==='lane'){
            stops.set(l.id,a);
            if(l.peer!==l.id)stops.set(l.peer,b);
            if(l.id===land.gate)a.dist=0;
            if(l.peer===land.gate&&l.id!==l.peer)b.dist=0;
          }
        }
        const publicLines=new Set();
        for(const l of custom){
          for(const r of localNear(along(l,l.len/2),l.len/2+1)){
            if(r.kind==='lane'||r.id<l.id)meet(l,r);
          }
        }
        for(const l of localLines){
          for(const r of official(along(l,l.len/2),l.len/2+2)){
            publicLines.add(r);meet(l,r);
          }
        }
        for(const o of lots){
          if(o.id<N){
            // A saved courtyard may have lost the street in front of its
            // gate. A replacement road can restore access without writing
            // artificial street cells back into the original district.
            if(!custom.length)continue;
            const roads=localNear(o,54).filter(l=>l.kind==='road');
            if(!roads.length)continue;
            const at=frame(o),options=[];
            for(const [side,[x,z]] of [[0,53],[53,0],[0,-53],[-53,0]].entries()){
              const ray=line(o,at(x,z),'entry',o.id,0);
              for(const l of roads){
                const hit=intersects(ray,l,.02);
                if(!hit||hit.a<o.w/2+l.width/2-.1)continue;
                options.push({side,node:touch(l,hit.b),distance:hit.a});
              }
            }
            if(options.length)alternatives.set(o.id,options);
            continue;
          }
          const q=nearest(o.foot,8);
          if(!q)continue;
          front.set(o.id,touch(q.l,q.at));
          for(const l of official(o,330))publicLines.add(l);
        }
        // Keep nearby bends for water access between neighboring plots on
        // the same highway. Do not expand its entire cross-province length.
        const approaches=[];
        for(const l of publicLines){
          touch(l,0);touch(l,l.len);
          for(const r of approaches)meet(l,r);
          approaches.push(l);
        }
        for(const [l,cuts] of joins){
          cuts.sort((a,b)=>a.at-b.at);
          for(let j=1;j<cuts.length;j++)link(cuts[j-1].n,cuts[j].n,cuts[j].at-cuts[j-1].at,l);
        }
        // Travellers choose the quickest route. Keep the edge lengths
        // intact for distance-limited services such as well water.
        const queue=[...junctions.values()].filter(n=>n.dist===0);
        for(const n of queue){
          for(const [b,d,l] of n.edges){
            const time=n.dist+d/(l?.speed||1);
            if(b.dist<=time+.001)continue;
            b.dist=time;b.parent=n;b.via=l;queue.push(b);
          }
        }
        const dist=Array(N).fill(-1);
        for(const [i,n] of stops)if(Number.isFinite(n.dist))dist[i]=n.dist;
        const entrances=land.entrances(grid,dist);
        const online=grid.map((k,i)=>k===1?dist[i]>=0:k>1&&dist[entrances[i]]>=0);
        for(const o of lots)if(o.id<N&&online[o.id])front.set(o.id,stops.get(entrances[o.id]));
        for(const [i,options] of alternatives){
          if(online[i])continue;
          const best=options.filter(p=>Number.isFinite(p.node.dist)).sort((a,b)=>a.distance-b.distance)[0];
          if(!best)continue;
          const {node,side}=best;
          online[i]=true;front.set(i,node);
          refront.set(i,{side,x:node.x,z:node.z});
        }
        const on=i=>Number.isFinite(front.get(i)?.dist);
        const open=built.map(()=>false);
        for(const l of custom)open[l.id]=Number.isFinite(joins.get(l)[0].n.dist);
        const relayRoad=nearest(relay,9,l=>l.kind==='road');
        const second=grid[land.gates[1].id]===1&&online[land.gates[1].id]||!!(relayRoad&&open[relayRoad.l.id]);
        const trace=i=>{
          const result=[];
          for(let n=front.get(i);n;n=n.parent){
            const p={x:n.x,z:n.z,speed:n.via?.speed||1,width:n.via?.width||9};
            if(!result.length||length(result.at(-1),n)>.05)result.push(p);
            else result[result.length-1]=p;
          }
          return result;
        };
        function reach(entries,houses){
          const found=new Map(entries),todo=[...found.keys()];
          for(const n of todo)for(const [b,d] of n.edges){
            const at=found.get(n)+d;
            if(at>288.01||at>=(found.get(b)??Infinity)-.001)continue;
            found.set(b,at);todo.push(b);
          }
          const dist=i=>found.get(front.get(i))??Infinity;
          return houses.filter(i=>found.has(front.get(i))).sort((a,b)=>dist(a)-dist(b)||a-b);
        }
        function supply(i,houses,entry){
          const n=entry===undefined?front.get(i):stops.get(entry);
          return n?reach([[n,0]],houses):[];
        }
        function supplyAt(p,houses){
          const q=nearest(p,8),entries=[];
          if(!q)return [];
          // No mutation of the live graph for a hover preview. Travel
          // distances to the first junctions are measured along the road.
          for(const {n,at} of joins.get(q.l)||[]){
            const d=Math.abs(q.at-at);
            if(Number.isFinite(n.dist)&&d<=288.01)entries.push([n,d]);
          }
          return reach(entries,houses);
        }
        return {online,dist,entrances,on,open,second,trace,supply,supplyAt,front,refront};
      }
      return {lanes,custom,paths,lots,nearby,nearest,pick,snap,junctions,segment,plot,row,target,connect,clearance,relay,first};
    }
    function rightOfWay(){
      const paths=official(land.origin,Math.max(land.width,land.height)*land.step);
      const closed=[];
      for(let i=0;i<land.size;i++){
        const o={...cell(i),w:47.7,a:land.angle};
        if(paths.some(l=>cuts(l,o,l.width*.5+.5)))closed.push(i);
      }
      return closed;
    }
    return {plan,official,local,world,label,legal,rightOfWay,inside:p=>inside(p,t.wall)};
  }
  return {district,clip,along,project,length,frame,covers,corners,waterAt,curves,roadSpec};
}
if(typeof module!=='undefined')module.exports={liveRoads,liveRoadSurvey};

