// Guardrail de border radius (ver "Radios" en CLAUDE.md). Falla si aparece en client/src:
//  - `rounded` suelto (sin sufijo): no expresa intencion; usar rounded-control / row / thumb / lg.
//  - `rounded-[..]` arbitrario y `borderRadius` numerico en px/%.
//  - rounded-2xl / rounded-3xl (no existen en tailwind.config.ts).
//  - rounded-xl en <Skeleton> (24px en alturas bajas casi da capsula).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../client/src", import.meta.url));
// utils.ts configura tailwind-merge (claves `rounded`, no clases); styleguide y avatar muestran/calculan radios a proposito.
const EXCLUDE = ["pages/styleguide.tsx", "components/ui/user-avatar.tsx", "lib/utils.ts"];
const rules = [
  [/(?<![\w.-])rounded(?=["'`\s}])(?![-\w])(?!\s*[=,);:])(?<!(?:const|let)\s+rounded)/,"`rounded` suelto: usa un token (rounded-control/row/thumb/lg)"],
  [/rounded(-[a-z]{1,2})?-\[/, "radio arbitrario rounded-[..]"],
  [/rounded(-[a-z]{1,2})?-(2xl|3xl)\b/, "rounded-2xl/3xl no existen en tailwind.config.ts"],
  [/borderRadius:\s*["']?\d+(px|%)/, "borderRadius numerico: usa var(--radius-*)"],
  [/<Skeleton[^>]*rounded-xl/, "Skeleton con rounded-xl (24px): usa rounded-lg"],
];

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* walk(p);
    else if (/\.(tsx|ts)$/.test(name)) yield p;
  }
}

let bad = 0;
for (const file of walk(ROOT)) {
  const rel = relative(ROOT, file).split(sep).join("/");
  if (EXCLUDE.includes(rel)) continue;
  readFileSync(file, "utf8").split("\n").forEach((line, i) => {
    if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
    for (const [re, msg] of rules) if (re.test(line)) { console.error(`${rel}:${i + 1}  ${msg}`); bad++; }
  });
}
if (bad) { console.error(`check:radius FALLO (${bad})`); process.exit(1); }
console.log("check:radius OK");
