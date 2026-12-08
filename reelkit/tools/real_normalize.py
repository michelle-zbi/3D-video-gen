"""Normalise one downloaded realistic (scanned / PBR) model into a clean, small GLB. Headless Blender, no browser.

    blender -b --factory-startup -P reelkit/tools/real_normalize.py -- IN_FILE OUT.glb [--tex 1024] [--max-tris 60000]
            [--search-dir DIR] [--loose TEX ...] [--work TMPDIR] [--report report.json]

IN_FILE: .gltf / .glb / .obj / .fbx / .blend.
Steps: import -> make single-user, apply modifiers + transforms, drop non-mesh objects -> join into one mesh ->
decimate (collapse) if over --max-tris -> rebuild non-Principled materials as Principled (image -> base colour) ->
loose textures (an OBJ with no .mtl, like the OGA pumpkin) wired by file name: color/albedo/diff -> Base Color (sRGB),
rough -> Roughness, metal -> Metallic, normal/nor -> Normal Map (Non-Color) -> every texture downscaled to --tex px and
re-saved as JPEG (PNG only when it feeds an Alpha input) -> origin at bottom centre -> GLB, +Y up.
--search-dir: missing texture files are looked up by base name anywhere under DIR (zips with odd paths).
--report: writes {tris, bytes, bbox, textures} as JSON for the caller.
"""
import json
import os
import re
import sys

import bpy
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index('--') + 1:]
src, dest = argv[0], argv[1]
opt = {'tex': 1024, 'max_tris': 60000, 'search_dir': None, 'loose': [], 'report': None, 'work': None}
i = 2
while i < len(argv):
    k = argv[i]
    if k == '--tex':
        opt['tex'] = int(argv[i + 1]); i += 2
    elif k == '--max-tris':
        opt['max_tris'] = int(argv[i + 1]); i += 2
    elif k == '--search-dir':
        opt['search_dir'] = argv[i + 1]; i += 2
    elif k == '--work':
        opt['work'] = argv[i + 1]; i += 2
    elif k == '--report':
        opt['report'] = argv[i + 1]; i += 2
    elif k == '--loose':
        i += 1
        while i < len(argv) and not argv[i].startswith('--'):
            opt['loose'].append(argv[i]); i += 1
    else:
        raise SystemExit(f'real_normalize: unknown arg {k}')

TEXDIR = opt['work'] or os.path.join(os.path.dirname(os.path.abspath(dest)), '.tex_tmp')  # re-encoded textures


def log(*a):
    print('real_normalize:', *a, flush=True)


# ---------- import ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
ext = os.path.splitext(src)[1].lower()
if ext in ('.gltf', '.glb'):
    bpy.ops.import_scene.gltf(filepath=src)
elif ext == '.obj':
    bpy.ops.wm.obj_import(filepath=src)
elif ext == '.fbx':
    bpy.ops.import_scene.fbx(filepath=src)
elif ext == '.blend':
    bpy.ops.wm.open_mainfile(filepath=src)
else:
    raise SystemExit(f'real_normalize: unsupported input {ext}')

# missing textures: find by base name under --search-dir
if opt['search_dir']:
    index = {}
    for root, _, files in os.walk(opt['search_dir']):
        for f in files:
            index.setdefault(f.lower(), os.path.join(root, f))
    for img in bpy.data.images:
        if img.source == 'FILE' and img.filepath and not os.path.exists(bpy.path.abspath(img.filepath)):
            cand = index.get(os.path.basename(img.filepath.replace('\\', '/')).lower())
            if cand:
                img.filepath = cand
                img.reload()

# ---------- geometry: one mesh, transforms + modifiers applied ----------
scene = bpy.context.scene
for o in list(scene.objects):
    if o.type not in ('MESH', 'EMPTY'):
        bpy.data.objects.remove(o, do_unlink=True)
meshes = [o for o in scene.objects if o.type == 'MESH']
if not meshes:
    raise SystemExit('real_normalize: no meshes in the file')
bpy.ops.object.select_all(action='DESELECT')
for o in meshes:
    o.hide_set(False)
    o.hide_viewport = False
    o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.make_single_user(object=True, obdata=True, material=False)
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.convert(target='MESH')  # applies modifiers
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for o in list(scene.objects):
    if o.type != 'MESH':
        bpy.data.objects.remove(o, do_unlink=True)
meshes = [o for o in scene.objects if o.type == 'MESH']
bpy.ops.object.select_all(action='DESELECT')
for o in meshes:
    o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
if len(meshes) > 1:
    bpy.ops.object.join()
obj = bpy.context.view_layer.objects.active
obj.name = os.path.splitext(os.path.basename(dest))[0]


def tri_count(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


tris_in = tri_count(obj)
if opt['max_tris'] and tris_in > opt['max_tris']:
    m = obj.modifiers.new('decimate', 'DECIMATE')
    m.decimate_type = 'COLLAPSE'
    m.ratio = max(0.01, opt['max_tris'] / tris_in * 0.98)
    m.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=m.name)
    log(f'decimated {tris_in} -> {tri_count(obj)} tris')

# ---------- materials ----------
def principled_of(nt):
    return next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)


for mat in [s.material for s in obj.material_slots if s.material]:
    if not mat.use_nodes:
        mat.use_nodes = True
    nt = mat.node_tree
    if principled_of(nt):
        continue
    # old shaders (Diffuse / Glossy / Emission): image or flat colour -> Principled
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

ROLE = [('normal', r'(normal|_nor(_gl|_dx)?\b|_nor_|_n\b|nrm)'), ('rough', r'rough'), ('metal', r'metal'),
        ('color', r'(color|colour|albedo|diff|base|_col\b|_c\b)')]


def role_of(path):
    b = os.path.splitext(os.path.basename(path))[0].lower()
    for r, rx in ROLE:
        if re.search(rx, b):
            return r
    return None


if opt['loose']:
    loose = {}
    for f in opt['loose']:
        r = role_of(f)
        if r and r not in loose:
            loose[r] = f
    if not obj.material_slots or not any(s.material for s in obj.material_slots):
        obj.data.materials.clear()
        obj.data.materials.append(bpy.data.materials.new(obj.name))
    for mat in [s.material for s in obj.material_slots if s.material]:
        mat.use_nodes = True
        nt = mat.node_tree
        p = principled_of(nt)
        if p is None:
            p = nt.nodes.new('ShaderNodeBsdfPrincipled')
            outn = next((n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'), None) or nt.nodes.new('ShaderNodeOutputMaterial')
            nt.links.new(p.outputs['BSDF'], outn.inputs['Surface'])
        if any(n.type == 'TEX_IMAGE' and n.image for n in nt.nodes):
            continue  # the file already wires its own textures

        def tex(path, cs):
            n = nt.nodes.new('ShaderNodeTexImage')
            n.image = bpy.data.images.load(path, check_existing=True)
            n.image.colorspace_settings.name = cs
            return n
        if 'color' in loose:
            nt.links.new(tex(loose['color'], 'sRGB').outputs['Color'], p.inputs['Base Color'])
        if 'rough' in loose:
            nt.links.new(tex(loose['rough'], 'Non-Color').outputs['Color'], p.inputs['Roughness'])
        if 'metal' in loose:
            nt.links.new(tex(loose['metal'], 'Non-Color').outputs['Color'], p.inputs['Metallic'])
        if 'normal' in loose:
            nm = nt.nodes.new('ShaderNodeNormalMap')
            nt.links.new(tex(loose['normal'], 'Non-Color').outputs['Color'], nm.inputs['Color'])
            nt.links.new(nm.outputs['Normal'], p.inputs['Normal'])
    log('loose textures wired:', {k: os.path.basename(v) for k, v in loose.items()})

# drop material nodes the glTF exporter can't use (keeps the tree small; exporter only reads Principled anyway)
for mat in [s.material for s in obj.material_slots if s.material]:
    nt = mat.node_tree
    used = set()
    outn = [n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL']

    def walk(n):
        if n.name in used:
            return
        used.add(n.name)
        for inp in n.inputs:
            for l in inp.links:
                walk(l.from_node)
    for n in outn:
        walk(n)
    for n in list(nt.nodes):
        if n.name not in used:
            nt.nodes.remove(n)

# ---------- textures: downscale + re-encode ----------
os.makedirs(TEXDIR, exist_ok=True)
alpha_imgs = set()
for mat in [s.material for s in obj.material_slots if s.material]:
    p = principled_of(mat.node_tree)
    if p and p.inputs['Alpha'].is_linked:
        def up(n):
            if n.type == 'TEX_IMAGE' and n.image:
                alpha_imgs.add(n.image.name)
            for inp in n.inputs:
                for l in inp.links:
                    up(l.from_node)
        for l in p.inputs['Alpha'].links:
            up(l.from_node)

tex_report = []
used_imgs = {n.image for s in obj.material_slots if s.material for n in s.material.node_tree.nodes
             if n.type == 'TEX_IMAGE' and n.image}
for img in used_imgs:
    w, h = img.size
    if w == 0 or h == 0:
        log(f'WARNING texture {img.name} could not be loaded, dropped')
        continue
    sz = opt['tex']
    if max(w, h) > sz:
        k = sz / max(w, h)
        img.scale(max(1, round(w * k)), max(1, round(h * k)))
    png = img.name in alpha_imgs
    srcpath = bpy.path.abspath(img.filepath) if img.source == 'FILE' else ''
    srcsize = len(img.packed_file.data) if img.packed_file else (os.path.getsize(srcpath) if os.path.exists(srcpath) else 0)
    srcext = os.path.splitext(srcpath)[1].lower()
    light = srcsize > 0 and (png or srcsize < 0.45 * w * h)  # heavy JPEGs get re-encoded
    if max(w, h) <= sz and light and srcext in (('.png',) if png else ('.jpg', '.jpeg')):
        # already small enough and in the right format: keep the original bytes (no generation loss)
        tex_report.append({'name': img.name, 'from': [w, h], 'to': [w, h], 'format': 'png' if png else 'jpeg',
                           'colorspace': img.colorspace_settings.name, 'kept': True})
        continue
    base = re.sub(r'[^A-Za-z0-9_.-]+', '_', os.path.splitext(img.name)[0])
    out = os.path.join(TEXDIR, base + ('.png' if png else '.jpg'))
    cs = img.colorspace_settings.name
    img.filepath_raw = out
    img.file_format = 'PNG' if png else 'JPEG'
    try:
        img.save(filepath=out, quality=85)
    except TypeError:  # older API without kwargs
        img.save()
    # the glTF importer packs images and the exporter embeds packed bytes as-is: swap in the re-saved file
    new = bpy.data.images.load(out)
    new.colorspace_settings.name = cs
    new.alpha_mode = img.alpha_mode
    img.user_remap(new)
    new.name = img.name
    tex_report.append({'name': img.name, 'from': [w, h], 'to': list(img.size), 'format': 'png' if png else 'jpeg',
                       'colorspace': cs})

# ---------- origin at bottom centre (Blender Z up; glTF +Y up on export) ----------
bb = [obj.matrix_world @ Vector(c) for c in obj.bound_box]
mn = Vector((min(v.x for v in bb), min(v.y for v in bb), min(v.z for v in bb)))
mx = Vector((max(v.x for v in bb), max(v.y for v in bb), max(v.z for v in bb)))
off = Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))
obj.data.transform(Matrix.Translation(-off))
obj.location = (0, 0, 0)

# ---------- export ----------
os.makedirs(os.path.dirname(os.path.abspath(dest)), exist_ok=True)
# images the exporter has to build itself (packed metallic-roughness) come out as PNG under AUTO: force JPEG unless
# a texture needs alpha
kw = dict(filepath=dest, export_format='GLB', export_yup=True, export_apply=True, use_selection=False,
          export_animations=False, export_image_format='JPEG', export_cameras=False,
          export_lights=False, export_image_quality=85, export_jpeg_quality=85)
try:
    bpy.ops.export_scene.gltf(**kw, export_extras=False)
except TypeError:
    bpy.ops.export_scene.gltf(**kw)

for f in os.listdir(TEXDIR):
    os.remove(os.path.join(TEXDIR, f))
os.rmdir(TEXDIR)

rep = {'tris_in': tris_in, 'tris': tri_count(obj), 'bytes': os.path.getsize(dest),
       'size_m': [round(mx.x - mn.x, 4), round(mx.z - mn.z, 4), round(mx.y - mn.y, 4)],  # x, y(up), z
       'materials': len(obj.material_slots), 'textures': tex_report}
log(json.dumps(rep))
if opt['report']:
    with open(opt['report'], 'w') as f:
        json.dump(rep, f)
