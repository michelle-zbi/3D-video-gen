"""Convert FBX / OBJ / .blend models to GLB with Blender (headless, no browser). Keeps FBX animations as glTF clips.

    blender -b --factory-startup -P reelkit/tools/blender_to_glb.py -- OUT_DIR [--tex TEX_DIR] FILE.fbx [FILE.obj FILE.blend ...]

Each input becomes OUT_DIR/<basename>.glb. Missing textures are looked up by file name in --tex.
Used by the Quaternius FBX/OBJ pack imports (see assets/LICENSES.md); then list the pack with reelkit/tools/catalog_entries.mjs.
"""
import os
import sys

import bpy

argv = sys.argv[sys.argv.index('--') + 1:]
out = argv.pop(0)
tex = None
if argv and argv[0] == '--tex':
    argv.pop(0)
    tex = argv.pop(0)
os.makedirs(out, exist_ok=True)
ok = fail = 0
for f in argv:
    name = os.path.splitext(os.path.basename(f))[0]
    dest = os.path.join(out, name + '.glb')
    try:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        if f.lower().endswith('.blend'):  # the pack's own .blend keeps its texture links
            bpy.ops.wm.open_mainfile(filepath=f)
        elif f.lower().endswith('.fbx'):
            bpy.ops.import_scene.fbx(filepath=f)
        else:
            bpy.ops.wm.obj_import(filepath=f)
        if tex:
            for img in bpy.data.images:
                if img.filepath and not os.path.exists(bpy.path.abspath(img.filepath)):
                    cand = os.path.join(tex, os.path.basename(img.filepath.replace('\\', '/')))
                    if os.path.exists(cand):
                        img.filepath = cand
                        img.reload()
        # old packs shade with Diffuse/Glossy BSDF, which the glTF exporter ignores: rewire image -> Principled base colour
        for m in bpy.data.materials:
            nt = m.node_tree if m.use_nodes else None
            if not nt or any(n.type == 'BSDF_PRINCIPLED' for n in nt.nodes):
                continue
            img = next((n for n in nt.nodes if n.type == 'TEX_IMAGE' and n.image), None)
            # the shader feeding the output (Diffuse, Glossy, Emission...) holds the flat colour
            dif = next((n for n in nt.nodes if n.type.startswith(('BSDF_', 'EMISSION')) and 'Color' in n.inputs
                        and any(l.to_node.type == 'OUTPUT_MATERIAL' for o in n.outputs for l in o.links)), None)
            outn = next((n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'), None)
            if not (img or dif) or not outn:
                continue
            p = nt.nodes.new('ShaderNodeBsdfPrincipled')
            p.inputs['Roughness'].default_value = 0.8
            if img:
                nt.links.new(img.outputs['Color'], p.inputs['Base Color'])
            else:  # flat colour from that shader
                p.inputs['Base Color'].default_value = dif.inputs['Color'].default_value
            nt.links.new(p.outputs['BSDF'], outn.inputs['Surface'])
        has_anim = bool(bpy.data.actions)
        bpy.ops.export_scene.gltf(filepath=dest, export_format='GLB', export_animations=has_anim,
                                  export_apply=True, export_yup=True)
        ok += 1
    except Exception as e:  # noqa: BLE001
        fail += 1
        print('FAIL', f, e)
print(f'blender_to_glb: {ok} ok, {fail} failed -> {out}')
