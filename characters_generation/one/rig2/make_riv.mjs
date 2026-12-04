// Build a .riv from a scene JSON file using rive-mcp-server's writer, with custom skin weights.
// usage: node make_riv.mjs <scene.json> <out.riv>
// Custom weights: images[].mesh.weights = [[[boneIdx, w], ...], ...] one entry per vertex (row-major),
// boneIdx indexes images[].mesh.bones. Overrides the writer's distance-based auto weights.
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

function findDist() {
  if (process.env.RIVE_DIST) return process.env.RIVE_DIST;
  const root = join(process.env.LOCALAPPDATA ?? "", "npm-cache", "_npx");
  for (const d of readdirSync(root)) {
    const p = join(root, d, "node_modules", "rive-mcp-server", "dist");
    if (existsSync(join(p, "rivWriter.js"))) return p;
  }
  throw new Error("rive-mcp-server dist not found; set RIVE_DIST");
}

const dist = findDist();
const { buildScene, writeRiv } = await import(pathToFileURL(join(dist, "rivWriter.js")).href);

const [scenePath, outPath] = process.argv.slice(2);
const spec = JSON.parse(readFileSync(scenePath, "utf8"));
const base = dirname(resolve(scenePath));
const custom = new Map();
for (const img of spec.images ?? []) {
  img.bytes = new Uint8Array(readFileSync(resolve(base, img.pngPath)));
  if (img.mesh?.weights) {
    custom.set(img.id, img.mesh.weights);
    delete img.mesh.weights;
  }
}

const { objects, warnings } = buildScene(spec);

function pack(list) {
  // list: [[idx, w], ...] (w floats summing ~1) -> {values, indices}; up to 4 influences
  const inf = list.filter(([, w]) => w > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const tot = inf.reduce((s, [, w]) => s + w, 0) || 1;
  let bytes = inf.map(([, w]) => Math.round((255 * w) / tot));
  const diff = 255 - bytes.reduce((s, v) => s + v, 0);
  bytes[0] += diff;
  let values = 0, indices = 0;
  inf.forEach(([i], k) => {
    values += bytes[k] * 2 ** (8 * k);
    indices += (i + 1) * 2 ** (8 * k);
  });
  return { values, indices };
}

let patched = 0;
for (let i = 0; i < objects.length; i++) {
  const o = objects[i];
  if (o.type !== "Image" || !custom.has(o.props.name)) continue;
  const W = custom.get(o.props.name);
  let k = 0;
  for (let j = i + 1; j < objects.length && k < W.length; j++) {
    const t = objects[j].type;
    if (t === "Mesh" || t === "MeshVertex") continue;
    if (t !== "Weight") break;
    const { values, indices } = pack(W[k++]);
    objects[j].props.values = values;
    objects[j].props.indices = indices;
  }
  if (k !== W.length) throw new Error(`weights mismatch for ${o.props.name}: patched ${k} of ${W.length}`);
  patched += k;
}

const bytes = writeRiv(objects);
writeFileSync(outPath, bytes);
console.log(`wrote ${outPath} ${bytes.length} bytes; ${objects.length} objects; ${patched} weights patched`);
if (warnings.length) console.log("warnings:", warnings.join("; "));
