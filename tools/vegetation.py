# SPDX-License-Identifier: MPL-2.0
"""Classify the satellite observations into dry/wet, open/forested and
brightness signals for procedural landscapes. This is *not* the historical
extent of farmland. Never use the observed pixels directly as city textures.
"""
from relief import *
import zlib
scale = 1
shape=(H*scale+1,W*scale+1)
n=1000/scale
dest=from_origin(-W*500-n/2,H*500+n/2,n,n)
cc=cache/'reflectance.npy'
if not cc.exists():
    target=np.zeros((3,*shape),np.uint8)
    for tile,lon in [('D1',90),('C1',0)]:
        name=src/f'world.200405.3x21600x21600.{tile}.jpg'
        with rasterio.open(name) as ds:
            assert ds.width==ds.height==21600
            # May composite. Use only the relevant swath of each quadrant.
            win=rasterio.windows.Window(0 if lon else 20000,9000,12400 if lon else 1600,10700)
            stamp=from_origin(lon+win.col_off/240,90-win.row_off/240,1/240,1/240)
            a=ds.read(window=win)
            print('reflectance swath',tile,a.shape,flush=True)
            reproject(a,target,src_transform=stamp,src_crs='EPSG:4326',
                dst_transform=dest,dst_crs=lcc,dst_nodata=0,init_dest_nodata=False,
                resampling=Resampling.average,num_threads=4,warp_mem_limit=360)
            del a
    np.save(cc,target)
target=np.load(cc)
if __name__=='__main__':
    for lon,lat in [(93,39),(108,34),(104,30),(110,30),(106.55,29.7),(104,31.55),(104.04,30.67),(87,39),(88,36),(115,38),(120,34),(116,42),(124,45),(121,24),(120,22),(121.5,31.3),(97,25),(109,41),(106,35)]:
        x,z=xy(lon,lat)
        sub=target[:,round(z)-9:round(z)+10,round(x)-9:round(x)+10].astype(float)
        print(lon,lat,sub.mean(axis=(1,2)).round(1),sub.std(axis=(1,2)).round(1))


# Differences between the three visible bands describe the statistical
# vegetation regime. Remove inland water, cloud/snow and urban outliers.
from subprocess import run
red,green,blue=target.astype(np.float32)
sat=lambda x:np.clip(x,0.,1.)
blur=lambda x,s:nd.gaussian_filter(x,s)
land=np.load(cache/'land.npy')
height=np.load(cache/'broad.npy')
shade=sat((green-32.)/109)
forest=sat(.61*sat((green-red+3.)/22.)+.39*sat((102.-green)/65.))
desert=sat((red-75.)/100.)*sat((red-green+6.)/17.)
openGround=sat((red+blue-52.)/185.)
ok=((green>18)&(blue<green*1.1)&(blue<159)&(land==1)).astype('f')
weight=blur(ok,5.3)
for i,sample in enumerate((desert,openGround,forest)):
    avg=blur(ok*sample,5.3)/(weight+.0001)
    cleaned=np.where((ok<.6)|(sample>avg+.35),avg,sample)
    cleaned=np.where(weight<.002,[.27,.5,.32][i],cleaned)
    detail=cleaned-blur(cleaned,2.)
    v=sat(.68*cleaned+.32*avg+.39*detail)
    target[i]=np.rint(v*255).astype('u1')
raw=cache/'biomes.ppm'
with raw.open('wb') as fp:
    fp.write(('P6\n%d %d\n255\n'%(W+1,H+1)).encode())
    fp.write(np.moveaxis(target,0,-1).tobytes())
run(['cwebp','-quiet','-mt','-m','4','-q','89',str(raw),'-o',str(out/'biome.webp')],check=True)
print('biome size',(out/'biome.webp').stat().st_size)

