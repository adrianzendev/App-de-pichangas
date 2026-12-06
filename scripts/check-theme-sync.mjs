// Los archivos que se pintan sin el CSS de la app (manifest, index.html, offline.html, splash nativo) repiten colores a
// mano: falla si dejan de coincidir entre si.
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(p, "utf8");
const manifest = JSON.parse(read("client/public/manifest.json"));
const index = read("client/index.html");
const offline = read("client/public/offline.html");
const capacitor = read("capacitor.config.ts");

const pick = (src, re, where) => {
  const m = src.match(re);
  if (!m) {
    console.error(`check:theme-sync: no encuentro el color en ${where}`);
    process.exit(1);
  }
  return m[1];
};
const META = /name="theme-color" content="(#[0-9a-fA-F]{6})"/;
const BODY = /html, body \{[^}]*background: (#[0-9a-fA-F]{6})/;

const groups = {
  "color de tema": {
    "manifest.json theme_color": manifest.theme_color,
    "index.html theme-color": pick(index, META, "index.html"),
    "offline.html theme-color": pick(offline, META, "offline.html"),
  },
  "color de fondo de arranque": {
    "manifest.json background_color": manifest.background_color,
    "index.html body": pick(index, BODY, "index.html"),
    "offline.html body": pick(offline, BODY, "offline.html"),
    "capacitor.config.ts splash": pick(capacitor, /backgroundColor: "(#[0-9a-fA-F]{6})"/, "capacitor.config.ts"),
  },
};

let bad = 0;
for (const [name, values] of Object.entries(groups)) {
  if (new Set(Object.values(values).map((v) => v.toUpperCase())).size === 1) continue;
  bad++;
  console.error(`${name} distinto entre archivos:`);
  for (const [where, v] of Object.entries(values)) console.error(`  ${where}: ${v}`);
}
if (bad) process.exit(1);
console.log("check:theme-sync OK");
