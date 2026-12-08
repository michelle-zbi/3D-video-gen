import * as THREE from 'three/webgpu';
import { Fn, vec2, vec4, uniform, texture, fract, smoothstep, screenUV, perspectiveDepthToViewZ, getViewPosition } from 'three/tsl';

// The pre-passes of the objects in the water for the surface shader (Ocean.renderBehind,
// Ocean.ensurePasses), called with `this` the Ocean.

// Pre-passes of the objects in the water (boats, floating objects), for the surface
// shader. Call just before the main render.
//  * behind: what lies behind the surface, half resolution, colour + view depth, which
//    the shader looks through with refraction;
//  * reflection: the objects from the camera mirrored in the sea plane (half
//    resolution; their parts under water cut away), mirrored in the surface;
//  * shadow: their footprint seen from the sun, for their shadow on a shallow seabed.
// `exclude`: scene objects the surface already handles itself (sky, seabed, terrain,
// underwater volume). Points, lines and transparent meshes are left out too. Skipped
// underwater and when nothing would show.
// selfOnly: objects drawn without their own mesh, their children still (the island's
// ground, which the surface ray-marches itself, with the rocks on it)
// noMirror: objects left out of the mirror image (seen through the water only)
export function renderBehind(renderer, scene, camera, exclude = [], underwater = false, selfOnly = [], noMirror = []) {
  const u = this.uniforms;
  u.uObjOn.value = u.uReflOn.value = u.uShadowOn.value = 0;
  if (underwater) { this.shadowValid = false; return; }
  const skip = new Set(exclude.filter(Boolean));
  skip.add(this);
  const hidden = [];
  let any = false;
  const visit = (o) => {
    if (!o.visible) return;
    if (skip.has(o) || o.isPoints || o.isLine || o.isMesh && (Array.isArray(o.material) ? o.material.some((m) => m.transparent) : o.material?.transparent)) {
      if (o !== scene) { o.visible = false; hidden.push(o); }
      return;
    }
    if (o.isMesh) any = true;
    for (const c of o.children) visit(c);
  };
  const selfHidden = selfOnly.filter((o) => o?.material && o.material.visible);
  for (const o of selfHidden) o.material.visible = false;
  for (const c of scene.children) visit(c);
  if (any) {
    this.ensurePasses();
    // (half the scene's resolution: passScale is the scene's scale of the drawing buffer
    // when it is drawn smaller than the screen, PostFX.scale)
    const size = renderer.getDrawingBufferSize(this._objSize || (this._objSize = new THREE.Vector2()));
    const k = (this.passScale ?? 1) / 2;
    const w = Math.max(1, Math.round(size.x * k)), h = Math.max(1, Math.round(size.y * k));
    for (const t of [this.objTarget, this.reflTarget]) if (t.width !== w || t.height !== h) t.setSize(w, h);
    if (this.objPacked.width !== 2 * w || this.objPacked.height !== h) { this.objPacked.setSize(2 * w, h); this.halfTexel.value = 0.5 / (2 * w); }
    const prev = renderer.getRenderTarget();
    const bg = scene.background;
    scene.background = null;
    const clear = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
    renderer.setClearColor(0x000000, 0);

    // behind the surface
    // (on WebGPU render() clears the target itself, in the same pass, when autoClear is
    // on: an explicit clear() first costs a render pass of its own; WebGL 2 keeps it)
    renderer.setRenderTarget(this.objTarget);
    if (!renderer.autoClear || !renderer.backend.isWebGPUBackend) renderer.clear();
    renderer.render(scene, camera);
    this.nearFar.value.set(camera.near, camera.far);
    u.uObjOn.value = 1;

    // the mirror image: the camera reflected in y = 0, looking at the reflected target
    if (camera.position.y > 0.05) {
      const mirrorHidden = noMirror.filter((o) => o?.visible);
      for (const o of mirrorHidden) o.visible = false;
      const vc = this.mirrorCam;
      vc.copy(camera);
      const dir = camera.getWorldDirection(this._v || (this._v = new THREE.Vector3()));
      vc.position.set(camera.position.x, -camera.position.y, camera.position.z);
      vc.up.set(0, 1, 0);
      vc.lookAt(vc.position.x + dir.x, vc.position.y - dir.y, vc.position.z + dir.z);
      vc.updateMatrixWorld();
      renderer.setRenderTarget(this.reflTarget);
      if (!renderer.autoClear || !renderer.backend.isWebGPUBackend) renderer.clear();
      renderer.render(scene, vc);
      this.reflInv.value.copy(vc.projectionMatrixInverse);
      this.reflWorld.value.copy(vc.matrixWorld);
      u.uReflVP.value.multiplyMatrices(vc.projectionMatrix, vc.matrixWorldInverse);
      u.uReflOn.value = 1;
      for (const o of mirrorHidden) o.visible = true;
    }

    // both packed into the surface shader's one texture (see objPacked)
    renderer.setRenderTarget(this.objPacked);
    this.packQuad.render(renderer);

    // footprints toward the sun, 240 m square round the camera (only when there's a
    // seabed or the island's shallows to shade; every third frame: the sun and the
    // floating objects barely move in that time)
    this.shadowFrame = ((this.shadowFrame ?? 0) + 1) % 3;
    const bedShown = u.uDepth.value > 0 || this.surface.uShore.value > 0.5;
    if (bedShown && this.shadowFrame !== 0) {
      u.uShadowOn.value = this.shadowValid ? 1 : 0;
    } else if (bedShown) {
      this.shadowValid = true;
      const sc = this.sunCam, L = this.sunDir.value;
      sc.position.set(camera.position.x, 0, camera.position.z).addScaledVector(L, 500);
      sc.lookAt(camera.position.x, 0, camera.position.z);
      sc.updateMatrixWorld();
      const om = scene.overrideMaterial;
      scene.overrideMaterial = this.shadowMat;
      renderer.setRenderTarget(this.shadowTarget);
      if (!renderer.autoClear || !renderer.backend.isWebGPUBackend) renderer.clear();
      renderer.render(scene, sc);
      scene.overrideMaterial = om;
      u.uShadowVP.value.multiplyMatrices(sc.projectionMatrix, sc.matrixWorldInverse);
      u.uShadowOn.value = 1;
    }

    renderer.setRenderTarget(prev);
    renderer.setClearColor(clear, alpha);
    scene.background = bg;
  }
  for (const o of hidden) o.visible = true;
  for (const o of selfHidden) o.material.visible = true;
}

// Targets and materials for renderBehind, made the first time something is in the water.
export function ensurePasses() {
  if (this.objTarget) return;
  const target = () => new THREE.RenderTarget(1, 1, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(1, 1, THREE.FloatType) });
  this.objTarget = target();
  this.reflTarget = target();
  // Packed side by side (left: behind, right: mirror), one fullscreen pass:
  //  behind: colour and linear depth, sampled with filtering;
  //  mirror: colour, and coverage where there is an object above the water.
  const color = texture(this.objTarget.texture), depth = texture(this.objTarget.depthTexture);
  const rColor = texture(this.reflTarget.texture), rDepth = texture(this.reflTarget.depthTexture);
  this.nearFar = uniform(new THREE.Vector2(0.1, 1000));
  this.reflInv = uniform(new THREE.Matrix4());
  this.reflWorld = uniform(new THREE.Matrix4());
  const pack = new THREE.NodeMaterial();
  pack.fragmentNode = Fn(() => {
    const left = screenUV.x.lessThan(0.5);
    const uv = vec2(fract(screenUV.x.mul(2.0)), screenUV.y).toVar();
    const d = depth.sample(uv).r;
    const z = d.greaterThanEqual(1.0).select(1e4, perspectiveDepthToViewZ(d, this.nearFar.x, this.nearFar.y).negate());
    const rd = rDepth.sample(uv).r.toVar();
    const world = this.reflWorld.mul(vec4(getViewPosition(uv, rd, this.reflInv), 1.0));
    const a = rd.lessThan(1.0).select(smoothstep(-0.03, 0.02, world.y), 0.0);
    return left.select(vec4(color.sample(uv).rgb, z), vec4(rColor.sample(uv).rgb, a));
  })();
  this.packQuad = new THREE.QuadMesh(pack);
  this.mirrorCam = new THREE.PerspectiveCamera();
  // shadow: plain coverage from an orthographic camera along the sun
  this.sunCam = new THREE.OrthographicCamera(-120, 120, 120, -120, 1, 1000);
  this.shadowMat = new THREE.MeshBasicNodeMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  this.shadowMat.fog = false;   // (coverage, not colour)
}
