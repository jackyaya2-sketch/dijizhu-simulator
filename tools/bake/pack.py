# 把 bake.mjs 算好的數字存成遊戲讀的圖檔：python3 pack.py <暫存資料夾> <assets 資料夾>
import sys, os, json
import numpy as np
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]
m = json.load(open(os.path.join(src, 'meta.json')))
load = lambda n, shape: np.fromfile(os.path.join(src, n), dtype=np.uint8).reshape(shape)
for n in 'ab':
    Image.fromarray(load(n + '.raw', (m['H'], m['W'], 3)), 'RGB').save(os.path.join(dst, f'light-{n}.jpg'), quality=m.get('q', 88), subsampling=0, optimize=True)
Image.fromarray(load('p.raw', (m['PH'] * 2, m['PW'], 3)), 'RGB').save(os.path.join(dst, 'light-p.png'), optimize=True)
Image.fromarray(load('v.raw', (m['VH'], m['VW'], 3)), 'RGB').save(os.path.join(dst, 'light-v.png'), optimize=True)
for f in ['light-a.jpg', 'light-b.jpg', 'light-p.png', 'light-v.png']: print(f, os.path.getsize(os.path.join(dst, f)) // 1024, 'KB')
