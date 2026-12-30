"""Realistic people for the Blender renderer: a rigged human built from the MakeHuman base mesh and shape targets (CC0, taken from
the `anny` Python package, see reelkit/real/README.md), with generated skin, eyes, lashes, brows, strand hair and clothes.

    P = Person('claire', dict(sex='female', mix={'caucasian': .7, 'asian': .3}, shape={'head/head-oval': .6}, skin=(.62,.39,.28),
               hair=dict(style='bob', color=(.09,.035,.015)), top=dict(color=(.1,.16,.1)), glasses=True))
    P.place((x, y, z), yaw); P.reach('R', wrist_xyz, elbow_hint_xyz); P.bend('head', x=10); P.face(jawOpen=.3, browInnerUp=1)
    P.dress(); P.groom()        # after posing: clothes and hair are laid over the posed body
Metres, z up, a person faces -y at yaw 0.
"""
import gzip
import importlib.util
import json
import math
import os

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree


def data_root():
    if os.environ.get('MH_DATA'):
        return os.environ['MH_DATA']
    s = importlib.util.find_spec('anny')  # found, not imported (importing needs torch)
    if not s:
        raise SystemExit('realistic people need the MakeHuman data: pip install --no-deps anny==0.6.2')
    return os.path.join(os.path.dirname(s.origin), 'data')


ROOT = None
_base = None


def base():
    """verts (n,3) in metres z-up, faces per group, uv per corner"""
    global _base, ROOT
    if _base:
        return _base
    ROOT = data_root()
    V, UV, groups, g = [], [], {}, None
    for l in open(f'{ROOT}/mpfb2/3dobjs/base.obj'):
        p = l.split()
        if not p:
            continue
        if p[0] == 'v':
            V.append([float(x) for x in p[1:4]])
        elif p[0] == 'vt':
            UV.append([float(x) for x in p[1:3]])
        elif p[0] == 'g':
            g = groups.setdefault(p[1], [])
        elif p[0] == 'f':
            c = [q.split('/') for q in p[1:]]
            g.append(([int(q[0]) - 1 for q in c], [int(q[1]) - 1 if len(q) > 1 and q[1] else 0 for q in c]))
    _base = zup(np.array(V)), groups, np.array(UV)
    return _base


def zup(a):  # decimetres y-up -> metres z-up
    return np.c_[a[:, 0], -a[:, 2], a[:, 1]] * .1


def target(name):
    """one MakeHuman shape target as a dense offset array"""
    out = np.zeros((19158, 3))
    for p in (f'{ROOT}/mpfb2/targets/{name}.target.gz', f'{ROOT}/faceunits01/targets/faceunits/{name}.target'):
        if os.path.exists(p):
            with (gzip.open if p.endswith('.gz') else open)(p, 'rt') as f:
                rows = np.array([[float(x) for x in l.split()[:4]] for l in f if l.strip() and l[0] not in '#"'])
            if len(rows):  # the average shape is an empty target
                out[rows[:, 0].astype(int)] = rows[:, 1:]
            return zup(out)
    raise FileNotFoundError(name)


def shaped(sex, age, mix, shape, muscle='averagemuscle', weight='averageweight'):
    V = base()[0].copy()
    V += target(f'macrodetails/universal-{sex}-{age}-{muscle}-{weight}')
    V += .6 * target(f'macrodetails/proportions/{sex}-{age}-{muscle}-{weight}-idealproportions')
    for race, k in mix.items():
        V += k * target(f'macrodetails/{race}-{sex}-{age}')
    for t, k in shape.items():
        for n in ([t.replace('*', 'l'), t.replace('*', 'r')] if '*' in t else [t]):
            V += k * target(n)
    return V


# ---------------------------------------------------------------- shader helper
class Net:
    def __init__(self, name):
        self.m = bpy.data.materials.new(name)
        self.m.use_nodes = True
        self.N, self.K = self.m.node_tree.nodes, self.m.node_tree.links
        self.N.clear()
        self.out = self.N.new('ShaderNodeOutputMaterial')

    def put(self, s, v):
        if isinstance(v, bpy.types.NodeSocket):
            self.K.new(v, s)
        elif hasattr(s.default_value, '__len__') and not hasattr(v, '__len__'):
            s.default_value = [v] * len(s.default_value)
        elif hasattr(v, '__len__') and len(v) == 3 and len(s.default_value) == 4:
            s.default_value = (*v, 1)
        else:
            s.default_value = v

    def __call__(self, t, out=0, set=None, **kw):
        n = self.N.new('ShaderNode' + t)
        for k, v in (set or {}).items():
            setattr(n, k, v)
        for k, v in kw.items():
            self.put(n.inputs[int(k[1:])] if k[0] == '_' and k[1:].isdigit() else n.inputs[k.replace('_', ' ')], v)
        return n.outputs[out]

    def attr(self, name, out='Vector'):
        return self('Attribute', out=out, set={'attribute_name': name})

    def noise(self, vec, scale, detail=4, dist=0):
        return self('TexNoise', Vector=vec, Scale=scale, Detail=detail, Distortion=dist)

    def ramp(self, v, a, b, lo=0, hi=1):
        return self('MapRange', set={'interpolation_type': 'SMOOTHSTEP'}, _0=v, _1=a, _2=b, _3=lo, _4=hi)

    def mix(self, f, a, b, mode='MIX'):
        n = self.N.new('ShaderNodeMix')
        n.data_type, n.blend_type = 'RGBA', mode
        self.put(n.inputs[0], f), self.put(n.inputs[6], a), self.put(n.inputs[7], b)
        return n.outputs[2]

    def math(self, op, a, b=0, c=0):
        return self('Math', set={'operation': op}, _0=a, _1=b, _2=c)

    def bump(self, h, strength, dist, normal=None):
        kw = {'Normal': normal} if normal else {}
        return self('Bump', Height=h, Strength=strength, Distance=dist, **kw)

    def mask(self, name):
        n = self.N.new('ShaderNodeTexImage')
        n.image = bpy.data.images.load(f'{ROOT}/mpfb2/textures/mpfb_{name}.jpg', check_existing=True)
        n.image.colorspace_settings.name = 'Non-Color'
        return n.outputs[0]


def skin_mat(name, tone, lips=None, stubble=0, blush=1., scalp=(.03, .015, .01)):
    n = Net(name)
    p = n.attr('rest')
    tone = np.array(tone)
    red = tuple(tone * (1.12, .66, .6))
    dark = tuple(tone * (.78, .7, .68))
    c = n.mix(n.ramp(n.noise(p, 38, 6), .35, .7, 0, .35), tuple(tone), red)
    c = n.mix(n.ramp(n.noise(p, 9, 3), .4, .7, 0, .22), c, dark)
    c = n.mix(n.math('MULTIPLY', n.attr('flush', 'Fac'), .62 * blush), c, red)
    c = n.mix(n.math('MULTIPLY', n.mask('ears'), .3), c, red)
    # freckles and small spots, sparse
    v = n('TexVoronoi', Vector=p, Scale=190)
    c = n.mix(n.math('MULTIPLY', n.ramp(v, .10, .2, .5, 0), n.ramp(n.noise(p, 24), .55, .7)), c, dark)
    if stubble:
        c = n.mix(n.math('MULTIPLY', n.attr('beard', 'Fac'), stubble), c, tuple(tone * (.5, .48, .5)))
    lip = n.mask('lips')
    c = n.mix(n.math('MULTIPLY', lip, .75), c, lips or tuple(tone * (.92, .42, .4)))
    c = n.mix(n.math('MULTIPLY', n.mask('fingernails'), .5), c, tuple(np.minimum(1, tone * (1.25, 1.05, 1.02))))
    c = n.mix(n.math('MULTIPLY', n.attr('scalp', 'Fac'), .88), c, scalp)
    pores = n('TexVoronoi', Vector=p, Scale=850)
    b = n.bump(n.ramp(pores, 0, .5), .11, .0006)
    b = n.bump(n.noise(p, 420, 6), .16, .0006, b)
    b = n.bump(n('TexNoise', Vector=n('Mapping', Vector=p, Scale=(260, 260, 30)), Scale=1, Detail=3), n.math('MULTIPLY', lip, .35), .0008, b)
    rough = n.mix(lip, n.mix(n.attr('oily', 'Fac'), .53, .37), .34)
    s = n('BsdfPrincipled', Base_Color=c, Roughness=rough, Normal=b, Subsurface_Weight=1., Subsurface_Radius=(1, .32, .16),
          Subsurface_Scale=.0055, Specular_IOR_Level=.42, Coat_Weight=.04)
    n.put(n.out.inputs[0], s)
    return n.m


def eye_mat(iris):
    n = Net('eye')
    r = n.attr('eyer', 'Fac')  # angle from the optical axis, radians
    ph = n.attr('eyea', 'Fac')
    ir = np.array(iris)
    fib = n('TexNoise', Vector=n('CombineXYZ', X=n.math('MULTIPLY', ph, 7), Y=n.math('MULTIPLY', r, 3)), Scale=3, Detail=6)
    c = n.mix(n.ramp(fib, .3, .7), tuple(ir * .45), tuple(np.minimum(1, ir * 1.9)))
    c = n.mix(n.ramp(r, .40, .475), c, tuple(ir * .16))  # dark ring at the edge of the iris
    c = n.mix(n.ramp(r, .165, .195, 1, 0), c, (.004, .004, .004))
    vein = n.ramp(n('TexNoise', Vector=n.attr('rest'), Scale=330, Detail=6, Distortion=3), .6, .72, 0, .32)
    white = n.mix(n.math('MULTIPLY', vein, n.ramp(r, .6, 1.2)), (.74, .70, .67), (.6, .2, .16))
    c = n.mix(n.ramp(r, .465, .52), c, white)
    n.put(n.out.inputs[0], n('BsdfPrincipled', Base_Color=c, Roughness=.28, Coat_Weight=1., Coat_Roughness=.01, Coat_IOR=1.45,
                             Subsurface_Weight=.12, Subsurface_Radius=(1, .4, .3), Subsurface_Scale=.003))
    return n.m


def hair_mat(color, rough=.28):
    n = Net('hair')
    s = n('BsdfHairPrincipled', set={'parametrization': 'COLOR'}, Color=color, Roughness=rough, Radial_Roughness=.4, Random=.25)
    n.put(n.out.inputs[0], s)
    return n.m


def cloth_mat(name, color, kind='jersey'):
    n = Net(name)
    p = n.attr('rest')
    c = np.array(color)
    k = n.noise(p, 26, 6)
    col = n.mix(n.ramp(k, .3, .7), tuple(c * .8), tuple(np.minimum(1, c * 1.12)))
    fold = n.noise(p, 7, 3, .8)
    h = n.bump(fold, .3, .02)
    if kind == 'knit':  # rows of small V stitches
        s = n.N.new('ShaderNodeSeparateXYZ')
        n.K.new(p, s.inputs[0])
        across = n.math('ADD', s.outputs[0], s.outputs[1])
        ax = n.math('ABSOLUTE', n.math('SINE', n.math('MULTIPLY', across, 640)))
        row = n.math('SINE', n.math('ADD', n.math('MULTIPLY', s.outputs[2], 1500), n.math('MULTIPLY', ax, 2.4)))
        st = n.math('MULTIPLY', n.math('ADD', n.math('MULTIPLY', row, .5), .5), ax)
        h = n.bump(st, .8, .0022, h)
        col = n.mix(n.ramp(st, 0, .5, .5, 0), col, tuple(c * .35))
    elif kind == 'denim':
        s = n.N.new('ShaderNodeSeparateXYZ')
        n.K.new(p, s.inputs[0])
        tw = n.math('SINE', n.math('MULTIPLY', n.math('ADD', n.math('ADD', s.outputs[0], s.outputs[1]), s.outputs[2]), 3200))
        col = n.mix(n.ramp(tw, -1, 1, 0, .35), col, tuple(np.minimum(1, c * 2.2 + .05)))
        h = n.bump(tw, .3, .0005, h)
    h = n.bump(n.noise(p, 900, 4), .35, .0008, h)
    n.put(n.out.inputs[0], n('BsdfPrincipled', Base_Color=col, Roughness=.95, Normal=h, Sheen_Weight=.35, Sheen_Roughness=.5, Specular_IOR_Level=.2))
    return n.m


# ---------------------------------------------------------------- the person
class Person:
    def __init__(self, name, spec):
        self.name, self.spec, self.objs = name, spec, []
        self.sc = bpy.context.scene
        _, groups, UV = base()
        V = shaped(spec.get('sex', 'female'), spec.get('age', 'young'), spec.get('mix', {'caucasian': 1}), spec.get('shape', {}),
                   spec.get('muscle', 'averagemuscle'), spec.get('weight', 'averageweight'))
        self.V = V
        self.groups = groups
        joint = lambda n: V[[v for f in groups[n] for v in f[0]]].mean(0)
        self.floor = joint('joint-ground')[2]
        self.eye = {s: joint(f'joint-{s}-eye') for s in 'lr'}
        self.rig(joint)
        # only the parts that clothes leave bare are ever built: head, neck, forearms, hands
        bare = np.zeros(len(V))
        for b, w in self.weights.items():
            if b.startswith(('head', 'neck', 'jaw', 'eye', 'or', 'lev', 'ris', 'temp', 'special', 'tongue', 'wrist', 'finger', 'metacarpal')):
                for i, x in w:
                    bare[i] += x
        self.body = self.part('body', ['body'], UV, keep=(bare > .5) | (V[:, 2] > joint('joint-neck')[2] - .075))
        self.neck = joint('joint-neck')
        self.hip = joint('joint-pelvis')
        mid = (np.abs(V[:, 0]) < .004) & (np.abs(V[:, 2] - joint('joint-mouth')[2]) < .012)
        self.lip = V[np.where(mid)[0][V[mid][:, 1].argmin()]]  # front of the lips
        self.body.data.materials.append(skin_mat(name + '-skin', spec.get('skin', (.6, .38, .28)), stubble=spec.get('stubble', 0), blush=spec.get('blush', 1),
                                               scalp=tuple(np.array(spec.get('hair', {}).get('color', (.06, .025, .012))) * .9)))
        self.paint_face()
        self.eyes()
        teeth = Net('teeth')
        teeth.put(teeth.out.inputs[0], teeth('BsdfPrincipled', Base_Color=(.72, .66, .56), Roughness=.22, Subsurface_Weight=.3, Subsurface_Scale=.002))
        self.teeth = self.part('teeth', ['helper-upper-teeth', 'helper-lower-teeth'], UV)
        self.teeth.data.materials.append(teeth.m)
        self.keys = {}

    # -- building blocks
    def part(self, name, groups, UV=None, keep=None, V=None):
        """mesh object from base-mesh face groups, skinned to the rig; every vertex remembers its rest position"""
        V = self.V if V is None else V
        F = [f for g in groups for f in self.groups[g] if keep is None or all(keep[v] for v in f[0])]
        used = np.unique([v for f in F for v in f[0]])
        remap = np.full(len(V), -1)
        remap[used] = np.arange(len(used))
        me = bpy.data.meshes.new(f'{self.name}-{name}')
        me.from_pydata(V[used].tolist(), [], [[int(remap[v]) for v in f[0]] for f in F])
        if UV is not None:
            uv = me.uv_layers.new(name='uv')
            uv.data.foreach_set('uv', UV[[t for f in F for t in f[1]]].astype(np.float32).ravel())
        me.attributes.new('rest', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', V[used].astype(np.float32).ravel())
        me.shade_smooth()
        ob = bpy.data.objects.new(me.name, me)
        ob['src'] = used.tolist()
        self.sc.collection.objects.link(ob)
        for b, w in self.weights.items():
            hit = [(int(remap[i]), x) for i, x in w if remap[i] >= 0]
            if hit:
                vg = ob.vertex_groups.new(name=b)
                for i, x in hit:
                    vg.add([i], x, 'REPLACE')
        ob.parent = self.arm
        a = ob.modifiers.new('arm', 'ARMATURE')
        a.object = self.arm
        a.use_deform_preserve_volume = True
        s = ob.modifiers.new('sub', 'SUBSURF')
        s.levels, s.render_levels = (1, 2) if name == 'body' else (0, 1)
        self.objs.append(ob)
        return ob

    def rig(self, joint):
        spec = json.load(open(f'{ROOT}/mpfb2/rigs/standard/rig.default.json'))
        spec = spec.get('bones', spec)
        self.weights = json.load(open(f'{ROOT}/mpfb2/rigs/standard/weights.default.json'))['weights']

        def spot(e):
            if e['strategy'] == 'CUBE':
                return joint(e['cube_name'])
            if e['strategy'] == 'VERTEX':
                return self.V[e['vertex_index']]
            return self.V[e['vertex_indices']].mean(0)

        ad = bpy.data.armatures.new(self.name)
        self.arm = bpy.data.objects.new(self.name, ad)
        self.sc.collection.objects.link(self.arm)
        bpy.context.view_layer.objects.active = self.arm
        bpy.ops.object.mode_set(mode='EDIT')
        for n, b in spec.items():
            e = ad.edit_bones.new(n)
            e.head, e.tail, e.roll = spot(b['head']), spot(b['tail']), b.get('roll', 0)
        for n, b in spec.items():
            if b['parent']:
                ad.edit_bones[n].parent = ad.edit_bones[b['parent']]
        bpy.ops.object.mode_set(mode='OBJECT')
        for p in self.arm.pose.bones:
            p.rotation_mode = 'QUATERNION'

    def paint_face(self):
        """vertex masks the skin shader uses: flushed cheeks, nose and ears; shinier T-zone; beard area"""
        me = self.body.data
        r = np.empty(len(me.vertices) * 3, np.float32)
        me.vertices.foreach_get('co', r)
        r = r.reshape(-1, 3)
        e = (self.eye['l'] + self.eye['r']) / 2
        d = abs(self.eye['l'][0] - e[0])
        blob = lambda x, z, s, y=None: np.exp(-(((np.abs(r[:, 0]) - x * d) ** 2 + (r[:, 2] - e[2] - z * d) ** 2) / (s * d) ** 2)) * (r[:, 1] < e[1] + 1.2 * d)
        w = {
            'flush': np.clip(blob(1.25, -1.25, .75) * .8 + blob(0, -1.25, .42) * .95 + blob(0, -2.95, .4) * .3, 0, 1),
            'oily': np.clip(blob(0, -.7, .35) + blob(0, -1.3, .4) + blob(0, 1.6, .9) + blob(1, -.8, .4) * .5, 0, 1),
            'beard': np.clip(blob(0, -3.1, 1.1) + blob(1.15, -2.5, .85) + blob(0, -1.8, .4) * .8 - blob(0, -2.25, .28), 0, 1),
        }
        self.eyed, self.eyec = d, e
        zl = self.hairline(r)
        w['scalp'] = np.clip((r[:, 2] - zl) / (.35 * d) + .15, 0, 1) * (r[:, 2] > e[2] - 2.6 * d)
        ear = self.ears()[np.array(self.body['src'])]
        w['scalp'][ear] = 0
        for k, v in w.items():
            me.attributes.new(k, 'FLOAT', 'POINT').data.foreach_set('value', v.astype(np.float32))

    def hairline(self, P):
        """height of the hairline at the azimuth of each point"""
        d, e = self.eyed, self.eyec
        a = np.degrees(np.abs(np.arctan2(P[:, 0], -(P[:, 1] - (e[1] + 2.95 * d)))))
        return e[2] + d * np.interp(a, [0, 25, 48, 66, 80, 104, 118, 150, 180], [2.0, 2.0, 1.75, .7, .15, .3, -.9, -2.1, -2.3])

    def ears(self):
        """base-mesh vertices the ear shape targets move"""
        n = np.zeros(len(self.V), bool)
        for t in ('l-ear-scale-incr', 'r-ear-scale-incr'):
            n |= np.linalg.norm(target('ears/' + t), axis=1) > 1e-5
        return n

    def eyes(self):
        m = eye_mat(self.spec.get('iris', (.16, .08, .035)))
        self.eyeob = {}
        for s in 'lr':
            ob = self.part(f'eye-{s}', [f'helper-{s}-eye'])
            ob.modifiers['sub'].levels = ob.modifiers['sub'].render_levels = 3
            me = ob.data
            r = np.empty(len(me.vertices) * 3, np.float32)
            me.vertices.foreach_get('co', r)
            r = r.reshape(-1, 3)
            c = (r.max(0) + r.min(0)) / 2
            q = r - c
            q /= np.linalg.norm(q, axis=1)[:, None]
            me.attributes.new('eyer', 'FLOAT', 'POINT').data.foreach_set('value', np.arccos(np.clip(-q[:, 1], -1, 1)))
            me.attributes.new('eyea', 'FLOAT', 'POINT').data.foreach_set('value', np.arctan2(q[:, 2], q[:, 0]))
            me.materials.append(m)
            self.eyeob[s] = ob

    # -- acting
    def place(self, p, yaw=0):
        self.arm.location = p
        self.arm.rotation_euler[2] = yaw

    def bend(self, bone, x=0, y=0, z=0):
        """turn a bone by degrees about the person's own axes: x nod forward, y tilt to the side, z turn left"""
        b = self.arm.pose.bones[bone]
        R = b.bone.matrix_local.to_3x3()
        q = Quaternion((0, 0, 1), math.radians(z)) @ Quaternion((0, 1, 0), math.radians(y)) @ Quaternion((1, 0, 0), math.radians(x))
        b.rotation_quaternion = (R.inverted() @ q.to_matrix() @ R).to_quaternion() @ b.rotation_quaternion

    def limb(self, chain, goal, pole, lock):
        t, h = (bpy.data.objects.new(f'{self.name}-{chain[-1]}-{k}', None) for k in ('ik', 'pole'))
        for o, p in ((t, goal), (h, pole)):
            o.location = p
            self.sc.collection.objects.link(o)
        for n in lock:
            b = self.arm.pose.bones[n]
            b.lock_ik_x = b.lock_ik_y = b.lock_ik_z = True
        c = self.arm.pose.bones[chain[-1]].constraints.new('IK')
        c.target, c.pole_target, c.chain_count, c.iterations = t, h, len(chain), 200
        # the right pole angle depends on bone rolls: try them and keep the one whose joint lands nearest the hint
        best = None
        for a in range(0, 360, 15):
            c.pole_angle = math.radians(a - 180)
            bpy.context.view_layer.update()
            k = self.arm.matrix_world @ self.arm.pose.bones[chain[len(chain) // 2]].head
            q = (k - Vector(pole)).length
            if best is None or q < best[0]:
                best = q, a
        c.pole_angle = math.radians(best[1] - 180)
        bpy.context.view_layer.update()
        return t

    def reach(self, side, wrist, elbow):
        return self.limb([f'upperarm01.{side}', f'upperarm02.{side}', f'lowerarm01.{side}', f'lowerarm02.{side}'], wrist, elbow,
                         [f'upperarm02.{side}', f'lowerarm02.{side}'])

    def step(self, side, ankle, knee):
        return self.limb([f'upperleg01.{side}', f'upperleg02.{side}', f'lowerleg01.{side}', f'lowerleg02.{side}'], ankle, knee,
                         [f'upperleg02.{side}', f'lowerleg02.{side}'])

    def grip(self, side, curl=45, thumb=15, spread=0):
        """curl the fingers toward the palm"""
        bones = self.arm.pose.bones
        for f in range(1, 6):
            for k in range(1, 4):
                b = bones[f'finger{f}-{k}.{side}'].bone
                ax = b.matrix_local.to_3x3()
                a, c = b.head_local, b.tail_local
                along = (c - a).normalized()
                knuckles = bones[f'finger5-1.{side}'].bone.head_local - bones[f'finger2-1.{side}'].bone.head_local
                palm = along.cross(knuckles).normalized()
                if palm.z > 0:
                    palm = -palm  # in the rest pose the palms face down
                axis = along.cross(palm).normalized()
                deg = thumb if f == 1 else curl * (1 if k < 3 else .7)
                q = Quaternion(ax.inverted() @ axis, math.radians(deg))
                bones[b.name].rotation_quaternion = q

    def turn_hand(self, side, fingers, palm):
        """point the hand: `fingers` and `palm` are world directions"""
        bpy.context.view_layer.update()
        b = self.arm.pose.bones[f'wrist.{side}']
        P = self.arm.pose.bones
        rest = lambda n: P[n].bone.head_local
        f0 = (rest(f'finger3-1.{side}') - rest(f'wrist.{side}')).normalized()
        k0 = (rest(f'finger5-1.{side}') - rest(f'finger2-1.{side}')).normalized()
        p0 = f0.cross(k0).normalized()
        p0 = -p0 if p0.z > 0 else p0
        frame = lambda f, p: Matrix((f, (p - f * p.dot(f)).normalized(), f.cross((p - f * p.dot(f)).normalized()))).transposed()
        W = self.arm.matrix_world.to_3x3()
        f1, p1 = (W.inverted() @ Vector(fingers)).normalized(), (W.inverted() @ Vector(palm)).normalized()
        R = frame(f1, p1) @ frame(f0, p0).inverted()
        M = (R @ b.bone.matrix_local.to_3x3()).to_4x4()
        M.translation = b.matrix.translation
        b.matrix = M
        bpy.context.view_layer.update()

    def face(self, **units):
        """facial expression, 0..1 per unit; names are the ARKit blendshapes (jawOpen, eyeBlinkLeft, ...). 'smile' style pairs:
        give the name without Left/Right to set both sides."""
        for ob in [self.body, self.teeth, *self.eyeob.values()]:
            src = np.array(ob['src'])
            if not ob.data.shape_keys:
                ob.shape_key_add(name='Basis')
            for u, k in units.items():
                for n in ([u] if os.path.exists(f'{ROOT}/faceunits01/targets/faceunits/{u}.target') else [u + 'Left', u + 'Right']):
                    kb = ob.data.shape_keys.key_blocks.get(n)
                    if kb is None:
                        d = target(n)[src]
                        kb = ob.shape_key_add(name=n, from_mix=False)
                        co = np.empty(len(src) * 3, np.float32)
                        ob.data.vertices.foreach_get('co', co)
                        kb.data.foreach_set('co', (co + d.astype(np.float32).ravel()))
                        kb.slider_max = 2
                    kb.value = k

    def posed(self, ob):
        """world-space (verts, normals, BVH, rest) of an object as it is posed right now"""
        bpy.context.view_layer.update()
        dg = bpy.context.evaluated_depsgraph_get()
        ev = ob.evaluated_get(dg)
        me = ev.to_mesh()
        n = len(me.vertices)
        co, no, re = (np.empty(n * 3, np.float32) for _ in range(3))
        me.vertices.foreach_get('co', co)
        me.vertices.foreach_get('normal', no)
        me.attributes['rest'].data.foreach_get('vector', re)
        M = np.array(ob.matrix_world)
        co = co.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
        no = no.reshape(-1, 3) @ M[:3, :3].T
        polys = [tuple(p.vertices) for p in me.polygons]
        ev.to_mesh_clear()
        return co, no, BVHTree.FromPolygons(co.tolist(), polys), re.reshape(-1, 3), polys

    # -- clothes: the base mesh's body-suit helper, eased outward, then draped with a short cloth simulation from the rest pose
    def garment(self, name, color, kind='jersey', ease=.012, lo=None, hi=None, arms=True, open_front=0, sim=True, under=False, thick=.0022, hem=.0055):
        V = self.V.copy()
        F = self.groups['helper-tights']
        used = np.unique([v for f in F for v in f[0]])
        nrm = np.zeros_like(V)
        for f in F:
            a, b, c = V[f[0][0]], V[f[0][1]], V[f[0][2]]
            m = np.cross(b - a, c - a)
            for v in f[0]:
                nrm[v] += m
        nrm /= np.linalg.norm(nrm, axis=1)[:, None] + 1e-12
        z = V[:, 2]
        is_arm = np.zeros(len(V))
        for b, w in self.weights.items():
            if b.startswith(('lowerarm', 'upperarm', 'wrist')):
                for i, x in w:
                    is_arm[i] += x
        keep = np.zeros(len(V), bool)
        keep[used] = True
        lo, hi = -9 if lo is None else lo, 9 if hi is None else hi
        keep &= ((z > lo) & (z < hi)) | ((is_arm > .5) & arms & (hi > self.hip[2] + .2))
        if not arms:
            keep &= is_arm < .5
        if open_front:
            keep &= ~((np.abs(V[:, 0]) < open_front) & (V[:, 1] < self.neck[1]))
        # smooth away the anatomy, then ease outward
        nb = [set() for _ in range(len(V))]
        for f in F:
            for a, b in zip(f[0], f[0][1:] + f[0][:1]):
                nb[a].add(b), nb[b].add(a)
        W = V.copy()
        for _ in range(6):
            W[used] = np.array([(W[i] + W[list(nb[i])].mean(0)) / 2 if nb[i] else W[i] for i in used])
        W = np.where((is_arm > .5)[:, None], V, W)
        belly = np.exp(-((z - self.hip[2] - .16) / .14) ** 2) * (is_arm < .5)
        W += nrm * (ease * (1 + .7 * belly))[:, None]
        ob = self.part(name, ['helper-tights'], None, keep, W)
        ob.data.materials.append(cloth_mat(f'{self.name}-{name}', color, kind))
        # hem, neckline and cuffs are pinned so the garment stays on
        me = ob.data
        rim = sorted({v for e in self.rim_edges(me) for v in e})
        ob.vertex_groups.new(name='pin').add(rim, 1, 'REPLACE')
        if sim:
            ob.modifiers['sub'].levels = ob.modifiers['sub'].render_levels = 1  # the cloth simulates this mesh, so both must match
            ob.modifiers['sub'].name = 'pre'
            c = ob.modifiers.new('cloth', 'CLOTH')
            q = c.settings
            q.quality, q.mass, q.air_damping = 5, .3, 2
            q.tension_stiffness = q.compression_stiffness = 18 if kind != 'denim' else 40
            q.shear_stiffness, q.bending_stiffness = 6, .35 if kind != 'denim' else 3
            q.vertex_group_mass = 'pin'
            q.shrink_min = -.045
            c.collision_settings.collision_quality = 2
            c.collision_settings.distance_min = .004
            c.collision_settings.use_self_collision = False
            c.point_cache.frame_start, c.point_cache.frame_end = 1, 60
        if under:  # worn under another garment: that one drapes over it
            ob.modifiers.new('col', 'COLLISION')
            ob.collision.thickness_outer = .006
        t = ob.modifiers.new('thick', 'SOLIDIFY')
        t.thickness, t.offset = thick, 1
        if sim:
            f = ob.modifiers.new('fine', 'SUBSURF')
            f.levels, f.render_levels = 0, 1
        self.clothes = getattr(self, 'clothes', []) + [ob]
        ob['hem'] = hem
        return ob

    def hems(self):
        """after draping: a ribbed band along every open edge (neckline, cuffs, front), smoothed into a clean line"""
        for ob in self.clothes:
            if not ob['hem']:
                continue
            co, *_ = self.posed_raw(ob)
            nxt = {}
            for a, b in self.rim_edges(ob.data):
                nxt.setdefault(a, []).append(b), nxt.setdefault(b, []).append(a)
            seen = set()
            for s0 in nxt:
                if s0 in seen:
                    continue
                loop, cur = [s0], s0
                seen.add(s0)
                while True:
                    c = [v for v in nxt[cur] if v not in seen]
                    if not c:
                        break
                    cur = c[0]
                    seen.add(cur), loop.append(cur)
                if len(loop) < 8:
                    continue
                P = co[loop]
                for _ in range(5):
                    P = (np.roll(P, 1, 0) + 2 * P + np.roll(P, -1, 0)) / 4
                cu = bpy.data.curves.new(ob.name + '-hem', 'CURVE')
                cu.dimensions, cu.bevel_depth, cu.bevel_resolution = '3D', ob['hem'], 3
                sp = cu.splines.new('NURBS')
                sp.points.add(len(P) - 1)
                sp.points.foreach_set('co', np.c_[P, np.ones(len(P))].astype(np.float32).ravel())
                sp.use_cyclic_u, sp.order_u, sp.resolution_u = True, 4, 4
                cu.materials.append(ob.data.materials[0])
                o = bpy.data.objects.new(cu.name, cu)
                self.sc.collection.objects.link(o)
                self.objs.append(o)

    @staticmethod
    def rim_edges(me):
        cnt = {}
        for p in me.polygons:
            for e in p.edge_keys:
                cnt[e] = cnt.get(e, 0) + 1
        return [e for e, c in cnt.items() if c == 1]

    def posed_raw(self, ob):
        """the draped position of a garment's own vertices (subdivision keeps them first, thickness is switched off)"""
        ob.modifiers['thick'].show_viewport = False
        out = self.posed(ob)
        ob.modifiers['thick'].show_viewport = True
        return out

    def drape(self, frames=46, move=26):
        """run the cloth: frame 1 = rest pose, by `move` the posed body, then settle; leaves the scene on the settled frame"""
        col = self.part('collider', ['body'])
        col.hide_render = True
        col.modifiers['sub'].levels = 1
        m = col.modifiers.new('col', 'COLLISION')
        col.collision.thickness_outer, col.collision.cloth_friction = .003, 12
        for b in self.arm.pose.bones:
            q = b.rotation_quaternion.copy()
            if q.angle > 1e-4:
                b.keyframe_insert('rotation_quaternion', frame=move)
                b.rotation_quaternion = (1, 0, 0, 0)
                b.keyframe_insert('rotation_quaternion', frame=1)
            for c in b.constraints:
                c.influence = 0
                c.keyframe_insert('influence', frame=1)
                c.influence = 1
                c.keyframe_insert('influence', frame=move)
        return frames

    # -- hair, brows, lashes
    def surface(self):
        co, no, _, rest, polys = self.posed(self.body)
        tree = BVHTree.FromPolygons(rest.tolist(), polys)

        def at(p):  # rest-space point -> posed skin position + normal
            q, _, i, _ = tree.find_nearest(p)
            v = polys[i]
            w = np.array([1 / (np.linalg.norm(rest[k] - np.array(q)) + 1e-7) for k in v])
            w /= w.sum()
            return (co[list(v)] * w[:, None]).sum(0), (no[list(v)] * w[:, None]).sum(0)

        return at, rest, polys

    def curves(self, name, P, radius, mat, parent_head=False):
        """P: (strands, points, 3); radius at the root, tapering to the tip"""
        n, k = P.shape[:2]
        cu = bpy.data.hair_curves.new(f'{self.name}-{name}')
        cu.add_curves([k] * n)
        cu.points.foreach_set('position', P.astype(np.float32).ravel())
        t = np.linspace(0, 1, k)
        r = np.tile(radius * (1 - .75 * t ** 3), n) * np.repeat(np.random.default_rng(1).uniform(.7, 1.2, n), k)
        cu.points.foreach_set('radius', r.astype(np.float32))
        cu.materials.append(mat)
        ob = bpy.data.objects.new(cu.name, cu)
        self.sc.collection.objects.link(ob)
        if parent_head:  # built in the rest pose, carried by the head bone
            bpy.context.view_layer.update()
            b = self.arm.pose.bones['head']
            ob.matrix_world = self.arm.matrix_world @ b.matrix @ b.bone.matrix_local.inverted()
        self.objs.append(ob)
        return ob

    def groom(self, count=26000):
        h = self.spec.get('hair', {})
        rng = np.random.default_rng(h.get('seed', 5))
        mat = hair_mat(h.get('color', (.06, .025, .012)))
        at, rest, polys = self.surface()
        d, e = self.eyed, self.eyec
        # --- scalp hair, in the rest pose
        rb = self.body.data
        R = np.empty(len(rb.vertices) * 3, np.float32)
        rb.attributes['rest'].data.foreach_get('vector', R)
        R = R.reshape(-1, 3).astype(float)
        R0, head = R, [tuple(p.vertices) for p in rb.polygons]
        cage = head
        skull = BVHTree.FromPolygons(R.tolist(), head)
        top = R[:, 2].max()
        mid = np.array([0, e[1] + 2.95 * d, e[2] + 1.0 * d])  # centre of the skull
        az = lambda P: np.degrees(np.abs(np.arctan2(P[:, 0], -(P[:, 1] - mid[1]))))
        line = self.hairline
        ear = self.ears()[np.array(self.body['src'])]
        ear = BVHTree.FromPolygons(R0.tolist(), [f for f in cage if all(ear[v] for v in f)])
        tri = np.array([(f[0], f[i], f[i + 1]) for f in head for i in range(1, len(f) - 1)])
        T = R[tri]
        c = T.mean(1)
        ok = (c[:, 2] > line(c) - .1 * d) & (c[:, 2] > e[2] - 2.6 * d)
        T = T[ok]
        area = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1)

        def roots(n):
            i = rng.choice(len(T), n, p=area / area.sum())
            u, v = rng.random(n), rng.random(n)
            f = u + v > 1
            u[f], v[f] = 1 - u[f], 1 - v[f]
            P = T[i, 0] + u[:, None] * (T[i, 1] - T[i, 0]) + v[:, None] * (T[i, 2] - T[i, 0])
            keep = P[:, 2] > line(P) + rng.normal(0, .1 * d, n)
            keep &= np.array([ear.find_nearest(q)[3] > .0025 for q in P])
            return P[keep]

        style, K = h.get('style', 'bob'), 26
        G = roots(900)
        n = len(G)
        out = G - mid
        out /= np.linalg.norm(out, axis=1)[:, None]
        tt = np.linspace(0, 1, K)
        path = np.zeros((n, K, 3))
        path[:, 0] = G
        if style == 'bob':
            part = h.get('part', -.45) * d
            side = np.where(G[:, 0] > part, 1., -1.)
            L = np.full(n, 0.)
            flow = np.c_[side * 1., np.interp(az(G), [0, 60, 180], [.25, .25, .5]), np.full(n, .3)]
            end = e[2] - d * h.get('length', 3.3)  # the hem of the bob
            gap = rng.uniform(.002, .0115, n)
            D = flow / np.linalg.norm(flow, axis=1)[:, None] * .95 + out * .12
            seg = (np.maximum(.02, G[:, 2] - end) + .052 * (G[:, 2] > e[2] + 1.5 * d)) / (K - 1) * 1.12
            pull, wob = .3, .0007
        else:  # messy crop
            crown = np.array([.25 * d, e[1] + 4.3 * d, top])
            f = G - crown
            f /= np.linalg.norm(f, axis=1)[:, None]
            swirl = np.cross(f, out)
            D = out * .8 + f * .75 + swirl * .35 + rng.normal(0, .34, (n, 3))
            hgt = np.clip((G[:, 2] - e[2]) / (top - e[2]), 0, 1)
            seg = h.get('length', .078) * (.28 + .72 * hgt ** 1.2) * rng.uniform(.75, 1.2, n) / (K - 1)
            gap = .002 + .016 * hgt * rng.uniform(.3, 1, n)
            pull, wob, end = .085, .0013, None
        D /= np.linalg.norm(D, axis=1)[:, None]
        ph = rng.uniform(0, 6.28, (n, 2))
        for k in range(1, K):
            D = D + np.array([0, 0, -pull])
            if style == 'bob' and k > K * .72:  # tips turn in toward the neck
                D = D - np.c_[out[:, :2], np.zeros(n)] * .16
            D /= np.linalg.norm(D, axis=1)[:, None]
            P = path[:, k - 1] + D * seg[:, None]
            P[:, 0] += wob * np.sin(ph[:, 0] + k * .55)
            P[:, 1] += wob * np.cos(ph[:, 1] + k * .48)
            g = gap * min(1, k / 5)
            for i in range(n):  # stay `gap` off the skin
                q, nn, _, dist = skull.find_nearest(P[i])
                v = P[i] - np.array(q)
                inside = v @ np.array(nn) < 0
                if inside or dist < g[i]:
                    P[i] = np.array(q) + np.array(nn) * g[i]
            D = P - path[:, k - 1]
            D /= np.linalg.norm(D, axis=1)[:, None] + 1e-9
            path[:, k] = P
        # --- children: blend of nearby guides, gathered into locks toward the tips
        C = roots(count)
        dist = ((C[:, None, :] - G[None]) ** 2).sum(-1)
        if style == 'bob':  # never blend across the parting
            dist += 1e3 * ((C[:, None, 0] > part) != (G[None, :, 0] > part))
        near = np.argsort(dist, 1)[:, :3]
        w = 1 / (np.take_along_axis(dist, near, 1) + 1e-7)
        w = (w / w.sum(1)[:, None])[..., None, None]
        rel = path - path[:, :1]
        soft = (rel[near] * w).sum(1)
        lock = rel[near[:, 0]] + (G[near[:, 0]] - C)[:, None]
        m = (h.get('clump', .55) * tt ** 1.2 * rng.uniform(.4, 1.1, len(C))[:, None])[..., None]
        S = C[:, None] + soft * (1 - m) + lock * m
        fr = rng.normal(0, 1, (len(C), 3))
        S += fr[:, None] * (.0022 * tt ** 1.5)[None, :, None] * (1 if style == 'bob' else 1.3)
        stray = rng.random(len(C)) < .02
        S[stray] += rng.normal(0, .006, (stray.sum(), 1, 3)) * (tt ** 1.5)[None, :, None]
        S = S - (out_of := (C - mid) / np.linalg.norm(C - mid, axis=1)[:, None])[:, None] * .0012
        self.curves('hair', S, .000052 if style == 'bob' else .00006, mat, parent_head=True)
        # --- brows follow the posed skin
        bs = []
        thick = h.get('brow', 1.)
        for sx in (-1, 1):
            for _ in range(int(900 * thick)):
                u = rng.random()
                x = d * (.38 + 1.36 * u)
                arch = .66 + .2 * np.sin(min(1, u / .72) * 1.57) - .5 * max(0, u - .66)
                z = e[2] + d * (arch + rng.uniform(-1, 1) * .15 * thick * (1 - .7 * u))
                p, nn = at((sx * (x + e[0]), e[1] - 1.2 * d, z))
                q, _ = at((sx * (x + .22 * d), e[1] - 1.2 * d, z + d * (.13 * (1 - 1.5 * u))))
                t = q - p
                ln = rng.uniform(.8, 1.2) * d * .24
                t = t / (np.linalg.norm(t) + 1e-9) * ln
                s = np.linspace(0, 1, 5)[:, None]
                bs.append(p - nn * .0004 + t * s + nn * .0011 * np.sin(s * 2.2))
        dark = tuple(np.array(h.get('color', (.06, .025, .012))) * .7)
        self.curves('brows', np.array(bs), .00006, hair_mat(dark, .4))
        # --- lashes from the base mesh's lash cards: root edge = the two corners nearest the eye
        for s in 'lr':
            ls = []
            for lid in '12':
                ob = self.part(f'lash-{s}{lid}', [f'helper-{s}-eyelashes-{lid}'])
                ob.modifiers['sub'].levels = 0
                self.follow(ob)
                co, _, _, _, polys2 = self.posed(ob)
                c0 = self.posed(self.eyeob[s])[0].mean(0)
                for p in polys2:
                    q = sorted(p, key=lambda i: np.linalg.norm(co[i] - c0))
                    a, b, t0, t1 = co[q[0]], co[q[1]], co[q[2]], co[q[-1]]
                    if np.linalg.norm(t0 - a) > np.linalg.norm(t1 - a):
                        t0, t1 = t1, t0
                    for _ in range(3 if lid == '1' else 1):
                        u = rng.random()
                        r, t = a + (b - a) * u, t0 + (t1 - t0) * u
                        v = np.linspace(0, 1, 6)[:, None]
                        ls.append(r + (t - r) * v * rng.uniform(.7, 1.) + np.array([0, 0, .0012 if lid == '1' else -.0004]) * v ** 2)
                bpy.data.objects.remove(ob)
                self.objs.remove(ob) if ob in self.objs else None
            self.curves(f'lashes-{s}', np.array(ls), .000055, hair_mat((.01, .008, .007), .4))

    def follow(self, ob):
        """copy the current expression onto a helper part"""
        k = self.body.data.shape_keys
        if not k:
            return
        src = np.array(ob['src'])
        co = np.empty(len(src) * 3, np.float32)
        ob.data.vertices.foreach_get('co', co)
        for b in k.key_blocks[1:]:
            co += (target(b.name)[src] * b.value).astype(np.float32).ravel()
        ob.data.vertices.foreach_set('co', co)

    def glasses(self, color=(.012, .01, .01), r=.0235):
        n = Net('frames')
        n.put(n.out.inputs[0], n('BsdfPrincipled', Base_Color=color, Roughness=.18, Coat_Weight=.6))
        g = Net('lens')
        f = g('Fresnel', IOR=1.45)
        g.put(g.out.inputs[0], g('MixShader', _0=g.math('MULTIPLY', f, .35), _1=g('BsdfTransparent'), _2=g('BsdfGlossy', Roughness=.0)))
        d, e = self.eyed, self.eyec
        y = min(self.V[:, 1][(np.abs(self.V[:, 0]) < 1.5 * d) & (np.abs(self.V[:, 2] - e[2]) < .5 * d)].min() + .012, e[1] - .017)
        cz = e[2] - .12 * d
        bm = []
        a = np.linspace(0, 2 * np.pi, 49)
        for sx in (-1, 1):
            cx = sx * d * 1.04
            bm.append(([(cx + r * np.cos(t), y + .006 * abs(np.cos(t)) * (np.cos(t) * sx > 0), cz + r * .94 * np.sin(t)) for t in a], .0013))
            hx = sx * (np.abs(self.V[:, 0])[(np.abs(self.V[:, 2] - cz) < .01) & (self.V[:, 1] > e[1]) & (self.V[:, 1] < e[1] + 2 * d)].max() + .002)
            bm.append(([(cx + sx * r, y + .006, cz + .006), (hx, y + .016, cz + .007), (hx, y + .06, cz + .008), (hx, y + .098, cz + .002), (hx * .98, y + .115, cz - .02)], .0012))
        bm.append(([(-(d * 1.04 - r), y, cz + .003), (0, y - .003, cz + .008), (d * 1.04 - r, y, cz + .003)], .0012))
        for pts, w in bm:
            cu = bpy.data.curves.new('gl', 'CURVE')
            cu.dimensions, cu.bevel_depth, cu.bevel_resolution = '3D', w, 4
            s = cu.splines.new('POLY' if len(pts) > 9 else 'NURBS')
            s.points.add(len(pts) - 1)
            s.points.foreach_set('co', [x for p in pts for x in (*p, 1)])
            if len(pts) < 9:
                s.use_endpoint_u, s.order_u = True, 3
            cu.materials.append(n.m)
            self.carry(bpy.data.objects.new('glasses', cu))
        for sx in (-1, 1):
            me = bpy.data.meshes.new('lens')
            me.from_pydata([(sx * d * 1.04 + r * np.cos(t), y + .001, cz + r * .94 * np.sin(t)) for t in a[:-1]], [], [list(range(48))])
            me.materials.append(g.m)
            self.carry(bpy.data.objects.new('lens', me))

    def carry(self, ob, bone='head'):
        """attach something modelled in the rest pose to a bone, at its current pose"""
        self.sc.collection.objects.link(ob)
        bpy.context.view_layer.update()
        b = self.arm.pose.bones[bone]
        ob.matrix_world = self.arm.matrix_world @ b.matrix @ b.bone.matrix_local.inverted()
        self.objs.append(ob)
        return ob

    # -- one call from a frame's goal (what a scene writes into E.real.people[name]; positions already in metres, z up)
    def act(self, g, prop=None):
        """g: at (x, y, floor z), yaw, seat (height of the seat), lean/turn/nod/tilt in degrees, face {unit: k}, look [yaw, pitch],
        L / R: {rest: point} hand resting on a surface, or {hold: name, at: 'mouth' | point}; prop(name, matrix) moves a held prop"""
        f = Vector((math.sin(g['yaw']), -math.cos(g['yaw']), 0))
        left, up = Vector((-f.y, f.x, 0)), Vector((0, 0, 1))
        at = Vector(g['at'])
        z = at.z - self.floor
        if 'seat' in g:
            z = at.z + g['seat'] + .085 - self.hip[2]
        self.place((at.x, at.y, z), g['yaw'])
        lean = g.get('lean', 0)
        for b, k in (('spine05', .3), ('spine04', .25), ('spine03', .25), ('spine02', .2)):
            self.bend(b, x=lean * k, z=g.get('twist', 0) * k)
        for b, k in (('neck01', .3), ('neck02', .2), ('head', .5)):
            self.bend(b, x=g.get('nod', 0) * k, y=g.get('tilt', 0) * k, z=g.get('turn', 0) * k)
        if 'seat' in g:
            for s, sg in (('L', 1), ('R', -1)):
                foot = at + f * g.get('feet', .42) + left * sg * .13 + up * .085
                self.step(s, foot, at + f * 1.2 + left * sg * .2 + up * 1.2)
        bpy.context.view_layer.update()
        self.face(**g.get('face', {}))
        yaw, pitch = g.get('look', (0, 0))
        if yaw or pitch:
            u = {}
            u['eyeLookOutLeft' if yaw > 0 else 'eyeLookInLeft'] = abs(yaw)
            u['eyeLookInRight' if yaw > 0 else 'eyeLookOutRight'] = abs(yaw)
            u.update({('eyeLookUp' if pitch > 0 else 'eyeLookDown') + e: abs(pitch) for e in ('Left', 'Right')})
            self.face(**u)
        for s, sg in (('L', 1), ('R', -1)):
            h = g.get(s)
            if not h:
                continue
            side = left * sg
            if 'rest' in h:
                w = Vector(h['rest'])
                fin = (f * .8 - side * h.get('inward', .6)).normalized()
                self.reach(s, w + up * .032, at + side * .55 - f * .25 + up * (w.z + .02 - at.z - .1))
                self.turn_hand(s, fin - up * .12, -up - side * .12)
                self.grip(s, h.get('curl', 22), 8)
            else:
                size = h.get('size', (.036, .150))  # radius where the hand closes, height
                if h['at'] == 'mouth':
                    b = self.arm.pose.bones['head']
                    W = self.arm.matrix_world @ b.matrix @ b.bone.matrix_local.inverted()
                    m0 = Vector(((0, self.lip[1], self.lip[2])))
                    mouth, fwd = W @ m0, (W.to_3x3() @ Vector((0, -1, 0))).normalized()
                    top = (W.to_3x3() @ Vector((0, 0, 1))).normalized()
                    a = math.radians(h.get('tip', 24))
                    axis = (top * math.cos(a) - fwd * math.sin(a)).normalized()
                    edge = (-fwd * math.cos(a) - top * math.sin(a)).normalized()
                    base_ = mouth + fwd * .002 - edge * h.get('rim', .041) - axis * size[1]
                else:
                    base_, axis, fwd = Vector(h['at']), up, f
                g0 = base_ + axis * size[1] * h.get('grab', .42)
                out = (fwd - axis * fwd.dot(axis)).normalized()
                inn = -(side - axis * side.dot(axis)).normalized()
                k = math.radians(h.get('wrap', 40))
                fin = (out * math.cos(k) + inn * math.sin(k)).normalized()
                palm = (inn * math.cos(k) - out * math.sin(k)).normalized()
                w = g0 - palm * (size[0] + .021) - fin * .082
                self.reach(s, w, w - up * .5 + side * .22 + f * .05)
                self.turn_hand(s, fin, palm)
                self.grip(s, h.get('curl', 42), h.get('thumb', 28))
                if prop:
                    y = -out
                    M = Matrix((axis.cross(y) * -1, y, axis)).transposed().to_4x4()
                    M.translation = base_
                    prop(h['hold'], M @ Matrix.Rotation(math.radians(h.get('spin', 0)), 4, 'Z'))
        bpy.context.view_layer.update()

    def dress(self, sim=True):
        sp, hip, neck = self.spec, self.hip[2], self.neck[2]
        for k, o in sp.get('wear', {}).items():
            o = dict(o)
            zone = o.pop('zone', 'top')
            col = o.pop('color')
            a = dict(lo=hip - .07, hi=neck + .012) if zone == 'top' else dict(hi=hip + .06, arms=False)
            a.update(o)
            self.garment(k, col, sim=sim and zone == 'top' and not a.get('under'), **a)
