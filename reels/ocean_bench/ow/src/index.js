// Open Water: the library's public entry. The demo (demo/) builds its scene from these
// pieces directly; an OpenWater facade over them comes later (see the reorganisation plan).
//
// The island-specific inputs are passed in: the terrain (heights, shore map) to the surf,
// lips and rock patches, `surface.shoreRocks` for the surface's rock foam, and the rock
// patches' layout to RockPatches.

// core
export { Grid } from './core/grid.js';
export { PostFX, cameraExposure } from './core/post/PostFX.js';
export { makeNoise } from './core/noiseTexture.js';
export { mulberry32 } from './core/random.js';
export { EnvNodes } from './core/EnvNodes.js';

// waves
export { OceanSimulation, DEFAULT_CASCADES } from './waves/OceanSimulation.js';
export { OceanCascade } from './waves/OceanCascade.js';
export { cascadeUniforms } from './waves/sample.js';

// the water surface
export { Ocean } from './surface/Ocean.js';
export { surfaceUniforms } from './surface/uniforms.js';

// sky and weather
export { Sky } from './sky/Sky.js';
export { SkyIrradiance } from './sky/SkyIrradiance.js';
export { skyNodes } from './sky/skyNodes.js';
export { Weather } from './sky/weather/Weather.js';

// optics: the water body, the seabed, caustics, the view from below
export { WaterOptics, WATER_TYPES } from './optics/WaterOptics.js';
export { fresnelWater } from './optics/fresnel.js';
export { seabedUniforms } from './optics/seabedUniforms.js';
export { Caustics } from './optics/Caustics.js';
export { Seabed } from './optics/Seabed.js';
export { UnderwaterVolume } from './optics/UnderwaterVolume.js';

// foam
export { Spray } from './foam/Spray.js';

// boat wakes
export { Wakes } from './wakes/Wakes.js';
export { HULL_AREA, WAKE_DRAFT, MAX_BOATS, MAX_BODIES } from './wakes/hull.js';

// surf near a shore
export { Surf } from './surf/Surf.js';
export { BreakerLips } from './surf/BreakerLips.js';
export { RockPatches } from './surf/RockPatches.js';
export { shoreNodes } from './surf/shoreField.js';
export { shoreWaveNodes, shorePhaseCPU } from './surf/shoreWaves.js';
export { bakeShoreMap } from './surf/ShoreMap.js';
export { loadFoamTexture, loadSandTexture } from './surf/shoreTextures.js';

// things in the water
export { BuoyancyProbe } from './interact/Buoyancy.js';
export { Floaters } from './interact/Floaters.js';
export { Splash } from './interact/Splash.js';
export { RockBurst } from './interact/RockBurst.js';
