# SPDX-License-Identifier: MPL-2.0
"""Build the physical map from open terrain and hydrography.
Pass the work directory containing raw/ via SDC_CACHE. Input files are
cached only there. Units for the artwork and the game are kilometres."""
import os,sys,math,json,zlib,glob
from pathlib import Path
import numpy as np, shapefile, rasterio, shapely, pyproj
from rasterio.warp import reproject, Resampling
from rasterio.transform import from_origin
from rasterio.features import rasterize
from scipy import ndimage as nd
from shapely.geometry import shape, mapping, box, Point, Polygon, LineString
from shapely.ops import transform
here=Path(__file__).resolve().parent.parent
cache=Path(os.environ.get('SDC_CACHE','.'))
src=cache/'raw'
out=Path(os.environ.get('SDC_OUTPUT',here/'data'))
out.mkdir(parents=True,exist_ok=True)
W=3840; H=3456
lcc='+proj=lcc +lat_0=31 +lon_0=110.4 +lat_1=23 +lat_2=39 +ellps=WGS84 +units=m +no_defs +type=crs'
project=pyproj.Proj(lcc)
def xy(lon,lat):
    x,y=project(lon,lat)
    return (np.asarray(x)/1000+W*.5,H*.5-np.asarray(y)/1000)
def convert(s):return transform(xy,s)
def dem():
    tiles=sorted((src/'dem').glob('8-*.tif'))
    bounds=[tuple(map(int,p.stem.split('-')[1:])) for p in tiles]
    x,y=map(min,zip(*bounds))
    mx,my=map(max,zip(*bounds))
    raster=np.full(((my-y+1)*512,(mx-x+1)*512),-32768,dtype=np.int16)
    for file,(i,j) in zip(tiles,bounds):
        with rasterio.open(file) as ds:
            if i==x: left=ds.bounds.left
            if j==y: top=ds.bounds.top
            step=ds.transform.a
            raster[(j-y)*512:(j-y+1)*512,(i-x)*512:(i-x+1)*512]=ds.read(1)
    stamp=from_origin(left,top,step,step)
    print('DEM mosaic',raster.shape,flush=True)
    # Grid nodes coincide exactly at every fourth high-resolution sample.
    for resolution,name in [(4,'fine'),(1,'broad')]:
        n=1000/resolution
        target=np.empty((H*resolution+1,W*resolution+1),np.int16)
        dest=from_origin(-W*500-n/2,H*500+n/2,n,n)
        reproject(raster,target,src_transform=stamp,src_crs='EPSG:3857',
            src_nodata=-32768,dst_transform=dest,dst_crs=lcc,dst_nodata=-32768,
            resampling=Resampling.bilinear if resolution==1 else Resampling.cubic,
            num_threads=5,warp_mem_limit=280)
        bad=(target==-32768).sum()
        print(name,target.shape,target.min(),target.max(),bad,flush=True)
        assert not bad
        np.save(cache/(name+'.npy'),target)
        del target

def records(name):
    r=shapefile.Reader(str(next((src/name).glob('*.shp'))))
    clip=box(84,11,138,49)
    for sr in r.iterShapeRecords(bbox=clip.bounds):
        ge=shape(sr.shape.__geo_interface__)
        if not ge.is_valid:ge=shapely.make_valid(ge)
        ge=ge.intersection(clip)
        if not ge.is_empty:
            yield sr.record.as_dict(),ge
def lakes():
    for rec,ge in records('lakes'):
        name=rec['name_zh']
        if 'Reservoir' in rec['featurecla'] or rec['year']>400:continue
        if name in ('洪泽湖','高邮湖','微山湖','駱馬湖','东平湖','松花湖'):continue
        if rec['name']=='Po Hu' and name=='鄱湖':name='泊湖'
        if name=='烏梁素海':name='乌梁素海'
        # Natural Earth has separate, unlabelled eastern and western parts
        # of Dongting Lake. Retain these pieces with the named southern one.
        dongting=box(111.8,28.67,113.13,29.49).contains(ge.centroid)
        if not name and ge.area<.035 and not dongting:continue
        yield name or ('洞庭湖' if dongting else rec['name'] or '湖泊'),convert(ge)
def shores():
    layers=[]
    for rec,ge in records('land'):
        layers.append((mapping(convert(ge)),1))
    for _,ge in lakes():
        layers.append((mapping(ge),2))
    water=rasterize(layers,out_shape=(H+1,W+1),fill=0,transform=rasterio.Affine.translation(-.5,-.5),dtype='uint8')
    print('Land, lakes, sea',np.unique(water,return_counts=True),flush=True)
    np.save(cache/'land.npy',water)
if __name__=='__main__':
    if 'dem' in sys.argv:dem()
    if 'shores' in sys.argv:shores()
