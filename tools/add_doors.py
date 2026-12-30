"""Gives every room a door, and takes them off openings that only join corridors.

Reads data/floors.json and writes two keys on each floor:
  extra: [u, v, width, angle, room_u, room_v]  a door for a wall gap that had none (angle in radians, u towards v)
  open:  [index into doors]                    doors between two corridors, to be left as open doorways
Building entrances are in the facades, so they are never touched.  Safe to run again."""
import json, math, os, re, collections

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PATH = os.path.join(ROOT, 'data', 'floors.json')
CELL = 0.1
PUBLIC = re.compile(r'corridor|lobby|passage|entrance|foyer|court|lounge|open|transit|seating|waiting|covered|walk|lift|stair|sit-out|cafe|dining|area|reception|front desk|atrium|balcony|terrace', re.I)
CORRIDOR = re.compile(r'corridor|lobby|passage|entrance|foyer|transit|covered|walk|central court|open space|seating area|^lift$', re.I)

sub = lambda a, b: (a[0] - b[0], a[1] - b[1])
add = lambda a, b, k=1: (a[0] + b[0] * k, a[1] + b[1] * k)
size = lambda a: math.hypot(*a)
unit = lambda a: (a[0] / (size(a) or 1), a[1] / (size(a) or 1))
dot = lambda a, b: a[0] * b[0] + a[1] * b[1]
cross = lambda a, b: a[0] * b[1] - a[1] * b[0]


def edges(ring):
    return [(ring[i], ring[(i + 1) % len(ring)]) for i in range(len(ring))]


def hit(p, d, a, b):
    """How far along the ray p + t d meets the segment a-b."""
    s = sub(b, a); den = cross(d, s)
    if abs(den) < 1e-9: return None
    t = cross(sub(a, p), s) / den; k = cross(sub(a, p), d) / den
    return t if t > 0.02 and -0.01 <= k <= 1.01 else None


def wall_ends(rings):
    """The short faces where a wall stops, with the way it was heading."""
    ends = []
    for r in rings:
        n = len(r)
        for i in range(n):
            p0, a, b, q = r[i - 1], r[i], r[(i + 1) % n], r[(i + 2) % n]
            if not 0.03 <= size(sub(b, a)) <= 0.4 or size(sub(a, p0)) < 0.15 or size(sub(q, b)) < 0.15: continue
            into, back = unit(sub(a, p0)), unit(sub(b, q))
            if dot(into, back) < 0.75: continue
            ends.append((((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), unit(add(into, back))))
    return ends


def gaps(floor):
    rings = [r for part in floor['walls'] for r in part]
    solid = [e for r in rings for e in edges(r)] + [e for part in floor['shape'] for r in part for e in edges(r)]
    ends = wall_ends(rings)

    def clear(a, b):
        d = sub(b, a); L = size(d); d = unit(d)
        return not any((t := hit(a, d, s, e)) and 0.12 < t < L - 0.12 for s, e in solid)
    found, used = [], set()
    pairs = sorted((size(sub(b[0], a[0])), i, j) for i, a in enumerate(ends) for j, b in enumerate(ends) if i < j)
    for L, i, j in pairs:  # two wall ends facing each other
        if not 0.6 <= L <= 2.7 or i in used or j in used: continue
        (a, da), (b, db) = ends[i], ends[j]
        way = unit(sub(b, a))
        if dot(da, way) > 0.6 and dot(db, way) < -0.6 and clear(a, b):
            found.append((a, b)); used |= {i, j}
    for i, (a, d) in enumerate(ends):  # a wall that stops short of another one
        if i in used: continue
        ts = [t for s, e in solid if (t := hit(a, d, s, e))]
        if ts and 0.6 <= min(ts) <= 2.2: found.append((a, add(a, d, min(ts))))
    # one per opening
    out = []
    for a, b in found:
        m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        if any(size(sub(m, ((c[0] + e[0]) / 2, (c[1] + e[1]) / 2))) < 0.8 for c, e in out): continue
        out.append((a, b))
    return out


def door_line(d):
    u, v, w = d[:3]
    return ((u - w / 2, v), (u + w / 2, v)) if d[4] != 'v' else ((u, v - w / 2), (u, v + w / 2))


def plan(floor):
    doors = floor['doors']
    lines = [door_line(d) for d in doors]
    new = []
    for a, b in gaps(floor):
        m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        if any(size(sub(m, (d[0], d[1]))) < max(1.0, d[2] * 0.8) for d in doors): continue
        if any(q[0] - 0.3 < m[0] < q[2] + 0.3 and q[1] - 0.3 < m[1] < q[3] + 0.3 for q in floor['up']): continue
        new.append((a, b))

    pts = [p for part in floor['shape'] for r in part for p in r]
    u0, v0 = min(p[0] for p in pts) - 0.5, min(p[1] for p in pts) - 0.5
    W, H = int((max(p[0] for p in pts) + 0.5 - u0) / CELL) + 1, int((max(p[1] for p in pts) + 0.5 - v0) / CELL) + 1
    cell = lambda p: (int((p[0] - u0) / CELL), int((p[1] - v0) / CELL))
    grid = [-1] * (W * H)          # -1 outside, 0 free, -2 wall
    for part in floor['shape']:    # fill the floor, holes and all
        es = [e for r in part for e in edges(r)]
        for j in range(H):
            y = v0 + (j + 0.5) * CELL
            xs = sorted(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1]) for a, b in es if (a[1] > y) != (b[1] > y))
            for x0, x1 in zip(xs[::2], xs[1::2]):
                for i in range(max(0, int((x0 - u0) / CELL)), min(W, int((x1 - u0) / CELL) + 1)): grid[j * W + i] = 0

    def line(a, b, stretch=0.0):
        d = unit(sub(b, a)); a, b = add(a, d, -stretch), add(b, d, stretch)
        n = int(size(sub(b, a)) / (CELL / 2)) + 1
        for k in range(n + 1):
            i, j = cell(add(a, sub(b, a), k / n))
            for x, y in ((i, j), (i + 1, j), (i, j + 1)):
                if 0 <= x < W and 0 <= y < H: grid[y * W + x] = -2
    for part in floor['walls']:
        for r in part:
            for a, b in edges(r): line(a, b)
    # walls stop at the inner face of the outside walls, so give those their thickness
    for part in floor['shape']:
        for r in part:
            for a, b in edges(r):
                d = unit(sub(b, a)); nrm = (-d[1], d[0])
                for k in range(-9, 10): line(add(a, nrm, k * 0.05), add(b, nrm, k * 0.05))
    for a, b in lines + new: line(a, b, 0.2)

    areas, label = [0], 0
    for start in range(W * H):
        if grid[start] != 0: continue
        label += 1; grid[start] = label; stack = [start]; n = 0
        while stack:
            c = stack.pop(); n += 1
            for d in (c - 1, c + 1, c - W, c + W):
                if 0 <= d < W * H and grid[d] == 0: grid[d] = label; stack.append(d)
        areas.append(n * CELL * CELL)
    names = collections.defaultdict(list)

    def region(p):
        i, j = cell(p)
        return grid[j * W + i] if 0 <= i < W and 0 <= j < H and grid[j * W + i] > 0 else 0
    for r in floor['rooms']:
        for dx, dy in ((0, 0), (0.6, 0), (-0.6, 0), (0, 0.6), (0, -0.6)):
            g = region((r[2] + dx, r[3] + dy))
            if g: names[g].append(r[0]); break

    def is_room(g):
        if not g or areas[g] < 2.5 or areas[g] > 260: return False
        return not any(PUBLIC.search(n) for n in names[g]) if names[g] else areas[g] < 60

    def passage(g):  # nothing but corridor, lobby and the like (or a long unnamed stretch)
        return all(CORRIDOR.search(n) for n in names[g]) if names[g] else areas[g] > 60

    def sides(a, b):
        d = unit(sub(b, a)); nrm = (-d[1], d[0]); m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        out = []
        for s in (1, -1):
            g, p = 0, m
            for k in (0.3, 0.45, 0.65):
                p = add(m, nrm, s * k); g = region(p)
                if g: break
            out.append((g, p))
        return out
    extra = []
    for a, b in new:
        (g1, p1), (g2, p2) = sides(a, b)
        if not g1 or not g2 or g1 == g2: continue
        r1, r2 = is_room(g1), is_room(g2)
        if not (r1 or r2): continue
        room = p1 if r1 and (not r2 or areas[g1] <= areas[g2]) else p2
        d = sub(b, a); w = size(d)
        extra.append([round((a[0] + b[0]) / 2, 2), round((a[1] + b[1]) / 2, 2), round(w, 2), round(math.atan2(d[1], d[0]), 4), round(room[0], 2), round(room[1], 2)])
    opened = []
    for i, (a, b) in enumerate(lines):
        (g1, _), (g2, _) = sides(a, b)
        if g1 and g2 and g1 != g2 and passage(g1) and passage(g2): opened.append(i)
    return extra, opened


if __name__ == '__main__':
    data = json.load(open(PATH))
    for key, building in data.items():
        for n, floor in enumerate(building['floors']):
            floor['extra'], floor['open'] = plan(floor)
            print(f"{key} {n}: {len(floor['doors'])} doors, +{len(floor['extra'])} added, -{len(floor['open'])} left open")
    json.dump(data, open(PATH, 'w'), separators=(',', ':'), ensure_ascii=False)
