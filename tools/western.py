# SPDX-License-Identifier: MPL-2.0
"""Extend the eastern survey westward without renumbering old cities or roads."""
import json, struct, zlib
import numpy as np
from scipy import ndimage as nd
from relief import here, out, xy
import regional
from eastern import append_survey, gate, route

def places(first):
    kinds = dict(西域='tarim',中亚='sogdia',犍陀罗='gandhara',天竺='ganges',安息='parthia',大秦='levant')
    for row in (here/'tools/western.tsv').read_text().splitlines():
        if not row or row.startswith('#'): continue
        name, region, alias, lon, lat, rank, w, d, angle, modern = row.split()
        lon, lat = float(lon), float(lat)
        x, z = xy(lon, lat)
        yield dict(id=first, name=name, region=region, alias=alias, modern=modern,
                   lon=lon, lat=lat, x=round(x,4), z=round(z,4), rank=int(rank),
                   f=1, kind=kinds[region], w=float(w), d=float(d), angle=int(angle))
        first += 1

def build():
    raw = zlib.decompress((out/'eurasia.bin').read_bytes())
    at = 4+struct.unpack_from('<I',raw)[0]
    grid = json.loads(raw[4:at])
    origin = np.array([grid['west'],grid['north']])
    step = grid['step']
    height,_,water,_ = np.frombuffer(raw,np.uint8,offset=at).reshape(4,grid['rows'],grid['cols'])
    def sample(x,z):
        q = [(z-origin[1])/step,(x-origin[0])/step]
        return nd.map_coordinates(height,q,order=1,output=float)**2/7

    def connect(meta,network,earth,coast):
        seats = {t['name']:t for t in meta['places']}
        locations = {n:np.array([t['x'],t['z']]) for n,t in seats.items()}
        # Route around mountains, bays and lakes on the common Lambert grid.
        # Along the Hexi corridor the original kilometre sheet is authoritative.
        low = np.array([-5100,-1300])
        high = np.array([760,2776])
        a,b = (low-origin)//step
        u,v = (high-origin)//step
        elev = height[b:v,a:u].astype(float)**2/7
        wet = water[b:v,a:u]>84
        i,j = -low//step
        elev[j:,i:] = earth[:high[1]:step,:high[0]:step]
        wet[j:,i:] = coast[:high[1]:step,:high[0]:step]>1
        slope = np.hypot(*np.gradient(nd.gaussian_filter(elev,.7)))
        cost = 1+(slope/147)**1.27+np.maximum(0,(elev-1040)/1320)**1.6
        cost += nd.binary_dilation(wet,iterations=2)*7
        cost[wet] = np.inf
        # Avoid the walls of unrelated settlements.
        for pt in locations.values():
            x,z = np.rint((pt-low)/step).astype(int)
            if 0<=x<cost.shape[1] and 0<=z<cost.shape[0]:
                cost[z-1:z+2,x-1:x+2] += 40
        def link(a,b):
            start,end = locations[a],locations[b]
            lower = np.floor((np.minimum(start,end)-low)/step).astype(int)-55
            upper = np.ceil((np.maximum(start,end)-low)/step).astype(int)+55
            x,z = lower
            block = cost[z:upper[1],x:upper[0]].copy()
            offset = low+lower*step
            p,q = (start-offset)/step,(end-offset)/step
            for x,z in np.rint([p,q]).astype(int):
                block[z-1:z+2,x-1:x+2] -= 40
            pts = route(block,p,q)*step+offset
            # The two endpoint cells may be on the other side of a gate.
            # Turn north only after clearing Yumen's established northern
            # district. A direct diagonal would cross existing building lots.
            approach = [start+[-1.4,0]] if a=='玉门' else []
            pts = np.vstack([start,*approach,*pts[1:-1],end])
            pts = gate(seats[b],gate(seats[a],pts)[::-1])[::-1]
            meta['roads'].append([seats[a]['id'],seats[b]['id']])
            network['roads'].append(np.rint(pts*1000).astype(int).ravel().tolist())
        for chain in [
            '玉门 交河 龟兹 疏勒 于阗 楼兰 阳关','交河 楼兰 龟兹',
            '疏勒 撒马尔罕 布哈拉 木鹿 巴克特拉 撒马尔罕','疏勒 巴克特拉',
            '巴克特拉 迦毕试 富楼沙 呾叉始罗 秣菟罗 曲女城 憍赏弥 波罗奈 华氏城',
            '秣菟罗 乌阇衍那 波坦 毗提舍 憍赏弥','乌阇衍那 毗提舍 秣菟罗',
            '木鹿 百门城 拉伽 埃克巴坦那 泰西封 苏萨 埃克巴坦那',
            '泰西封 哈特拉 埃德萨 安条克 帕尔米拉 大马士革 佩特拉',
            '哈特拉 帕尔米拉 埃德萨','安条克 大马士革']:
            names = chain.split()
            for start,end in zip(names,names[1:]): link(start,end)
    append_survey(places,connect,sample)

if __name__ == '__main__':
    regional.all_places = [(t['name'],t['x'],t['z']) for t in places(0)]
    regional.download()
    build()
