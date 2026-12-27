# SPDX-License-Identifier: MPL-2.0
"""Append the eastern survey after gazetteer.py and regional.py build.
The original triangulation, numbered roads and elevation sheets stay intact.
Only the 12 new places require additional DEM tiles."""
import json, math, struct, zlib
import numpy as np
from scipy import ndimage as nd
from skimage.graph import route_through_array
from shapely.geometry import LineString
from relief import here, out, xy, W, H
import regional

def encode(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(',', ':'))

def places(first):
    for row in (here/'tools/eastern.tsv').read_text().splitlines():
        if not row or row.startswith('#'): continue
        name, region, alias, lon, lat, rank, w, d, angle, modern = row.split()
        lon, lat = float(lon), float(lat)
        x, z = xy(lon, lat)
        yield dict(id=first, name=name, region=region, alias=alias, modern=modern,
                   lon=lon, lat=lat, x=round(x,4), z=round(z,4), rank=int(rank),
                   f=1, kind={'海东':'haedong','三韩':'samhan','倭地':'yayoi'}[region],
                   w=float(w), d=float(d), angle=int(angle))
        first += 1

def fetch():
    regional.all_places = [(t['name'], t['x'], t['z']) for t in places(0)]
    regional.download()

def decode(raw, rows, cols):
    size = rows*cols
    v = np.frombuffer(raw, dtype='u1', count=2*size).reshape(2,size)
    zz = v[0] + (v[1].astype('uint16') << 8)
    return ((zz >> 1) ^ -(zz & 1)).view('<i2').reshape(rows,cols).cumsum(axis=1,dtype='i2')

def delta(a):
    a = np.rint(a).astype('<i2')
    a[...,1:] -= a[...,:-1].copy()
    zz = ((a << 1) ^ (a >> 15)).astype('uint16')
    return (zz & 255).astype('u1').tobytes() + (zz >> 8).astype('u1').tobytes()

def grade(t, values, x, z, pad, falloff):
    a = math.radians(t['angle'])
    u, v = x-t['x'], z-t['z']
    gap = np.maximum(abs(u*math.cos(a)-v*math.sin(a))-t['w']/2,
                     abs(v*math.cos(a)+u*math.sin(a))-t['d']/2)
    f = np.clip((gap-pad)/falloff, 0, 1)
    values[:] = t['elev'] + (values-t['elev'])*f*f*(3-2*f)

def terrain(towns, earth, coast, survey, blocks, outer=None):
    panes = []
    for t in towns:
        x,z = t['x'],t['z']
        local_grid = 16 < x < W-16 and 16 < z < H-16
        assert not local_grid or coast[round(z),round(x)] == 0, t['name']
        plane = regional.sample((t['name'], x, z),16,353)
        smooth = nd.gaussian_filter(plane, 1.7)
        relief = nd.maximum_filter(plane,7)-nd.minimum_filter(plane,7)
        plane = smooth + (plane-smooth)*np.clip((relief-20)/61,0,1)
        t['elev'] = max(3,round(float(np.quantile(plane[170:183,170:183],.4))))
        # 1 km grid, 250 m collar, and an independent 62.5 m inner survey.
        if local_grid:
            i,j = round(x),round(z)
            zz,xx = np.mgrid[j-5:j+6,i-5:i+6]
            sl = np.s_[j-5:j+6,i-5:i+6]
            patch = earth[sl].astype(float)
            grade(t,patch,xx,zz,1.2,2.3)
            earth[sl] = np.where(coast[sl]>1,0,np.rint(patch))
        else:
            # The outer grid encodes round(sqrt(7*metres)) in one byte.
            t['elev'] = round(round(math.sqrt(t['elev']*7))**2/7)
        j,i = round(z*4)/4,round(x*4)/4
        zz,xx = np.mgrid[-64:65,-64:65]*.25
        wide = (nd.map_coordinates(earth, [zz+j,xx+i], order=1, output=float)
                if local_grid else outer(xx+i,zz+j))
        local = nd.map_coordinates(plane, [(zz+j-z+11)*16,(xx+i-x+11)*16], order=1,mode='nearest')
        blend = np.clip((11-np.maximum(abs(xx),abs(zz)))/2,0,1)
        pane = np.maximum(1,wide+(local-wide)*blend)
        grade(t,pane,xx+i,zz+j,.51,1.82)
        panes.append(pane)
        zz,xx = np.mgrid[-176:177,-176:177]/16
        grade(t,plane,xx+x,zz+z,.18,.96)
        block = np.rint(plane).astype('<i2')
        block[:,1:] -= block[:,:-1].copy()
        block[1:] -= block[:-1].copy()
        encoded,small,large = regional.pack(block)
        survey['starts'].append([t['name'],x,z,16,small,large])
        blocks.append(encoded)
    return np.vstack(panes)

def route(cost, start, end):
    start,end = np.rint(start).astype(int),np.rint(end).astype(int)
    if np.array_equal(start,end): return np.array([start],dtype=float)
    path,_ = route_through_array(cost, start[::-1], end[::-1])
    pts = np.array(path)[:,::-1]
    # At most a quarter-cell deviation. Preserve shore and island outlines.
    return np.array(LineString(pts).simplify(.23).coords)

def gate(t,path):
    pos = np.array([t['x'], t['z']])
    rest = path[np.linalg.norm(path-pos,axis=1)>.91]
    if not len(rest): rest = path[-1:]
    angle = math.radians(t['angle'])
    dirs = np.array([[math.cos(angle),-math.sin(angle)],[math.sin(angle),math.cos(angle)]])
    v = dirs @ (rest[0]-pos)
    axis = int(abs(v[1])>abs(v[0]))
    normal = dirs[axis]*np.sign(v[axis])
    anchor = pos + normal*[t['w'],t['d']][axis]/2
    return np.vstack((anchor,anchor+normal*.15,rest))

def connect(meta,network,earth,coast):
    seats = {t['name']:t for t in meta['places']}
    # Work in the east of the published grid, not on modern basemaps.
    x0,z0 = 3130,540
    shore = coast[z0:1410,x0:] > 1
    elev = earth[z0:1410,x0:].astype(float)
    slope = np.hypot(*np.gradient(nd.gaussian_filter(elev,.8)))
    toll = 1+(slope/62)**1.32 + np.maximum(0,(elev-600)/680)**1.4
    toll += nd.binary_dilation(shore,iterations=2)*15
    toll[shore] = np.inf
    tide = np.where(shore,1+nd.binary_dilation(~shore,iterations=2)*6.,np.inf)
    offset = np.array([x0,z0])
    def path(cost,a,b):
        return route(cost, np.array(a)-offset,np.array(b)-offset)+offset
    meta['ferries'] = {}
    def link(a,b,ports=None):
        a,b = seats[a],seats[b]
        start,end = (a['x'],a['z']),(b['x'],b['z'])
        if ports:
            # Terrestrial/water cells in adjacent pairs. Split at the actual
            # cell edge so the civil road index never includes a sea leg.
            near,offshore,approach,far = np.array(ports)
            left = gate(a,path(toll,start,near))
            right = gate(b,path(toll,end,far))
            sail = path(tide,offshore,approach)
            pts = np.vstack((left,(near+offshore)/2,sail,(approach+far)/2,right[::-1]))
            meta['ferries'][len(meta['roads'])] = [len(left),len(left)+len(sail)+1]
        else:
            pts = gate(b,gate(a,path(toll,start,end))[::-1])[::-1]
        meta['roads'].append([a['id'],b['id']])
        network['roads'].append(np.rint(pts*1000).astype(int).ravel().tolist())
    for chain in ['乐浪 沃沮 不耐 斯卢 狗邪 目支 伯济 带方','伯济 不耐','目支 斯卢',
                  '末卢 伊都 奴国 吉野里 末卢','伊都 吉野里']:
        names = chain.split()
        for a,b in zip(names,names[1:]): link(a,b)
    link('狗邪','对马',[(3587,1137),(3587,1138),(3641,1221),(3640,1221)])
    link('对马','一支',[(3640,1222),(3641,1222),(3691,1268),(3690,1268)])
    link('一支','末卢',[(3690,1272),(3690,1273),(3715,1299),(3715,1300)])

def append_survey(seats,connect_roads,outer=None):
    catalog = out/'gazetteer.js'
    before,rest = catalog.read_text().split('const data=',1)
    body,after = rest.split(';\n',1)
    meta = json.loads(body)
    if ('ferries' in meta) != (outer is not None):
        raise ValueError('Build surveys in order: gazetteer, regional, eastern, western.')
    count = len(meta['places'])
    towns = list(seats(count))
    if any(t['name']==towns[0]['name'] for t in meta['places']):
        raise ValueError('Survey already included.')
    meta['places'].extend(towns)
    raw = zlib.decompress((out/'terrain.bin').read_bytes())
    n = (W+1)*(H+1)
    earth = decode(raw,H+1,W+1)
    coast = np.frombuffer(raw,dtype='u1',count=n,offset=2*n).reshape(earth.shape)
    fine = decode(raw[3*n:],count*129,129)
    network = json.loads(raw[3*n+2*fine.size:])
    detail = zlib.decompress((out/'detail.bin').read_bytes())
    at = 4+struct.unpack_from('<I',detail)[0]
    survey,blocks = json.loads(detail[4:at]),[detail[at:]]
    connect_roads(meta,network,earth,coast)
    fine = np.vstack((fine,terrain(towns,earth,coast,survey,blocks,outer)))
    header = encode(survey).encode()
    detail = struct.pack('<I',len(header))+header+b''.join(blocks)
    raw = delta(earth)+coast.tobytes()+delta(fine)+encode(network).encode()
    (out/'detail.bin').write_bytes(zlib.compress(detail,8))
    (out/'terrain.bin').write_bytes(zlib.compress(raw,8))
    catalog.write_text(before+'const data='+encode(meta).replace('},{','},\n{')+';\n'+after)
    print(len(meta['places']),'seats,',len(meta['roads']),'routes,',len(survey['starts']),'surveys')

if __name__ == '__main__':
    fetch()
    append_survey(places,connect)
