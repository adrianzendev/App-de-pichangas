// Los limites que comparten formulario y servidor salen de shared/limits.ts. En los archivos ya migrados falla un largo
// escrito a mano (`maxLength={80}`, `.max(80)`). Excepcion puntual: comentario `limit-ok: motivo` en la misma linea.
import { readFileSync } from "node:fs";

const SCOPE = [
  "client/src/components/pichangas/admin-forms.tsx",
  "client/src/components/pichangas/admin-rules.tsx",
  "client/src/components/pichangas/host-view.tsx",
  "client/src/components/pichangas/match-form.tsx",
  "client/src/components/pichangas/profile-form.tsx",
  "client/src/lib/auth-schemas.ts",
  "client/src/pages/forgot-password.tsx",
  "client/src/pages/login.tsx",
  "client/src/pages/register.tsx",
  "client/src/pages/reset-password.tsx",
  "server/pichangas.ts",
  "server/admin-pichangas.ts",
];
// min(0), min(1) y min(2) quedan libres: "no negativo", "obligatorio" y nombres cortos.
const RULES = [/maxLength=\{\d+\}/, /\.max\((?!0\))\d{2,}\)/, /\.min\((?:[3-9]|\d{2,})[,)]/];

let bad = 0;
for (const file of SCOPE) {
  readFileSync(file, "utf8").split("\n").forEach((line, i) => {
    if (line.includes("limit-ok") || /^\s*(\/\/|\*|\/\*)/.test(line)) return;
    if (!RULES.some((re) => re.test(line))) return;
    console.error(`${file}:${i + 1}: limite escrito a mano (usar shared/limits.ts)`);
    bad++;
  });
}
if (bad) process.exit(1);
console.log("check:limits OK");
