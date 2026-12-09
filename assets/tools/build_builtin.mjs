// Writes assets/builtin.json: our own procedural prop makers (from the *_props.js return objects)
// plus the existing prop-test screenshots, for the "built-in" section of gallery.html. Read-only on the props files.
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const ASSETS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), ROOT = path.resolve(ASSETS, '..');
const FILES = [['huss_props.js', 'makeHuss', 'huss/proptest'], ['gta_props.js', 'makeGta', 'gta/proptest'], ['comp_props.js', 'makeComp', 'comp_test'],
  ['sf_props.js', 'makeSF', 'sf_test'], ['ipo_props.js', 'makeIpoProps', null], ['chud_props.js', 'makeProps', 'props_test']];
const out = [];
for (const [file, factory, shotDir] of FILES) {
  const p = path.join(ROOT, file); if (!fs.existsSync(p)) continue;
  const src = fs.readFileSync(p, 'utf8');
  const all = [...src.matchAll(/return\s*\{([^}]*make[A-Z][^}]*)\}/g)];
  const makers = all.length ? all[all.length - 1][1].split(',').map(s => s.trim().split(':')[0].trim()).filter(s => /^make/.test(s)) : [];
  const shots = shotDir && fs.existsSync(path.join(ROOT, shotDir)) ? fs.readdirSync(path.join(ROOT, shotDir)).filter(f => /\.png$/.test(f)).sort().map(f => `${shotDir}/${f}`) : [];
  out.push({file, factory, makers, shots});
}
fs.writeFileSync(path.join(ASSETS, 'builtin.json'), JSON.stringify(out, null, 1));
console.log(out.map(o => `${o.file}: ${o.makers.length} makers, ${o.shots.length} shots`).join('\n'));
