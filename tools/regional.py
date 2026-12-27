# SPDX-License-Identifier: MPL-2.0
"""High-resolution topography around mountain towns and survey stations."""
from relief import *
import fetch_relief as fetch
from concurrent.futures import ThreadPoolExecutor,as_completed
import struct
import warnings
half=11
rows=[l.split() for l in (here/'tools/places.tsv').read_text().splitlines() if l and not l.startswith('#')]
cities=[]
for name,_,_,lon,lat,_,rk,kind,_ in rows:
    cities.append((name,*xy(float(lon),float(lat))))
spots=[]
for line in (here/'tools/vistas.tsv').read_text().splitlines():
    if not line or line.startswith('#'):continue
    name,lon,lat=line.split()
    spots.append((name,*xy(float(lon),float(lat))))
passes={}
for row in (here/'tools/passes.tsv').read_text().splitlines():
    if not row or row.startswith('#'):continue
    label,origin,target,bearing=row.split()
    passes[label]=float(bearing)
all_places=cities[:]
for a in spots:
    if all(math.hypot(a[1]-t[1],a[2]-t[2])>5 for t in all_places):
        all_places.append(a)
mountain_towns=set('天水 永安 陈仓 桂阳 上庸 房陵 秭归 临武 皖城 建安 东冶 新都 赣县 越巂 建宁 永昌 阴平 汉嘉 朱提 宕渠 汶山 涪陵 临江 沔阳 云南 叶榆 武都 金城 陇县 榆中 晋阳 界休 郁林 封阳 汉中 江州 夷陵 葭萌'.split())
def zoom(a):
    if a[0] in mountain_towns or any(math.hypot(a[1]-u,a[2]-v)<=5 for name,u,v in spots):
        return 11
    return 10
def needed(a):
    level=zoom(a)
    n=1<<level
    xx,zz=np.meshgrid([a[1]-half-.75,a[1]+half+.75],[a[2]-half-.75,a[2]+half+.75])
    lon,lat=project((xx-W/2)*1000,(H/2-zz)*1000,inverse=True)
    i=((lon+180)/360*n).astype(int)
    j=((1-np.arcsinh(np.tan(lat*np.pi/180))/np.pi)*n/2).astype(int)
    return [(level,x,z) for x in range(i.min(),i.max()+1) for z in range(j.min(),j.max()+1)]
def download():
    queue=sorted(set(v for a in all_places for v in needed(a)))
    print('survey',len(all_places),'areas,',len(queue),'tiles',flush=True)
    with ThreadPoolExecutor(max_workers=6) as pool:
        fs={pool.submit(fetch.get,v):v for v in queue}
        bad=[]
        for i,f in enumerate(as_completed(fs)):
            if not f.result():bad.append(fs[f])
            if i%50==0:print(i,len(bad),flush=True)
    assert not bad,bad
if __name__=='__main__' and 'fetch' in sys.argv:download()


def sample(place,P,S):
    tiles=needed(place)
    xs=[k[1] for k in tiles];zs=[k[2] for k in tiles]
    x=min(xs);z=min(zs)
    mosaic=np.full(((max(zs)-z+1)*512,(max(xs)-x+1)*512),-32768,np.int16)
    for l,i,j in tiles:
        with rasterio.open(fetch.path((l,i,j))) as ds:
            if i==x: left=ds.bounds.left
            if j==z: top=ds.bounds.top
            # The archive mixes 256 and 512 pixel tiles at the same zoom.
            step=(ds.bounds.right-ds.bounds.left)/512
            mosaic[(j-z)*512:(j-z+1)*512,(i-x)*512:(i-x+1)*512]=ds.read(
                1,out_shape=(512,512),resampling=Resampling.bilinear)
    stamp=from_origin(left,top,step,step)
    dest=from_origin((place[1]-W/2-half)*1000-500/P,(H/2-place[2]+half)*1000+500/P,1000/P,1000/P)
    target=np.empty((S,S),np.float32)
    reproject(mosaic,target,src_transform=stamp,src_crs='EPSG:3857',src_nodata=-32768,
        dst_transform=dest,dst_crs=lcc,dst_nodata=-32768,
        resampling=Resampling.cubic,num_threads=2)
    assert (target>-32768).all(),(place,(target<=-32768).sum())
    return np.maximum(target,1.)
def pack(block):
    """Store differences as two 4-bit codes per byte. Escape only the
    larger values. Each area can then be decoded without expanding the
    unvisited mountain ranges into short-integer grids."""
    v=block.ravel()
    zz=((v<<1)^(v>>15)).astype('uint16')
    tiny=np.minimum(zz,15).astype('uint8')
    pairs=tiny[::2].copy()
    pairs[:len(tiny)//2]|=tiny[1::2]<<4
    bigger=zz[zz>=15]
    medium=np.minimum(bigger,255).astype('uint8')
    large=bigger[bigger>=255].astype('<u2')
    return pairs.tobytes()+medium.tobytes()+large.tobytes(),len(medium),len(large)
def build():
    from gazetteer import cities as towns,fine,near
    import channels
    network=json.loads((cache/'network.json').read_text())['rivers']
    cut=channels.beds(network,fine)
    blocks=[]
    lake_polygons=[]
    region=box(0,0,W,H)
    for name,ge in lakes():
        for p in shapely.get_parts(ge.intersection(region)):
            if p.geom_type!='Polygon' or p.area<.9:continue
            poly=p.simplify(.048)
            ring=lambda line:np.round(np.asarray(line.coords),4).tolist()
            lake_polygons.append(dict(name=name,pts=ring(poly.exterior),islands=[ring(h) for h in poly.interiors]))
    starts=[]
    for i,item in enumerate(all_places):
        name,x,z=item
        P=32 if zoom(item)==11 else 16
        S=2*half*P+1
        plane=sample(item,P,S)
        # Eliminate spikes from modern construction in an otherwise level area.
        low=nd.gaussian_filter(plane,1.7)
        relief=nd.maximum_filter(plane,7)-nd.minimum_filter(plane,7)
        w=np.clip((relief-20.)/61.,0,1)
        plane=plane*w+(1-w)*low
        cut(plane,x-half,z-half,1/P)
        zz,xx=np.indices(plane.shape)
        if name=='褒斜道':
            # The contemporary reservoir changes the upstream profile.
            # Fit a gently downstream-sloping reach to the observed floor.
            stream=next(coords for n,w,coords in network if n=='褒水')
            line=np.asarray(stream).reshape(-1,2)/1000.
            line=line[(line[:,1]>z-1.68)&(line[:,1]<z+2.1)]
            line=line[np.argsort(line[:,1])]
            dz=zz/P-half
            u=x-half+xx/P-np.interp(dz+z,line[:,1],line[:,0])
            floor=542-10*dz
            ramp=np.clip((np.abs(u)-.059)/.092,0,1)
            fade=np.clip((np.abs(dz)-.68)/.62,0,1)
            q=np.maximum(ramp,fade)
            plane=floor+(plane-floor)*q*q*(3.-2*q)
        for other in sorted(near.query_ball_point((x,z),r=22)):
            t=towns[other]
            a=math.radians(t['angle'])
            u=x-half+xx/P-t['x'];v=z-half+zz/P-t['z']
            offx=abs(u*math.cos(a)-v*math.sin(a))-t['w']*.5
            offz=abs(v*math.cos(a)+u*math.sin(a))-t['d']*.5
            free=np.maximum(offx,offz)
            mask=np.clip((free-.18)/.96,.0,1.)
            plane=t['elev']+(plane-t['elev'])*mask*mask*(3.-2.*mask)
        # Grade the footprint occupied by a gatehouse, including those
        # falling within a neighbouring town's survey sheet.
        for label,gx,gz in spots:
            if label not in passes or label=='褒斜道':continue
            if abs(gx-x)>10.8 or abs(gz-z)>10.8:continue
            u=(gx-x+half)*P;v=(gz-z+half)*P
            datum=round(plane[round(v),round(u)])
            radius=np.hypot(xx-u,zz-v)/P
            blend=np.clip((radius-.057)/.092,0,1)
            plane=datum+(plane-datum)*blend**2*(3-2*blend)
        if name=='长白山':
            # The small caldera lake is absent from the coarse lake layer.
            # Identify its connected, flat water surface in the local DEM.
            low=(plane<2197)&(np.hypot(xx-S//2,zz-S//2)/P<2.15)
            labels,_=nd.label(nd.binary_closing(low,iterations=1))
            lake=labels==labels[S//2,S//2]
            area_km2=lake.sum()/P**2
            assert low[S//2,S//2] and 7 < area_km2 < 13, (name,area_km2)
            plane[lake]=2188
            from rasterio.features import shapes
            matrix=rasterio.Affine.translation(x-half-.5/P,z-half-.5/P)*rasterio.Affine.scale(1/P)
            poly=next(shape(poly) for poly,n in shapes(lake.astype('uint8'),transform=matrix) if n)
            smoothed=poly.buffer(.079).buffer(-.138).buffer(.059).simplify(.015)
            outline=smoothed.exterior.coords
            lake_polygons.append(dict(name='天池',pts=np.round(np.asarray(outline),4).tolist()))
        block=np.rint(plane).astype('<i2')
        block[:,1:]-=block[:,:-1].copy()
        block[1:,:]-=block[:-1,:].copy()
        encoded,small,large=pack(block)
        starts.append([name,round(x,5),round(z,5),P,small,large])
        blocks.append(encoded)
        if i%20==0:print(i,name,float(plane.min()),float(plane.max()),flush=True)
    blob=json.dumps(dict(encoding='delta4',size=353,step=16,starts=starts,lakes=lake_polygons,
       vistas=[[n,round(x,5),round(z,5),passes.get(n)] for n,x,z in spots]),ensure_ascii=False,separators=(',',':')).encode()
    raw=struct.pack('<I',len(blob))+blob+b''.join(blocks)
    data=zlib.compress(raw,8)
    (out/'detail.bin').write_bytes(data)
    print(len(starts),'areas',len(raw),'bytes compressed to',len(data))
if __name__=='__main__' and 'build' in sys.argv:build()

