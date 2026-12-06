import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

const GRID_STORAGE_KEY = "dev-grid-overlay";
const BORDERS_STORAGE_KEY = "dev-borders-overlay";
const WIDTHS_STORAGE_KEY = "dev-widths-overlay";
const USAGE_STORAGE_KEY = "dev-components-overlay";
const COLUMNS = Array.from({ length: 12 });

// Todo lo que puede consumir una primitiva compartida ([data-ui] en ui/* y night-controls) o estar escrito a mano.
const USAGE_SELECTOR = '[data-ui], button, input, select, textarea, [role="button"], [role="switch"], [role="tab"]';

interface Measured {
  key: string;
  left: number;
  top: number;
  width: number;
  height: number;
  label: string;
}

interface UsageMark {
  key: string;
  left: number;
  top: number;
  width: number;
  height: number;
  label: string;
  component: boolean;
}

interface UsageScan {
  marks: UsageMark[];
  components: number;
  raw: number;
}

function labelOf(el: HTMLElement) {
  const span = Array.from(el.classList).find((c) => c.includes("col-span"));
  return span ? span.replace(/^.*?:/g, "") : el.tagName.toLowerCase();
}

function measure(): Measured[] {
  const els = Array.from(
    new Set(document.querySelectorAll<HTMLElement>('.shell-grid > *, .shell-grid [class*="col-span"]')),
  );
  return els.map((el, i) => {
    const r = el.getBoundingClientRect();
    return {
      key: `${i}-${labelOf(el)}`,
      left: r.left,
      top: r.top,
      width: r.width,
      height: r.height,
      label: `${labelOf(el)} · ${Math.round(r.width)}px`,
    };
  });
}

function scanUsage(): UsageScan {
  const marks: UsageMark[] = [];
  let components = 0;
  let raw = 0;
  const els = Array.from(document.querySelectorAll<HTMLElement>(USAGE_SELECTOR));
  els.forEach((el, i) => {
    if (el.closest("[data-dev-overlay]")) return;
    if (el.closest('[aria-hidden="true"], .sr-only, .rdp')) return;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return;
    if (r.bottom < -200 || r.top > window.innerHeight + 200) return;
    const name = el.dataset.ui;
    const role = el.getAttribute("role");
    const handWritten = `a mano: ${el.tagName.toLowerCase()}${role && role !== "button" ? `[${role}]` : ""}`;
    if (name) components += 1;
    else raw += 1;
    marks.push({
      key: `${i}-${name ?? handWritten}`,
      left: r.left,
      top: r.top,
      width: r.width,
      height: r.height,
      label: name ?? handWritten,
      component: Boolean(name),
    });
  });
  return { marks, components, raw };
}

// Mide en vivo las secciones del layout (.shell-grid) y pinta un recuadro con su ancho en pixeles.
// Se remide al hacer scroll/resize y cada 200ms para capturar contenido que llega despues (React Query / rutas).
function WidthOverlay() {
  const [boxes, setBoxes] = useState<Measured[]>(() => measure());

  useEffect(() => {
    const update = () => setBoxes(measure());
    update();
    const timer = window.setInterval(update, 200);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, []);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-toast hidden lg:block">
      {boxes.map((b) => (
        <div
          key={b.key}
          className="absolute"
          style={{ left: b.left, top: b.top, width: b.width, height: b.height, outline: "1px solid var(--error)" }}
        >
          <span className="absolute left-0 top-0 whitespace-nowrap bg-error px-1 text-caption font-bold text-white">
            {b.label}
          </span>
        </div>
      ))}
    </div>
  );
}

// Escanea el DOM y marco en verde lo que sale de una primitiva ([data-ui]) y en rojo lo escrito a mano
// (button/input/select/textarea/role de control sin [data-ui]). Se remide al hacer scroll/resize y cada 500ms.
function useUsageScan(on: boolean): UsageScan {
  const [scan, setScan] = useState<UsageScan>({ marks: [], components: 0, raw: 0 });

  useEffect(() => {
    if (!on) return;
    const update = () => setScan(scanUsage());
    update();
    const timer = window.setInterval(update, 500);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [on]);

  return scan;
}

function UsageOverlay({ scan }: { scan: UsageScan }) {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-toast">
      {scan.marks.map((m) => (
        <div
          key={m.key}
          className="absolute"
          style={{
            left: m.left,
            top: m.top,
            width: m.width,
            height: m.height,
            outline: `2px solid var(${m.component ? "--success" : "--error"})`,
          }}
        >
          <span
            className={`absolute left-0 top-0 whitespace-nowrap px-1 text-caption font-bold text-white ${
              m.component ? "bg-success" : "bg-error"
            }`}
          >
            {m.label}
          </span>
        </div>
      ))}
    </div>
  );
}

function useDevToggle(key: string) {
  const [on, setOn] = useState(() => {
    try {
      return localStorage.getItem(key) === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(key, on ? "1" : "0");
    } catch {
      /* sin almacenamiento: solo dura la sesion */
    }
  }, [key, on]);

  return [on, setOn] as const;
}

// Solo en desarrollo (se monta en App.tsx bajo import.meta.env.DEV). "Columnas" dibuja las 12 columnas del shell en rojo
// al 10%, "Bordes" perfila las columnas reales (col-span-N), "Anchos" muestra el ancho en px de cada seccion del layout y
// "Componentes" resalta en verde lo que consume una primitiva compartida y en rojo lo que esta escrito a mano.
// Los cuatro botones van arriba a la derecha; el estado se recuerda en localStorage. Son utilidades de depuracion hechas a
// mano que solo reutilizan el Button compartido.
export function GridOverlay() {
  const [gridOn, setGridOn] = useDevToggle(GRID_STORAGE_KEY);
  const [bordersOn, setBordersOn] = useDevToggle(BORDERS_STORAGE_KEY);
  const [widthsOn, setWidthsOn] = useDevToggle(WIDTHS_STORAGE_KEY);
  const [usageOn, setUsageOn] = useDevToggle(USAGE_STORAGE_KEY);
  const usage = useUsageScan(usageOn);

  return (
    <>
      {gridOn && (
        <div aria-hidden className="pointer-events-none fixed inset-0 z-toast hidden lg:block">
          <div className="mx-auto grid h-full w-full max-w-shell grid-cols-12 gap-6 px-6">
            {COLUMNS.map((_, i) => (
              <div key={i} className="h-full bg-error/10" />
            ))}
          </div>
        </div>
      )}
      {bordersOn && (
        <style>{`.shell-grid [class*="col-span"] { outline: 1px solid var(--error); }`}</style>
      )}
      {widthsOn && <WidthOverlay />}
      {usageOn && <UsageOverlay scan={usage} />}
      <div data-dev-overlay className="fixed right-4 top-4 z-toast hidden flex-col items-end gap-2 lg:flex">
        <Button type="button" variant="outline" size="sm" aria-pressed={gridOn} onClick={() => setGridOn((v) => !v)}>
          {gridOn ? "Columnas: on" : "Columnas: off"}
        </Button>
        <Button type="button" variant="outline" size="sm" aria-pressed={bordersOn} onClick={() => setBordersOn((v) => !v)}>
          {bordersOn ? "Bordes: on" : "Bordes: off"}
        </Button>
        <Button type="button" variant="outline" size="sm" aria-pressed={widthsOn} onClick={() => setWidthsOn((v) => !v)}>
          {widthsOn ? "Anchos: on" : "Anchos: off"}
        </Button>
        <Button type="button" variant="outline" size="sm" aria-pressed={usageOn} onClick={() => setUsageOn((v) => !v)}>
          {usageOn ? "Componentes: on" : "Componentes: off"}
        </Button>
        {usageOn && (
          <div className="rounded-md border border-border bg-white px-2 py-1 text-caption font-medium">
            <span className="text-success-fg">{usage.components} con componentes</span>
            <span className="text-gray-700"> · </span>
            <span className="text-error-fg">{usage.raw} a mano</span>
          </div>
        )}
      </div>
    </>
  );
}
