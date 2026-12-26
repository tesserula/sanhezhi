# SPDX-License-Identifier: MPL-2.0
"""Pack relief lighting coefficients derived numerically from the 250 m
DEM. The channels are not surface colour. Their weighted mean encodes the
micro-slope under a southwest key light; differences encode valley and
gradient strength. The transient raw stream is written as 8-bit P6."""
from relief import *
from subprocess import run
fine=np.load(cache/'fine.npy',mmap_mode='r')
raw=cache/'hillshade.ppm'
with raw.open('wb') as fp:
    fp.write(('P6\n%d %d\n255\n'%(W*2,H*2)).encode())
    for row in range(0,H*4,384):
        top=max(0,row-72)
        h=np.asarray(fine[top:min(row+456,H*4),:W*4],np.float32)
        h=np.maximum(0,h)
        h=nd.gaussian_filter(h,.46)
        # Baseline at 0.5 km, with four slope scales and local concavity.
        h=h[::2,::2].copy()
        def grade(a):
            dz,dx=np.gradient(a)
            return (dx*.87-dz*.56)/(156.+np.hypot(dx,dz)*.87)
        g0=grade(h)
        h1=nd.gaussian_filter(h,1.38)
        g1=grade(h1)
        h2=nd.gaussian_filter(h,4.4)
        g2=grade(h2)
        lap=.23*np.tanh((h-h1)/48)+.14*np.tanh((h-h2)/172)
        light=(.94*g0+.33*g1+.13*g2+lap)
        rugged=np.hypot(*np.gradient(h))
        # Brightness is the primary code. Chroma offsets are secondary.
        val=128+124*light
        strength=85*np.tanh(rugged/102.)
        distance=49*np.tanh((h-h2)/153.)
        v=np.stack([val+strength*.62,val-strength*.23-distance*.16,val+distance*.89],axis=-1)
        offset=(row-top)//2
        fp.write(np.clip(v[offset:offset+192],0,255).astype('u1').tobytes())
run(['cwebp','-quiet','-mt','-m','4','-q','85',str(raw),'-o',str(out/'slope.webp')],check=True)
