// SPDX-License-Identifier: MPL-2.0
'use strict';
// Exercise the shipping Worker rules one day per snapshot, including the
// real autosave encoder. No browser, rendering or storage I/O in this timing.
const assert=require('node:assert/strict');
const G=require('../src/game.js');
const {chengduSimulation}=require('../src/campaign/simulation.js');
const cities=G.create().cities.map((city,i)=>{
  const {x,z,rank,kind}=G.atlas.places[i];
  return {...city,x,y:z,rank,kind};
});
const days=720;
let snapshot;
const engine=chengduSimulation(data=>{snapshot=data});
engine.receive({type:'init',cities,links:G.neighbors,player:0,seed:215});
engine.receive({type:'focus',value:false});
const times=[];
for(let d=1;d<=days;d++){
  const start=performance.now();
  engine.receive({type:'step',days:1});
  times.push(performance.now()-start);
  assert.equal(snapshot.day,d);
  assert.equal(snapshot.provinces.length,cities.length);
  assert.equal(snapshot.mesh,undefined);
  assert.equal(snapshot.agents,undefined);
}
times.sort((a,b)=>a-b);
const mean=times.reduce((sum,t)=>sum+t,0)/times.length;
const quantile=p=>times[Math.ceil(times.length*p)-1].toFixed(2);
console.log(cities.length+' 城 · '+days+' 日 · 含每日快照与存档序列化');
console.log('每个游戏日平均 '+mean.toFixed(2)+' ms · P95 '+quantile(.95)+' ms · P99 '+quantile(.99)+' ms');
console.log('末日存档 '+(Buffer.byteLength(snapshot.save)/1024).toFixed(1)+' KiB · 不含线程通信、磁盘写入或渲染');
