# SPDX-License-Identifier: MPL-2.0
"""Build the four-kilometre outer survey, sharing the campaign's Lambert grid.

SDC_CACHE holds source material only. The game never fetches external tiles.
"""
from concurrent.futures import ThreadPoolExecutor
import json
import struct
import zlib

import numpy as np
import rasterio
from rasterio.features import rasterize
from rasterio.transform import from_origin
from scipy import ndimage as nd
import shapefile
from shapely.geometry import LineString, box

from fetch_basemaps import fetch, vectors
from fetch_relief import get, path
from relief import project, src, out, W, H, xy


WEST, NORTH, STEP = -8704, -6400, 4
COLS, ROWS = 3841, 3201
SOURCE = 'world.200405.3x21600x10800.jpg'
SHAPE = (ROWS, COLS)


def coordinates(x, z):
    lon, lat = project((x-W/2)*1000, (H/2-z)*1000, inverse=True)
    # Web Mercator ends at 85.05 degrees north. Only the outer padding
    # near the pole reaches this limit, beyond the camera's travel.
    tile_x = (lon+180) / 360 * 16
    tile_y = np.maximum(0, (1-np.arcsinh(np.tan(np.deg2rad(lat)))/np.pi)*8)
    return lon, lat, tile_x, tile_y


def sources():
    # The margin includes the neighbours sampled by bilinear interpolation.
    x, z = np.meshgrid(np.arange(WEST-50, 6710, 40), np.arange(NORTH-50, 6470, 40))
    _, _, u, v = coordinates(x, z)
    tiles = sorted(set(zip([4]*u.size, u.ravel().astype(int), v.ravel().astype(int))))
    with ThreadPoolExecutor(7) as pool:
        for tile, ok in zip(tiles, pool.map(get, tiles)):
            if not ok:
                raise RuntimeError(f'Missing terrain tile {tile}')
    for name, digest in vectors.items():
        fetch(f'https://naturalearth.s3.amazonaws.com/10m_physical/ne_10m_{name}.zip',
              src/(name+'.zip'), digest)
    fetch('https://assets.science.nasa.gov/content/dam/science/esd/eo/images/'
          'bmng/bmng-base/may/'+SOURCE, src/SOURCE,
          '0de40c868680ab9e86fef42406d76386b243b32444ff50edfd406b296638c206')
    return tiles


def water_mask():
    # Rasterize before projection to avoid polygons spanning the date line.
    shapes = []
    for name, wet in [('land', 0), ('lakes', 2)]:
        with shapefile.Reader(str(src/(name+'.zip'))) as reader:
            for item in reader.iterShapeRecords():
                if name == 'lakes' and item.record.featurecla == 'Reservoir':
                    continue
                shapes.append((item.shape.__geo_interface__, wet))
    return rasterize(shapes, out_shape=(10800, 21600), fill=1,
                     transform=from_origin(-180, 90, 1/60, 1/60), dtype='uint8')


def rivers():
    # Keep the campaign's hand-edited historical network inside its own
    # footprint. Simplified external streams are cartography only.
    border = box(WEST, NORTH, WEST+(COLS-1)*STEP, NORTH+(ROWS-1)*STEP)
    area = border.difference(box(0, 0, W, H))
    lines = []
    with shapefile.Reader(str(src/'rivers_lake_centerlines.zip')) as reader:
        for item in reader.iterShapeRecords():
            rank = item.record.scalerank
            if rank > 6 or item.record.featurecla != 'River':
                continue
            offsets = [*item.shape.parts, len(item.shape.points)]
            for start, part in zip(offsets, offsets[1:]):
                points = np.asarray(item.shape.points[start:part])
                if len(points) < 2:
                    continue
                coords = np.column_stack(xy(points[:, 0], points[:, 1]))
                # Split discontinuities beyond the far side of the cone.
                jumps = np.flatnonzero(np.linalg.norm(np.diff(coords, axis=0), axis=1) > 300)
                for segment in np.split(coords, jumps+1):
                    if len(segment) < 2:
                        continue
                    reach = LineString(segment).intersection(area)
                    for line in getattr(reach, 'geoms', [reach]):
                        if line.length < 16 or line.geom_type != 'LineString':
                            continue
                        samples = np.asarray(line.simplify(1.75).coords)
                        lines.append([rank, np.rint(samples*10).astype(int).ravel().tolist()])
    return lines


def terrain(tiles):
    dem = np.full((512*16, 512*16), -32768, dtype=np.int16)
    for tile in tiles:
        _, i, j = tile
        with rasterio.open(path(tile)) as dataset:
            dem[j*512:(j+1)*512, i*512:(i+1)*512] = dataset.read(1)
    mask = water_mask()
    with rasterio.open(src/SOURCE) as source:
        rgb = source.read()
    heights, wet, red, green, blue = np.empty((5, *SHAPE), np.float32)
    for first in range(0, ROWS, 96):
        rows = slice(first, min(ROWS, first+96))
        x, z = np.meshgrid(WEST+STEP*np.arange(COLS), NORTH+STEP*np.arange(ROWS)[rows])
        lon, lat, u, v = coordinates(x, z)
        ground = np.array([np.maximum(v*512-.5, 0), u*512-.5])
        heights[rows] = nd.map_coordinates(dem, ground, order=1, mode='grid-wrap', output='f')
        if heights[rows].min() < -11500:
            raise ValueError('Survey has a gap')
        at = [(90-lat)*60-.5, (lon+180)*60-.5]
        for band, dest in zip([mask, *rgb], [wet, red, green, blue]):
            dest[rows] = nd.map_coordinates(band, at, order=1, mode='grid-wrap', output='f')
    del mask, dem, rgb

    # Use the same reflectance indices as vegetation.py. Carry the nearest
    # reliable terrestrial averages through coastal and snow-covered cells.
    def sat(v):
        return np.clip(v, 0, 1)

    valid = ((wet < .5) & (green > 18) & (blue < green*1.1) & (blue < 159)).astype('f')
    weight = nd.gaussian_filter(valid, 1.6)
    arid = sat((red-75)/100)*sat((red-green+6)/17)
    cover = .61*sat((green-red+3)/22)+.39*sat((102-green)/65)
    data = np.zeros((4, *SHAPE), dtype=np.uint8)
    for i, field, default in [(1, arid, .27), (3, cover, .32)]:
        mean = nd.gaussian_filter(valid*field, 1.6) / (weight+.0001)
        local = np.where(valid > 0, .48*field+.52*mean, mean)
        local = np.where(weight < .002, default, local)
        data[i] = np.rint(sat(local)*15)*17
    # Square-root packing preserves the coastline and low plains. The blue
    # byte holds coverage and relative shelf depth for the water shader.
    data[0] = np.rint(np.sqrt(np.maximum(0, heights)*7)).clip(0, 255)
    depth = sat(-heights/2900)
    data[2] = np.rint(np.minimum(wet, 1)*(10+5*np.sqrt(depth)))*17
    # A lake on the Tibetan Plateau must not cut a pit down to sea level.
    data[0, (wet > .5) & (wet < 1.5) & (heights < 300)] = 0
    # The original high resolution survey is authoritative throughout the
    # interior. Retain a generous band for blending and mountain shadows.
    inside = (slice((256-NORTH)//STEP, (H-256-NORTH)//STEP),
              slice((256-WEST)//STEP, (W-256-WEST)//STEP))
    data[:, inside[0], inside[1]] = 0
    return data


if __name__ == '__main__':
    samples = terrain(sources())
    meta = json.dumps(dict(west=WEST, north=NORTH, step=STEP, cols=COLS, rows=ROWS,
                           streams=rivers()), separators=(',', ':')).encode()
    payload = struct.pack('<I', len(meta))+meta+samples.tobytes()
    result = out/'eurasia.bin'
    result.write_bytes(zlib.compress(payload, 9))
    print(result, result.stat().st_size)
