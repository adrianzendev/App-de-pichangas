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

/** Dibuja la entrada (partido + QR) como PDF: sirve sin conexion el dia del partido. */
async function ticketPdf(t: TicketImage): Promise<Blob> {
  const W = 720, CARD_X = 28, CARD_W = W - 2 * CARD_X, PAD = 40, X = CARD_X + PAD, INNER = CARD_W - 2 * PAD;
  const SCALE = 2; // el doble de pixeles: el QR y el texto se ven nitidos al ampliar o imprimir
  const font = getComputedStyle(document.body).fontFamily || "sans-serif";
  const ink = cssColor("--gray-900", "black"), muted = cssColor("--gray-700", "dimgray");
  const brand = cssColor("--brand", "gold"), line = cssColor("--gray-300", "silver"), canvasBg = cssColor("--gray-100", "whitesmoke");
  const okBg = cssColor("--success-bg", "honeydew"), okFg = cssColor("--success-fg", "darkgreen");
  const logo = new Image();
  logo.src = "/logo-pichanguito.webp";
  await logo.decode().catch(() => undefined);

  const { modules } = QRCode.create(t.qrValue, { errorCorrectionLevel: "M" });
  const quietZone = 2;
  const moduleSize = Math.max(2, Math.floor(400 / (modules.size + 2 * quietZone)));
  const qrSize = (modules.size + 2 * quietZone) * moduleSize;

  const c = document.createElement("canvas");
  const ctx = c.getContext("2d")!;
  const lines = (text: string, spec: string, max: number) => { ctx.font = spec + " " + font; return wrap(ctx, text, max); };
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

  // Medidas: se calcula todo antes de dibujar para saber el alto del lienzo.
  const HEADER = 112, TOP = HEADER + 36;
  const titleLines = lines(t.title, "800 48px", INNER);
  const COL = INNER / 2, COL_GAP = 16;
  const cells = [
    { label: "FECHA", text: cap(t.date) }, { label: "HORA", text: t.time },
    { label: "SEDE", text: t.venue }, { label: "DIRECCIÓN", text: t.address },
  ].map((cell) => ({ ...cell, lines: lines(cell.text, "700 26px", COL - COL_GAP) }));
  const rowH = [Math.max(cells[0].lines.length, cells[1].lines.length), Math.max(cells[2].lines.length, cells[3].lines.length)].map((n) => 22 + 32 * n + 22);

  let y = TOP;
  const pillY = y; y += 40 + 18;
  const titleY = y; y += titleLines.length * 56 + 8;
  const nameLabelY = y; y += 26;
  const nameY = y; y += 44 + 28;
  const gridY = y; y += rowH[0] + rowH[1] + 12;
  const perfY = y + 8; y = perfY + 28;
  const qrBoxY = y, qrBoxPad = 20, qrBoxSize = qrSize + 2 * qrBoxPad; y += qrBoxSize + 24;
  const captionY = y; y += 30 + 30;
  const numberY = y; y += 28 + 36;
  const cardH = y;
  const H = CARD_X + cardH + CARD_X;

  c.width = W * SCALE;
  c.height = H * SCALE;
  ctx.scale(SCALE, SCALE);
  const card = { x: CARD_X, y: CARD_X, w: CARD_W, h: cardH };
  const Y = (v: number) => card.y + v; // las medidas de arriba son relativas a la tarjeta

  ctx.fillStyle = canvasBg;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(card.x, card.y, card.w, card.h, 32);
  ctx.clip();
  ctx.fillStyle = "white";
  ctx.fillRect(card.x, card.y, card.w, card.h);

  // Cabecera de marca
  ctx.fillStyle = brand;
  ctx.fillRect(card.x, card.y, card.w, HEADER);
  ctx.textBaseline = "middle";
  if (logo.naturalWidth) {
    const scale = Math.min(212 / logo.naturalWidth, 64 / logo.naturalHeight);
    const h = logo.naturalHeight * scale;
    ctx.drawImage(logo, X, Y((HEADER - h) / 2), logo.naturalWidth * scale, h);
  } else {
    ctx.fillStyle = ink; ctx.font = "800 27px " + font; ctx.textAlign = "left";
    ctx.fillText("Pichanguito.com", X, Y(HEADER / 2));
  }
  ctx.fillStyle = ink;
  ctx.textAlign = "right";
  ctx.font = "600 18px " + font;
  ctx.fillText("ENTRADA", card.x + card.w - PAD, Y(HEADER / 2 - 16));
  ctx.font = "800 34px " + font;
  ctx.fillText("N.° " + t.number, card.x + card.w - PAD, Y(HEADER / 2 + 14));

  // Estado (pastilla)
  ctx.textAlign = "left";
  ctx.font = "700 20px " + font;
  const pillText = t.role.toUpperCase();
  const pillW = ctx.measureText(pillText).width + 36;
  ctx.fillStyle = okBg;
  ctx.beginPath(); ctx.roundRect(X, Y(pillY), pillW, 40, 20); ctx.fill();
  ctx.fillStyle = okFg;
  ctx.fillText(pillText, X + 18, Y(pillY + 21));

  // Titulo y jugador
  ctx.textBaseline = "top";
  ctx.fillStyle = ink;
  ctx.font = "800 48px " + font;
  titleLines.forEach((l, i) => ctx.fillText(l, X, Y(titleY + i * 56), INNER));
  ctx.fillStyle = muted;
  ctx.font = "600 18px " + font;
  ctx.fillText("JUGADOR", X, Y(nameLabelY));
  ctx.fillStyle = ink;
  ctx.font = "700 36px " + font;
  ctx.fillText(t.name, X, Y(nameY), INNER);

  // Datos en dos columnas
  cells.forEach((cell, i) => {
    const row = Math.floor(i / 2), col = i % 2;
    const cx = X + col * COL, cy = gridY + (row ? rowH[0] : 0);
    ctx.fillStyle = muted;
    ctx.font = "600 18px " + font;
    ctx.fillText(cell.label, cx, Y(cy));
    ctx.fillStyle = ink;
    ctx.font = "700 26px " + font;
    cell.lines.forEach((l, n) => ctx.fillText(l, cx, Y(cy + 26 + n * 32), COL - COL_GAP));
  });

  // Corte de la entrada: linea punteada con muescas a los lados
  ctx.strokeStyle = line;
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ctx.beginPath(); ctx.moveTo(card.x + 28, Y(perfY)); ctx.lineTo(card.x + card.w - 28, Y(perfY)); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = canvasBg;
  for (const nx of [card.x, card.x + card.w]) { ctx.beginPath(); ctx.arc(nx, Y(perfY), 16, 0, Math.PI * 2); ctx.fill(); }

  // QR dentro de una caja con borde
  const boxX = Math.floor((W - qrBoxSize) / 2);
  ctx.strokeStyle = line;
  ctx.beginPath(); ctx.roundRect(boxX, Y(qrBoxY), qrBoxSize, qrBoxSize, 20); ctx.stroke();
  const qrX = boxX + qrBoxPad, qrY = Y(qrBoxY) + qrBoxPad;
  ctx.fillStyle = "black";
  for (let row = 0; row < modules.size; row++) {
    for (let col = 0; col < modules.size; col++) {
      if (modules.get(row, col)) {
        ctx.fillRect(qrX + (col + quietZone) * moduleSize, qrY + (row + quietZone) * moduleSize, moduleSize, moduleSize);
      }
    }
  }

  ctx.textAlign = "center";
  ctx.fillStyle = ink;
  ctx.font = "700 26px " + font;
  ctx.fillText("Presenta este QR al ingresar", W / 2, Y(captionY));
  ctx.fillStyle = muted;
  ctx.font = "500 22px " + font;
  ctx.fillText(t.people + " · N.° " + t.number, W / 2, Y(numberY));
  ctx.restore();

  const jpeg = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.95));
  if (!jpeg) throw new Error("No se pudo generar la imagen");
  return new Blob([buildPdf(new Uint8Array(await jpeg.arrayBuffer()), c.width, c.height)], { type: "application/pdf" });
}

function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = fileName;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Descarga la entrada como PDF. */
export async function downloadTicketImage(t: TicketImage): Promise<void> {
  saveBlob(await ticketPdf(t), t.fileName);
}

/** Comparte la entrada como archivo (WhatsApp, etc.); si el aparato no puede compartir archivos, la descarga. */
export async function shareTicketImage(t: TicketImage): Promise<void> {
  const blob = await ticketPdf(t);
  const file = new File([blob], t.fileName, { type: "application/pdf" });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: t.title }); } catch { /* el usuario cerro la hoja */ }
    return;
  }
  saveBlob(blob, t.fileName);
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
