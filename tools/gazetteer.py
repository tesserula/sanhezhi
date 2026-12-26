# SPDX-License-Identifier: MPL-2.0
"""Generate the scenario from the hand-edited historical gazetteer.
This is separate from the rules; city indices 0 through 15 are stable."""
from relief import *
import channels
from scipy.spatial import Delaunay, cKDTree
from scipy.interpolate import CubicSpline
from skimage.graph import route_through_array
from collections import Counter
from itertools import combinations
from shapely.geometry import LineString,box
from shapely.ops import unary_union
from rasterio.features import rasterize
import struct,random,functools
rng=random.Random(215)
broad=np.load(cache/'broad.npy').astype('f')
fine=np.load(cache/'fine.npy',mmap_mode='r')
land=np.load(cache/'land.npy')
def height(x,z,r=2):
    a,b=round(x*4),round(z*4)
    h=fine[b-r:b+r+1,a-r:a+r+1]
    return max(3,round(np.quantile(h,.40)))
def settlements():
    rows=[l.split() for l in (here/'tools/places.tsv').read_text().splitlines() if l and not l.startswith('#')]
    walls=json.loads((here/'tools/walls.json').read_text())
    # Relative dimensions in kilometres. Compound and section plans in cities.js.
    measured={
     '成都':(1.875,1.224,-22),'许昌':(2.41,1.86,-8),'建业':(2.52,1.99,-6),
     '吴郡':(3.28,3.88,-6),'下邳':(1.92,1.34,2),'襄阳':(1.42,1.11,-11),
     '樊城':(.96,.67,15),'新野':(1.05,.92,0),'江陵':(1.92,1.40,-10),
     '汉中':(1.74,1.27,-8),'柴桑':(.97,.62,-17),'江州':(1.17,.73,28),
     '永安':(.75,.58,-23),'合肥':(1.62,1.36,7),'会稽':(1.84,1.45,-11),
     '长沙':(1.43,1.89,4),'武威':(1.98,1.53,-5),'寿春':(2.03,1.56,11),
     '剑阁':(.48,.27,-21),'玉门':(.15,.11,6),'阳关':(.25,.17,9),
     '街亭':(.47,.37,-24),'官渡':(.62,.47,1),'赤壁':(.55,.34,-22),
     '巴丘':(.84,.56,12),'敦煌':(1.03,.87,9),'濡须':(.53,.43,16)}
    cities=[]
    for id,(name,region,alias,lon,lat,f,rank,kind,modern) in enumerate(rows):
        rank=int(rank);lon=float(lon);lat=float(lat)
        x,z=xy(lon,lat)
        edge=[0,.48,.77,1.16,1.65,2.33][rank]
        if kind in ['pass','gorge']:edge*=.83
        w=edge*rng.uniform(.92,1.17)
        d=edge*rng.uniform(.70,1.08)
        rot=round(rng.uniform(-28,30) if kind in ['pass','gorge','bank','port'] else rng.uniform(-12,12))
        w,d,rot=measured.get(name,(round(w,2),round(d,2),rot))
        if name in walls:
            plan=walls[name]
            ring=[p[:2] for s in plan['sides'] for p in s]
            assert Polygon(ring).is_valid and len(plan['sides'])==4
            assert all(sum(len(p)==4 for p in s)==1 for s in plan['sides'])
            w,d=np.amax(np.abs(ring),axis=0)*2
            rot=plan['angle']
        y=height(x,z,round(max(w,d)*1.4))
        assert land[round(z),round(x)]==1,name
        cities.append(dict(id=id,name=name,region=region,alias=alias,modern=modern,lon=lon,lat=lat,
         x=round(x,4),z=round(z,4),elev=y,f='蜀魏吴'.index(f),rank=rank,kind=kind,w=w,d=d,angle=rot))
        if name in walls:cities[-1]['perimeter']=walls[name]['sides']
    assert len(set(c['name'] for c in cities))==len(cities)
    # The paired river towns share a single low-resolution floodplain.
    # Average the inferred pad levels rather than letting the last pad
    # overwrite the opposing bank in the 1 km elevation grid.
    banks=[c for c in cities if c['name'] in ('襄阳','樊城')]
    datum=round(np.mean([c['elev'] for c in banks]))
    for c in banks:c['elev']=datum
    return cities
cities=settlements()
lookup={c['name']:c for c in cities}
pts=np.array([(c['x'],c['z']) for c in cities])
near=cKDTree(pts)
def geo(path):return np.array(xy(*np.asarray(path).T)).T
def resample(p,step):
    s=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))]
    valid=np.r_[True,np.diff(s)>.001]
    if valid.sum()<2:return p
    return CubicSpline(s[valid],p[valid],bc_type='natural')(np.linspace(0,s[-1],max(2,1+round(s[-1]/step))))
def compact(l,tol=.04):return np.array(LineString(l).simplify(tol).coords)
def avoid_towns(p,radius,avoid=.22):
    # Generalised river centrelines sometimes cut through their own town.
    # Bypass the footprint, preserving both survey coordinates and flow.
    for c in cities:
        x,z=c['x'],c['z']; r=math.hypot(c['w'],c['d'])*.48+radius+avoid
        d2=(p[:,0]-x)**2+(p[:,1]-z)**2
        k=np.argmin(d2)
        if d2[k]>r*r:continue
        slope=p[min(len(p)-1,k+2)]-p[max(0,k-2)]
        right=np.array([-slope[1],slope[0]])/max(.01,np.linalg.norm(slope))
        dot=np.dot(p[k]-[x,z],right)
        p+=np.exp(-d2[:,None]/(r*2.0)**2)*right*(1 if dot>=0 else -1)*(r*1.32-abs(dot))
    return p

def waters():
    water=[]
    bends=[]
    for row in (here/'tools/bends.tsv').read_text().splitlines():
        if row.startswith('#') or not row.strip():continue
        title,*coords=row.split()
        bends.append((title,geo([list(map(float,q.split(','))) for q in coords])))
    names={'汉水':'汉水','黄河':'黄河','嘉陵江':'嘉陵江','湘江':'湘水','赣江':'赣水','淮河':'淮水','渭河':'渭水','汾河':'汾水','長江':'长江','岷江':'岷江','红河':'红河','辽河':'辽水','沱江':'沱江','滦河':'濡水','漳河':'漳水','钱塘江':'浙江','闽江':'闽水','澜沧江':'澜沧江','湄公河':'澜沧江'}
    widths={'黄河':.55,'长江':1.10,'汉水':.42,'淮水':.34,'渭水':.23,'湘水':.52,'赣水':.59,'沅水':.34,'西江':.62,'辽水':.27,'大渡河':.28,'金沙江':.48,'岷江':.31,'怒江':.31,'嘉陵江':.34,'乌江':.25,'红河':.37,'松花江':.43,'澜沧江':.44,'通天河':.26,'雅砻江':.31,'雅鲁藏布江':.54}
    bounds=box(.25,.25,W-.25,H-.25)
    def flow(name,width,p,step=.42,custom=False):
        for piece in shapely.get_parts(LineString(p).intersection(bounds)):
            if piece.length<.4 or piece.geom_type!='LineString':continue
            dense=resample(np.array(piece.coords),step)
            if len(dense)<3:continue
            if not custom:
                dense=avoid_towns(channels.fit(dense,fine),width*.5)
            for n,curve in bends:
                if n!=name:continue
                first=np.linalg.norm(dense-curve[0],axis=1)
                last=np.linalg.norm(dense-curve[-1],axis=1)
                if max(first.min(),last.min())>2.0:continue
                i,j=first.argmin(),last.argmin()
                if j<i:i,j,curve=j,i,curve[::-1]
                dense=np.concatenate((dense[:i],resample(curve,.12),dense[j+1:]))
            if len(dense)>6:
                original=dense.copy()
                dense=nd.gaussian_filter1d(dense,.66,axis=0,mode='nearest')
                dense[0]=original[0];dense[-1]=original[-1]
            reduced=compact(dense,.003 if custom else .013)
            water.append([name,width,np.round(reduced,3)])
    for rec,obj in records('rivers_lake_centerlines'):
        title=rec.get('name_zh','') or rec['name']
        if not title:continue
        name=names.get(title,title)
        if rec['name']=='Da' and name=='沱江':name='黑水'
        # 'Dam' in the far upper Yangtze is the name Dam Qu, not a dam.
        if rec['name']=='Dam' and name=='水库':name='当曲'
        name={'無定河':'无定河','圖們江':'图们江','東江':'东江','藍江':'蓝江','錫河':'锡河',
              '密達河':'密达河','九龍江':'九龙江','漢江':'汉江','洛東江':'洛东江'}.get(name,name)
        for ge in shapely.get_parts(obj):
            if ge.geom_type!='LineString':continue
            path=np.array(ge.coords)
            if name=='黄河' and path[:,0].min()>114.8:continue
            if name=='沱江' and rec['name']=='Tuo':
                top=path[path[:,0]<104.0];bottom=path[path[:,0]>104.1]
                flow('岷江',.25,geo(top));flow('沱江',.22,geo(bottom));continue
            w=widths.get(name,.155)
            if name=='长江' and path[:,0].mean()<112:w=.63
            if name=='汉水' and path[:,0].mean()<110:w=.25
            flow(name,w,geo(path))
    for line in (here/'tools/streams.tsv').read_text().splitlines():
        if not line or line.startswith('#'):continue
        name,w,points=line.split(maxsplit=2)
        path=[list(map(float,point.split(','))) for point in points.split()]
        flow(name,float(w),geo(path),.056 if name=='褒水' else .15,name in ['郫江','检江','锦江','秦淮','洛水','青溪','漳水故道','邗沟','涪水支流','褒水'])
    return water

def edges():
    n=len(cities)
    links=set()
    def link(a,b):
        if a!=b:links.add((min(a,b),max(a,b)))
    for sequence in [
     '成都 雒城 涪城 梓潼 剑阁 葭萌 沔阳 汉中 成固 西城 上庸 房陵 襄阳 樊城 新野 宛城 洛阳',
     '成都 犍为 南安 僰道 江阳 江州 临江 永安 秭归 夷陵 枝江 江陵 公安 作唐 武陵 汉寿 长沙 酃县 零陵',
     '汉中 天水 陇西 榆中 金城 西平','汉中 郿县 槐里 长安 高陵','天水 上邽 陈仓 郿县','天水 街亭 陇县 汧县 陈仓',
     '长安 弘农 洛阳 荥阳 官渡 陈留 睢阳 下邑 彭城 下邳 淮阴 广陵 京口 毗陵 吴郡 钱唐 会稽 鄮县',
     '邺城 邯郸 巨鹿 信都 河间 南皮 北平 临渝 辽西 昌辽 襄平 玄菟','寿春 合肥 居巢 濡须 牛渚 建业 京口',
     '襄阳 宜城 当阳 江陵 巴丘 陆口 夏口 武昌 蕲春 柴桑 皖城 芜湖 牛渚 历阳 寿春',
     '建业 丹阳 宛陵 歙县 新都 富春 钱唐','柴桑 豫章 庐陵 赣县 曲江 南海 合浦 徐闻',
     '长沙 桂阳 临武 曲江','江州 巴西 阆中 葭萌 阴平 武都 天水','雁门 晋阳 上党 壶关 邺城 黎阳 濮阳 陈留 许昌 阳翟 洛阳',
     '蓟城 涿县 中山 常山 邯郸','安定 北地 朔方 五原 云中 定襄 雁门 代郡 代城 上谷 蓟城',
     '金城 武威 张掖 酒泉 渊泉 敦煌 玉门 阳关','江州 涪陵 武陵','朱提 味县 建宁 云南 叶榆 永昌',
     '僰道 南广 朱提','成都 临邛 汉嘉 越巂 云南','交趾 羸楼 九真 日南','北平 无终 渔阳 蓟城',
     '合浦 交趾','南海 高要 苍梧 郁林 临尘 交趾','邺城 晋阳','成都 江州','谯县 寿春',
     '上党 怀县 洛阳','晋阳 界休 平阳 安邑 弘农','临淄 北海 都昌 即墨 东莱','新野 许昌','许昌 陈县 谯县 小沛 彭城','长安 宛城']:
        idx=[lookup[s]['id'] for s in sequence.split()]
        for a,b in zip(idx,idx[1:]):link(a,b)
    all_pairs={tuple(sorted((int(i),int(j)))) for tri in Delaunay(pts).simplices for i,j in combinations(tri,2)}
    dist=np.linalg.norm(pts[:,None,:]-pts[None,:,:],axis=2)
    radii=np.sort(dist,axis=1)[:,3]
    for a,b in sorted(all_pairs,key=lambda k:dist[k]):
        d=dist[a,b]
        if d>min(368,max(radii[a],radii[b])*1.62):continue
        if np.any((dist[a]<d*.94)&(dist[b]<d*.94)&(dist[a]+dist[b]<d*1.13)):continue
        sample=np.linspace(pts[a],pts[b],65)
        if np.count_nonzero(land[np.round(sample[:,1]).astype(int),np.round(sample[:,0]).astype(int)]==0)>8:continue
        if np.mean(broad[np.round(sample[:,1]).astype(int),np.round(sample[:,0]).astype(int)])>3400:continue
        link(a,b)
    for a in range(n):
        if sum(a in e for e in links)<2:
            for b in np.argsort(dist[a])[1:3]:link(a,int(b))
    # Keep very long frontier routes only when neither city has an alternative.
    # The crossing to Yicheng runs via Xiangyang, across from Fancheng.
    skip=[('南海','合浦'),('邺城','晋阳'),('日南','羸楼'),('平郭','带方'),('樊城','宜城')]
    for a,b in skip:
        pair=tuple(sorted((lookup[a]['id'],lookup[b]['id'])))
        links.discard(pair)
    seen={0}
    while True:
        last=len(seen)
        for a,b in links:
            if a in seen or b in seen:seen.update((a,b))
        if len(seen)==last:break
    assert len(seen)==n,len(seen)
    return sorted(links)

def pass_nodes():
    # Curated points on the historical routes, keyed by their order on
    # the modern survey layer. The approaches are interpreted, not surveyed.
    coords={}
    for line in (here/'tools/vistas.tsv').read_text().splitlines():
        if not line or line.startswith('#'):continue
        name,lon,lat=line.split()
        coords[name]=np.array(xy(float(lon),float(lat)))
    groups={}
    for line in (here/'tools/passes.tsv').read_text().splitlines():
        if not line or line.startswith('#'):continue
        name,start,end,bearing=line.split()
        a,b=lookup[start]['id'],lookup[end]['id']
        assert a<b
        angle=math.radians(float(bearing))
        delta=np.array([math.sin(angle),math.cos(angle)])
        groups.setdefault((a,b),[]).append((name,coords[name],delta))
    return groups
def constrain(curve,waypoints):
    # Preserve each endpoint and the last turn into the city. Major
    # staging posts on the long Wuguan route keep the road in the Dan valley.
    line=LineString(curve)
    points=[]
    for name,pt,delta in waypoints:
        s=line.project(Point(pt))
        radius=max(.53,line.distance(Point(pt))*1.26)
        if name=='褒斜道':radius=2.17
        points.append((s,pt,delta,radius))
    s=np.cumsum(np.r_[0,np.linalg.norm(np.diff(curve,axis=0),axis=1)])
    result=[]
    mark=-1
    for mid,p,vec,r in sorted(points):
        left=max(.21,mid-r);right=min(line.length-.21,mid+r)
        assert right>left
        if left<.6:left=.211
        if line.length-right<.6:right=line.length-.211
        result.extend(curve[(s>mark)&(s<left)])
        if min(abs(s-left))>.12:result.append(line.interpolate(left).coords[0])
        result.extend([p-vec*.15,p,p+vec*.15])
        if min(abs(s-right))>.12:result.append(line.interpolate(right).coords[0])
        mark=right
    result.extend(curve[s>mark])
    return np.array(result)

def highways(waters):
    waypoints=pass_nodes()
    pairs=edges()
    # The network is fictional. Use distance plus a penalty for crossing
    # sustained steep gradients, high passes, water, and existing city cores.
    slope=np.hypot(*np.gradient(nd.gaussian_filter(broad,.8)))
    toll=1.+np.minimum(10,(slope/63.)**1.32)+np.maximum(0,(broad-820)/740)**1.4
    mask=rasterize(((LineString(line),1) for name,w,line in waters),out_shape=land.shape,transform=rasterio.Affine.translation(-.5,-.5),all_touched=True)
    toll+=mask*2.3+(land==2)*12+(land==0)*640
    # Allow a margin for smoothing on coastal roads.
    toll+=nd.binary_dilation(land==0,iterations=2)*24
    for c in cities:
        x,z=map(round,(c['x'],c['z']))
        toll[z-1:z+2,x-1:x+2]+=6
    rows=[]
    for a,b in pairs:
        A,B=pts[a],pts[b]
        pad=int(np.linalg.norm(A-B)*.34+9)
        x0,z0=(np.minimum(A,B)-pad).astype(int)
        x1,z1=(np.maximum(A,B)+pad).astype(int)
        x0=max(0,x0);z0=max(0,z0)
        window=toll[z0:z1,x0:x1]
        path,weight=route_through_array(window,np.round(A-[x0,z0]).astype(int)[::-1],np.round(B-[x0,z0]).astype(int)[::-1],fully_connected=True)
        raw=np.asarray(path)[:,::-1]+[x0,z0]
        raw=nd.gaussian_filter1d(raw.astype(float),1.52,axis=0)
        raw[0]=A;raw[-1]=B
        curve=compact(raw,.343)
        # Follow the southern bank through the Wei valley and below the
        # Yellow River. This also avoids repeated crossings at Tongguan.
        if (a,b) in waypoints:
            stage={
                '潼关':[(109.054,34.348),(109.184,34.366),(109.272,34.393),
                  (109.371,34.444),(109.495,34.473),(109.648,34.491),(109.774,34.503),
                  (109.917,34.534),(110.067,34.565),(110.162,34.556),(110.239,34.577),
                  (110.285,34.601),(110.309,34.601),(110.372,34.575),(110.472,34.567),
                  (110.564,34.565),(110.643,34.573),(110.729,34.587),(110.847,34.618)],
                '武关':[(109.04,34.29),(109.318,34.152),(109.623,33.981),(109.942,33.87),
                  (110.151,33.765),(110.333,33.685),(110.491,33.571),(110.58,33.556),
                  (110.66,33.467),(110.88,33.40),(111.48,33.30),(111.84,33.06)]
            }.get(waypoints[a,b][0][0])
            if stage:curve=np.vstack([A,geo(stage),B])
        for i,end in [(a,0),(b,-1)]:
            city=cities[i]
            distance=np.linalg.norm(curve[1:-1]-curve[end],axis=1)
            skip=.36+math.hypot(city['w'],city['d'])*.5
            curve=np.vstack((curve[0],curve[1:-1][distance>skip],curve[-1]))
        # Approach the town from a gate facing the road.
        for end in (0,-1):
            v=cities[a if end==0 else b]
            m=np.array([v['x'],v['z']])
            angle=math.radians(v['angle'])
            dirs=np.array([[math.cos(angle),-math.sin(angle)],[math.sin(angle),math.cos(angle)]])
            delta=curve[1 if end==0 else -2]-m
            sign=dirs@delta
            idx=int(abs(sign[1])>abs(sign[0]))
            norm=dirs[idx]*(1 if sign[idx]>0 else -1)
            gate=m+norm*[v['w'],v['d']][idx]*.5
            if 'perimeter' in v:
                side=1-idx+(2 if sign[idx]<0 else 0)
                anchor=next(p[:2] for p in v['perimeter'][side] if len(p)==4)
                gate=m+np.array(anchor)@dirs
            curve[end]=gate
            pro=gate+norm*.20
            if np.linalg.norm(delta)>.65:
                curve=np.insert(curve,1 if end==0 else -1,pro,axis=0)
        if (a,b) in waypoints:curve=constrain(curve,waypoints[a,b])
        rows.append([a,b,np.round(curve,3)])
    return rows

def write_catalog(water,roads):
    # Quantised local decimal pairs compress together with the raster.
    def compress_pts(p):
        a=np.rint(p*1000).astype(int).ravel().tolist()
        return a
    meta=dict(width=W,height=H,places=cities,roads=[(v[0],v[1]) for v in roads],waterCount=len(water))
    s=json.dumps(meta,ensure_ascii=False,separators=(',',':')).replace('},{','},\n{')
    (out/'gazetteer.js').write_text('// Generated from tools/places.tsv and the terrain graph.\n(function(root){\nconst data='+s+';\nroot.HanRecords=data;\nif(typeof module!=="undefined")module.exports=data;\n})(globalThis);\n')
    paths=dict(rivers=[[n,w,compress_pts(p)] for n,w,p in water],roads=[compress_pts(p) for _,_,p in roads])
    return json.dumps(paths,ensure_ascii=False,separators=(',',':')).encode('utf8')

def prepare():
    # Suppress single-cell elevation spikes without flattening real ridgelines.
    # Stable local bases keep the street grid at one level in every LOD.
    pano=np.maximum(broad,1)
    water=land==0
    below=nd.distance_transform_edt(water)
    pano[water]=0
    regions,num=nd.label(land==2)
    for i,sl in enumerate(nd.find_objects(regions)):
        if sl is None:continue
        chunk=pano[sl];sub=regions[sl]==i+1
        chunk[sub]=int(np.percentile(chunk[sub],20))
    cut=channels.beds(json.loads((cache/'network.json').read_text())['rivers'],fine)
    for z in range(0,H+1,320):
        for x in range(0,W+1,320):
            cut(pano[z:z+320,x:x+320],x,z,1.)
    panes=[]
    for t in cities:
        ix,iz=round(t['x']*4),round(t['z']*4)
        patch=fine[iz-64:iz+65,ix-64:ix+65].astype('f')
        fp=np.maximum(1,patch)
        # Despike rooftops and cities inferred by radar in flat terrain.
        fp=.30*nd.gaussian_filter(fp,1.55)+.70*nd.gaussian_filter(fp,.41)
        cut(fp,ix*.25-16,iz*.25-16,.25)
        panes.append(fp)
    # Flatten gently under towns while preserving the high ground next to them.
    def adjust(a,x,z,step,city):
        yaw=math.radians(city['angle'])
        ox=x*step-city['x'];oz=z*step-city['z']
        u=ox*math.cos(yaw)-oz*math.sin(yaw)
        v=oz*math.cos(yaw)+ox*math.sin(yaw)
        free=np.maximum(np.abs(u)-city['w']*.5,np.abs(v)-city['d']*.5)
        margin=.51 if step<.5 else 1.2
        w=1-np.clip((free-margin)/(1.82 if step<.5 else 2.3),0,1)
        w=w*w*(3-2*w)
        a[:]=a+(city['elev']-a)*w
    for t in cities:
        x,z=round(t['x']),round(t['z'])
        J,I=np.mgrid[z-8:z+9,x-8:x+9]
        adjust(pano[z-8:z+9,x-8:x+9],I,J,1,t)
        ix,iz=round(t['x']*4),round(t['z']*4)
        J,I=np.mgrid[iz-64:iz+65,ix-64:ix+65]
        for other in near.query_ball_point((t['x'],t['z']),r=29):
            adjust(panes[t['id']],I,J,.25,cities[other])
    # 0 = terrestrial; 1 = inland water; 2..255 = offshore distance.
    shores=np.where(land==2,1,np.where(land==0,np.clip(2+np.sqrt(below)*10,2,255),0)).astype('u1')
    return pano,shores,np.rint(panes).astype('<i2')
def delta(a):
    a=np.rint(a).astype('<i2')
    a[...,1:]=a[...,1:]-a[...,:-1]
    # ZigZag and separate byte planes for efficient DEFLATE.
    z=((a<<1)^(a>>15)).astype('uint16')
    return (z&255).astype('u1').tobytes()+(z>>8).astype('u1').tobytes()
def pack(rebuild=True):
    if rebuild:
        water=waters();roads=highways(water)
        text=write_catalog(water,roads)
        (cache/'network.json').write_bytes(text)
        print('map',len(cities),len(roads),len(water),flush=True)
    else:text=(cache/'network.json').read_bytes()
    pano,shores,local=prepare()
    dat=delta(pano)+shores.tobytes()+delta(local)+text
    packet=zlib.compress(dat,8)
    (out/'terrain.bin').write_bytes(packet)
    print('terrain bytes',len(dat),'compressed',len(packet),flush=True)
if __name__=='__main__':pack('--reuse' not in sys.argv)

