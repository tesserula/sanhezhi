# SPDX-License-Identifier: MPL-2.0
"""Optional map build inputs, separate from all browser code.

SDC_CACHE/raw is shared with fetch_relief.py and can be used offline.
Checksums identify the exact versions used for this edition.
"""
import hashlib
import os
from pathlib import Path
from zipfile import ZipFile
import requests

raw = Path(os.environ.get('SDC_CACHE', '.')) / 'raw'
vectors = {
    'land': 'e547d749445eaa0964aba76738090ec88f5e63c4585122170f98c67a7ea922dc',
    'lakes': '0803a06f9c3cb4671d89b68c48b142aad9366ba40f665245e12a913fbc61722a',
    'rivers_lake_centerlines': 'ded71b01870855ccfe19b51f2ec14c9bb48fae23c0e9f3c11974d426433b5c38'
}
imagery = {
    'C1': 'b3773bcc5ceb876f4a217db2145709f095f1209009c504fa0540370e3c338e5d',
    'D1': '035ed9a398c33fee0cd84cb2ad5647ab0fbd454208d170ecdd3ee5087e008b01'
}


def fetch(url, path, expected):
    temp = path.with_suffix(path.suffix + '.part')
    if not path.exists():
        with requests.get(url, stream=True, timeout=(15, 120)) as response:
            response.raise_for_status()
            with temp.open('wb') as out:
                for data in response.iter_content(1024*1024):
                    out.write(data)
        source = temp
    else:
        source = path
    sha = hashlib.sha256()
    with source.open('rb') as data:
        for block in iter(lambda: data.read(1024*1024), b''):
            sha.update(block)
    if sha.hexdigest() != expected:
        raise ValueError(f'Unexpected version of {source.name} at {url}. SHA256 {sha.hexdigest()}')
    if source == temp:
        temp.replace(path)
    print('Verified', path.name, flush=True)


def main():
    raw.mkdir(parents=True, exist_ok=True)
    for name, digest in vectors.items():
        url = f'https://naturalearth.s3.amazonaws.com/10m_physical/ne_10m_{name}.zip'
        source = raw / (name + '.zip')
        fetch(url, source, digest)
        destination = raw / name
        destination.mkdir(exist_ok=True)
        with ZipFile(source) as data:
            for ext in ('shp', 'dbf', 'shx', 'prj', 'cpg'):
                file = f'ne_10m_{name}.{ext}'
                if file in data.namelist():
                    (destination / file).write_bytes(data.read(file))
            for ext in ('shp', 'dbf', 'shx'):
                assert (destination / f'ne_10m_{name}.{ext}').exists()
    for part, digest in imagery.items():
        name = f'world.200405.3x21600x21600.{part}.jpg'
        fetch('https://assets.science.nasa.gov/content/dam/science/esd/eo/images/'
              'bmng/bmng-base/may/' + name, raw/name, digest)


if __name__ == '__main__':
    main()
