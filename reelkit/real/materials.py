"""Cycles materials for the realistic renderer. A three.js material arrives as a dict (extract.js); its `real` tag picks how the
surface is built. Texture coordinates for the procedural parts are object space, in reel units (3.4 = 1 metre).

Tags: wood floorboards brick plaster paint tile marble concrete metal metal_dark ceramic glass glass_thin paper cardboard plastic
rubber leaf terracotta pastry beans chalk fabric toy_skin toy_hair bulb backdrop grass mirror screen led. No tag = moulded plastic toy.
"""
import bpy

# tag: roughness, specular, coat, sheen, micro-bump (scale, strength), smudge (how much the roughness varies)
LOOK = {
    'wood': dict(r=.42, coat=.18, bump=(9, .06), smudge=.25),
    'floorboards': dict(r=.4, coat=.12, bump=(14, .05), smudge=.35, relief=.12),
    'brick': dict(r=.92, bump=(16, .35), relief=.9),
    'plaster': dict(r=.93, bump=(7, .12)),
    'paint': dict(r=.38, bump=(18, .05), smudge=.2),
    'tile': dict(r=.12, coat=.4, smudge=.2),
    'marble': dict(r=.16, coat=.3, smudge=.15, veins=True),
    'concrete': dict(r=.85, bump=(10, .2), smudge=.2),
    'metal': dict(r=.24, smudge=.35, metal=1.),
    'metal_dark': dict(r=.42, smudge=.25, bump=(60, .03)),
    'ceramic': dict(r=.14, coat=.5, smudge=.1),
    'paper': dict(r=.72, bump=(55, .05), sss=.04),
    'cardboard': dict(r=.9, bump=(40, .16), flutes=True),
    'plastic': dict(r=.36, bump=(80, .03), smudge=.25),
    'rubber': dict(r=.8, bump=(50, .06)),
    'leaf': dict(r=.42, sss=.1, bump=(10, .15), vary=.35),
    'terracotta': dict(r=.88, bump=(20, .2), vary=.2),
    'pastry': dict(r=.42, coat=.25, bump=(18, .5), vary=.6, sss=.1),
    'beans': dict(r=.3, bump=(14, 1.), vary=.6),
    'chalk': dict(r=.9, bump=(20, .05), dust=True),
    'fabric': dict(r=.92, sheen=.45, bump=(45, .28), vary=.16),
    'toy_skin': dict(r=.36, sss=.12, coat=.12, bump=(70, .025), smudge=.22),
    'toy_hair': dict(r=.42, coat=.1, bump=(30, .05), smudge=.2),
    'grass': dict(r=.6, sss=.08, vary=.3),
    'mirror': dict(r=.02, metal=1.),
    'led': dict(r=.3),
    None: dict(r=None, bump=(70, .03), smudge=.2),
}


class Mats:
    def __init__(self, job):
        self.job, self.imgs = job, {}

    def image(self, t, data=False):
        k = (t['id'], data)
        if k not in self.imgs:
            im = bpy.data.images.load(f"{self.job}/tex/{t['id']}.png", check_existing=False)
            im.colorspace_settings.name = 'Non-Color' if data or not t['srgb'] else 'sRGB'
            self.imgs[k] = im
        return self.imgs[k]

    def build(self, name, d):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        N, K = m.node_tree.nodes, m.node_tree.links
        N.clear()
        new = lambda t, **kw: self._new(N, K, t, **kw)
        out = N.new('ShaderNodeOutputMaterial')
        tag = d['real']
        col = (*(d['color'] or [1, 1, 1]), 1)

        def tex(t, data=False):
            uv = N.new('ShaderNodeUVMap')
            e = t['m']  # three's 3x3 uv matrix, column major: u' = e0 u + e3 v + e6
            sep = new('ShaderNodeSeparateXYZ', Vector=uv.outputs[0])
            ax = []
            for a, b, c in ((e[0], e[3], e[6]), (e[1], e[4], e[7])):
                p = new('ShaderNodeMath', op='MULTIPLY', i0=sep.outputs[0], i1=a)
                q = new('ShaderNodeMath', op='MULTIPLY_ADD', i0=sep.outputs[1], i1=b, i2=c)
                ax.append(new('ShaderNodeMath', op='ADD', i0=p.outputs[0], i1=q.outputs[0]))
            vec = new('ShaderNodeCombineXYZ', X=ax[0].outputs[0], Y=ax[1].outputs[0])
            n = new('ShaderNodeTexImage', Vector=vec.outputs[0])
            n.image = self.image(t, data)
            n.extension = 'EXTEND' if t['clamp'] else 'REPEAT'
            return n

        def mul(a, b):
            n = N.new('ShaderNodeMix')
            n.data_type, n.blend_type = 'RGBA', 'MULTIPLY'
            n.inputs[0].default_value = 1
            for s, v in ((n.inputs[6], a), (n.inputs[7], b)):
                if isinstance(v, bpy.types.NodeSocket):
                    K.new(v, s)
                else:
                    s.default_value = v
            return n.outputs[2]

        base, alpha = col, None
        if d['map']:
            t = tex(d['map'])
            base = mul(t.outputs[0], col)
            if d['transparent'] or d['alphaTest']:
                alpha = t.outputs[1]
        if d['vcol']:
            a = N.new('ShaderNodeVertexColor')
            a.layer_name = 'col'
            base = mul(a.outputs[0], base)
        if d['alphaMap']:
            alpha = tex(d['alphaMap'], True).outputs[0]

        # unlit materials and light sources
        if d['type'] == 'MeshBasicMaterial' or tag in ('bulb', 'backdrop'):
            e = N.new('ShaderNodeEmission')
            if tag == 'bulb':
                base, k = (*(d['emissive'] or col[:3]), 1), 14 * max(.2, d['emissiveK'] / 3)
            else:
                k = {'backdrop': 2.4, 'screen': 1.6}.get(tag, 1)
            self._set(K, e.inputs[0], base)
            e.inputs[1].default_value = k
            sh = e.outputs[0]
            if alpha or d['opacity'] < 1 or d['additive']:
                sh = self._fade(N, K, sh, alpha, d['opacity'])
            K.new(sh, out.inputs[0])
            return m

        if tag in ('glass', 'glass_thin') or d['transmission'] > .3:
            g = N.new('ShaderNodeBsdfPrincipled')
            self._set(K, g.inputs['Base Color'], base)
            g.inputs['Roughness'].default_value = min(d['rough'], .08)
            if tag == 'glass_thin':  # a flat pane: see-through plus a mirror reflection, no caustics noise
                tr, gl, mx, fr = (N.new(x) for x in ('ShaderNodeBsdfTransparent', 'ShaderNodeBsdfGlossy', 'ShaderNodeMixShader', 'ShaderNodeFresnel'))
                gl.inputs['Roughness'].default_value = .02
                K.new(fr.outputs[0], mx.inputs[0]); K.new(tr.outputs[0], mx.inputs[1]); K.new(gl.outputs[0], mx.inputs[2])
                K.new(mx.outputs[0], out.inputs[0])
            else:
                g.inputs['Transmission Weight'].default_value = 1
                K.new(g.outputs[0], out.inputs[0])
            return m

        L = LOOK.get(tag, LOOK[None])
        b = N.new('ShaderNodeBsdfPrincipled')
        co = N.new('ShaderNodeTexCoord').outputs['Object']
        noise = lambda s, det=4, dist=0: new('ShaderNodeTexNoise', Vector=co, Scale=s, Detail=det, Distortion=dist).outputs[0]

        if tag == 'wood':  # long grain: noise squeezed along one axis, used for colour, roughness and relief
            mp = N.new('ShaderNodeMapping')
            K.new(co, mp.inputs[0])
            mp.inputs['Scale'].default_value = (.55, 9, 9)
            g1 = new('ShaderNodeTexNoise', Vector=mp.outputs[0], Scale=1.6, Detail=8, Distortion=.6)
            r = self._ramp(N, K, g1.outputs[0], .3, .72, .5, 1.25)
            base = mul(base, r)
            grain = g1.outputs[0]
        elif L.get('vary'):
            base = mul(base, self._ramp(N, K, noise(2.2, 5), .3, .7, 1 - L['vary'], 1 + L['vary'] * .6))
        if L.get('veins'):
            v = new('ShaderNodeTexNoise', Vector=co, Scale=.7, Detail=9, Distortion=2.2)
            base = mul(base, self._ramp(N, K, v.outputs[0], .48, .53, .72, 1))
        if L.get('dust'):
            n = N.new('ShaderNodeMix')
            n.data_type = 'RGBA'
            K.new(self._ramp(N, K, noise(1.3, 6, 1), .35, .8, 0, .16), n.inputs[0])
            self._set(K, n.inputs[6], base)
            n.inputs[7].default_value = (.7, .7, .66, 1)
            base = n.outputs[2]
        self._set(K, b.inputs['Base Color'], base)

        # roughness: the tag's value (else three's), varied by smudges; a roughness map wins
        r0 = L['r'] if L['r'] is not None else max(.22, d['rough'] * .62)
        if d['roughMap']:
            K.new(tex(d['roughMap'], True).outputs[0], b.inputs['Roughness'])
        elif L.get('smudge'):
            K.new(self._ramp(N, K, noise(1.7, 7, .8), .3, .7, r0 * (1 - L['smudge']), min(1, r0 * (1 + L['smudge']))), b.inputs['Roughness'])
        else:
            b.inputs['Roughness'].default_value = r0
        b.inputs['Metallic'].default_value = L.get('metal', d['metal'] if tag != 'metal_dark' else .3)
        b.inputs['Coat Weight'].default_value = max(L.get('coat', 0), d['coat'])
        b.inputs['Coat Roughness'].default_value = .12
        b.inputs['Sheen Weight'].default_value = max(L.get('sheen', 0), d['sheen'])
        if L.get('sss'):
            b.inputs['Subsurface Weight'].default_value = L['sss']
            b.inputs['Subsurface Radius'].default_value = (1, .45, .25)
            b.inputs['Subsurface Scale'].default_value = .02

        # relief: three's normal map, then fine bump, then relief read from the picture itself (mortar, board gaps)
        nrm = None
        if d['nor']:
            nm = N.new('ShaderNodeNormalMap')
            nm.inputs[0].default_value = d['nScale'] * (1.6 if tag == 'fabric' else 1)
            K.new(tex(d['nor'], True).outputs[0], nm.inputs[1])
            nrm = nm.outputs[0]

        def bump(h, strength, dist):
            nonlocal nrm
            n = N.new('ShaderNodeBump')
            n.inputs['Strength'].default_value = strength
            n.inputs['Distance'].default_value = dist
            K.new(h, n.inputs['Height'])
            if nrm:
                K.new(nrm, n.inputs['Normal'])
            nrm = n.outputs[0]

        if L.get('relief') and d['map']:
            bw = N.new('ShaderNodeRGBToBW')
            K.new(tex(d['map']).outputs[0], bw.inputs[0])
            h = bw.outputs[0]
            if tag == 'brick':  # mortar is the light colour: make it the low part
                h = self._ramp(N, K, h, .22, .4, 1, 0)
            bump(h, L['relief'], .012 if tag == 'brick' else .004)
        if tag == 'wood':
            bump(grain, .12, .003)
        if L.get('flutes'):
            uv = N.new('ShaderNodeUVMap')
            s = new('ShaderNodeSeparateXYZ', Vector=uv.outputs[0])
            w = new('ShaderNodeMath', op='MULTIPLY', i0=s.outputs[0], i1=6.2832 * 70)
            bump(new('ShaderNodeMath', op='SINE', i0=w.outputs[0]).outputs[0], .35, .002)
        if L.get('bump'):
            s, k = L['bump']
            bump(noise(s, 6), k, .01)
        if nrm:
            K.new(nrm, b.inputs['Normal'])

        if d['emissive'] and d['emissiveK'] > 0 and max(d['emissive']) > 0:
            self._set(K, b.inputs['Emission Color'], tex(d['emMap']).outputs[0] if d['emMap'] else (*d['emissive'], 1))
            b.inputs['Emission Strength'].default_value = d['emissiveK']
        sh = b.outputs[0]
        if alpha or d['opacity'] < 1:
            sh = self._fade(N, K, sh, alpha, d['opacity'], d['alphaTest'])
        K.new(sh, out.inputs[0])
        return m

    # ---- small node helpers
    @staticmethod
    def _set(K, sock, v):
        if isinstance(v, bpy.types.NodeSocket):
            K.new(v, sock)
        else:
            sock.default_value = v

    def _new(self, N, K, t, op=None, **kw):
        n = N.new(t)
        if op:
            n.operation = op
        for k, v in kw.items():
            self._set(K, n.inputs[int(k[1:])] if k[0] == 'i' and k[1:].isdigit() else n.inputs[k], v)
        return n

    @staticmethod
    def _ramp(N, K, v, a, b, lo, hi):
        n = N.new('ShaderNodeMapRange')
        n.interpolation_type = 'SMOOTHSTEP'
        K.new(v, n.inputs[0])
        for i, x in enumerate((a, b, lo, hi)):
            n.inputs[i + 1].default_value = x
        return n.outputs[0]

    def _fade(self, N, K, sh, alpha, opacity, cut=0):
        t, mx = N.new('ShaderNodeBsdfTransparent'), N.new('ShaderNodeMixShader')
        f = N.new('ShaderNodeMath')
        f.operation = 'GREATER_THAN' if cut else 'MULTIPLY'
        self._set(K, f.inputs[0], alpha if alpha else 1.0)
        f.inputs[1].default_value = cut if cut else opacity
        K.new(f.outputs[0], mx.inputs[0]); K.new(t.outputs[0], mx.inputs[1]); K.new(sh, mx.inputs[2])
        return mx.outputs[0]
