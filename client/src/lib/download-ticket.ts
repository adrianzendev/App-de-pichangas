import QRCode from "qrcode";

export interface TicketImage {
  title: string;
  venue: string;
  address: string;
  date: string;
  time: string;
  role: string;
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
  const ink = cssColor("--gray-900", "black"), muted = cssColor("--gray-700", "dimgray"), brand = cssColor("--brand", "gold");
  const logo = new Image();
  logo.src = "/logo-pichanguito.webp";
  await logo.decode().catch(() => undefined);

  const { modules } = QRCode.create(t.qrValue, { errorCorrectionLevel: "M" });
  const quietZone = 4;
  const moduleSize = Math.max(2, Math.floor(420 / (modules.size + 2 * quietZone)));
  const qrSize = (modules.size + 2 * quietZone) * moduleSize;

  const c = document.createElement("canvas");
  const ctx = c.getContext("2d")!;
  const details = [
    { text: t.title, font: "800 46px", step: 54, gap: 24, color: ink },
    { text: t.role.toUpperCase(), font: "700 21px", step: 30, gap: 0, color: muted },
    { text: t.name, font: "800 36px", step: 44, gap: 24, color: ink },
    { text: t.date, font: "700 28px", step: 38, gap: 0, color: ink },
    { text: t.time, font: "500 26px", step: 34, gap: 16, color: muted },
    { text: t.venue, font: "700 28px", step: 36, gap: 0, color: ink },
    { text: t.address, font: "500 26px", step: 34, gap: 0, color: muted },
  ].map((block) => {
    ctx.font = block.font + " " + font;
    return { ...block, lines: wrap(ctx, block.text, W - 2 * PAD) };
  });
  const detailsTop = 152;
  const dividerY = detailsTop + details.reduce((height, block) => height + block.lines.length * block.step + block.gap, 0) + 24;
  const qrY = dividerY + 16;
  const H = qrY + qrSize + 78;
  c.width = W;
  c.height = H;

  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = brand;
  ctx.fillRect(0, 0, W, 112);
  ctx.fillStyle = ink;
  ctx.font = "800 27px " + font;
  ctx.textBaseline = "middle";
  if (logo.naturalWidth) {
    const scale = Math.min(212 / logo.naturalWidth, 68 / logo.naturalHeight);
    const height = logo.naturalHeight * scale;
    ctx.drawImage(logo, PAD, (112 - height) / 2, logo.naturalWidth * scale, height);
  } else {
    ctx.fillText("Pichanguito.com", PAD, 56);
  }
  ctx.textAlign = "right";
  ctx.fillText("Entrada #" + t.number, W - PAD, 56);

  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  let y = detailsTop;
  for (const block of details) {
    ctx.font = block.font + " " + font;
    ctx.fillStyle = block.color;
    for (const line of block.lines) {
      ctx.fillText(line, PAD, y, W - 2 * PAD);
      y += block.step;
    }
    y += block.gap;
  }

  ctx.strokeStyle = cssColor("--gray-300", "silver");
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(PAD, dividerY);
  ctx.lineTo(W - PAD, dividerY);
  ctx.stroke();

  const qrX = Math.floor((W - qrSize) / 2);
  ctx.fillStyle = "black";
  for (let row = 0; row < modules.size; row++) {
    for (let col = 0; col < modules.size; col++) {
      if (modules.get(row, col)) {
        ctx.fillRect(qrX + (col + quietZone) * moduleSize, qrY + (row + quietZone) * moduleSize, moduleSize, moduleSize);
      }
    }
  }
  ctx.textAlign = "center";
  ctx.fillStyle = muted;
  ctx.font = "500 24px " + font;
  ctx.fillText("Presenta este QR al ingresar · " + t.people, W / 2, qrY + qrSize + 16);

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
