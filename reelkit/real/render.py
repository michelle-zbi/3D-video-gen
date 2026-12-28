"""Step 2 of the realistic renderer: rebuild each exported frame in Blender and path-trace it with Cycles.

    <python with bpy> reelkit/real/render.py JOB OUT [--frames 0:90 | 3,7] [--samples 96] [--scale 100] [--device auto|cpu|gpu]

JOB is the folder export.mjs wrote. OUT gets <n>.png (display-ready picture, no captions; finish.py adds those).
Frames already in OUT are skipped, so an interrupted render continues and several machines can share one OUT folder.

A scene can set E.real = {...} (three.js reel units, y up) to light the realistic version its own way:
  sun: {dir: [x,y,z] toward the sun, i, c: 0xhex, angle: degrees} | false     areas: [{p, to, w, h, c, i}]   (i = brightness of the panel; mirrored: false = not seen in reflections)
  world: {c: 0xhex, k} or {hdri: 'assets/hdri/x.hdr', k, turn: degrees}    fstop: 2.8    exposure: 0    points: false (drop the scene's point lights)
Without it, the reel's own three.js lights are used.
"""
import argparse
import json
import math
import os
import sys
import time

import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from materials import Mats  # noqa: E402

UNIT = 1 / 3.4  # reel units -> metres (a character is 5.9 units, about 1.75 m)
CONV = Matrix.Scale(UNIT, 4) @ Matrix.Rotation(math.pi / 2, 4, 'X')  # y up -> z up


def hexc(h):
    s = [((h >> k) & 255) / 255 for k in (16, 8, 0)]
    return [c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in s]


class Renderer:
    def __init__(self, job, device='auto', samples=96, scale=100):
        self.job, self.geo, self.mat, self.obj = job, {}, {}, {}
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.sc = sc = bpy.context.scene
        self.mats = Mats(job)
        sc.render.engine = 'CYCLES'
        sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = 1080, 1920, scale
        sc.render.use_persistent_data = True
        c = sc.cycles
        c.device = self.pick(device)
        c.samples, c.use_adaptive_sampling, c.adaptive_threshold = samples, True, .02
        c.use_denoising, c.denoiser = True, 'OPENIMAGEDENOISE'
        c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transparent_max_bounces = 8, 4, 4, 12
        c.sample_clamp_indirect, c.blur_glossy, c.caustics_reflective, c.caustics_refractive = 6, .5, False, False
        sc.view_settings.view_transform = 'AgX'
        sc.view_settings.look = 'AgX - Medium High Contrast'
        sc.render.image_settings.file_format = 'PNG'
        sc.render.image_settings.compression = 15
        cam = bpy.data.cameras.new('cam')
        self.cam = bpy.data.objects.new('cam', cam)
        sc.collection.objects.link(self.cam)
        sc.camera = self.cam
        cam.sensor_fit, cam.clip_start, cam.clip_end = 'VERTICAL', .01, 500
        cam.dof.use_dof = True
        sc.world = bpy.data.worlds.new('w')
        sc.world.use_nodes = True
        self.lamps = []

    def pick(self, want):
        if want == 'cpu':
            return 'CPU'
        p = bpy.context.preferences.addons['cycles'].preferences if 'cycles' in bpy.context.preferences.addons else None
        for kind in ('METAL', 'OPTIX', 'CUDA', 'HIP', 'ONEAPI'):
            try:
                p.compute_device_type = kind
                p.refresh_devices()
                on = [d for d in p.devices if d.type == kind]
                if on:
                    for d in p.devices:
                        d.use = d.type == kind
                    print('rendering on', on[0].name)
                    return 'GPU'
            except (TypeError, AttributeError):
                continue
        if want == 'gpu':
            sys.exit('no GPU that Cycles can use')
        print('rendering on the CPU')
        return 'CPU'

    def mesh(self, g, mats):
        key = (g, tuple(mats))  # materials live on the mesh, so a mesh is shared only by objects that look the same
        if key in self.geo:
            return self.geo[key]
        h = json.load(open(f'{self.job}/geo/{g}.json'))
        raw = np.fromfile(f'{self.job}/geo/{g}.bin', np.uint8)
        part = lambda k, t=np.float32: raw[h['parts'][k][0]:h['parts'][k][0] + h['parts'][k][1] * 4].view(t) if k in h['parts'] else None
        idx = part('idx', np.uint32).astype(np.int32)
        tri = idx[:len(idx) // 3 * 3]
        n = len(tri) // 3
        me = bpy.data.meshes.new(g)
        me.vertices.add(h['n'])
        me.vertices.foreach_set('co', part('pos'))
        me.loops.add(n * 3)
        me.loops.foreach_set('vertex_index', tri)
        me.polygons.add(n)
        me.polygons.foreach_set('loop_start', np.arange(0, n * 3, 3, np.int32))
        for m in mats:
            me.materials.append(self.material(m))
        if h['groups']:
            mi = np.zeros(n, np.int32)
            for s, c, i in h['groups']:
                mi[s // 3:(s + c) // 3 if c is not None else None] = i
            me.polygons.foreach_set('material_index', mi)
        if part('uv') is not None:
            uv = me.uv_layers.new(name='uv')
            uv.data.foreach_set('uv', part('uv').reshape(-1, 2)[tri].ravel())
        if part('col') is not None:
            a = me.color_attributes.new('col', 'FLOAT_COLOR', 'POINT')
            a.data.foreach_set('color', np.c_[part('col').reshape(-1, 3), np.ones(h['n'], np.float32)].ravel())
        me.update(calc_edges=True)
        if part('nor') is not None:
            me.normals_split_custom_set_from_vertices(part('nor').reshape(-1, 3))
        else:
            me.shade_smooth()
        self.geo[key] = me
        return me

    def material(self, m):
        if m not in self.mat:
            d = json.load(open(f'{self.job}/mat/{m}.json'))
            self.mat[m] = self.mats.build(m, d)
            self.mat[m]['tag'] = d['real'] or ''
        return self.mat[m]

    def lamp(self, kind, mw, color, energy, **kw):
        d = bpy.data.lights.new('l', kind)
        d.color, d.energy = color, energy
        for k, v in kw.items():
            setattr(d, k, v)
        o = bpy.data.objects.new('l', d)
        o.matrix_world = mw
        self.sc.collection.objects.link(o)
        self.lamps.append(o)

    def light(self, f):
        sig = json.dumps([f['lights'], f['real']])
        if sig == getattr(self, 'lit', None):
            return
        self.lit = sig
        for o in self.lamps:
            bpy.data.lights.remove(o.data)
        self.lamps = []
        R = f['real']
        look = lambda p, to: Matrix.Translation(CONV @ Vector(p)) @ (CONV @ Vector(to) - CONV @ Vector(p)).to_track_quat('-Z', 'Y').to_matrix().to_4x4()
        world = None
        for l in f['lights']:
            if l['type'] == 'HemisphereLight':
                world = [(a * .7 + b * .3) for a, b in zip(l['c'], l['ground'])], l['i'] / math.pi
            elif l['type'] == 'DirectionalLight' and 'sun' not in R:
                self.lamp('SUN', look(l['p'], l['to']), l['c'], l['i'], angle=math.radians(2))
            elif l['type'] in ('PointLight', 'SpotLight') and R.get('points', True):
                self.lamp('POINT', Matrix.Translation(CONV @ Vector(l['p'])), l['c'], l['i'] * 4 * math.pi ** 2 * UNIT ** 2, shadow_soft_size=.09)
        if R.get('sun'):
            s = R['sun']
            self.lamp('SUN', look(s['dir'], (0, 0, 0)), hexc(s.get('c', 0xfff0dc)), s.get('i', 4), angle=math.radians(s.get('angle', .8)))
        for a in R.get('areas', []):
            w, h = a['w'] * UNIT, a['h'] * UNIT
            self.lamp('AREA', look(a['p'], a['to']), hexc(a.get('c', 0xffffff)), a['i'] * w * h * math.pi, shape='RECTANGLE', size=w, size_y=h)
            self.lamps[-1].visible_glossy = a.get('mirrored', True)
        if R.get('world'):
            world = hexc(R['world'].get('c', 0xffffff)), R['world'].get('k', .3)
        bg = self.sc.world.node_tree.nodes['Background']
        self.sky((R.get('world') or {}))
        c, k = world or ([.5, .55, .6], .3)
        bg.inputs[0].default_value, bg.inputs[1].default_value = (*c, 1), k

    def sky(self, w):
        """a photographed sky (equirectangular .hdr, path from the repo root) lights the scene and is what the camera sees"""
        t = self.sc.world.node_tree
        bg = t.nodes['Background']
        for l in list(bg.inputs[0].links):
            t.links.remove(l)
        if not w.get('hdri'):
            return
        env = t.nodes.get('sky') or t.nodes.new('ShaderNodeTexEnvironment')
        if env.name != 'sky':
            env.name = 'sky'
            mp, co = t.nodes.new('ShaderNodeMapping'), t.nodes.new('ShaderNodeTexCoord')
            mp.name = 'sky turn'
            t.links.new(co.outputs['Generated'], mp.inputs[0])
            t.links.new(mp.outputs[0], env.inputs[0])
        root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
        env.image = bpy.data.images.load(os.path.abspath(os.path.join(root, w['hdri'])), check_existing=True)
        t.nodes['sky turn'].inputs['Rotation'].default_value = (0, 0, math.radians(w.get('turn', 0)))
        t.links.new(env.outputs[0], bg.inputs[0])

    def load(self, f):
        live = set()
        for oid, g, mats, m in f['draws']:
            me = self.mesh(g, mats)
            o = self.obj.get(oid)
            if o is None:
                o = self.obj[oid] = bpy.data.objects.new(oid[:60], me)
                self.sc.collection.objects.link(o)
            elif o.data != me:
                o.data = me
            if any(self.mat[x]['tag'] == 'backdrop' for x in mats):
                o.visible_shadow = o.visible_diffuse = False  # a painted street must not block the sun
            o.matrix_world = CONV @ Matrix([m[i::4] for i in range(4)])
            o.hide_render = False
            live.add(oid)
        for k, o in self.obj.items():
            if k not in live:
                o.hide_render = True
        c, R = f['camera'], f['real']
        self.cam.matrix_world = CONV @ Matrix([c['m'][i::4] for i in range(4)]) @ Matrix.Scale(1 / UNIT, 4)
        self.cam.data.angle_y = math.radians(c['fov'])
        self.cam.data.dof.focus_distance = c['focus'] * UNIT
        self.cam.data.dof.aperture_fstop = R.get('fstop', 2.8)
        self.sc.view_settings.exposure = R.get('exposure', 0) + math.log2(max(.05, f['exposure']))
        self.light(f)
        if f['people']:
            self.people(f)

    def people(self, f):
        """realistic humans (people.py). Each frame's goal is posed from scratch, dressed and groomed."""
        from people import Person
        P = lambda v: CONV @ Vector(v)
        for p in getattr(self, 'folk', []):
            for o in [*p.objs, p.arm]:
                bpy.data.objects.remove(o)
        self.folk, end = [], 1

        def prop(name, M):  # M: blender world matrix, z = the prop's own up; props are modelled y up in reel units
            root = Matrix([f['props'][name]['m'][i::4] for i in range(4)])
            local = M @ Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Scale(UNIT * root.to_scale().x, 4)
            for oid, _, _, m in f['draws']:
                if oid in f['props'][name]['ids']:
                    self.obj[oid].matrix_world = local @ root.inverted() @ Matrix([m[i::4] for i in range(4)])

        self.sc.frame_set(1)
        for name, g in f['people'].items():
            g = json.loads(json.dumps(g))
            spec = g.pop('spec')
            g['at'] = P(g['at'])
            g['seat'] = g['seat'] * UNIT if 'seat' in g else None
            if g['seat'] is None:
                del g['seat']
            for s in 'LR':
                for k in ('rest', 'at'):
                    if s in g and isinstance(g[s].get(k), list):
                        g[s][k] = P(g[s][k])
            p = Person(name, spec)
            p.act(g, prop)
            p.dress()
            end = max(end, p.drape())
            self.folk.append(p)
        t = time.time()
        for i in range(1, end + 1):
            self.sc.frame_set(i)
        print(f'cloth settled in {time.time() - t:.1f} s', flush=True)
        for p in self.folk:
            p.hems()
            p.groom()
            if p.spec.get('glasses'):
                p.glasses()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('job')
    ap.add_argument('out')
    ap.add_argument('--frames', default='')
    ap.add_argument('--samples', type=int, default=96)
    ap.add_argument('--scale', type=int, default=100)
    ap.add_argument('--device', default='auto')
    ap.add_argument('--blend', help='also save the scene as a .blend, to look around in Blender')
    a = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else None)
    os.makedirs(a.out, exist_ok=True)
    n = len(os.listdir(f'{a.job}/frames'))
    if ':' in a.frames:
        s, e = a.frames.split(':')
        todo = range(int(s or 0), min(n, int(e or n)))
    else:
        todo = [int(x) for x in a.frames.split(',')] if a.frames else range(n)
    R = Renderer(os.path.abspath(a.job), a.device, a.samples, a.scale)
    for i in todo:
        dst = f'{os.path.abspath(a.out)}/{i:05d}.png'
        if os.path.exists(dst):
            continue
        t = time.time()
        R.load(json.load(open(f'{a.job}/frames/{i:05d}.json')))
        R.sc.render.filepath = dst[:-4] + '.part.png'
        if a.blend:
            bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(a.blend))
        bpy.ops.render.render(write_still=True)
        os.replace(dst[:-4] + '.part.png', dst)  # a half-written frame never counts as done
        print(f'frame {i} {time.time() - t:.1f} s', flush=True)


main()
