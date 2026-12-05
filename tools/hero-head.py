# Builds the hero character (assets/models/santorinni-head.glb). Run:
#   blender -b --factory-startup -P tools/hero-head.py -- head.glb [preview.png]
#   npx @gltf-transform/cli@4 meshopt head.glb assets/models/santorinni-head.glb
#   node tools/build-hero.mjs
# Working space is Y-up, face toward +Z; converted to Blender's Z-up when meshes are created.
import bpy, sys, math, numpy as np, openvdb
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

argv = sys.argv[sys.argv.index('--') + 1:]
rng = np.random.default_rng(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

def lin(h):
    c = np.array([int(h[i:i+2], 16) / 255 for i in (0, 2, 4)])
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def sm(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t): return a + (b - a) * t
def to_bl(v): return np.stack([v[..., 0], -v[..., 2], v[..., 1]], -1)
def from_bl(v): return np.stack([v[..., 0], v[..., 2], -v[..., 1]], -1)

# ---------- signed distance sculpt ----------
def ell(p, c, r):
    q = [p[i] - c[i] for i in range(3)]
    k0 = np.sqrt(sum((q[i] / r[i]) ** 2 for i in range(3)))
    k1 = np.sqrt(sum((q[i] / r[i] ** 2) ** 2 for i in range(3)))
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
def cap(p, a, b, ra, rb):
    a, b = np.array(a, float), np.array(b, float); d = b - a
    t = np.clip(sum((p[i] - a[i]) * d[i] for i in range(3)) / d.dot(d), 0, 1)
    return np.sqrt(sum((p[i] - a[i] - t * d[i]) ** 2 for i in range(3))) - (ra + (rb - ra) * t)
def U(a, b, k):
    h = np.maximum(k - abs(a - b), 0) / k; return np.minimum(a, b) - h * h * k * .25
def S(a, b, k): return -U(-a, b, k)
def I(a, b, k): return -U(-a, -b, k)

EYE = np.array([.325, 0, .478]); ER = .208; YAW = math.radians(9)
def eye_local(p):
    x, y, z = p[0] - EYE[0], p[1] - EYE[1], p[2] - EYE[2]
    c, s = math.cos(YAW), math.sin(YAW)
    return [c * x - s * z, y, s * x + c * z]

def scalp_sdf(p):
    d = ell(p, (0, .42, -.2), (.83, .83, .93))
    return U(d, ell(p, (0, -.2, .02), (.74, .86, .725)), .25)

def mouth_y(ax): return -.71 + .17 * ax ** 2 + .012 * np.exp(-(ax / .05) ** 2) * -1
def head_sdf(P):
    x, y, z = P; ax = np.sqrt(x * x + 1e-5); p = [ax, y, z]
    d = scalp_sdf(p)
    d = U(d, ell(p, (0, -.7, .16), (.515, .41, .55)), .2)                   # jaw
    d = U(d, ell(p, (0, -.99, .46), (.26, .185, .22)), .16)                 # chin
    d = U(d, ell(p, (.53, -.62, -.1), (.175, .2, .23)), .15)               # jaw corner
    d = U(d, ell(p, (.47, -.17, .38), (.17, .11, .18)), .2)                # cheek
    d = U(d, cap(p, (.1, .2, .70), (.56, .23, .47), .085, .08), .16)      # brow ridge
    d = S(d, ell(p, (.35, -.005, .77), (.21, .12, .17)), .15)                # orbit
    # nose
    d = U(d, cap(p, (0, .13, .69), (0, -.27, .85), .056, .078), .12)
    d = U(d, cap(p, (0, .1, .56), (0, -.34, .62), .09, .15), .12)
    d = U(d, ell(p, (0, -.35, .885), (.105, .092, .11)), .09)
    d = U(d, ell(p, (.112, -.385, .785), (.07, .064, .1)), .085)
    d = S(d, ell(p, (.062, -.46, .825), (.034, .026, .055)), .035)
    # muzzle and lips
    d = U(d, ell(p, (0, -.68, .56), (.31, .2, .165)), .2)
    d = S(d, cap(p, (0, -.49, .86), (0, -.6, .83), .022, .03), .07)       # philtrum
    t = np.clip(ax / .262, 0, 1); zf = .735 - .95 * ax ** 2; my = mouth_y(ax)
    up = np.sqrt((y - (my + .042 * (1 - t ** 2))) ** 2 + (z - zf) ** 2 + np.maximum(ax - .255, 0) ** 2) - .04 * (1 - .75 * t ** 2)
    lo = np.sqrt((y - (my - .062 * (1 - t ** 2))) ** 2 + (z - zf + .003) ** 2 + np.maximum(ax - .24, 0) ** 2) - .06 * (1 - .8 * t ** 2)
    d = U(d, up, .055); d = U(d, lo, .055)
    seam = np.sqrt((y - my) ** 2 + ((z - zf - .045) * .45) ** 2 + np.maximum(ax - .265, 0) ** 2) - .009
    d = S(d, seam, .02)
    d = S(d, ell(p, (.305, -.69, .70), (.025, .035, .03)), .06)             # mouth corner
    d = S(d, cap(p, (0, -.885, .735), (.12, -.88, .72), .02, .015), .09)      # under lip
    # lower lid, blended into the cheek
    e = eye_local(p); r = np.sqrt(sum(q * q for q in e))
    ang = np.arctan2(e[1], e[2])
    shell = I(abs(r - (ER + .018)) - .017, (ang - math.radians(-24)) * r * .9, .03)
    shell = np.maximum(shell, -e[2] - .02)
    d = S(d, r - (ER + .006), .03)
    d = U(d, shell, .055)
    d = S(d, r - (ER + .003), .014)
    # ear
    c, s = math.cos(.62), math.sin(.62)
    qx, qy, qz = ax - .85, y + .13, z + .16
    u, w = -s * qx + c * qz, c * qx + s * qz; u = u + .12 * qy
    uu, vv = u / .145, qy / .27
    wid = 1 - .22 * sm(.05, -.25, qy)
    rr = np.sqrt((uu / wid) ** 2 + vv ** 2)
    disc = np.maximum((rr - 1) * .13, abs(w) - .025)
    helix = np.sqrt(((rr - .92) * .145) ** 2 + (w - .02) ** 2) - .032
    ear = U(disc, helix, .03)
    ear = U(ear, np.sqrt(((rr - .5) * .145) ** 2 + (w - .015) ** 2 + np.maximum(-u - .02, 0) ** 2) - .022, .03)
    ear = U(ear, ell([u, qy, w], (.0, -.235, .01), (.065, .07, .036)), .05)
    ear = S(ear, ell([u, qy, w], (.035, -.03, .058), (.056, .1, .05)), .03)
    ear = U(ear, ell([u, qy, w], (.105, -.05, .01), (.03, .05, .035)), .03)
    return U(d, ear, .055)

H = .0125
lo, hi = np.array([-1.16, -1.36, -1.25]), np.array([1.16, 1.36, 1.2])
axes = [np.arange(lo[i], hi[i], H, dtype=np.float32) for i in range(3)]
G = np.meshgrid(*axes, indexing='ij')
def polygonize(d, iso=0):
    g = openvdb.FloatGrid(background=.1)
    g.copyFromArray(np.clip(d, -.1, .1).astype(np.float32), tolerance=0)
    v, t, q = g.convertToPolygons(isovalue=iso, adaptivity=0)
    return v * H + lo, [tuple(f) for f in t.tolist()] + [tuple(f) for f in q.tolist()]

def sample(fn, v, e=.004):
    g = np.stack([fn(list((v + np.eye(3)[i] * e).T)) - fn(list((v - np.eye(3)[i] * e).T)) for i in range(3)], -1)
    return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)

# ---------- materials / mesh helpers ----------
def material(name, rough, metal=0, coat=0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .04
    a = m.node_tree.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Color'
    m.node_tree.links.new(a.outputs['Color'], b.inputs['Base Color'])
    return m
SKIN, HAIR = material('Skin', .5), material('Hair', .46)
EYEM, STEEL = material('Eye', .25, coat=1), material('Steel', .16, metal=1)

def mesh(name, v, f, col, mat, origin=(0, 0, 0)):
    v = np.asarray(v, float); o = np.array(origin, float)
    me = bpy.data.meshes.new(name)
    me.from_pydata(to_bl(v - o).tolist(), [], f if isinstance(f, list) else f.tolist()); me.update()
    me.shade_smooth()
    c = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    c.data.foreach_set('color', np.c_[col, np.ones(len(v))].astype(np.float32).ravel())
    me.color_attributes.active_color = c
    ob = bpy.data.objects.new(name, me); ob.location = to_bl(o); me.materials.append(mat)
    scene.collection.objects.link(ob); return ob
root = bpy.data.objects.new('Head', None); scene.collection.objects.link(root)

# ---------- painted masks ----------
def hairline(v):
    """>0 inside the hair region; front edge, temples, sideburn, nape."""
    ax, y, z = abs(v[:, 0]), v[:, 1], v[:, 2]
    front = y - np.interp(ax, [0, .2, .42, .56, .64, .72, .9], [.79, .80, .80, .71, .46, .1, -.3])
    side = np.interp(y, [-.3, 0, .3, .6, .75], [-.02, .05, .12, .22, .5]) - z
    back = np.minimum(side, y - np.interp(z, [-1.1, -.5, -.25, -.1, .1], [-.5, -.48, -.2, -.22, -.25]))
    return np.maximum(np.where(z > .1, front, -1), back)
def beard(v):
    ax, y, z = abs(v[:, 0]), v[:, 1], v[:, 2]
    yb = np.interp(ax, [0, .15, .28, .38, .51, .64, .75, .84], [-.9, -.9, -.84, -.71, -.585, -.42, -.18, .05])
    jaw = (.22 * sm(-.02, .06, yb - y) + .6 * sm(.02, .34, yb - y)) * sm(-.22, -.05, z + .12 * sm(-.3, -.1, y)) * sm(-.3, .0, z + (y + 1.2) * .6 + .1)
    jaw = jaw * mix(1, .3, sm(-.5, .0, y))
    def seg(a, b, w):
        a, b = np.array(a), np.array(b); d = b - a; q = np.c_[ax, y]
        t = np.clip((q - a) @ d / (d @ d), 0, 1)
        return 1 - sm(w * .55, w, np.linalg.norm(q - a - t[:, None] * d, axis=1))
    m = np.maximum(seg((.035, -.555), (.18, -.57), .05), seg((.18, -.57), (.345, -.68), .052))
    m = np.maximum(m, .85 * seg((.345, -.68), (.365, -.87), .05)) * (z > .4)
    soul = seg((0, -.9), (0, -.98), .12) * (z > .4)
    return np.maximum(np.maximum(jaw, .8 * m), .75 * soul) * (1 - lips(v)) * (1 - sm(.765, .80, ax + .25 * np.maximum(-.55 - y, 0) * -1))
def lips(v):
    ax, y, z = abs(v[:, 0]), v[:, 1], v[:, 2]; t = np.clip(ax / .262, 0, 1); my = mouth_y(ax)
    top = my + .088 * (1 - t ** 1.6) * (1 - .16 * np.exp(-(ax / .035) ** 2)) + .004
    bot = my - .132 * (1 - t ** 2.2) - .004
    return sm(-.004, .012, top - y) * sm(-.004, .014, y - bot) * (ax < .272) * (z > .5)
def smile(v):
    """Displacement of the 'smile' morph, shared by skin and beard."""
    s = np.sign(v[:, 0]); ax, y, z = abs(v[:, 0]), v[:, 1], v[:, 2]; f = sm(.2, .5, z)
    c = np.exp(-((ax - .27) / .17) ** 2 - ((y + .69) / .15) ** 2) * f
    k = np.exp(-((ax - .42) / .17) ** 2 - ((y + .33) / .15) ** 2) * f
    return np.stack([s * .05 * c, .06 * c + .045 * k, -.03 * c + .035 * k], -1)

# ---------- skin ----------
V, F = polygonize(head_sdf(G))
keep = mesh('tmp', V, F, np.zeros((len(V), 3)), SKIN)
m = keep.modifiers.new('d', 'DECIMATE'); m.ratio = .26
bpy.context.view_layer.objects.active = keep; keep.select_set(True); bpy.ops.object.modifier_apply(modifier='d')
V = from_bl(np.array([v.co[:] for v in keep.data.vertices])); F = [tuple(p.vertices) for p in keep.data.polygons]
bpy.data.objects.remove(keep)

BASE, RED, LIP, DARK = lin('cd987a'), lin('c26a56'), lin('b95f57'), lin('2a1712')
def skin_color(v):
    ax, y, z = abs(v[:, 0]), v[:, 1], v[:, 2]
    r = .14 * np.exp(-((ax - .45) / .2) ** 2 - ((y + .33) / .16) ** 2) * (z > .2)
    r = np.maximum(r, .5 * np.exp(-((ax) / .17) ** 2 - ((y + .37) / .12) ** 2) * (z > .6))
    r = np.maximum(r, .55 * sm(.82, .95, ax)); 
    c = mix(BASE, RED, r[:, None])
    c = mix(c, lin('b06a50'), (.3 * np.exp(-((ax - .35) / .2) ** 2 - ((y + .19) / .05) ** 2) * (z > .4))[:, None])
    c = mix(c, LIP, .9 * lips(v)[:, None])
    sm_ = np.exp(-((y - mouth_y(ax)) / .008) ** 2) * (ax < .275) * (z > .5)
    c = mix(c, lin('2a0f14'), 1. * sm_[:, None])
    c = mix(c, DARK, .56 * beard(v)[:, None])
    inside = ax < np.where(y < .16, .77, .84)
    c = mix(c, DARK, (sm(-.07, .06, hairline(v)) * inside * mix(.38, .93, sm(-.05, .55, y)))[:, None])
    return c
skin = mesh('Skin', V, F, skin_color(V), SKIN)

tree = BVHTree.FromPolygons([Vector(p) for p in V], F)
def surf(p):
    loc, n, i, _ = tree.find_nearest(Vector(p)); return np.array(loc), np.array(n)

# ---------- swept hair ----------
class Build:
    def __init__(s): s.v, s.f, s.c, s.n, s.uv = [], [], [], 0, []
    def tube(s, pts, ups, wid, flat, col, sides=8, groove=.0):
        pts, ups = np.array(pts), np.array(ups); n = len(pts)
        tan = np.gradient(pts, axis=0); tan /= np.linalg.norm(tan, axis=1, keepdims=True) + 1e-9
        sd = np.cross(ups, tan); sd /= np.linalg.norm(sd, axis=1, keepdims=True) + 1e-9
        up = np.cross(tan, sd)
        a = np.arange(sides) / sides * 2 * np.pi
        rr = 1 + groove * np.where(np.arange(sides) % 2 == 0, 1, -1)
        ring = (np.cos(a) * rr)[None, :, None] * sd[:, None] + (np.sin(a) * rr * flat)[None, :, None] * up[:, None]
        v = pts[:, None] + ring * np.asarray(wid)[:, None, None]
        shade = (1 + (1.4 * groove) * np.where(np.arange(sides) % 2 == 0, 1, -1.6))[None, :, None]
        s.v.append(v.reshape(-1, 3)); s.c.append((np.asarray(col).reshape(-1, 1, 3) * shade * np.ones((n, 1, 1))).reshape(-1, 3))
        i, j = np.meshgrid(np.arange(n - 1), np.arange(sides), indexing='ij'); k = (j + 1) % sides; b = s.n
        s.f.append(np.stack([b + i * sides + j, b + i * sides + k, b + (i + 1) * sides + k, b + (i + 1) * sides + j], -1).reshape(-1, 4))
        s.n += n * sides; off = rng.random(); u = abs(np.arange(sides) / sides * 2 - 1)
        s.uv.append(np.stack(np.broadcast_arrays(u[None] + off, np.linspace(0, 1, n)[:, None] + off), -1).reshape(-1, 2))
    def done(s, name, mat, origin=(0, 0, 0), uv=False):
        ob = mesh(name, np.concatenate(s.v), np.concatenate(s.f), np.clip(np.concatenate(s.c), 0, 1), mat, origin)
        if uv:
            idx = np.zeros(len(ob.data.loops), np.int32); ob.data.loops.foreach_get('vertex_index', idx)
            ob.data.uv_layers.new(name='UVMap').data.foreach_set('uv', np.concatenate(s.uv)[idx].astype(np.float32).ravel())
        return ob

def scatter(mask, count, mind):
    """Random surface points where mask>0, thinned to a minimum spacing."""
    tri = np.array([f[:3] for f in F] + [(f[0], f[2], f[3]) for f in F if len(f) == 4])
    a, b, c = V[tri[:, 0]], V[tri[:, 1]], V[tri[:, 2]]
    area = np.linalg.norm(np.cross(b - a, c - a), axis=1)
    w = area * np.clip(mask[tri].mean(1), 0, None); w /= w.sum()
    i = rng.choice(len(tri), count, p=w); r = rng.random((count, 2)); sw = r.sum(1) > 1; r[sw] = 1 - r[sw]
    p = a[i] + (b - a)[i] * r[:, :1] + (c - a)[i] * r[:, 1:]
    if not mind: return p
    grid, out = {}, []
    for q in p:
        k = tuple((q // mind).astype(int))
        near = [o for dx in (-1, 0, 1) for dy in (-1, 0, 1) for dz in (-1, 0, 1) for o in grid.get((k[0]+dx, k[1]+dy, k[2]+dz), [])]
        if all(((q - o) ** 2).sum() > mind ** 2 for o in near):
            grid.setdefault(k, []).append(q); out.append(q)
    return np.array(out)

H1, H2 = lin('211815'), lin('47342b')
hair = Build()
hm = (hairline(V) > 0) & (abs(V[:, 0]) < np.where(V[:, 1] < .16, .76, .84))
roots = scatter(hm.astype(float) * (V[:, 1] > .47 + .05 * np.sin(V[:, 2] * 9 + V[:, 0] * 5)), 14000, .052)
for p in roots:
    p0, n0 = surf(p)
    top = float(sm(.46, 1.0, p[1] + .12 * sm(.3, .6, p[2])))                       # long curls on top, cropped sides
    front = float(sm(.35, .7, p[2]))
    L = mix(.12, .40 - .11 * front, top) * rng.uniform(.75, 1.2); W = mix(.024, .043, top) * rng.uniform(.8, 1.15)
    flow = mix(np.array([0, -1, .25]), np.array([.55 * np.sign(p[0]) * min(1, abs(p[0]) * 2.5) + rng.normal() * .22, -.1 + .75 * front, .9 - .5 * front + rng.normal() * .15]), top)
    d = flow - n0 * flow.dot(n0); d /= np.linalg.norm(d) + 1e-9
    n, turn, hand = 14, rng.uniform(3.6, 5.6) * mix(.55, 1, top), (1 if math.sin(p[0] * 7 + 1.3 * math.sin(p[2] * 5)) > rng.normal() * .35 else -1)
    ph = rng.uniform(0, .35); q, up, pts, ups = p0.copy(), n0, [], []
    lift = mix(.008, .13, top) * rng.uniform(.7, 1.35); base = mix(-.012, .075, top)
    for i in range(n):
        t = i / (n - 1)
        pts.append(q + up * (base * min(1, t * 4 + .3) + lift * math.sin(math.pi * min(1, t * 1.05)) )); ups.append(up)
        ang = hand * turn / n * (2.1 * t - .55 + ph)
        d = np.array(Matrix.Rotation(ang, 3, Vector(up)) @ Vector(d))
        q, up2 = surf(q + d * L / n); up = up * .6 + up2 * .4; up /= np.linalg.norm(up); d -= up * d.dot(up); d /= np.linalg.norm(d)
    t = np.linspace(0, 1, n); wid = W * np.sqrt(np.clip(np.sin(np.pi * np.clip(t * .93 + .07, 0, 1)), .0, 1)) * (1 - .35 * t) + .001
    col = mix(H1, H2, rng.random() ** 2 * .8) * (0.75 + .5 * np.sin(np.pi * t))[:, None]
    hair.tube(pts, ups, wid, .62, col, sides=6, groove=.03)
hair_ob = hair.done('Hair', material('Locks', .5), uv=True)

def fur(name, pts, dirs, length, rad, cols, origin=(0, 0, 0), bend=.3):
    b = Build()
    for p, d, L, c in zip(pts, dirs, length, cols):
        q, n = surf(p); d = d - n * d.dot(n); d /= np.linalg.norm(d) + 1e-9
        P = [q - n * .004, q + d * L * .5 + n * L * bend, q + d * L + n * L * bend * .9]
        b.tube(P, [n] * 3, np.array([1, .8, .08]) * rad, 1, np.array([c, c, c]), sides=3)
    return b.done(name, HAIR, origin)

bp = scatter(beard(V) ** 1.4, 7000, .0115); s = np.sign(bp[:, 0])
st = (bp[:, 1] > -.72) & (abs(bp[:, 0]) < .33)
bd = np.where(st[:, None], np.c_[s * .9, -np.ones(len(bp)) * .7, np.zeros(len(bp))], np.c_[-s * .15, -np.ones(len(bp)), np.full(len(bp), .25)])
bd = bd + rng.normal(size=bd.shape) * .18
beard_ob = fur('Beard', bp, bd, mix(.034, .068, sm(-.72, -1.0, bp[:, 1]) * (1 - sm(.25, .55, abs(bp[:, 0])))) * rng.uniform(.8, 1.2, len(bp)), .003, mix(H1, H2, rng.random((len(bp), 1)) * .7))

# cropped, faded sides: fine strands that shorten toward the ear
sp = scatter(hm * (V[:, 2] < .4) * (1 - sm(.66, .8, V[:, 1])) * mix(.45, 1, sm(-.1, .3, V[:, 1])), 9000, .0165)
up = sm(-.1, .6, sp[:, 1])
sd = np.c_[np.zeros(len(sp)), -np.ones(len(sp)), -.45 * np.ones(len(sp))] + rng.normal(size=(len(sp), 3)) * .22
side_ob = fur('Sides', sp, sd, mix(.03, .085, up) * rng.uniform(.8, 1.2, len(sp)), .0062, mix(H1, H2, rng.random((len(sp), 1)) * .5), bend=.22)

# ---------- brows (separate nodes so they can be raised) ----------
BX, BY = [.07, .18, .32, .46, .575], [.16, .175, .205, .215, .16]
def brow_y(ax): return np.interp(ax, BX, BY)
for side, tag in ((-1, 'R'), (1, 'L')):
    b = Build(); o = surf((side * .33, .2, .8))[0]
    for k in range(560):
        t = rng.random() ** .9; ax = mix(.075, .56, t); h = mix(.038, .01, t ** 1.3) * min(1, .55 + t * 5)
        off = rng.uniform(-1, 1); q, n = surf((side * ax, brow_y(ax) + off * h, .85 - ax * .5))
        sl = np.interp(ax + .06, BX, BY) - np.interp(ax, BX, BY)
        d = np.array([side * .06, sl + (.045 * (1 - t) ** 2 - .016 * off), 0.]) + rng.normal(size=3) * .004
        d -= n * d.dot(n); d /= np.linalg.norm(d); L = rng.uniform(.06, .1) * (1 - .25 * t)
        P = [q + n * .002]
        for j in (1, 2, 3):
            w, wn = surf(P[0] + d * L * j / 3); P.append(w + wn * (.02 * math.sin(j) + .006))
        c = mix(H1, H2, rng.random() * .35) * .8
        b.tube(P, [n] * 4, np.array([.7, 1, .75, .08]) * .0088, .8, np.array([c] * 4), sides=4)
    brow = b.done('Brow' + tag, HAIR, o); brow.parent = root
    if side == 1:                                        # barbell: two steel balls on the viewer's right
        for nm, y in (('A', .07), ('B', -.06)):
            w, n = surf((.5, brow_y(.5) + y, .6)); w = w + n * .02
            u, r = np.meshgrid(np.linspace(0, 2 * np.pi, 20, endpoint=False), np.linspace(.01, np.pi - .01, 12), indexing='ij')
            sp = np.stack([np.sin(r) * np.cos(u), np.cos(r), np.sin(r) * np.sin(u)], -1).reshape(-1, 3) * .023 + w
            f = [(i*12+j, i*12+j+1, ((i+1) % 20)*12+j+1, ((i+1) % 20)*12+j) for i in range(20) for j in range(11)]
            ob = mesh('Pierce' + nm, sp, f, np.tile(lin('d5d6de'), (len(sp), 1)), STEEL, o)
            ob.parent = brow; ob.location = (0, 0, 0)

# ---------- drawn ink accents
ink = Build()
def stroke(pts, w):
    P = [surf(p) for p in np.array([[np.interp(t, np.linspace(0, 1, len(pts)), [q[i] for q in pts]) for i in range(3)] for t in np.linspace(0, 1, 14)])]
    ink.tube([q + n * .002 for q, n in P], [n for _, n in P], w * np.sin(np.pi * np.linspace(.04, .96, 14)) ** .7, .5, np.tile(lin('1c0a1e'), (14, 1)), sides=5)
for q in (-1, 1): stroke([(q * .20, -.365, .74), (q * .205, -.42, .74), (q * .165, -.452, .76)], .0085)
ink.done('Ink', HAIR).parent = root

# ---------- eyes and upper lids ----------
for side, tag in ((-1, 'R'), (1, 'L')):
    o = EYE * [side, 1, 1]
    rings = np.r_[np.linspace(0, .66, 30), np.linspace(.70, np.pi, 24)]; n = 56; a = np.arange(n) / n * 2 * np.pi
    R, A = np.meshgrid(rings, a, indexing='ij'); IR = .54
    dent = ER * .05 * (1 - sm(0, IR, R)) * 0
    v = np.stack([np.sin(R) * np.cos(A), np.sin(R) * np.sin(A), np.cos(R)], -1) * (ER - dent)[..., None]
    fib = .5 + .5 * np.sin(A * 23 + 2 * np.sin(A * 7)) * np.sin(A * 11 + 1)
    c = mix(lin('3d1e10'), lin('9c5c2c'), (fib * .6 * sm(.18, .4, R) + .4 * sm(.4, -.6, np.sin(A)) * sm(.15, .4, R))[..., None])
    c = mix(c, lin('1d0f0a'), sm(.43, .54, R)[..., None] * .9)
    c = mix(c, lin('050304'), (1 - sm(.215, .24, R))[..., None])
    c = mix(c, mix(lin('efe9e6'), lin('d8a79b'), sm(.95, 1.6, R)[..., None] * .7), sm(IR - .015, IR + .03, R)[..., None])
    m_ = len(rings); f = [(i*n+j, (i+1)*n+j, (i+1)*n+(j+1) % n, i*n+(j+1) % n) for i in range(m_ - 1) for j in range(n)]
    e = mesh('Eye' + tag, v.reshape(-1, 3) + o, f, c.reshape(-1, 3), EYEM, o); e.parent = root
    # lid: spherical shell with its rim on a great circle through the eye corners, hinged on X
    prof = [(ER + .004, 0.0), (ER + .006, -.015), (ER + .014, -.034), (ER + .022, -.024), (ER + .025, .02), (ER + .026, .08)] + [(ER + .026 - .012 * t, .08 + 1.75 * t) for t in np.linspace(.06, 1, 16)]
    th = np.linspace(.04, np.pi - .04, 44); vv, cc = [], []
    for r, b_ in prof:
        for q in th:
            k = math.sin(q); r_ = ER + .004 + (r - ER - .004) * min(1, k * 1.5) ** .8; vv.append((r_ * -math.cos(q), r_ * k * math.sin(b_), r_ * k * math.cos(b_)))
            cc.append(mix(skin_color(np.array([[side * .33, .06, .7]]))[0], lin('12070c'), float(sm(.075, .03, b_)) ))
    m_, n = len(prof), len(th); f = [(i*n+j, i*n+j+1, (i+1)*n+j+1, (i+1)*n+j) for i in range(m_ - 1) for j in range(n - 1)]
    cy, sy = math.cos(YAW * side), math.sin(YAW * side); vv = np.array(vv)
    lid = mesh('Lid' + tag, vv + o, f, np.array(cc), SKIN, o); lid.parent = root
    lid.rotation_mode = 'XYZ'; lid.rotation_euler = (-math.radians(20), 0, YAW * side)

for ob in (skin, hair_ob, side_ob, beard_ob): ob.parent = root

# ---------- baked occlusion, tinted so shadows stay warm on skin ----------
scene.render.engine = 'CYCLES'; scene.cycles.samples = 48
p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
for dv in p.devices: dv.use = dv.type != 'CPU'
scene.cycles.device = 'GPU'
scene.world = bpy.data.worlds.new('w'); scene.world.light_settings.distance = .55
for ob, tint in ((skin, (.72, .95, 1.02)), (hair_ob, (.85, .9, .9))):
    me = ob.data; ao = me.color_attributes.new('AO', 'FLOAT_COLOR', 'POINT'); me.color_attributes.active_color = ao
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    n = len(me.vertices); a, c = np.zeros(n * 4, np.float32), np.zeros(n * 4, np.float32)
    me.color_attributes['AO'].data.foreach_get('color', a); me.color_attributes['Color'].data.foreach_get('color', c)
    a, c = np.clip(a.reshape(-1, 4)[:, :1], .06, 1), c.reshape(-1, 4)
    c[:, :3] *= a ** np.array(tint); me.color_attributes['Color'].data.foreach_set('color', c.ravel())
    me.color_attributes.remove(me.color_attributes['AO']); me.color_attributes.active_color = me.color_attributes['Color']

for ob in (skin, beard_ob):
    ob.shape_key_add(name='Basis'); k = ob.shape_key_add(name='smile'); k.value = 0
    co = from_bl(np.array([v.co[:] for v in ob.data.vertices])); k.data.foreach_set('co', to_bl(co + smile(co)).astype(np.float32).ravel())

tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in scene.objects if o.type == 'MESH'}
print('TRIS', tris, sum(tris.values()))
assert sum(tris.values()) < 400000
bpy.ops.export_scene.gltf(filepath=argv[0], export_format='GLB', export_morph_normal=False, export_vertex_color='ACTIVE', export_yup=True)

if len(argv) > 1:
    w = scene.world; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.02, .017, .03, 1)
    def light(loc, e, size, col):
        l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.size = size; l.color = col
        o = bpy.data.objects.new('l', l); o.location = loc; o.rotation_euler = (-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); scene.collection.objects.link(o)
    light((2.6, -4, 2.8), 330, 2.2, (1, .88, .76)); light((-3.5, -3, .6), 90, 3, (.75, .65, 1)); light((-3, 2.4, 2), 500, 2, (.5, .25, 1)); light((3, 2.6, 1.5), 260, 1.5, (.7, .45, 1))
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.lens = 112; scene.collection.objects.link(cam); scene.camera = cam
    scene.render.resolution_x = scene.render.resolution_y = 1100; scene.view_settings.view_transform = 'AgX'; scene.cycles.use_denoising = True
    for i, ang in enumerate((0, 38, 80)):
        a = math.radians(ang); cam.location = (9 * math.sin(a), -9 * math.cos(a), .25); cam.rotation_euler = (Vector((0, 0, .13)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = argv[1].replace('.png', f'{i}.png'); bpy.ops.render.render(write_still=True)
