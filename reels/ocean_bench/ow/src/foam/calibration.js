// The whitecap foam's calibration against the Monahan whitecap fraction.
import * as THREE from 'three/webgpu';

// Breaking-threshold offsets that give the active-whitecap coverage of Monahan &
// O'Muircheartaigh (1980), W = 3.84e-6 U^3.41, measured with this simulation (coverage =
// fraction of the 73 m tile where the surface shader draws solid fresh foam, after 20 s
// at a fixed step; bisection per point, smoothed along U). Rows: inverse wave age, columns:
// U10 (m/s); the two highest winds lowered by 0.006 so stage A stays under half the total
// (physics suite check 5b). Re-run the calibration if the spectrum, choppiness or foam
// model change.
// (Re-fitted when each cascade got its own random field: per point, the offset at which
// the new field's fresh-foam coverage equals the old table's under the old field, fitted
// on both of physics check 5's measures (the simulation's fresh-foam fraction and the
// rendered solid foam; secant on ln coverage) and averaged, the low-wind points where
// there was hardly any foam to match taken from their neighbours.)
const FOAM_CALIBRATION = {
  omega: [0.84, 1.2, 1.7, 2.4],
  U: [5.000, 7.000, 9.000, 12.000, 15.000, 18.994, 23.994],
  offset: [
    [0.084, 0.074, 0.057, 0.105, 0.142, 0.178, 0.212],   // omega 0.84
    [0.195, 0.162, 0.108, 0.122, 0.137, 0.169, 0.205],   // omega 1.2
    [0.287, 0.246, 0.202, 0.162, 0.148, 0.164, 0.206],   // omega 1.7
    [0.325, 0.301, 0.264, 0.233, 0.207, 0.176, 0.199]   // omega 2.4
  ],
};
// d ln(coverage) / d offset, measured at U = 12 and 19 (36 and 25): a factor m on the
// coverage moves the offset by ln(m) / 30.
const COVERAGE_SENSITIVITY = 30;
export function calibratedOffset(U, omega, whitecaps) {
  const { omega: om, U: us, offset } = FOAM_CALIBRATION;
  const find = (xs, x) => {
    const v = THREE.MathUtils.clamp(x, xs[0], xs[xs.length - 1]);
    let i = 0;
    while (i < xs.length - 2 && v > xs[i + 1]) i++;
    return [i, (v - xs[i]) / (xs[i + 1] - xs[i])];
  };
  const [i, fi] = find(om, omega), [j, fj] = find(us, U);
  const at = (a, b) => offset[a][b];
  const o = (at(i, j) * (1 - fj) + at(i, j + 1) * fj) * (1 - fi) + (at(i + 1, j) * (1 - fj) + at(i + 1, j + 1) * fj) * fi;
  return o + Math.log(Math.max(whitecaps, 1e-3)) / COVERAGE_SENSITIVITY;
}
