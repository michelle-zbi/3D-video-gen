# HDRIs (Poly Haven, CC0 — https://polyhaven.com/license), 1k .hdr, for scene.environment lighting
- studio_small_08 — soft studio, close-ups
- fireplace — warm night interior (dates, restaurants)
- lebombo — bright day interior (kitchens, classrooms)
- hotel_room — soft room light (bedrooms)
- neon_photostudio — neon/colourful (gaming rooms, clubs)
- kloofendal_48d_partly_cloudy_puresky — outdoor day sky
- belfast_sunset_puresky_2k — sunset over open horizon, 2k (reels/ocean_bench)
Load: `new RGBELoader().load('assets/hdri/<id>.hdr', t=>{t.mapping=THREE.EquirectangularReflectionMapping; scene.environment=t;})`
- qwantani_moonrise_puresky_2k / qwantani_dusk_2_puresky_2k / qwantani_dawn_puresky_2k / qwantani_sunrise_puresky_2k — night, dusk, dawn skies over open water, 2k (reels/funeralboat)
