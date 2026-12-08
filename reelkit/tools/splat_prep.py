#!/usr/bin/env python3
"""Prepare a Gaussian splat scene for reelkit/sets/splat.js: read .ply (standard 3DGS layout) or .splat,
optionally level it (ground plane -> y=0, up = +Y), centre it, crop it and drop faint splats, and write a
compact antimatter15 .splat (32 bytes/splat, no view-dependent SH). Typical 3DGS .ply is ~250 bytes/splat.

  python3 reelkit/tools/splat_prep.py in.ply --info                       # bounds + fitted ground plane
  python3 reelkit/tools/splat_prep.py in.ply out.splat --level [--center X,Z] [--radius R] [--min-alpha .05] [--max N]

--level fits the dominant plane (RANSAC) among the lowest splats along the guessed up axis, rotates it to y=0
facing +Y and (with --center, in levelled coords) moves that point to the origin. Units stay as captured;
set the world scale in makeSplat({scale}).
"""
import sys, argparse, numpy as np

def read_ply(path):
    with open(path, 'rb') as f:
        hdr = b''
        while not hdr.endswith(b'end_header\n'): hdr += f.readline()
        lines = hdr.decode().split('\n'); n = 0; props = []
        for l in lines:
            p = l.split()
            if p[:2] == ['element', 'vertex']: n = int(p[2])
            elif p[:1] == ['property']: props.append((p[2], {'float': 'f4', 'double': 'f8', 'uchar': 'u1', 'int': 'i4', 'uint': 'u4'}[p[1]]))
        a = np.fromfile(f, dtype=np.dtype(props), count=n)
    C0 = 0.28209479177387814
    pos = np.stack([a['x'], a['y'], a['z']], 1).astype('f4')
    col = np.clip(.5 + C0 * np.stack([a['f_dc_0'], a['f_dc_1'], a['f_dc_2']], 1), 0, 1)
    alpha = 1 / (1 + np.exp(-a['opacity'].astype('f8')))
    scale = np.exp(np.stack([a['scale_0'], a['scale_1'], a['scale_2']], 1)).astype('f4')
    q = np.stack([a['rot_0'], a['rot_1'], a['rot_2'], a['rot_3']], 1).astype('f8')  # w x y z
    return pos, scale, col, alpha, q

def read_splat(path):
    a = np.fromfile(path, dtype=np.dtype([('p', 'f4', 3), ('s', 'f4', 3), ('c', 'u1', 4), ('r', 'u1', 4)]))
    return a['p'], a['s'], a['c'][:, :3] / 255, a['c'][:, 3] / 255, (a['r'].astype('f8') - 128) / 128

def write_splat(path, pos, scale, col, alpha, q):
    q = q / np.linalg.norm(q, axis=1, keepdims=True)
    o = np.zeros(len(pos), dtype=np.dtype([('p', 'f4', 3), ('s', 'f4', 3), ('c', 'u1', 4), ('r', 'u1', 4)]))
    o['p'] = pos; o['s'] = scale
    o['c'][:, :3] = np.clip(col * 255 + .5, 0, 255); o['c'][:, 3] = np.clip(alpha * 255 + .5, 0, 255)
    o['r'] = np.clip(q * 128 + 128, 0, 255)
    order = np.argsort(-(scale.prod(1) * alpha))  # big/opaque first (same as antimatter15)
    o[order].tofile(path)

def qmul(a, b):  # w x y z, a*b
    aw, ax, ay, az = a.T; bw, bx, by, bz = b.T
    return np.stack([aw*bw-ax*bx-ay*by-az*bz, aw*bx+ax*bw+ay*bz-az*by, aw*by-ax*bz+ay*bw+az*bx, aw*bz+ax*by-ay*bx+az*bw], 1)

def rot_to(u, v):  # rotation matrix + quaternion (w x y z) taking unit u to unit v
    u = u / np.linalg.norm(u); v = v / np.linalg.norm(v); c = u @ v; ax = np.cross(u, v); s = np.linalg.norm(ax)
    if s < 1e-9: return (np.eye(3), np.array([1., 0, 0, 0])) if c > 0 else (np.diag([1., -1, -1]), np.array([0., 1, 0, 0]))
    ax /= s; ang = np.arctan2(s, c); K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]])
    R = np.eye(3) + np.sin(ang) * K + (1 - np.cos(ang)) * K @ K
    return R, np.array([np.cos(ang / 2), *(np.sin(ang / 2) * ax)])

def fit_ground(pos, alpha, rng=np.random.default_rng(1)):
    P = pos[alpha > .5]; P = P[rng.choice(len(P), min(len(P), 300000), replace=False)]
    c = np.median(P, 0); d = np.percentile(np.linalg.norm(P - c, axis=1), 70); P = P[np.linalg.norm(P - c, axis=1) < d]
    # up guess: COLMAP scenes are usually y-down; pick the axis with the smallest spread, sign from the denser side
    best = None; tol = d * .01
    for _ in range(600):
        s = P[rng.choice(len(P), 3, replace=False)]; n = np.cross(s[1] - s[0], s[2] - s[0]); ln = np.linalg.norm(n)
        if ln < 1e-12: continue
        n /= ln; inl = np.abs((P - s[0]) @ n) < tol; k = inl.sum()
        if best is None or k > best[0]: best = (k, n, s[0])
    k, n, p0 = best; Q = P[np.abs((P - p0) @ n) < tol]
    cq = Q.mean(0); _, _, vt = np.linalg.svd(Q - cq, full_matrices=False); n = vt[2]
    above = ((P - cq) @ n > tol).sum(); below = ((P - cq) @ n < -tol).sum()
    if below > above: n = -n  # most of the scene sits above the ground
    return n, cq, k / len(P), d

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('inp'); ap.add_argument('out', nargs='?')
    ap.add_argument('--info', action='store_true'); ap.add_argument('--level', action='store_true')
    ap.add_argument('--center', help='X,Z in levelled coords to move to the origin'); ap.add_argument('--radius', type=float)
    ap.add_argument('--min-alpha', type=float, default=0.02); ap.add_argument('--max', type=int, help='keep the N biggest/most opaque splats')
    a = ap.parse_args()
    pos, scale, col, alpha, q = (read_ply if a.inp.endswith('.ply') else read_splat)(a.inp)
    print(f'{len(pos)} splats'); print('bounds p1/p99', np.percentile(pos, 1, 0).round(2), np.percentile(pos, 99, 0).round(2))
    if a.info or a.level:
        n, cq, frac, d = fit_ground(pos, alpha); print(f'ground normal {n.round(4)} point {cq.round(3)} inliers {frac:.2f} (scene radius ~{d:.2f})')
    if a.level:
        R, rq = rot_to(n, np.array([0., 1, 0])); pos = (pos - cq) @ R.T; q = qmul(np.tile(rq, (len(q), 1)), q)
        if a.center: cx, cz = map(float, a.center.split(',')); pos[:, 0] -= cx; pos[:, 2] -= cz
        print('levelled bounds p1/p99', np.percentile(pos, 1, 0).round(2), np.percentile(pos, 99, 0).round(2))
    keep = alpha >= a.min_alpha
    if a.radius: keep &= np.hypot(pos[:, 0], pos[:, 2]) < a.radius
    pos, scale, col, alpha, q = pos[keep], scale[keep], col[keep], alpha[keep], q[keep]
    if a.max and len(pos) > a.max:
        k = np.argsort(-(scale.prod(1) ** (1 / 3) * alpha))[:a.max]; pos, scale, col, alpha, q = pos[k], scale[k], col[k], alpha[k], q[k]
    if a.out: write_splat(a.out, pos.astype('f4'), scale, col, alpha, q); print(f'wrote {a.out}: {len(pos)} splats, {len(pos) * 32 / 1e6:.1f} MB')

if __name__ == '__main__': main()
