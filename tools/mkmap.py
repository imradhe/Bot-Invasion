"""world.json from github.com/jupist/iiith3d -> map.js.  Usage: python3 tools/mkmap.py path/to/public/data map.js"""
import json, sys
d = json.load(open(sys.argv[1] + '/world.json'))
floors = json.load(open(sys.argv[1] + '/floors.json'))
x0, y1, size = d['mask']['x0'], d['mask']['y1'], d['mask']['size']
X0, X1, Y0, Y1 = x0, x0 + size, y1 - size, y1
inside = lambda x, y: X0 < x < X1 and Y0 < y < Y1
pt = lambda p: [round(p[0], 1), round(p[1], 1)]
line = lambda r: [pt(p) for p in r]
m = {
    'bounds': [X0, X1, Y0, Y1],
    'buildings': [{'n': b['name'], 'k': b['k'], 'l': b.get('levels') or 2, 'r': [line(r) for r in b['rings']]} for b in d['b']],
    'parts': [{'l': p['levels'], 'm': p.get('min') or 0, 'k': p['part'], 'r': [line(r) for r in p['rings']]} for p in d['parts']],
    'roads': [{'k': l['k'], 's': l['s'], 'w': l['w'], 'p': line(l['p'])} for l in d['lines']],
    'surf': {k: [[line(r) for r in poly] if isinstance(poly[0][0], list) else [line(poly)] for poly in v] for k, v in d['surf'].items()},
    'park': [[line(r) for r in p['r']] for p in d['park']],
    'kerbs': [line(k) for k in d['kerb']],
    'walls': [{'k': w['k'], 'h': w['h'], 'p': line(w['p'])} for w in d['bar']],
    'pitches': [{'k': p['k'], 's': p['s'], 'n': p['n'], 'p': line(p['r'])} for p in d['pitch']],
    'water': [line(w) for w in d['water']],
    'trees': [[round(t[0], 1), round(t[1], 1), round(t[2], 1), round(t[3], 1), t[4]] for t in d['trees'] if inside(t[0], t[1])],
    'lamps': [pt(l) for l in d['lamps']],
    'benches': [[round(a, 1), round(b, 1), round(c, 2)] for a, b, c, *_ in d['bench']],
    'cars': [[round(a, 1), round(b, 1), round(c, 2), k] for a, b, c, k in d['cars']],
    'bikes': [[round(a, 1), round(b, 1), round(c, 2)] for a, b, c, *_ in d['bikes']],
}
# The main academic blocks are drawn from floor plans, not listed with the other buildings.
NAMES = {'nilgiri': 'Nilgiri', 'vindhya': 'Vindhya', 'himalaya': 'Himalaya Academic Block'}
for key, f in floors.items():
    t = d['xf'][key]
    place = lambda ring: [pt([t['o'][0] + u * t['r'][0] + v * t['d'][0], t['o'][1] + u * t['r'][1] + v * t['d'][1]]) for u, v, *_ in ring]
    low = min(3, len(f['floors']))  # storeys that share the ground-floor outline
    for poly in f['floors'][0]['shape']:
        m['buildings'].append({'n': NAMES[key], 'k': 'academic', 'l': round((f['base'] + low * f['H']) / 3.2, 2), 'r': [place(r) for r in poly]})
    for i in range(low, len(f['floors'])):  # towers above
        for poly in f['floors'][i]['shape']:
            m['parts'].append({'l': round((f['base'] + (i + 1) * f['H']) / 3.2, 2), 'm': round((f['base'] + i * f['H']) / 3.2, 2), 'k': 'yes', 'r': [place(r) for r in poly]})
# Keep the boundary and game places already in the output (edited with editor.html). Other map edits are overwritten.
try:
    old = json.loads(open(sys.argv[2]).read().split('window.MAP=', 1)[1].strip().rstrip(';'))
    m.update({k: old[k] for k in ('boundary', 'enclosures', 'places', 'bots') if k in old})
except (OSError, IndexError):
    pass
open(sys.argv[2], 'w').write('// Campus map from OpenStreetMap, (c) OpenStreetMap contributors, ODbL. Via github.com/jupist/iiith3d\nwindow.MAP=' + json.dumps(m, separators=(',', ':')) + ';\n')
print({k: len(v) for k, v in m.items()})
