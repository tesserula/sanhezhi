# SPDX-License-Identifier: MPL-2.0
from concurrent.futures import ThreadPoolExecutor,as_completed
from pathlib import Path
import os,threading,requests,time,numpy as np,math
from pyproj import Proj
s=threading.local()
p=Proj(proj="lcc",lat_0=31,lon_0=110.4,lat_1=23,lat_2=39,ellps="WGS84",units="km")
root=Path(os.environ.get("SDC_CACHE","."))/"raw"/"dem";root.mkdir(parents=True,exist_ok=True)
def tiles(z=8):
 n=2**z
 x,y=np.meshgrid(np.linspace(-1968,1968,280),np.linspace(-1776,1776,260))
 lon,lat=p(x,y,inverse=True)
 xx=((lon+180)/360*n).astype(int)
 yy=((1-np.arcsinh(np.tan(lat*np.pi/180))/np.pi)*n/2).astype(int)
 return sorted(set(zip([z]*xx.size,xx.ravel(),yy.ravel())))
def path(tile):return root/("%d-%d-%d.tif"%tile)
def get(tile):
 name=path(tile)
 if name.exists() and name.stat().st_size>1500:return True
 if not hasattr(s,"web"):s.web=requests.Session()
 for t in range(5):
  try:
   a=s.web.get("https://s3.amazonaws.com/elevation-tiles-prod/geotiff/%d/%d/%d.tif"%tile,timeout=(10,40))
   if a.status_code==200 and a.content[:2] in (b'II',b'MM'):
    name.write_bytes(a.content);return True
   elif a.status_code==404:return False
  except Exception as e:
   if t==4:print(tile,str(e)[:120],flush=True)
  time.sleep(1+2*t)
 return False
if __name__=='__main__':
 queue=tiles()
 print(len(queue),'tiles',flush=True)
 with ThreadPoolExecutor(max_workers=7) as pool:
  fs={pool.submit(get,v):v for v in queue}
  bad=[]
  for i,f in enumerate(as_completed(fs)):
   if not f.result():bad.append(fs[f])
   if i%60==0:print(i,len(bad),flush=True)
 print('failed',len(bad),bad[:20],flush=True)
