// Réunit la version web en un seul fichier HTML, facile à envoyer : npm run demo
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';

const root = 'dist';
const files = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]));
const mime = { '.png': 'image/png', '.ttf': 'font/ttf' };
const assets = files(root).filter((f) => mime[extname(f)]).map((f) => ['/' + f.slice(root.length + 1), `data:${mime[extname(f)]};base64,${readFileSync(f, 'base64')}`]);

let html = readFileSync(join(root, 'index.html'), 'utf8').replace(/<link rel="icon"[^>]*>/, '').replace('lang="en"', 'lang="fr"');
const scripts = [...html.matchAll(/<script src="([^"]+)" defer><\/script>/g)].map((m) => m[1]);
html = html.replace(/<script src="[^"]+" defer><\/script>/g, '');
// Ouvert comme simple fichier, le navigateur interdit de changer d'adresse : on garde l'historique sans l'adresse.
const shim = `for (const k of ['pushState','replaceState']) { const f = history[k].bind(history); history[k] = (s, t) => { try { f(s, t); } catch {} }; }`;
const js = scripts.map((s) => {
  let code = readFileSync(join(root, s), 'utf8');
  for (const [path, data] of assets) code = code.split(`"${path}"`).join(`"${data}"`);
  return `<script>${code.replace(/<\/script/gi, '<\\/script')}</script>`;
});
html = html.replace('</body>', () => `<script>${shim}</script>${js.join('')}</body>`);
writeFileSync(join(root, 'COOPACE-demo.html'), html);
for (const [path] of assets) if (html.includes(`"${path}"`)) throw new Error('Image non incluse : ' + path);
