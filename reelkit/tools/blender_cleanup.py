"""Clean up downloaded 3D props (Sketchfab, Poly Haven, Polyfork, OGA ...) into tidy, render-ready GLBs. Headless Blender.

    blender -b --factory-startup -P reelkit/tools/blender_cleanup.py -- IN.glb [IN2.gltf ...] [--out OUT.glb]
            [--max-tris 60000] [--tex 1k|2k] [--angle 40] [--smooth] [--keep-normals] [--height M] [--no-join]
            [--bake-ao [--ao-size 512|1024] [--ao-samples 24]] [--style toy] [--report report.json]

Input: .glb / .gltf (also .obj / .fbx). Output: a NEW file, never the input: --out (one input only), else
<dir>/<name>.clean.glb beside each input. Written to OUT.tmp then renamed, so a render never sees half a file.
Rigged / animated / shape-key models are skipped (this is for static props; characters stay ours).

Steps: apply modifiers + transforms, drop empties / cameras / lights, join into one object (one glTF primitive per
material; identical duplicate materials merged; --no-join keeps objects) -> fix units when obviously off (cm / mm /
inch exports; --height M forces the height) -> weld by distance (0.01% of the size), dissolve zero-area faces, delete
loose verts / edges, recalculate normals outward on closed parts (open cards like flames and leaves are left alone)
-> decimate (collapse, UVs interpolated) to --max-tris -> smooth by angle (--angle, default 40 deg) + weighted normals
so flat faces and hard edges stay crisp (a fully flat-shaded source stays faceted unless --smooth) -> origin bottom centre -> optional --style toy / --bake-ao -> textures
downscaled to --tex and re-encoded (JPEG, PNG only where alpha is used), packed into the GLB, unused data purged.

--style toy   matte soft look for the low-poly reels: roughness 0.7, metal 0, no normal/roughness/metal maps,
              photo textures blurred to 256 px with flattened contrast, flat colours lifted slightly.
--bake-ao     Cycles AO bake (fast: 24 samples, 512 px under 5k tris else 1024, with a temporary floor so the base darkens) onto
              its own smart-projected UV map (works without source UVs), saved as the glTF occlusion map (TEXCOORD_1).
              three.js applies it to the hemisphere + environment light (assets.js keeps it in toy mode too).
              Materials that already ship an occlusion map keep theirs. A failed bake is skipped with a warning.
One summary line per file: tris before -> after, textures, MB before -> after, height, seconds.
Used by `reelkit/tools/fetch_real.py get ... --clean` and `fetch_real.py clean <path|id>`.
"""
import json
import math
import os
import re
import sys
import time

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index('--') + 1:]
opt = {'out': None, 'max_tris': 60000, 'tex': 1024, 'angle': 40.0, 'keep_normals': False, 'height': None,
       'join': True, 'smooth': False, 'bake_ao': False, 'ao_size': None, 'ao_samples': 24, 'style': None, 'report': None}
inputs = []
i = 0
while i < len(argv):
    k = argv[i]
    nxt = argv[i + 1] if i + 1 < len(argv) else None
    if k == '--out':
        opt['out'] = nxt; i += 2
    elif k == '--max-tris':
        opt['max_tris'] = int(nxt); i += 2
    elif k == '--tex':
        opt['tex'] = {'1k': 1024, '2k': 2048}.get(nxt) or int(nxt); i += 2
    elif k == '--angle':
        opt['angle'] = float(nxt); i += 2
    elif k == '--height':
        opt['height'] = float(nxt); i += 2
    elif k == '--ao-size':
        opt['ao_size'] = int(nxt); i += 2
    elif k == '--ao-samples':
        opt['ao_samples'] = int(nxt); i += 2
    elif k == '--style':
        if nxt != 'toy':
            raise SystemExit(f'blender_cleanup: unknown style {nxt} (only: toy)')
        opt['style'] = nxt; i += 2
    elif k == '--report':
        opt['report'] = nxt; i += 2
    elif k == '--keep-normals':
        opt['keep_normals'] = True; i += 1
    elif k == '--smooth':
        opt['smooth'] = True; i += 1
    elif k == '--no-join':
        opt['join'] = False; i += 1
    elif k == '--bake-ao':
        opt['bake_ao'] = True; i += 1
    elif k.startswith('--'):
        raise SystemExit(f'blender_cleanup: unknown arg {k}')
    else:
        inputs.append(k); i += 1
if not inputs:
    raise SystemExit('blender_cleanup: no input files')
if opt['out'] and len(inputs) > 1:
    raise SystemExit('blender_cleanup: --out takes one input; with several, each is written as <name>.clean.glb')


def log(*a):
    print('blender_cleanup:', *a, flush=True)


class Skip(Exception):
    pass


def src_bytes(path):
    """File size; a .gltf counts its .bin and texture files too."""
    n = os.path.getsize(path)
    if path.lower().endswith('.gltf'):
        try:
            j = json.load(open(path, encoding='utf8'))
            for r in j.get('buffers', []) + j.get('images', []):
                u = r.get('uri', '')
                p = os.path.join(os.path.dirname(path), u.replace('%20', ' '))
                if u and not u.startswith('data:') and os.path.exists(p):
                    n += os.path.getsize(p)
        except Exception:  # noqa: BLE001
            pass
    return n


def tri_count(objs):
    return sum(len(p.vertices) - 2 for o in objs for p in o.data.polygons)


def principled_of(nt):
    return next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)


def mats_of(obj):
    return [s.material for s in obj.material_slots if s.material]


def images_of(mat):
    return [n.image for n in mat.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image] if mat.node_tree else []


def gltf_out(nt):
    return next((n for n in nt.nodes if n.type == 'GROUP' and n.node_tree
                 and n.node_tree.name.startswith(('glTF Material Output', 'glTF Settings'))), None)


def upstream_images(sock):
    out = []

    def walk(n):
        if n.type == 'TEX_IMAGE' and n.image:
            out.append(n)
        for inp in n.inputs:
            for l in inp.links:
                walk(l.from_node)
    for l in sock.links:
        walk(l.from_node)
    return out


# ---------------------------------------------------------------- geometry
def gather_and_join(name):
    scene = bpy.context.scene
    if any(o.type == 'ARMATURE' for o in scene.objects) or bpy.data.actions or \
            any(o.type == 'MESH' and o.data.shape_keys for o in scene.objects):
        raise Skip('rigged / animated / shape keys: cleanup is for static props')
    for o in list(scene.objects):
        if o.type not in ('MESH', 'EMPTY', 'CURVE', 'SURFACE', 'FONT', 'META'):
            bpy.data.objects.remove(o, do_unlink=True)
    geo = [o for o in scene.objects if o.type != 'EMPTY']
    if not geo:
        raise Skip('no meshes in the file')
    bpy.ops.object.select_all(action='DESELECT')
    for o in geo:
        o.hide_set(False)
        o.hide_viewport = False
        o.select_set(True)
    bpy.context.view_layer.objects.active = geo[0]
    bpy.ops.object.make_single_user(object=True, obdata=True, material=False)  # instances -> real copies
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.convert(target='MESH')  # applies modifiers, curves/text -> mesh
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for o in list(scene.objects):
        if o.type != 'MESH':
            bpy.data.objects.remove(o, do_unlink=True)  # empties
    meshes = [o for o in scene.objects if o.type == 'MESH' and len(o.data.polygons)]
    for o in [o for o in scene.objects if o.type == 'MESH' and not len(o.data.polygons)]:
        bpy.data.objects.remove(o, do_unlink=True)  # point clouds / edge-only helpers
    if not meshes:
        raise Skip('no faces in the file')
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if opt['join'] and len(meshes) > 1:
        bpy.ops.object.join()
        meshes = [bpy.context.view_layer.objects.active]
    if len(meshes) == 1:
        meshes[0].name = meshes[0].data.name = name
    return meshes


def mat_signature(m):
    if not m.node_tree:
        return ('flat', tuple(round(c, 4) for c in m.diffuse_color))
    nodes = []
    for n in m.node_tree.nodes:
        vals = []
        for s in n.inputs:
            if not s.is_linked and hasattr(s, 'default_value'):
                v = s.default_value
                vals.append(tuple(round(x, 4) for x in v) if hasattr(v, '__len__') else round(float(v), 4))
        nodes.append((n.type, n.image.name if getattr(n, 'image', None) else '',
                      getattr(n, 'uv_map', ''), getattr(n, 'layer_name', ''), tuple(vals)))
    links = sorted((l.from_node.type, l.from_socket.identifier, l.to_node.type, l.to_socket.identifier)
                   for l in m.node_tree.links)
    return (tuple(sorted(nodes, key=repr)), tuple(links), m.blend_method if hasattr(m, 'blend_method') else '',
            m.use_backface_culling)


def merge_duplicate_materials(objs):
    """Sketchfab exports often carry Material, Material.001 ... with identical node trees: map them onto one."""
    first, merged = {}, 0
    for o in objs:
        for s in o.material_slots:
            if not s.material:
                continue
            sig = mat_signature(s.material)
            keep = first.setdefault(sig, s.material)
            if keep is not s.material:
                s.material = keep
                merged += 1
    for o in objs:
        if not o.material_slots:  # nothing to prune; the op's poll fails on slot-less meshes
            continue
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.material_slot_remove_unused()
    return merged


def bbox(objs):
    vs = [o.matrix_world @ v.co for o in objs for v in o.data.vertices]
    mn = Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs)))
    mx = Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
    return mn, mx


def fix_scale(objs):
    """Real-world metres. --height wins; else only fix sizes that are clearly wrong units."""
    mn, mx = bbox(objs)
    size = mx - mn
    big = max(size)
    k, why = 1.0, ''
    if opt['height']:
        if size.z > 0:
            k, why = opt['height'] / size.z, f'--height {opt["height"]} m'
    elif big > 40:  # a prop over 40 m is an export in cm / mm
        for f, unit in ((0.01, 'cm'), (0.001, 'mm')):
            if big * f <= 40:
                k, why = f, f'looked like {unit} ({big:.0f} units)'
                break
    elif big < 0.02:  # under 2 cm: exported in metres-as-km or with a 0.01 root scale applied twice
        for f in (100.0, 1000.0):
            if big * f >= 0.05:
                k, why = f, f'tiny ({big:.4f} m), x{f:g}'
                break
    if k != 1.0:
        for o in objs:
            o.data.transform(Matrix.Scale(k, 4))
        log(f'scaled x{k:g}: {why}')
    return k


def clean_mesh(o, weld):
    """Weld, dissolve degenerate, delete loose, recalc outward normals on closed islands. Returns stats."""
    me = o.data
    bm = bmesh.new()
    bm.from_mesh(me)
    v0, f0 = len(bm.verts), len(bm.faces)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=weld)
    bmesh.ops.dissolve_degenerate(bm, dist=weld * 0.1, edges=bm.edges[:])
    zero = [f for f in bm.faces if f.calc_area() <= (weld * 0.1) ** 2]
    if zero:
        bmesh.ops.delete(bm, geom=zero, context='FACES_ONLY')
    loose_e = [e for e in bm.edges if not e.link_faces]
    if loose_e:
        bmesh.ops.delete(bm, geom=loose_e, context='EDGES')
    loose_v = [v for v in bm.verts if not v.link_faces]
    if loose_v:
        bmesh.ops.delete(bm, geom=loose_v, context='VERTS')
    bm.normal_update()
    # islands: faces connected through edges
    flipped = 0
    seen = set()
    for f in bm.faces:
        if f.index in seen:
            continue
        bm.faces.ensure_lookup_table()
        isl, stack = [], [f]
        seen.add(f.index)
        while stack:
            g = stack.pop()
            isl.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h.index not in seen:
                        seen.add(h.index)
                        stack.append(h)
        edges = {e for g in isl for e in g.edges}
        boundary = sum(1 for e in edges if len(e.link_faces) == 1)
        if len(isl) < 8 or boundary > 0.1 * len(edges):
            continue  # open card / single-sided panel: its facing is authored, leave it
        before = [g.normal.copy() for g in isl]
        bmesh.ops.recalc_face_normals(bm, faces=isl)
        flipped += sum(1 for g, n in zip(isl, before) if g.normal.dot(n) < 0)
    v1, f1 = len(bm.verts), len(bm.faces)
    bm.to_mesh(me)
    bm.free()
    me.update()
    return {'welded': v0 - v1, 'faces_removed': f0 - f1, 'flipped': flipped}


def decimate(o, max_tris):
    t = tri_count([o])
    if not max_tris or t <= max_tris:
        return
    m = o.modifiers.new('decimate', 'DECIMATE')
    m.decimate_type = 'COLLAPSE'  # interpolates UVs / colours; keeps open borders
    m.ratio = max(0.01, max_tris / t * 0.98)
    m.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier=m.name)


def is_faceted(me):
    """True when every corner normal equals its face normal (flat shading, as glTF split verts or flat faces)."""
    nc, npoly = len(me.loops), len(me.polygons)
    if not nc or not npoly:
        return False
    cn = np.empty(nc * 3, dtype=np.float32)
    me.corner_normals.foreach_get('vector', cn)
    fn = np.empty(npoly * 3, dtype=np.float32)
    me.polygon_normals.foreach_get('vector', fn)
    li = np.empty(npoly, dtype=np.int32)
    me.polygons.foreach_get('loop_total', li)
    per_corner = np.repeat(fn.reshape(-1, 3), li, axis=0)
    return bool(((cn.reshape(-1, 3) * per_corner).sum(axis=1) > 0.995).mean() > 0.98)


def shade(o, flat_src):
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    if opt['keep_normals']:
        return
    if flat_src and not opt['smooth']:  # deliberately faceted low-poly (Polyfork, Kenney): keep every facet
        if o.data.has_custom_normals:
            bpy.ops.mesh.customdata_custom_splitnormals_clear()
        bpy.ops.object.shade_flat()
        return
    if o.data.has_custom_normals:
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(opt['angle']), keep_sharp_edges=False)
    m = o.modifiers.new('wnormal', 'WEIGHTED_NORMAL')
    m.mode = 'FACE_AREA'
    m.weight = 50
    m.keep_sharp = True
    bpy.ops.object.modifier_apply(modifier=m.name)


def origin_bottom_centre(objs):
    mn, mx = bbox(objs)
    off = Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))
    for o in objs:
        o.data.transform(Matrix.Translation(-off))
        o.location = (0, 0, 0)
    return mx - mn


# ---------------------------------------------------------------- materials
def fix_materials(objs):
    for o in objs:
        if not any(s.material for s in o.material_slots):
            m = bpy.data.materials.get('clean_default') or bpy.data.materials.new('clean_default')
            if not m.node_tree:
                m.use_nodes = True
            o.data.materials.clear()
            o.data.materials.append(m)
            if o.data.color_attributes:  # vertex-coloured prop with no material: show the colours
                nt = m.node_tree
                p = principled_of(nt)
                ca = nt.nodes.new('ShaderNodeVertexColor')
                ca.layer_name = o.data.color_attributes[0].name
                nt.links.new(ca.outputs['Color'], p.inputs['Base Color'])
    for mat in {m for o in objs for m in mats_of(o)}:
        if not mat.node_tree:
            mat.use_nodes = True
        nt = mat.node_tree
        if principled_of(nt):
            continue
        # old shaders (Diffuse / Glossy / Emission): image or flat colour -> Principled (as real_normalize.py)
        img = next((n for n in nt.nodes if n.type == 'TEX_IMAGE' and n.image), None)
        dif = next((n for n in nt.nodes if n.type.startswith(('BSDF_', 'EMISSION')) and 'Color' in n.inputs), None)
        outn = next((n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'), None) or nt.nodes.new('ShaderNodeOutputMaterial')
        p = nt.nodes.new('ShaderNodeBsdfPrincipled')
        p.inputs['Roughness'].default_value = 0.7
        if img:
            nt.links.new(img.outputs['Color'], p.inputs['Base Color'])
        elif dif:
            p.inputs['Base Color'].default_value = dif.inputs['Color'].default_value
        nt.links.new(p.outputs['BSDF'], outn.inputs['Surface'])


def prune_nodes(objs):
    """Drop nodes nothing reads (the exporter follows Principled + the glTF output group only)."""
    for mat in {m for o in objs for m in mats_of(o)}:
        nt = mat.node_tree
        used = set()

        def walk(n):
            if n.name in used:
                return
            used.add(n.name)
            for inp in n.inputs:
                for l in inp.links:
                    walk(l.from_node)
        g = gltf_out(nt)
        for n in nt.nodes:
            if n.type == 'OUTPUT_MATERIAL' or (g and n.name == g.name):
                walk(n)
        for n in list(nt.nodes):
            if n.name not in used:
                nt.nodes.remove(n)


def srgb(c):
    return c ** (1 / 2.2)


def lin(c):
    return c ** 2.2


def toy_style(objs):
    """Matte, soft, flatter colours: our low-poly look."""
    done = set()
    for mat in {m for o in objs for m in mats_of(o)}:
        nt = mat.node_tree
        p = principled_of(nt)
        if not p:
            continue
        for name, val in (('Roughness', 0.7), ('Metallic', 0.0), ('Specular IOR Level', 0.35), ('Coat Weight', 0.0),
                          ('Sheen Weight', 0.0), ('Normal', None)):
            s = p.inputs.get(name)
            if s is None:
                continue
            for l in list(s.links):
                nt.links.remove(l)
            if val is not None:
                s.default_value = val
        bc = p.inputs['Base Color']
        if not bc.is_linked:
            c = bc.default_value  # linear: lift toward a soft pastel in sRGB, keep the hue
            soft = [lin(srgb(c[j]) * 0.88 + 0.08) for j in range(3)]
            bc.default_value = (*soft, c[3])
            continue
        for n in upstream_images(bc):
            img = n.image
            if img.name in done or img.size[0] == 0:
                continue
            done.add(img.name)
            w, h = img.size
            px = np.empty(w * h * 4, dtype=np.float32)
            img.pixels.foreach_get(px)
            rgb = px.reshape(-1, 4)[:, :3]
            q = np.unique((rgb[:: max(1, len(rgb) // 20000)] * 31).astype(np.uint8), axis=0)
            if max(w, h) <= 256 or len(q) <= 48:
                continue  # palette / swatch atlas: its colours are already flat
            if max(w, h) > 256:  # blur by downscaling: photo detail -> broad colour regions
                k = 256 / max(w, h)
                img.scale(max(1, round(w * k)), max(1, round(h * k)))
                w, h = img.size
                px = np.empty(w * h * 4, dtype=np.float32)
                img.pixels.foreach_get(px)
            a = px.reshape(-1, 4)
            mean = a[:, :3].mean(axis=0)
            a[:, :3] = np.clip((mean + (a[:, :3] - mean) * 0.6) * 0.9 + 0.07, 0, 1)
            img.pixels.foreach_set(a.ravel())
            img.update()


# ---------------------------------------------------------------- ambient occlusion
def ao_group():
    ng = bpy.data.node_groups.get('glTF Material Output')
    if ng is None:
        ng = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
    if 'Occlusion' not in [s.name for s in ng.interface.items_tree if getattr(s, 'in_out', '') == 'INPUT']:
        ng.interface.new_socket(name='Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    return ng


def bake_ao(o, size, samples, workdir):
    """Bake AO onto a fresh smart-UV map and wire it as the glTF occlusion map. Returns the image, or None."""
    mats = mats_of(o)
    todo = []
    for m in mats:
        g = gltf_out(m.node_tree)
        if g and 'Occlusion' in g.inputs and g.inputs['Occlusion'].is_linked:
            log(f'  ao: {m.name} already has an occlusion map, kept')
        else:
            todo.append(m)
    if not todo:
        return None
    me = o.data
    if len(me.uv_layers) >= 8:
        log('  WARNING ao skipped: 8 UV maps already')
        return None
    prev = me.uv_layers.active_index if me.uv_layers else -1
    uv = me.uv_layers.new(name='AO')
    me.uv_layers.active = uv
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.006, area_weight=0.0, correct_aspect=True)
    bpy.ops.object.mode_set(mode='OBJECT')

    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.render.bake.margin = max(4, size // 128)
    world = scene.world or bpy.data.worlds.new('ao_world')
    scene.world = world
    mn, mx = bbox([o])
    span = max(mx - mn)
    world.light_settings.distance = 0.35 * span  # AO reach: contact + creases, not whole-object darkening
    bpy.ops.mesh.primitive_plane_add(size=span * 6, location=(0, 0, -span * 1e-4))  # temporary floor
    floor = bpy.context.active_object

    img = bpy.data.images.new(o.name + '_ao', size, size, alpha=False)
    img.colorspace_settings.name = 'Non-Color'
    added = []
    for m in mats:  # every slot needs an active image node for the bake; only `todo` keeps it afterwards
        nt = m.node_tree
        n = nt.nodes.new('ShaderNodeTexImage')
        n.image = img
        n.interpolation = 'Linear'
        uvn = nt.nodes.new('ShaderNodeUVMap')
        uvn.uv_map = 'AO'
        nt.links.new(uvn.outputs['UV'], n.inputs['Vector'])
        for x in nt.nodes:
            x.select = False
        n.select = True
        nt.nodes.active = n
        added.append((m, n, uvn))
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    try:
        bpy.ops.object.bake(type='AO', margin=scene.render.bake.margin, use_clear=True, target='IMAGE_TEXTURES')
        ok = True
    except Exception as e:  # noqa: BLE001
        log(f'  WARNING ao bake failed ({e}), skipped')
        ok = False
    bpy.data.objects.remove(floor, do_unlink=True)
    if ok:
        # light 3x3 box blur: low-sample AO is grainy; blur stays inside islands thanks to the bake margin
        w, h = img.size
        px = np.empty(w * h * 4, dtype=np.float32)
        img.pixels.foreach_get(px)
        a = px.reshape(h, w, 4)
        v = a[:, :, 0]
        pad = np.pad(v, 1, mode='edge')
        v = sum(pad[dy:dy + h, dx:dx + w] for dy in range(3) for dx in range(3)) / 9.0
        v = np.clip(v * 0.85 + 0.15, 0, 1)  # never fully black: three.js multiplies it into ambient + env only
        a[:, :, 0] = a[:, :, 1] = a[:, :, 2] = v
        a[:, :, 3] = 1
        img.pixels.foreach_set(a.ravel())
        os.makedirs(workdir, exist_ok=True)
        path = os.path.join(workdir, re.sub(r'[^A-Za-z0-9_.-]+', '_', img.name) + '.jpg')
        img.filepath_raw = path
        img.file_format = 'JPEG'
        img.save(filepath=path, quality=85)
        new = bpy.data.images.load(path)
        new.colorspace_settings.name = 'Non-Color'
        img.user_remap(new)
        new.name = img.name
        img = new
    ng = ao_group() if ok else None
    for m, n, uvn in added:
        nt = m.node_tree
        if not ok or m not in todo:
            nt.nodes.remove(n)
            nt.nodes.remove(uvn)
            continue
        g = gltf_out(nt)
        if g is None:
            g = nt.nodes.new('ShaderNodeGroup')
            g.node_tree = ng
        sep = nt.nodes.new('ShaderNodeSeparateColor')
        nt.links.new(n.outputs['Color'], sep.inputs['Color'])
        nt.links.new(sep.outputs['Red'], g.inputs['Occlusion'])
    if not ok:
        me.uv_layers.remove(me.uv_layers['AO'])
    if prev >= 0:
        me.uv_layers.active_index = prev
    return img if ok else None


# ---------------------------------------------------------------- textures
def textures(objs, tex, workdir):
    os.makedirs(workdir, exist_ok=True)
    mats = {m for o in objs for m in mats_of(o)}
    alpha_imgs = set()
    for mat in mats:
        p = principled_of(mat.node_tree)
        if p and p.inputs['Alpha'].is_linked:
            alpha_imgs |= {n.image.name for n in upstream_images(p.inputs['Alpha'])}
    rep = []
    used = {img for m in mats for img in images_of(m)}
    for img in sorted(used, key=lambda x: x.name):
        w, h = img.size
        if w == 0 or h == 0:
            log(f'  WARNING texture {img.name} could not be loaded, dropped')
            for m in mats:
                for n in [n for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image == img]:
                    m.node_tree.nodes.remove(n)
            continue
        if max(w, h) > tex:
            k = tex / max(w, h)
            img.scale(max(1, round(w * k)), max(1, round(h * k)))
        png = img.name in alpha_imgs
        srcpath = bpy.path.abspath(img.filepath) if img.source == 'FILE' else ''
        srcsize = len(img.packed_file.data) if img.packed_file else (
            os.path.getsize(srcpath) if srcpath and os.path.exists(srcpath) else 0)
        srcext = os.path.splitext(srcpath)[1].lower()
        light = srcsize > 0 and (png or srcsize < 0.45 * w * h)
        fmt = 'png' if png else 'jpg'
        if not img.is_dirty and max(w, h) <= tex and light and srcext in (('.png',) if png else ('.jpg', '.jpeg')):
            rep.append({'name': img.name, 'px': max(img.size), 'fmt': fmt, 'kept': True})
            continue
        base = re.sub(r'[^A-Za-z0-9_.-]+', '_', os.path.splitext(img.name)[0])
        out = os.path.join(workdir, base + '.' + fmt)
        cs = img.colorspace_settings.name
        img.filepath_raw = out
        img.file_format = 'PNG' if png else 'JPEG'
        img.save(filepath=out, quality=85)
        new = bpy.data.images.load(out)  # glTF importer packs images; the exporter embeds packed bytes as-is
        new.colorspace_settings.name = cs
        new.alpha_mode = img.alpha_mode
        img.user_remap(new)
        new.name = img.name
        rep.append({'name': img.name, 'px': max(new.size), 'fmt': fmt})
    return rep


# ---------------------------------------------------------------- one file
def clean(src, dest):
    t0 = time.time()
    name = re.sub(r'\.clean$', '', os.path.splitext(os.path.basename(dest))[0])
    work = dest + '.work'
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ext = os.path.splitext(src)[1].lower()
    if ext in ('.glb', '.gltf'):
        bpy.ops.import_scene.gltf(filepath=src)
    elif ext == '.obj':
        bpy.ops.wm.obj_import(filepath=src)
    elif ext == '.fbx':
        bpy.ops.import_scene.fbx(filepath=src)
    else:
        raise Skip(f'unsupported input {ext}')
    bytes_in = src_bytes(src)
    objs_in = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    tris_in = tri_count(objs_in)
    tex_in = len({i for o in objs_in for m in mats_of(o) for i in images_of(m)})

    objs = gather_and_join(name)
    flat_src = all(is_faceted(o.data) for o in objs)  # faceted on purpose (low-poly packs): keep it
    merged = merge_duplicate_materials(objs)
    k = fix_scale(objs)
    mn, mx = bbox(objs)
    weld = max(1e-6, 1e-4 * max(mx - mn))
    st = {'welded': 0, 'faces_removed': 0, 'flipped': 0}
    for o in objs:
        for kk, v in clean_mesh(o, weld).items():
            st[kk] += v
    tris_mid = tri_count(objs)
    budget = opt['max_tris']
    for o in objs:  # split the budget by share when objects stay separate
        decimate(o, round(budget * tri_count([o]) / max(1, tris_mid)) if budget else 0)
    for o in objs:
        shade(o, flat_src)
    size = origin_bottom_centre(objs)
    fix_materials(objs)
    if opt['style'] == 'toy':
        toy_style(objs)
    ao = []
    if opt['bake_ao']:
        for o in objs:
            px_ao = opt['ao_size'] or (512 if tri_count([o]) < 5000 else 1024)  # small props: 512 px is plenty
            img = bake_ao(o, px_ao, opt['ao_samples'], work)
            if img:
                ao.append(img.name)
    prune_nodes(objs)
    tex = textures(objs, opt['tex'], work)
    for m in list(bpy.data.materials):
        if m.users == 0:
            bpy.data.materials.remove(m)
    bpy.data.orphans_purge(do_local_ids=True, do_linked_ids=True, do_recursive=True)

    has_vcol = any(o.data.color_attributes for o in objs)
    tmp = dest + '.tmp.glb'
    kw = dict(filepath=tmp, export_format='GLB', export_yup=True, export_apply=True, use_selection=False,
              export_animations=False, export_image_format='JPEG', export_cameras=False, export_lights=False,
              export_texcoords=True, export_normals=True, export_image_quality=85, export_jpeg_quality=85)
    if has_vcol:
        kw['export_vertex_color'] = 'ACTIVE'  # Polyfork & co. colour by vertex: keep COLOR_0
    try:
        bpy.ops.export_scene.gltf(**kw, export_extras=False)
    except TypeError:
        kw.pop('export_vertex_color', None)
        bpy.ops.export_scene.gltf(**kw)
    with open(tmp, 'rb') as f:
        if f.read(4) != b'glTF':
            raise RuntimeError('export did not write a GLB')
    os.replace(tmp, dest)
    rep = {'file': src, 'out': dest, 'tris_in': tris_in, 'tris': tri_count(objs), 'bytes_in': bytes_in,
           'bytes': os.path.getsize(dest), 'tex_in': tex_in, 'textures': tex, 'ao': bool(ao),
           'style': opt['style'], 'scale': k, 'size_m': [round(size.x, 3), round(size.z, 3), round(size.y, 3)],
           'objects': len(objs), 'materials': len({m for o in objs for m in mats_of(o)}), 'merged_materials': merged,
           **st, 'seconds': round(time.time() - t0, 1)}
    px = sorted({t['px'] for t in tex})
    print(f"CLEAN {os.path.basename(src)} -> {os.path.basename(dest)}: tris {tris_in:,}->{rep['tris']:,}, "
          f"textures {tex_in}->{len(tex)}" + (f" @{'/'.join(map(str, px))}px" if px else '')
          + f", {bytes_in / 1048576:.2f}->{rep['bytes'] / 1048576:.2f} MB, {rep['size_m'][1]:.2f} m tall"
          + (f", x{k:g} scale" if k != 1 else '') + (', AO' if ao else '') + (', toy' if opt['style'] else '')
          + f", welded {st['welded']:,} verts, flipped {st['flipped']:,} faces, {rep['seconds']}s", flush=True)
    return rep


reports, failed = [], 0
for src in inputs:
    src = os.path.abspath(src)
    base, _ = os.path.splitext(src)
    dest = os.path.abspath(opt['out']) if opt['out'] else re.sub(r'\.clean$', '', base) + '.clean.glb'
    if os.path.abspath(dest) == src:
        print(f'FAIL {src}: output would overwrite the input; pass --out NEW.glb', flush=True)
        failed += 1
        continue
    try:
        reports.append(clean(src, dest))
    except Skip as e:
        print(f'SKIP {os.path.basename(src)}: {e}', flush=True)
        reports.append({'file': src, 'skipped': str(e)})
    except Exception as e:  # noqa: BLE001
        print(f'FAIL {os.path.basename(src)}: {e}', flush=True)
        reports.append({'file': src, 'error': str(e)})
        failed += 1
        if os.path.exists(dest + '.tmp.glb'):
            os.remove(dest + '.tmp.glb')
    finally:
        if os.path.isdir(dest + '.work'):
            for f in os.listdir(dest + '.work'):
                os.remove(os.path.join(dest + '.work', f))
            os.rmdir(dest + '.work')
if opt['report']:
    with open(opt['report'], 'w') as f:
        json.dump(reports, f)
sys.exit(1 if failed else 0)
