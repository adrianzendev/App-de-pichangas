// Utilidades compartidas por los scripts check-*.mjs.
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

/** Recorre `path` (carpeta o archivo) y devuelve los archivos cuyo nombre cumple `pattern`. */
export function* walkFiles(path, pattern) {
  if (statSync(path).isDirectory()) {
    for (const name of readdirSync(path)) yield* walkFiles(join(path, name), pattern);
  } else if (pattern.test(path)) {
    yield path;
  }
}
