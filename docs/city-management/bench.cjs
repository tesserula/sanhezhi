// SPDX-License-Identifier: MPL-2.0
'use strict';
// 设计阶段的独立负载实验。只读现有战役，不接入游戏，不生成存档。
// node docs/city-management/bench.cjs [每城路网边长，默认16] [测量天数，默认1440]
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const os = require('node:os');
const game = require('../../src/game.js');
const world = require('../../src/world/geography.js').create();
const plans = world.towns.map(require('../../src/world/cities/plans.js').plan);
const start = game.create(0, 42);
const side = Number(process.argv[2] ?? 16);
const days = Number(process.argv[3] ?? 1440);
assert(Number.isInteger(side) && side >= 4 && side <= 48);
assert(Number.isSafeInteger(days) && days >= 100 && days <= 3600);
const warmup = 360;
const size = side * side, count = plans.length, edges = 2 * side * (side - 1);
const area = plans.map(p => p.area).sort((a,b) => a - b);
const distance = world.towns.flatMap(a => world.towns.slice(a.id + 1).map(b =>
  [Math.hypot(a.x - b.x, a.z - b.z), a.name, b.name])).sort((a,b) => a[0] - b[0]);
const army = start.cities.reduce((n,c) => n + c.troops, 0);
const gates = plans.reduce((n,p) => n + p.gates.length, 0);
console.log({node: process.version, cpu: os.cpus()[0].model, count, roads: game.roads.length,
  gates, areaMedian: area[Math.floor(count/2)], closestPair: distance[0], army,
  syntheticPopulation: army * 8, lots: count * size, undirectedEdges: count * edges, days});

// 每个节点挂一个合成街坊，四邻接，边权为正整数。两个服务方向分别做多源 Dijkstra。
// 使用全城共用的临时二叉堆，不为每次松弛创建对象。
const heap = new Float64Array(2 * edges + 5);
let length = 0;
function push(value) {
  let i = ++length;
  while (i > 1 && heap[i >> 1] > value) { heap[i] = heap[i >> 1]; i >>= 1; }
  heap[i] = value;
}
function pop() {
  const result = heap[1], tail = heap[length--];
  let i = 1;
  while ((i << 1) <= length) {
    let j = i << 1;
    if (j < length && heap[j+1] < heap[j]) j++;
    if (tail <= heap[j]) break;
    heap[i] = heap[j]; i = j;
  }
  heap[i] = tail;
  return result;
}
function route(city, cost, a, b) {
  cost.fill(0x3fffffff);
  cost[a] = cost[b] = 0;
  push(a); push(b);
  function visit(j, d) {
    if (d >= cost[j]) return;
    cost[j] = d;
    push(d * size + j);
  }
  while (length) {
    const key = pop(), i = key % size, d = Math.floor(key / size);
    if (cost[i] !== d) continue;
    if (i % side) visit(i-1, d + city.east[i-1]);
    if ((i+1) % side) visit(i+1, d + city.east[i]);
    if (i >= side) visit(i-side, d + city.south[i-side]);
    if (i+side < size) visit(i+side, d + city.south[i]);
  }
}
function rebuild(c) {
  route(c, c.depot, 0, size-1);
  route(c, c.market, side-1, size-side);
}
function makeCity({id, troops}) {
  const c = {id, day:0, food:0, need:0, sales:0, net:0, people:0,
    east:new Uint8Array(size), south:new Uint8Array(size),
    depot:new Int32Array(size), market:new Int32Array(size),
    residents:new Uint32Array(size), troops:new Uint32Array(size),
    workers:new Uint32Array(size), merchants:new Uint32Array(size)};
  const share = (n,i) => Math.floor(n / size) + Number(i < n % size);
  for (let i=0; i<size; i++) {
    c.east[i] = 1 + (i * 17 + id) % 9;
    c.south[i] = 1 + (i * 7 + id) % 13;
    c.troops[i] = share(troops,i);
    c.residents[i] = share(troops*7,i) + c.troops[i];
    c.workers[i] = share(troops*3,i);
    c.merchants[i] = share(Math.floor(troops/2),i);
    c.people += c.residents[i];
  }
  rebuild(c);
  assert(c.depot.every(n => n < 0x3fffffff) && c.market.every(n => n < 0x3fffffff));
  return c;
}
// 只模拟整数吞吐成本，比例用于负载生成，不代表经济平衡。每个测试日处理全部城。
function tick(cities, day) {
  for (const c of cities) {
    if ((day+c.id) % 10 === 0) {
      const i = (day+c.id) % (size-side);
      c.south[i] = (c.south[i] % 13) + 1;
      rebuild(c);
    }
    let output=0, sales=0, need=0;
    for (let i=0; i<size; i++) {
      output += c.workers[i] * Math.max(0,400-c.depot[i]);
      sales += Math.min(c.residents[i], c.merchants[i]*20) * Math.max(0,100-c.market[i]);
      need += c.residents[i]*100 + c.troops[i]*50;
    }
    c.net = output - need;
    c.need = need;
    c.sales = sales;
    c.day++;
  }
  // 仅一遍邻接扫描，按当日盈缺交换。不含跨多跳调度、战争或在途队列。
  for (const [a,b] of game.roads) {
    const x = cities[a], y = cities[b];
    const flow = Math.min(10000, Math.max(0,x.net), Math.max(0,-y.net))
               - Math.min(10000, Math.max(0,y.net), Math.max(0,-x.net));
    x.net -= flow; y.net += flow;
  }
  for (const c of cities) c.food += c.net;
}
const cities = start.cities.map(makeCity);
assert.equal(cities.reduce((n,c) => n+c.people,0),army*8);
const bytes = [...cities.flatMap(c=>Object.values(c)), heap]
  .reduce((n,v) => n+(ArrayBuffer.isView(v) ? v.byteLength : 0),0);
function measure(n, action) {
  const times=[];
  for(let i=0; i<n; i++) {
    const t=performance.now();
    action(i);
    times.push(performance.now()-t);
  }
  times.sort((a,b) => a-b);
  const q = f => +times[Math.ceil(f*n)-1].toFixed(3);
  return {samples:n,p50:q(.5),p95:q(.95),p99:q(.99),max:q(1)};
}
for (let d=0; d<warmup; d++) tick(cities,d);
const steadyDayMs = measure(days,d=>tick(cities,d+warmup));
assert(cities.every(c=>c.day===days+warmup));
const fullRebuildOnlyMs = measure(50,()=>cities.forEach(rebuild));
console.log({steadyDayMs, fullRebuildOnlyMs, arrayBytes: bytes,
  checkedCities:cities.length, daysPerCity:cities[0].day,
  checksum:cities.reduce((n,c)=>n+c.food+c.sales,0)});

// 分层对照。先把开局街坊压成各城的产销、口粮与通行能力，实装可随剧本预烘焙。
// 远景只持有摘要。季节变化与封路按日更新，不回放未观察时的街坊。
// 每城开局只压缩一次。此处为复用输入而运行上面的对照组，计时不含初始化。
function summarize(seed) {
  const c = makeCity(seed);
  let produce=0, demand=0, trade=0;
  for(let i=0; i<size; i++) {
    produce += c.workers[i] * Math.max(0,400-c.depot[i]);
    demand += c.residents[i]*100 + c.troops[i]*50;
    trade += Math.min(c.residents[i], c.merchants[i]*20) * Math.max(0,100-c.market[i]);
  }
  return {id:c.id, produce, demand, trade, cap:Math.floor(produce*1.1),
    net:0, stock:30*demand, lost:0, money:0, day:0};
}
const template = start.cities.map(summarize);
function summarizedDay(list, d) {
  const season = [95,105,130,70][Math.floor(d/90)%4];
  for(const c of list) {
    const open = (d+7*c.id)%97 >= 3;
    const received = open ? Math.min(c.cap, Math.floor(c.produce*season/100)) : 0;
    c.net = received - c.demand;
    if(open) c.money += c.trade;
    c.day++;
  }
  for(const [a,b] of game.roads) {
    const x=list[a], y=list[b];
    const flow = Math.min(10000, Math.max(0,x.net), Math.max(0,-y.net))
               - Math.min(10000, Math.max(0,y.net), Math.max(0,-x.net));
    x.net -= flow; y.net += flow;
  }
  for(const c of list) {
    c.stock += c.net;
    if (c.stock < 0) { c.lost -= c.stock; c.stock=0; }
  }
}
// 近景增加街坊配额分摊、服务距离重算和沿图移动的样本人群。
// 利用累计整数比例分摊，避免舍入误差。单次更新不含任何图形帧。
function expand(id) {
  const c = makeCity(start.cities[id]);
  c.agents = Uint32Array.from({length:384},(_,i)=>(i*17+id)%size);
  c.delivered = new Int32Array(size);
  return c;
}
function localDay(c, s, d) {
  if ((d+c.id)%10===0) rebuild(c);
  let assigned=0, workers=0;
  const quota = s.net+s.demand; // 当日含邻接交换的总可用流入
  for (let i=0; i<size; i++) {
    workers += c.workers[i];
    const target = Math.floor(workers*quota/(start.cities[c.id].troops*3));
    c.delivered[i]=target-assigned;
    assigned=target;
  }
  assert.equal(assigned,quota);
  for(let j=0; j<c.agents.length; j++) {
    let i=c.agents[j], next=i;
    const dist = j%2 ? c.depot : c.market;
    if (!dist[i]) next=(d*31+j*7)%size;
    else {
      if(i%side && dist[i-1]<dist[next]) next=i-1;
      if((i+1)%side && dist[i+1]<dist[next]) next=i+1;
      if(i>=side && dist[i-side]<dist[next]) next=i-side;
      if(i+side<size && dist[i+side]<dist[next]) next=i+side;
    }
    c.agents[j]=next;
  }
}
function runLOD(mode) {
  const list=template.map(c=>({...c}));
  let local=null;
  function step(d) {
    summarizedDay(list,d);
    if(mode==='map') return;
    const id=mode==='fixed'?8:Math.floor(d/5)%count;
    if(local?.id!==id) local=expand(id);
    localDay(local,list[id],d);
  }
  for(let d=0;d<warmup;d++) step(d);
  const stats=measure(days,d=>step(d+warmup));
  assert(list.every(c=>c.day===days+warmup));
  console.log(mode,stats);
  return list;
}
const reference = runLOD('map');
assert.deepEqual(reference,runLOD('fixed'));
assert.deepEqual(reference,runLOD('switch'));
console.log('分层组全图、固定近景、每五日切换近景的城级终值逐项一致。');
