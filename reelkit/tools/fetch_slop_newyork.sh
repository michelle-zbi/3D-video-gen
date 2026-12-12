#!/usr/bin/env bash
# Fetch "Slop New York" (github.com/mrdoob/slop-newyork, MIT; geodata: NYC Open Data, MTA, (c) OpenStreetMap contributors),
# a three.js/WebGPU Manhattan built from real building footprints, into assets/vendor/slop-newyork (gitignored), pinned
# to a known commit, and add the small hook reelkit/plate.mjs needs (window.__slop, a fixed camera, traffic on/off).
# Usage: reelkit/tools/fetch_slop_newyork.sh        (safe to re-run; the hook patch is applied once)
set -euo pipefail
cd "$(dirname "$0")/../.."
DIR=assets/vendor/slop-newyork; SHA=c6426ce6d943a8309edc36e78bcecfc77fe35495
if [ ! -d "$DIR/.git" ]; then mkdir -p assets/vendor; git clone -q https://github.com/mrdoob/slop-newyork.git "$DIR"; fi
git -C "$DIR" fetch -q origin "$SHA" 2>/dev/null || true
grep -q '__slop' "$DIR/js/main.js" || git -C "$DIR" checkout -q "$SHA"
python3 - "$DIR/js/main.js" <<'PY'
import sys
p = sys.argv[1]; s = open(p).read()
if '__slop' in s: print('hook already applied'); raise SystemExit
def once(a, b):
    global s
    assert s.count(a) == 1, 'slop-newyork main.js changed: ' + a[:50]
    s = s.replace(a, b)
once("  const trafficSystem = createTrafficSystem(", "  const __n0 = scene.children.length;\n  const trafficSystem = createTrafficSystem(")
once("  renderer.setAnimationLoop((now) => {",
     "  const __trafficRoots = scene.children.slice(__n0, window.__n1 || undefined);\n"
     "  window.__slop = { scene, renderer, cameraSystem, controllerManager, lightingSystem, selectTime, teleportTo, getLocationLabel, THREE, trafficRoots: __trafficRoots };\n"
     "  renderer.setAnimationLoop((now) => {")
once("  const highwayTraffic = createHighwayTraffic(scene, cityGrid.highwayLanes);",
     "  const highwayTraffic = createHighwayTraffic(scene, cityGrid.highwayLanes);\n  window.__n1 = scene.children.length;")
once("    cameraSystem.update(dt, elapsed);\n",
     "    cameraSystem.update(dt, elapsed);\n"
     "    if (window.__slopCam) { // reelkit plate hook: fixed camera\n"
     "      const c = window.__slopCam, cam = cameraSystem.camera;\n"
     "      cam.position.set(c.pos[0], c.pos[1], c.pos[2]); cam.fov = c.fov; cam.aspect = window.innerWidth / window.innerHeight;\n"
     "      cam.updateProjectionMatrix(); cam.lookAt(c.look[0], c.look[1], c.look[2]); cam.updateMatrixWorld();\n"
     "      cameraSystem.currentPos.copy(cam.position);\n"
     "    }\n")
once("    // Render frame via TSL RenderPipeline (SSR + Bloom)\n",
     "    if (window.__slopNoTraffic) for (const o of __trafficRoots) o.visible = false; // reelkit plate hook\n"
     "    // Render frame via TSL RenderPipeline (SSR + Bloom)\n")
open(p, 'w').write(s); print('hook applied')
PY
echo "ok: $DIR @ $(git -C "$DIR" rev-parse --short HEAD)"
