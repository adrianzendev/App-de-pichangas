import QRCode from "qrcode";

export interface TicketImage {
  title: string;
  venue: string;
  when: string;
  name: string;
  people: string;
  number: string;
  qrValue: string;
  fileName: string;
}

/** Lee un color de marca desde las variables CSS (asi la imagen sigue los tokens del tema). */
const cssColor = (name: string, fallback: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

/** Parte el texto en lineas que quepan en `max` px. */
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > max && line) { lines.push(line); line = word; } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

/** Dibuja la entrada (partido + QR) y la descarga como PDF: sirve sin conexion el dia del partido. */
export async function downloadTicketImage(t: TicketImage): Promise<void> {
  const W = 720, PAD = 48;
  const font = getComputedStyle(document.body).fontFamily || "sans-serif";
  const ink = "black", muted = "dimgray", brand = cssColor("--brand", "gold");
  const qrUrl = await QRCode.toDataURL(t.qrValue, { width: 480, margin: 1, errorCorrectionLevel: "M" });
  const qr = await new Promise<HTMLImageElement>((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fail; i.src = qrUrl; });

  const measure = document.createElement("canvas").getContext("2d")!;
  measure.font = `800 44px ${font}`;
  const titleLines = wrap(measure, t.title.toUpperCase(), W - PAD * 2);
  const H = 120 + titleLines.length * 54 + 150 + 480 + 226;

  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "white"; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = brand; ctx.fillRect(0, 0, W, 88);
  ctx.fillStyle = ink; ctx.textAlign = "center"; ctx.font = `800 34px ${font}`;
  ctx.fillText("MI ENTRADA · PELOTA AMARILLA", W / 2, 56);

  ctx.textAlign = "left";
  let y = 150;
  ctx.font = `800 44px ${font}`;
  for (const l of titleLines) { ctx.fillText(l, PAD, y); y += 54; }
  ctx.font = `500 28px ${font}`; ctx.fillStyle = muted;
  y += 8; ctx.fillText(t.venue, PAD, y);
  ctx.font = `700 30px ${font}`; ctx.fillStyle = ink;
  y += 46; ctx.fillText(t.when, PAD, y);

  y += 44;
  ctx.strokeStyle = "silver"; ctx.lineWidth = 3; ctx.setLineDash([12, 10]);
  ctx.beginPath(); ctx.moveTo(PAD, y); ctx.lineTo(W - PAD, y); ctx.stroke(); ctx.setLineDash([]);

  y += 40;
  const size = 440;
  ctx.drawImage(qr, (W - size) / 2, y, size, size);
  y += size + 56;
  ctx.textAlign = "center"; ctx.fillStyle = ink; ctx.font = `800 36px ${font}`;
  ctx.fillText(t.name, W / 2, y);
  ctx.fillStyle = muted; ctx.font = `500 26px ${font}`;
  y += 42; ctx.fillText(t.people, W / 2, y);
  y += 36; ctx.fillText(`Entrada #${t.number}`, W / 2, y);

  const jpeg = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.95));
  if (!jpeg) throw new Error("No se pudo generar la imagen");
  const blob = new Blob([buildPdf(new Uint8Array(await jpeg.arrayBuffer()), W, H)], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = t.fileName;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** PDF de una sola pagina con la imagen JPEG a pagina completa (sin librerias: cabecera, 5 objetos, xref). */
function buildPdf(jpeg: Uint8Array, w: number, h: number): Uint8Array {
  const pageW = 360, pageH = Math.round((h / w) * pageW);
  const NL = "\n";
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let size = 0;
  const push = (d: string | Uint8Array) => { const b = typeof d === "string" ? enc.encode(d) : d; parts.push(b); size += b.length; };
  const obj = (n: number, body: string | Uint8Array[]) => {
    offsets[n] = size;
    push(n + " 0 obj" + NL);
    if (typeof body === "string") push(body); else body.forEach(push);
    push(NL + "endobj" + NL);
  };
  push("%PDF-1.4" + NL);
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  obj(3, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + pageW + " " + pageH + "] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>");
  obj(4, [enc.encode("<< /Type /XObject /Subtype /Image /Width " + w + " /Height " + h + " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + jpeg.length + " >>" + NL + "stream" + NL), jpeg, enc.encode(NL + "endstream")]);
  const content = "q " + pageW + " 0 0 " + pageH + " 0 0 cm /Im0 Do Q";
  obj(5, "<< /Length " + content.length + " >>" + NL + "stream" + NL + content + NL + "endstream");
  const xref = size;
  push("xref" + NL + "0 6" + NL + "0000000000 65535 f " + NL);
  for (const n of [1, 2, 3, 4, 5]) push(String(offsets[n]).padStart(10, "0") + " 00000 n " + NL);
  push("trailer" + NL + "<< /Size 6 /Root 1 0 R >>" + NL + "startxref" + NL + xref + NL + "%%EOF");
  const out = new Uint8Array(size);
  let p = 0;
  for (const b of parts) { out.set(b, p); p += b.length; }
  return out;
}
