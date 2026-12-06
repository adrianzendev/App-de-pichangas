// Prepara una imagen antes de subirla: si pasa del tope del servidor, la reduce en el navegador (JPEG).
import { IMAGE_SOURCE_MAX_BYTES, IMAGE_SOURCE_MAX_MB, UPLOAD_MAX_BYTES, UPLOAD_MAX_MB } from "@shared/limits";

// Lado mayor y calidad de cada intento: el primero conserva legibles los comprobantes.
const ATTEMPTS = [
  { side: 2400, quality: 0.85 },
  { side: 2000, quality: 0.75 },
  { side: 1600, quality: 0.7 },
];

const tooBig = () => new Error(`La imagen pesa demasiado y no se pudo reducir a ${UPLOAD_MAX_MB} MB`);

export async function prepareImage(file: File): Promise<File> {
  if (file.size <= UPLOAD_MAX_BYTES) return file;
  if (file.size > IMAGE_SOURCE_MAX_BYTES) throw new Error(`La imagen pesa más de ${IMAGE_SOURCE_MAX_MB} MB`);
  // "from-image": respeta la orientacion EXIF de las fotos del celular.
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => { throw tooBig(); }); // token-ok: opcion de canvas
  try {
    for (const { side, quality } of ATTEMPTS) {
      const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) break;
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
      if (blob && blob.size <= UPLOAD_MAX_BYTES) return new File([blob], `${file.name.replace(/\.[^.]+$/, "")}.jpg`, { type: "image/jpeg" });
    }
  } finally {
    bitmap.close();
  }
  throw tooBig();
}
