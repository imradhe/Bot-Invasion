"""Refreshes vendor/iiith3d, data/ and src/campus.js from a clone of github.com/jupist/iiith3d.
Usage: python3 tools/vendor_campus.py path/to/iiith3d"""
import os, re, shutil, sys
R = sys.argv[1]
src = open(f'{R}/src/main.js').read()
todo = [m for m in re.findall(r"from '\./([\w-]+\.js)'", src) if m not in ('ui.js', 'player.js', 'bike.js', 'audio.js', 'dev.js')]
seen = set()
while todo:
    f = todo.pop()
    if f in seen: continue
    seen.add(f)
    todo += re.findall(r"(?:from|import)\s*\(?\s*'\./([\w-]+\.js)'", open(f'{R}/src/{f}').read())
os.makedirs('vendor/iiith3d', exist_ok=True); os.makedirs('data', exist_ok=True)
for f in seen: shutil.copy(f'{R}/src/{f}', f'vendor/iiith3d/{f}')
shutil.copy(f'{R}/src/bakul.json', 'vendor/iiith3d/bakul.json')
slope = open('vendor/iiith3d/slope.js').read()
open('vendor/iiith3d/slope.js', 'w').write(re.sub(r"(import B from './bakul.json')[^;\n]*;?", r"\1 with { type: 'json' };", slope))
for f in os.listdir(f'{R}/public/data'): shutil.copy(f'{R}/public/data/{f}', f'data/{f}')
print(sorted(seen), os.listdir('data'))

# campus.js: the world-building half of the reference's main.js, without its walking UI
lines = src.split('\n')
def grab(prefix):
    i = next(i for i, l in enumerate(lines) if l.startswith(prefix))
    return lines[i]
def func(name):
    i = next(i for i, l in enumerate(lines) if l.startswith(f'function {name}('))
    j = i + 1
    while j < len(lines) and not re.match(r'(function|const|let|export|async) ', lines[j]): j += 1
    return '\n'.join(lines[i:j])
a = next(i for i, l in enumerate(lines) if l.startswith('  const sky = new SkySystem'))
b = next(i for i, l in enumerate(lines) if l.startswith('  let scale = 1'))
build = '\n'.join(lines[a:b])
solids = grab('  const solids = w.b.filter')
named = re.search(r'named = (\[\.\.\.plan.*?)\];\n', src, re.S).group(1) + ']'
imports = [l for l in lines if l.startswith('import ') and "from 'three'" not in l]
imports = '\n'.join(imports).replace("'./", "'../vendor/iiith3d/")
imports = re.sub(r"import \{ Player \}[^;]*;|import \{ Bike \}[^;]*;|import \{ UI \}[^;]*;|import \{ Sound \}[^;]*;", '', imports)
q = src[src.index('const Q = {'):src.index('const qs = new URLSearchParams')]
out = f'''// GENERATED from github.com/jupist/iiith3d src/main.js: builds the reference campus exactly as it does, without its walking UI.
import * as THREE from 'three';
{imports}

window.__DATA_V__ = '1';
{q}
export async function buildCampus(R, scene, cam, progress = () => {{}}) {{
  setAniso(Math.min(8, R.capabilities.getMaxAnisotropy()));
  const gi = R.getContext().getExtension('WEBGL_debug_renderer_info'), gpu = gi ? R.getContext().getParameter(gi.UNMASKED_RENDERER_WEBGL) : '';
  const qn = Q[new URLSearchParams(location.search).get('q')] ? new URLSearchParams(location.search).get('q') : /nvidia|radeon|apple m|geforce/i.test(gpu) ? 'high' : 'medium', q = Q[qn];
  const breathe = (n, p, t) => {{ progress(p, t); return new Promise(r => setTimeout(r, 0)); }};
  const get = n => fetch(`data/${{n}}.json`).then(r => {{ if (!r.ok) throw Error(`data/${{n}}.json returned ${{r.status}}`); return r.json(); }});
  const [w, fl] = await Promise.all([get('world'), get('floors'), loadTerrain()]); w.solid = [...(w.solid || []), ...hardAreas()];
  await breathe('data', .08, 'Mixing plaster, brick and stone'); const mats = makeMaterials(); await breathe('mats', .3, 'Laying roads and lawns');
{build}
  const post = new Post(R, scene, cam, q);
{solids}
  const named = {named};
  return {{ w, fl, q, sky, world, plan, places, ground, forest, people, extra, L, palIn, pal, post, wp, named, locate, updateLod, U, TH, solidAt }};
}}

{func('tidy')}
{func('avenue')}
{grab('const sq = t =>')}
{func('locate')}
'''
# no other people and no vehicles, parked or moving
assert re.search(r'const people = buildPeople\(.*?\); await', out)
out = re.sub(r'const people = buildPeople\(.*?\); await', 'const people = { update() {} }; await', out)
out = out.replace(" import { buildPeople } from '../vendor/iiith3d/people.js';", '')
assert 'buildProps({' in out
out = out.replace('buildProps({', 'w.cars = []; w.bikes = []; buildProps({')
# where its waste bins stand: the same rule as props.js, a pair beside every third lamp
bins = "extra.lamps.filter((_, i) => i % 3 === 0).map(l => ({ x: l[0] + Math.cos(l[3] + 1.2) * 1.5, y: -(l[2] - Math.sin(l[3] + 1.2) * 1.5) }))"
assert 'extra.lamps.filter((_, i) => i % 3 === 0)' in open('vendor/iiith3d/props.js').read()
out = out.replace('return { w, fl, q, sky,', f'const bins = {bins};\n  return {{ bins, w, fl, q, sky,')
# 'high' runs laptops hot, so it is only used when asked for with ?q=high
assert "/nvidia|radeon|apple m|geforce/i.test(gpu) ? 'high' : 'medium'" in out
out = out.replace("/nvidia|radeon|apple m|geforce/i.test(gpu) ? 'high' : 'medium'", "'medium' /* 'high' runs laptops hot: add ?q=high to ask for it */")
# at IIIT the ground floor is called the first floor
out = out.replace("['Ground floor', 'First floor', 'Second floor', 'Third floor', 'Fourth floor', 'Fifth floor']", "['First floor', 'Second floor', 'Third floor', 'Fourth floor', 'Fifth floor', 'Sixth floor']")
labs = open('vendor/iiith3d/labs.js').read().replace("STOREY = ['Ground', 'First', 'Second', 'Third']", "STOREY = ['First', 'Second', 'Third', 'Fourth']")
open('vendor/iiith3d/labs.js', 'w').write(labs)
open('src/campus.js', 'w').write(out)
