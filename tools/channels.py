# SPDX-License-Identifier: MPL-2.0
"""Fit generalized tributaries to the DEM valley floors, in kilometres."""
import numpy as np
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from scipy.optimize import isotonic_regression
def fit(path,fine):
    if len(path)<25:return path
    tangent=np.gradient(path,axis=0)
    tangent=nd.gaussian_filter1d(tangent,2.45,axis=0)
    normal=np.stack([-tangent[:,1],tangent[:,0]],axis=-1)/np.maximum(.0001,np.linalg.norm(tangent,axis=1))[:,None]
    shifts=np.arange(-16,17)*.165
    pts=path[:,None,:]+normal[:,None,:]*shifts[None,:,None]
    locations=np.array([pts[:,:,1]*4,pts[:,:,0]*4])
    height=nd.map_coordinates(fine,locations,order=1,mode='nearest').astype('f')
    rough=np.ptp(height,axis=1)
    if rough.max()<50:return path
    low=height.min(axis=1)
    cost=(height-low[:,None])+shifts**2*11.5+np.abs(shifts)*5.5
    penalty=(shifts[None,:]-shifts[:,None])**2*345
    best=cost[0]+shifts**2*430
    hist=np.empty(cost.shape,np.uint8)
    for i in range(1,len(path)):
        mat=best[:,None]+penalty
        hist[i]=mat.argmin(axis=0)
        best=cost[i]+mat.min(axis=0)
    off=np.zeros(len(path))
    k=16
    for i in range(len(path)-1,0,-1):
        off[i]=shifts[k];k=hist[i,k]
    offset=nd.gaussian_filter1d(off,1.44)*np.clip((nd.gaussian_filter1d(rough,4.)-35.)/65.,0,1)
    offset[:7]*=np.linspace(0,1,7);offset[-7:]*=np.linspace(1,0,7)
    return path+normal*offset[:,None]

def beds(network,fine):
    centers=[]; heights=[]; radii=[]
    for name,w,raw in network:
        # Match the drawn polyline, including the very tight bends of the
        # Three Gorges. A fitted cubic could overshoot onto the hillside.
        pts=np.array(raw).reshape(-1,2)/1000.
        dist=np.r_[0.,np.cumsum(np.hypot(*np.diff(pts,axis=0).T))]
        count=max(2,1+round(dist[-1]/min(.084,max(.029,w*.29))))
        spacing=max(.01,dist[-1]/(count-1))
        u=np.linspace(0,dist[-1],count)
        path=np.column_stack([np.interp(u,dist,col) for col in pts.T])
        tangent=np.gradient(path,axis=0)
        side=tangent[:,::-1]*[-1,1]/np.maximum(.001,np.linalg.norm(tangent,axis=1))[:,None]
        values=[]
        for fraction in (0,-.22,.22,-.41,.41):
            v=path+side*fraction*w
            sample=nd.map_coordinates(fine,(v*4).T[::-1],order=1,mode='nearest',output=np.float32)
            bad=sample<-42
            if np.any(bad) and not np.all(bad):
                sample[bad]=np.interp(u[bad],u[~bad],sample[~bad])
            values.append(sample)
        hs=np.sort(values,axis=0)[1]
        low=nd.percentile_filter(hs,12,round(min(8.7,2.75+w*14)/spacing))
        low=nd.gaussian_filter1d(low,min(1.56,.44+w*2.73)/spacing)
        # Keep a single stage across a section. Only impose downstream
        # monotonicity when the end elevations establish flow direction.
        n=max(1,min(count//5,round(6./spacing)))
        descent=np.median(low[:n])-np.median(low[-n:])
        if abs(descent)>6:
            profile=isotonic_regression(low,increasing=descent<0).x
            low=nd.gaussian_filter1d(profile,min(1.53,.42+w)/spacing)
        centers.append(path);radii.append(np.full(len(hs),w*.5))
        heights.append(np.clip(low-1,1,None))
    tree=cKDTree(np.concatenate(centers))
    y=np.concatenate(heights);radius=np.concatenate(radii)
    def cut(area,x,z,step):
        b=np.asarray([x+(area.shape[1]-1)*step*.5,z+(area.shape[0]-1)*step*.5])
        if tree.query(b)[0]>np.hypot(*area.shape)*step*.51+4:return
        zz,xx=np.indices(area.shape)
        coords=np.stack([xx*step+x,zz*step+z],axis=2)
        d,idx=tree.query(coords,distance_upper_bound=3.28,workers=2)
        mask=np.isfinite(d);indices=idx[mask]
        # The previous fixed-width valley floor erased the steep banks
        # of narrow streams. Keep the blend proportional to channel width.
        ramp=np.minimum(.49,.049+radius[indices]*.75+step*.61)+1.13*step
        k=np.clip((d[mask]-radius[indices]-.68*step)/ramp,0,1)
        weight=k*k*(3.-2.*k)
        vals=area[mask]
        stage=y[indices]
        # Allow the river to fill old pits in the elevation model. Bound
        # artificial embankments on broad flood plains and near the coast.
        rise=np.clip(stage-vals,None,42.)
        if step>=1:rise=np.minimum(rise,0)
        area[mask]=vals+rise*(1.-weight)
    return cut
