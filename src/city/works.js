// SPDX-License-Identifier: MPL-2.0
/* One survey for the UI, simulation and renderer. Coordinates are in metres
 * along the active walls. Serialised into the simulation worker for file://. */
function chengduWorks(site){
  'use strict';
  const width=23,height=15,step=48,size=width*height;
  // x, z, ground height, heading, metres into the round trip, outfit,
  // stable traveller id, handcart flag, total round-trip metres and slope.
  const poseSize=10;
  const cityId=site?.id??8,turn=site?.turn||0,angle=turn*Math.PI/2;
  const seed=cityId===8?0:cityId*1671031;
  const co=[1,0,-1,0][turn],si=[0,1,0,-1][turn];
  const base={x:site?.x??601.875,z:site?.z??-1019};
  const rotate=(x,z)=>({x:x*co+z*si,z:z*co-x*si});
  const origin=rotate(base.x,base.z);
  const gridPoint=(x,y)=>({x:base.x+(x-11)*step,z:base.z+(y-7)*step});
  function local(x,z){return {x:11+(x*co-z*si-base.x)/step,y:7+(x*si+z*co-base.z)/step}}
  function contains(x,z,margin=0){
    return Math.abs(x*co-z*si-base.x)<width*step/2+margin&&Math.abs(x*si+z*co-base.z)<height*step/2+margin;
  }
  // Stable indices in the save. Each vacant courtyard fronts an existing
  // street. The last two columns are facing (quarter turns) and street offset.
  const vacant=(site?.lots||[
    [319,-507,25,3,22.75],[28,-492,25,3,28],[775,-474,38,1,37.39],
    [-875,78,38,0,28.81],[-380,342,38,3,28.75],[-302,435,38,3,29.875],
    [244,75,38,0,31.81],[322,165,38,3,25.75],[322,411,38,3,25.75],
    [418,75,38,0,31.81],[565,132,38,2,25.19],[838,75,38,3,25.61]
  ]).map(([x,z,w,side,front],j)=>({id:size+j,x,z,w,d:w,side,front}));
  const end=site?.gate??-657;
  const entries=[{id:328,x:base.x-5*step,z:end},
    {id:333,x:site?(site.second??base.x):594.375,z:site&&!site.second?base.z+7.5*step:end}];
  const gates=entries.map(g=>({id:g.id,...rotate(g.x,g.z)})),gate=gates[0].id;
  const inner=(x,z)=>x*si+z*co>end+1;
  function point(x,y){const p=gridPoint(x,y);return rotate(p.x,p.z)}
  const facing=[[0,1],[1,0],[0,-1],[-1,0]];
  function neighbour(i,side){
    const [dx,dy]=facing[side],x=i%width+dx,y=Math.floor(i/width)+dy;
    return x<0||x>=width||y<0||y>=height?-1:y*width+x;
  }
  // Both the household's route and the gate in its wall must face this road.
  // Prefer a working street, keeping the physical gate if a route is cut.
  function entrances(grid,dist){
    const fronts=new Int16Array(size).fill(-1);
    // The same lane graph serves every offscreen construction site. Reuse
    // four slots instead of allocating a set of arrays for each of 345 lots.
    const roads=new Int16Array(4),open=new Int16Array(4);
    for(let i=0;i<size;i++){
      if(!(grid[i]>1))continue;
      let count=0,connected=0;
      for(let side=0;side<4;side++){
        const j=side===0?i+width:side===1?i+1:side===2?i-width:i-1;
        if(j<0||j>=size||grid[j]!==1||side===1&&j%width===0||side===3&&i%width===0)continue;
        roads[count++]=j;
        if(dist&&dist[j]>=0)open[connected++]=j;
      }
      if(!count)continue;
      const sides=connected?open:roads;
      fronts[i]=sides[0]===i+width?sides[0]:sides[Math.floor(rng(92821+1319*i)()*(connected||count))];
    }
    return fronts;
  }
  const levels=new Float32Array(size).fill(.24);
  const terrainWidth=width*2+1,terrainHeight=height*2+1;
  let ground;
  function survey(samples){
    if(!samples||samples.length!==terrainWidth*terrainHeight)return;
    ground=samples;
    // Sample the centre, corners and edge midpoints. A horizontal courtyard
    // must clear the highest point, including at the rim of a terrace.
    for(let i=0;i<size;i++){
      const start=2*(i%width+Math.floor(i/width)*terrainWidth);
      let high=-Infinity;
      for(let v=0;v<3;v++)for(let u=0;u<3;u++)high=Math.max(high,samples[start+v*terrainWidth+u]);
      levels[i]=high+.23;
    }
  }
  function heightAt(values,w,h,x,y){
    x=Math.max(0,Math.min(w-1,x));y=Math.max(0,Math.min(h-1,y));
    const a=Math.min(w-2,Math.floor(x)),b=Math.min(h-2,Math.floor(y)),i=b*w+a;
    const s=x-a,t=y-b;
    return (1-t)*((1-s)*values[i]+s*values[i+1])+t*((1-s)*values[i+w]+s*values[i+w+1]);
  }
  function grade(x,y){return heightAt(levels,width,height,x,y)}
  function roadHeight(p,plan,roads,home){
    const q=plan.nearest(p,8);
    if(q?.l.kind==='road'){
      const v=roads[q.l.id].levels;
      if(v?.length){
        const at=((q.l.s||0)+q.at)/(q.l.curve||q.l).len*(v.length-1),i=Math.min(v.length-2,Math.floor(at));
        return v[i]+(v[i+1]-v[i])*(at-i);
      }
    }
    if(q?.l.kind!=='lane'&&Number.isFinite(home?.roadH))return home.roadH;
    const v=local(p.x,p.z);
    return grade(v.x,v.y);
  }
  function soil(x,z){
    return ground?heightAt(ground,terrainWidth,terrainHeight,
      (x-base.x)*2/step+width,(z-base.z)*2/step+height):0;
  }
  function rng(seed){return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)}
  // Layout and terrain buffers are prepared only when the plan changes.
  // Homes, trees and fittings reference the same catalog as the original city.
  function bake(grid,builds,fronts=entrances(grid),extension={}){
    const homes=[],trees=[],pieces={},flags=[],positions=[],colors=[],surfaces=[],normals=[],indices=[];
    const pending=new Set(builds.map(b=>b.i));
    const reserved=new Set(extension.plots||[]);
    const masks=[],feet=[];
    const footprints={hall:[23,13],tower:[6,6],canopy:[11,6],store:[10,10],
      stall:[4.6,3],stall2:[4.6,3],well:[2.8,2],works:[22,18],cart:[1.85,2]};
    Object.assign(footprints,{materials:[12,9],que:[4,4],loft:[21.5,12.4],portico:[17.5,6.2],stable:[17.5,6.2],
      mill:[7,3],forge:[6,6],horse:[.6,2],silk:[7.5,.7],arms:[7.5,.7],herbs:[7.5,2]});
    const palette=new Map();
    const linear=n=>{const v=n/255;return v<.04045?v/12.92:((v+.055)/1.055)**2.4};
    function quad(a,b,c,d,color,mat,light=1,width=1,depth=1){
      if(!palette.has(color))palette.set(color,[linear(color>>16),linear(color>>8&255),linear(color&255)]);
      const [red,green,blue]=palette.get(color);
      const i=positions.length/3;
      const u=b[0]-a[0],v=b[1]-a[1],w=b[2]-a[2],p=d[0]-a[0],q=d[1]-a[1],r=d[2]-a[2];
      const x=v*r-w*q,y=w*p-u*r,z=u*q-v*p,f=1/(Math.hypot(x,y,z)||1);
      for(const pt of [a,b,c,d]){
        positions.push(...pt);colors.push(red*light,green*light,blue*light);
        normals.push(x*f,y*f,z*f);
      }
      surfaces.push(0,0,mat,width,0,mat,width,depth,mat,0,depth,mat);
      indices.push(i,i+1,i+2,i,i+2,i+3);
    }
    const dirt=0x90826a,lane=0x9e9075;
    // Slope the verge down into the terrain on both sides. The same profile
    // is used at the centre of a cell, across parcel seams and at T-junctions.
    function verge(a,b,u,v){
      const len=Math.hypot(b[0]-a[0],b[2]-a[2]);
      if(len<.01)return;
      if((b[2]-a[2])*u<(b[0]-a[0])*v)[a,b]=[b,a];
      const edge=(p,off,drop)=>[p[0]+u*off,p[1]-drop,p[2]+v*off];
      const c=edge(a,.78,.072),d=edge(b,.78,.072);
      quad(a,b,d,c,dirt,10,.88,len,.78);
      quad(c,d,edge(b,3.51,1.64),edge(a,3.51,1.64),0x817855,10,.87,len,3.11);
    }
    // An individual road has tapered dirt shoulders.
    // Its texture coordinates span the whole carriageway so the wheel ruts
    // carry through the grade changes instead of repeating every metre.
    function ribbon(a,b,wa,wb,shade=1,edges=true){
      const dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz);
      if(len<.01)return;
      const u=dz/len,v=-dx/len;
      const at=(p,l,h=0)=>[p[0]+l*u,p[1]+h,p[2]+l*v];
      const A=at(a,wa*.5),B=at(a,-wa*.5),C=at(b,-wb*.5),D=at(b,wb*.5);
      quad(A,B,C,D,lane,14,shade,1,len);
      if(!edges)return;
      verge(A,D,u,v);verge(B,C,-u,-v);
    }
    function road(i,x,z,y,rand){
      const dirs=facing.map((_,s)=>grid[neighbour(i,s)]===1);
      const entry=entries.find(g=>g.id===i);
      if(entry)dirs[0]=true;
      const links=dirs.filter(Boolean).length;
      const main=i%width===6||Math.floor(i/width)===7;
      const w=main?10.35:7.17,r=w*.5;
      const axis=dirs[1]||dirs[3]?1:0;
      const [sx,sz]=facing[axis];
      ribbon([x-sx*r,y,z-sz*r],[x+sx*r,y,z+sz*r],w,w,1,false);
      for(let j=0;j<4;j++){
        const [dx,dz]=facing[j];
        if(!dirs[j]){
          // Join the gate path of the adjacent courtyard at the road edge.
          const parcel=neighbour(i,j),k=grid[parcel];
          const edge=(off=0,d=0,drop=0)=>[x+dx*(r+d)+dz*off,y-drop,z+dz*(r+d)-dx*off];
          if(fronts[parcel]===i){
            const v=grade(i%width+dx,Math.floor(i/width)+dz);
            const wide=k===5||k===3?5.4:3.4;
            ribbon(edge(),[x+dx*24,(v+y)*.5+.046,z+dz*24],wide+1,wide,.92);
            for(const sign of [-1,1])verge(edge(sign*(wide+1)/2),edge(sign*r),dx,dz);
          }else if(links===1&&dirs[(j+2)%4]){
            const taper=edge(0,2.35,.065);
            ribbon(edge(),taper,w,w*.86,.96);
            ribbon(taper,edge(0,7.14,1.52),w*.86,w*.36,.83);
          }else verge(edge(-r),edge(r),dx,dz);
          continue;
        }
        const start=[x+dx*r,y,z+dz*r];
        if(entry&&j===0){
          // The last bend tapers to the actual six-metre wooden bridge.
          const relay=entry.id!==gate&&site&&!site.second;
          const surface=relay?y:.155;
          ribbon(start,[entry.x,surface,entry.z-.02],w,6.12);
          if(relay){
            for(const side of [-1,1])(pieces.post??=[]).push([entry.x+side*4,y,entry.z-4,0,1.32,1]);
            (pieces.cart??=[]).push([entry.x+3,y,entry.z-8,.24,1,1]);
          }
        }else{
          const next=i+dz*width+dx;
          const endY=grade(next%width,Math.floor(next/width));
          const wide=(next%width===6||Math.floor(next/width)===7)?10.35:7.17;
          ribbon(start,[x+dx*24,(endY+y)*.5,z+dz*24],w,(wide+w)*.5);
        }
      }
      // Roads do not occupy a rectangular lawn. Clumps of shade and small
      // shrubs leave the entrances to each adjacent parcel unobstructed.
      for(const s of [-1,1])for(const d of [-1,1]){
        const u=s*(8.8+rand()*9.7),v=d*(9.3+rand()*11.1);
        if(rand()<(main?.73:.55)){
          const floor=soil(x+u,z+v);
          trees.push({x:x+u,y:floor-.12,z:z+v,h:6.1+rand()*7.9,pine:rand()<.11});
          if(rand()<.39)trees.push({x:x+u+1.32,y:floor-.08,z:z+v+1.63,h:2.6+rand()*3,pine:false});
        }
      }
      if(links>2){
        (pieces.post??=[]).push([x-r-1.34,y-.09,z-r-1.23,0,1,1]);
      }
    }
    // Same 48 m module and road-facing local axes as the old city. Each
    // compound has a distinctive working yard as well as a roof silhouette.
    function facility(k,{part,house,patch,tree,rand,standard}){
      const army=k>=21&&k<=24,office=k>=25;
      const half=Math.PI/2;
      const pair=fn=>{for(const s of [-1,1])fn(s)};
      const grove=(x,z)=>tree(x,z,7.4+rand()*4);
      const wings=(x,z,w=15,d=7,t=5)=>pair(s=>house(s*x,z,w,d,4.4,t,-s*half));
      const aisle=(w=4.5)=>patch(0,8,w,29,.055,office?0xaaa087:lane,office?6:14);
      const hall=(type='hall',z=-12.3)=>part(type,0,z);
      const hoist=()=>pair(s=>standard(s*6.5,16.7));
      part(army?'stockade':'wall',0,0);
      patch(0,0,43.39,43.39,.022,army?0x987d5c:office?0xa19678:0x938459,office?6:12,.91+rand()*.13);
      aisle(office?6.1:4.7);
      if(army)hoist();
      switch(k){
        case 11: // Public well, water troughs and a roofed resting place.
          patch(0,1,24,24,.072,0x989487,6);
          part('well',0,0,0,2.15,.07);
          for(const s of [-1,1]){
            patch(s*9,1,3.15,14,.105,0x597f79,11);
            part('portico',s*16.36,.31,-s*half,.93);
            grove(s*17,16);grove(s*15,-14);
            part('post',s*5.32,16);
          }
          house(0,-16,17,7.2,3.78,6);
          break;
        case 12: // Medical hall flanked by herb gardens and drying trays.
          hall();wings(17.3,4,19,6.5,6);
          pair(s=>{
            for(let j=0;j<5;j++)patch(s*8,.1+j*1.94,6.8,1.4,.076,j%2?0x768740:0x576630,10);
            part('herbs',s*8,12);grove(s*16,17);
            tree(s*16,-13,10.4,true);
          });
          part('well',-5.48,17.87,0,.84);
          break;
        case 13: // Public granaries open onto a distribution court.
          pair(s=>{
            part('store',s*11.83,-10,0,1.51);
            part('portico',s*11.7,6,0,.91);
            part('stall',s*10.9,11.4);
            grove(s*18.4,17);
          });
          part('cart',4.2,15,-.33);
          break;
        case 14: // Lecture court and twin colonnades.
          hall('hall',-12);
          patch(0,6,24,20,.074,0xa89d83,6);
          pair(s=>{
            part('portico',s*15.6,6,-s*half,1.22);
            tree(s*16.8,-13,13.6,true);grove(s*9.1,6);
            part('post',s*6,15.71);
          });
          break;
        case 15: // A pair of treadle mills powered by a side channel.
          patch(0,1,41.5,6.2,.08,0x557771,11);
          patch(0,1,5.8,6.8,.15,0x856244,3);
          house(0,-12.6,29,11.2,5.2,3);
          pair(s=>{
            part('mill',s*10.8,1);
            part('hay',s*6,12,.24,1.21);
            part('store',s*15,12.5,0,.96);
            grove(s*18,-15);
          });
          break;
        case 16: // Mulberry rows, rearing shed and framed skeins.
          for(const s of [-1,1]){
            for(let u=0;u<3;u++){
              const x=s*(5.5+u*6.02);
              patch(x,3.75,5.39,31,.074,u%2?0x71783b:0x7b8041,10);
              for(let j=0;j<5;j++)tree(x+rand()-.5,-8.74+j*6.28,4.92+rand()*2.68,false);
            }
          }
          house(0,-16.17,19.34,7.24,4.46,3);
          part('silk',-15.26,-15.33,0,.88);
          part('hay',16,-15,0,.84);
          break;
        case 17: // Central market pavilion, corner stands and open alleys.
          patch(0,0,39,35,.076,0xa38f71,6);
          part('canopy',0,-1.64,0,1.28,.09);
          for(const dir of [-1,1])for(const s of [-1,1]){
            part(dir===s?'stall':'stall2',s*11.33,dir*13.1,dir>0?Math.PI:0,1.45,.09);
            part(s>0?'stall':'stall2',s*16.21,dir*4.18,-s*half,1.48,.09);
            grove(s*18.65,dir*17.34);
          }
          pair(s=>part('post',s*5.21,9.91));
          break;
        case 18: // Merchants' lodging with stabling and luggage carts.
          hall('loft');wings(16,3.34,17.4,7.87,2);
          part('stable',-11.9,16.12,Math.PI,.82);
          part('horse',-10.33,10.48,1.21,1.36);
          part('cart',5,8,.51,1.03);part('cart',8,8,.51,1.03);
          grove(15.82,16.7);grove(17,-13.8);grove(-17,-13.8);
          break;
        case 19: // Looms and polychrome lengths of brocade.
          house(0,-14.46,29.14,10.58,6.1,7);
          wings(17,5,21,6.94,2);
          pair(s=>{
            for(const z of [-4,4,12])part('silk',s*7.82,z,0,1.17);
            grove(s*15.49,18);grove(s*18,-16);
          });
          break;
        case 20: // Through lane leading to a relay stable.
          hall('canopy',-14.3);
          pair(s=>{
            part('stable',s*15.56,-2.72,-s*half,1.27);
            part('horse',s*8.6,-2.21,-s*half,1.32);
            part('cart',s*7.2,11.42,-s*.17,1.28);
            grove(s*17.03,16.2);part('post',s*4.9,16);
          });
          break;
        case 21: // Armourers' furnaces and racks of finished spears.
          house(0,-13.6,26,10.19,4.97,1);
          pair(s=>{
            part('forge',s*12.4,-1,0,1.31);
            for(const z of [7,13])part('arms',s*13,z,0,1.21);
            part('hay',s*18,-14,.06,.96);
          });
          break;
        case 22: // Pairs of stalls opening into a central exercise yard.
          patch(0,1,23.93,30,.084,0x9c875d,10);
          pair(s=>{
            for(const z of [-10,9])part('stable',s*16.62,z,-s*half,.98);
            for(const z of [-9,-2,5,11])part('horse',s*(6.9+rand()*2),z+rand(),-s*(1.24+rand()*.62),1.36,.07,.71+rand()*.62);
            part('hay',s*4.22,-15,0,1.35);
          });
          break;
        case 23: // A tall signal tower and guard huts.
          patch(0,-3.3,16,16,.08,0x8d826a,6);
          part('tower',0,-3.3,0,1.89,.1);
          wings(16,1,21,7.5,1);
          for(const s of [-1,1]){
            part('tower',s*16.5,-15,0,.8);
            part('post',s*14,15);
          }
          break;
        case 24: // Guarded depot.
          for(const s of [-1,1]){
            for(const z of [-13.63,-.82])part('store',s*11.37,z,0,1.05);
            part('tower',s*16.67,14,0,.87);
            part('cart',s*6.45,8.77,.32,1.27);
          }
          break;
        case 25: // County court, raised audience hall and paired watch gates.
          hall('loft');
          patch(0,7,22,19,.088,0xae9f88,6);
          wings(16.32,3.56,16.77,7.46,5);
          pair(s=>{
            part('que',s*8.54,15.31,0,1.06,.1);
            tree(s*16,-14.6,13.42,true);tree(s*17.44,16.62,9.2,true);
          });
          break;
        case 26: // Archive galleries face each other across a narrow court.
          house(0,-14.13,24.29,9.29,5.75,5);
          wings(14.27,4.69,23.92,9.74,1);
          pair(s=>{
            part('portico',s*7.08,3.43,-s*half,.92);
            part('post',s*6.36,14);tree(s*17,-12.81,10.53,true);
          });
          break;
        case 27: // Timber and stone yard.
          house(-4.47,-14.33,24.61,9.26,4.79,6);
          for(const z of [-1,11])part('materials',-10.3,z,0,1.14);
          part('portico',14,-5.5,-half,1.32);
          part('cart',13,10,.42,1.54);grove(-17,16);grove(17,17);
          break;
        case 28: // Garden reception pavilion with a central approach.
          hall('loft',-11.32);
          for(const s of [-1,1]){
            patch(s*11.84,8,14.64,17.26,.07,0x628984,11);
            patch(s*11.17,7.51,13.44,3.27,.157,0x8e6446,3);
            part('canopy',s*14.81,7.56,-s*half,.79,.18);
            part('post',s*4.48,13.23);
            grove(s*16.93,-9.3);grove(s*12,17.63);grove(s*7.56,1.18);
          }
          break;
      }
    }
    function lot(id,k,cx,cz,level,angle,scale,front,rand,urban,parcel){
      const c=Math.cos(angle)*scale,s=Math.sin(angle)*scale;
      // A small urban lot has fewer buildings, not half-height doors or floors.
      const compact=scale<.7,vertical=Math.max(.92,scale);
      const coord=(x,z,h=0)=>[cx+x*c+z*s,level+h*vertical,cz+z*c-x*s];
      function part(name,x,z,turn=0,m=1,h=0,brightness=1){
        const pt=coord(x,z,h),a=angle+turn;
        (pieces[name]??=[]).push([...pt,a,scale*m,brightness,vertical*m]);
        const footprint=footprints[name];
        if(footprint)feet.push([pt[0],pt[2],footprint[0]*scale*m,footprint[1]*scale*m,Math.cos(a),Math.sin(a),.8]);
        if(name==='wall'||name==='stockade'){
          for(const [dx,dz] of facing){
            const [x,,z]=coord(dx*22.38,dz*22.38);
            feet.push([x,z,dx?.61:44.86*scale,dz?.61:44.86*scale,Math.cos(a),Math.sin(a),.69]);
          }
        }
      }
      function house(x,z,w,d,h,type,turn=0){
        const [a,y,b]=coord(x,z,.045);
        const tilt=(rand()-.5)*.043;
        homes.push({x:a,y,z:b,w:w*scale,d:d*scale,h:h*vertical,type,angle:angle+turn+tilt,light:.74+rand()*.51});
      }
      function tree(x,z,h,pine=rand()<.095){
        const [a,y,b]=coord(x,z,-.06);
        trees.push({x:a,y,z:b,h:h*vertical,pine});
      }
      function patch(x,z,w,d,h,color,mat=10,tint=1){
        const at=(a,b)=>coord(x+a*w*.5,z+b*d*.5,h);
        quad(at(-1,1),at(1,1),at(1,-1),at(-1,-1),color,mat,tint);
      }
      function standard(u,v){
        part('mast',u,v);
        const [x,y,z]=coord(u,v-1.97,14.48);
        flags.push({x,y,z,id:cityId,w:5.63*vertical,h:3.81*vertical,angle});
      }
      const half=urban?23.3:23.85;
      if(reserved.has(id)){
        // Mark the surveyed boundary without erecting a building or a
        // construction scaffold before the magistrate has paid the crew.
        patch(0,0,44,44,.02,0x80774b);
        for(const sign of [-1,1]){
          patch(0,sign*20,41,.64,.055,0xdfc48c);
          patch(sign*20,0,.64,41,.055,0xdfc48c);
          for(const v of [-20,20])part('post',v,sign*20,0,.7);
        }
        return;
      }
      patch(0,0,half*2,half*2,0,k===4?0x807945:dirt,10,.84+rand()*.18);
      if(!urban){
        for(let j=0;j<4;j++){
          const [dx,dz]=facing[j],r=half,outer=r+1.95;
          const pt=(l,a,h)=>coord(dx*l+dz*a,dz*l-dx*a,h);
          const base=parcel?Math.min(-1.6,parcel.base-level-1):-1.6;
          quad(pt(r,r,0),pt(r,-r,0),pt(outer,-outer,base),pt(outer,outer,base),0x837953,10,.8);
        }
      }
      const pathWidth=k===3||k===5?5.4:3.4;
      if(urban){
        ribbon(coord(0,20,.032),coord(0,(front-3.3)/scale,.014),pathWidth*scale,3.55,.92,false);
      }else if(parcel){
        const entry=coord(0,24,.054);
        ribbon(coord(0,20,.047),entry,pathWidth,pathWidth,.92,false);
        ribbon(entry,[parcel.foot.x,parcel.roadH+.04,parcel.foot.z],pathWidth,pathWidth+.75,.94);
      }else if(fronts[id]>=0){
        const [dx,dz]=facing[Math.round(angle/(Math.PI/2))%4];
        const gy=grade(id%width+dx,Math.floor(id/width)+dz);
        ribbon(coord(0,20,.045),coord(0,24,(gy-level)*.5+.046),pathWidth,pathWidth,.92,false);
      }
      if(pending.has(id)){
        patch(0,0,37,34,.032,0x907553,10);
        part('works',0,0);return;
      }
      if(k===2){
        part('wall',0,0);
        const tile=rand()<.43?6:rand()<.76?1:0;
        if(compact){
          patch(0,0,43,43,.029,0x89835e,12);
          patch(0,11,5.3,22,.05,lane,14);
          house(0,-13.6,28.3,11.4,4.7,tile);
          for(const sign of [-1,1])house(sign*15.2,4,18.5,8.62,3.77,tile,-sign*Math.PI*.5);
          tree(-4.72,2.8,7.3);part('well',6.61,11.23,0,.93,.05);
          return;
        }
        for(const v of [-1,1])for(const u of [-1,1]){
          const x=u*11.31,z=v*10.89,loft=rand()<.195;
          const family=rand()<.67?tile:rand()<.29?3:6;
          patch(x,z,20.55,19.88,.029,rand()<.68?0x8e8661:dirt,12,.78+rand()*.33);
          house(x,z-5.82,11.63+rand()*3.1,5.16+rand(),3.71+rand()*1.14,loft?8:family);
          if(rand()<.68)house(x,z+6.26,10.12+rand()*2,4.56,3.13+rand(),rand()<.26?2:tile,Math.PI);
          for(const a of [-1,1]){
            if(rand()<.64)house(x+a*7.01,z+.48,6.13+rand()*.73,3.43,3+rand()*.96,family,-a*Math.PI*.5);
            else tree(x+a*7.07,z+1.2,5.7+rand()*5.4);
          }
          if(rand()<.84)tree(x+(rand()-.5)*6.5,z+.42,4.1+rand()*6.3);
        }
        patch(0,.72,3.28,43,.05,lane,14);
        part('well',-4.82,.11,0,.72,.04);
      }else if(k===3){
        part('wall',0,0);
        patch(0,0,7.27,45,.047,0xa8987c,14);
        patch(0,0,43,5.34,.04,0xa39376,10);
        for(const u of [-1,1]){
          if(compact){
            for(const j of [-1,1])house(u*14.8,j*10.3,16.8,10,4.3,j===1?7:2,-u*Math.PI*.5);
            for(const j of [-1,0,1])part(rand()<.5?'stall':'stall2',u*6.3,j*9,-u*Math.PI*.5,1.08,.04);
          }else{
            for(let j=-1;j<=1;j++){
              house(u*16,j*13.41,10.86,6.6,4.17+rand()*1.25,j===0?7:2,-u*Math.PI*.5);
            }
            for(const j of [-3,-2,-1,1,2,3])part(rand()<.5?'stall':'stall2',u*7.3,j*5.7,-u*Math.PI*.5,.93,.04);
          }
          tree(u*10.4,-19.43,7.41+rand()*4);
          tree(u*10.4,19,6.8+rand()*5.4);
          part('post',u*3.92,5.32);
        }
        if(!compact)part('cart',3.92,-4,-.45,.96);
      }else if(k===4){
        const dyke=rand()*.87+.06,rows=rand()<.61?2:3;
        const hues=[0x919045,0x989445,0x81863c,0x797932,0xab984a,0x779053,0xa2994c];
        const side=rand()<.5?-1:1,hasBarn=rand()<.31;
        const across=rand()<.5;
        patch(0,-1.5,1.07,44,.041,0x54716a,11);
        for(const u of [-1,1])for(let j=0;j<rows;j++){
          const depth=45/rows-1.11,x=u*11.75,z=(j+.5-rows/2)*(45/rows);
          const h= .091+rand()*.093;
          if(hasBarn&&j===rows-1&&u===side){
            patch(x,z,21.23,depth,.069,0x8d8059,12);
            house(x,z-1.39,compact?16:11+rand()*3,compact?8:5,3.48,3);
            tree(x+8,z+2,8.6);part('hay',x-7.37,z+3,.11,.87);
            continue;
          }
          const shade=hues[Math.floor(rand()*hues.length)];
          patch(x,z,21.1,depth,h,shade,10,.84+dyke*.19);
          const n=across?Math.round(depth/1.34):15;
          for(let q=0;q<n;q++){
            const t=(q+.5)/n-.5;
            patch(x+(across?0:20.6*t),z+(across?depth*t:0),across?20.63:.77,across?.71:depth-.18,h+.068,shade,10,1.01+rand()*.46);
          }
        }
        if(rand()<.57)tree(-side*21.58,20.94,4.6+rand()*5.6);
        if(rand()<.23)tree(side*21.64,-21.11,6.34+rand()*4.71);
      }else if(k===5||k===8){
        part('stockade',0,0);
        patch(0,1,39,35,.029,0x9c805e,10);
        if(k===5){
          for(const sign of [-1,1]){
            for(const z of compact?[-13,2]:[-14,-3,8])house(sign*12.57,z,compact?16.8:13.16,compact?9.8:6.26,4.38,1);
            part('tower',sign*16.35,16.66,0,.814);
          }
          part('canopy',0,-13.61,0,.81);
        }else{
          part('hall',0,-13);
          for(let j=-2;j<=2;j++)part('target',j*6.2,-1.1,0,1,.03);
          for(const sign of [-1,1])house(sign*17.21,8.6,11.33,6.8,4,3,sign*Math.PI*.5);
        }
        for(const u of [-1,1])standard(u*5.86,16.37);
      }else if(k===6){
        part('wall',0,0);
        for(const u of [-1,1]){
          house(u*11.31,-13.47,16.45,compact?11.24:8.75,5.84,4);
          if(compact)part('store',u*11.92,3.6,0,1.18);
          else for(const q of [0,12.82])part('store',u*11.92,q,0,.88+rand()*.211);
          tree(u*19,16,5.73+rand()*4.53);
        }
        part('cart',2,7,-.3);
      }else if(k===7){
        patch(0,-2,41,36,.08,0x527272,11);
        for(const u of [-1,1]){
          patch(0,21,2.43,6,.086,0x58766a,11);
          part('embankment',u*20.2,-2);
          tree(u*18,19,8.42+rand()*2.4);
          tree(u*15,20,5.32+rand()*4.6);
        }
        part('sluice',0,0);
        house(12,-16.98,9.23,5.13,3.73,3);
      }else if(k===9){
        part('wall',0,0);part('hall',0,-8.3);
        for(const sign of [-1,1]){
          house(sign*15.84,7,15.1,7.6,4.8,5,-sign*Math.PI*.5);
          tree(sign*9.54,11.7,9+rand()*3.61);
          tree(sign*17.91,-14.53,6.72+rand()*5.12);
        }
        patch(0,10.65,5.4,23,.035,0xaf9a7f,6);
        part('post',5.07,14);part('post',-5.07,14);
      }else if(k>=11)facility(k,{part,house,tree,patch,rand,standard});
    }
    for(let i=0;i<size;i++){
      const k=grid[i];if(!k)continue;
      const col=i%width,row=Math.floor(i/width),{x,z}=gridPoint(col,row),y=grade(col,row);
      const rand=rng(seed+92821+1319*i);
      masks.push(x,z);
      if(k===1){road(i,x,z,y,rand);continue}
      const gate=extension.refront?.get(i);
      const side=gate?gate.side:fronts[i]<0?0:facing.findIndex((_,s)=>neighbour(i,s)===fronts[i]);
      if(side)rand();
      let connection;
      if(gate){
        const v=local(gate.x,gate.z);
        connection={foot:gridPoint(v.x,v.y),base:y-.6,roadH:gate.roadH};
      }
      lot(i,k,x,z,y,side*Math.PI/2,1,48,rand,false,connection);
    }
    // Rotate only the exterior. Streets, registered households, terrain
    // masks, roof shadows and the ray picker now share the city's axes.
    if(turn){
      const spin=(arr,i,j)=>{
        const x=arr[i],z=arr[j];
        arr[i]=x*co+z*si;arr[j]=z*co-x*si;
      };
      for(const a of [positions,normals])for(let i=0;i<a.length;i+=3)spin(a,i,i+2);
      for(const o of [...trees,...homes,...flags]){
        Object.assign(o,rotate(o.x,o.z));
        if(o.angle!==undefined)o.angle+=angle;
      }
      for(const list of Object.values(pieces))for(const p of list){spin(p,0,2);p[3]+=angle}
      for(let i=0;i<masks.length;i+=2)spin(masks,i,i+1);
      for(const r of feet){spin(r,0,1);spin(r,5,4)}
    }
    // Player roads and ribbon frontages are already in the town's metre
    // axes. Keep the actual oblique tangent for yards, doors and access paths.
    const routes=[];
    for(const [j,road] of (extension.roads||[]).entries()){
      const {a,b,levels=[]}=road;
      const path=extension.profiles?.[j]||[a,b];
      const street=extension.streets?.[j],width=street?.width||9,half=width/2;
      if(road.order){
        for(let i=0;i<path.length;i+=3){
          const p=path[i];
          (pieces.post??=[]).push([p.x,levels[i]??.24,p.z,0,.7,1]);
          if(road.due&&i%9===0)(pieces.materials??=[]).push([p.x,levels[i]??.24,p.z,0,.65,1]);
        }
        continue;
      }
      const color=width<6?0xa3865e:width>=16?0x938d7e:width>=12?0xae9978:lane;
      const at=i=>[path[i].x,levels[i]??.24,path[i].z];
      // Shared cross sections carry the two wheel tracks and their sloped
      // verges through each bend without cracks between the road strips.
      function edge(i,d,h=0){
        const {x,z,dx,dz}=path[i];
        return [x+dz*d,(levels[i]??.24)-h,z-dx*d];
      }
      for(let i=1;i<path.length;i++){
        const u=path[i-1],v=path[i],len=Math.hypot(v.x-u.x,v.z-u.z);
        routes.push([u.x,u.z,v.x,v.z,width]);
        if(!street){ribbon(at(i-1),at(i),width,width);continue}
        const strip=(right,left,colour,material=14)=>quad(edge(i-1,right),edge(i-1,left),
          edge(i,left),edge(i,right),colour,material,1,material===14?1:right-left,len);
        // A single worn earth track, a street, a gravel relay road with
        // edging, or two carriageways flanking a narrow stone course.
        if(width<12)strip(half,-half,color,width<6?10:14);
        else{
          const rim=half-.56;
          strip(half,rim,0x857767,1);strip(-rim,-half,0x857767,1);
          if(width<16)strip(rim,-rim,color);
          else{
            strip(rim,.52,color);strip(-.52,-rim,color);
            strip(.52,-.52,0xb9ab8e,1);
          }
        }
        for(const side of [-1,1]){
          const m=side===1?i-1:i,n=side===1?i:i-1;
          const x=half*side,y=(half+.78)*side,z=(half+3.5)*side;
          quad(edge(m,x),edge(n,x),edge(n,y,.072),edge(m,y,.072),dirt,10,.88,len,.78);
          quad(edge(m,y,.072),edge(n,y,.072),edge(n,z,1.64),edge(m,z,1.64),0x817855,10,.87,len,3.11);
        }
      }
      for(const center of [at(0),at(path.length-1)]){
        const radial=i=>[center[0]+half*Math.sin(i*Math.PI/8),center[1]-.016,center[2]+half*Math.cos(i*Math.PI/8)];
        for(let i=0;i<16;i+=2)quad(center,radial(i),radial(i+1),radial(i+2),color,10,1);
      }
    }
    if(extension.second&&grid[entries[1].id]!==1&&extension.roads?.length){
      const p=point(11,14),q=gates[1];
      ribbon([p.x,grade(11,14),p.z],[q.x,.155,q.z],8,6.12);
    }
    if(extension.clear){
      for(let i=trees.length-1;i>=0;i--){
        const t=trees[i];
        if(extension.clear(t.x,t.z,2.5))trees.splice(i,1);
      }
    }
    const rotated=[];
    for(const [j,o] of (extension.parcels||[]).entries()){
      if(!o)continue;
      const i=size+vacant.length+j;
      rotated.push(o.x,o.z,o.a);
      lot(i,o.k,o.x,o.z,o.h,o.a,o.w/48,o.front,rng(seed+i*1731+1223),false,o);
    }
    for(const {id,x,z,w,side,front} of vacant){
      if(grid[id])lot(id,grid[id],x,z,.285,side*Math.PI/2,w/48,front,rng(seed+id*1731+1223),true);
    }
    return {positions:new Float32Array(positions),colors:new Float32Array(colors),surfaces:new Float32Array(surfaces),
      normals:new Float32Array(normals),indices:new Uint32Array(indices),homes,trees,pieces,flags,masks,feet,routes,rotated};
  }
  return {cityId,turn,angle,local,contains,inner,width,height,step,size,origin,vacant,gates,gate,point,grade,entrances,bake,poseSize,
    terrainWidth,terrainHeight,survey,levels,roadHeight};
}
if(typeof module!=='undefined')module.exports={chengduWorks};
