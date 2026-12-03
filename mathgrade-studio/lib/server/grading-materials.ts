import { PDFDocument } from "pdf-lib";
import type { AiGradeInput } from "./ai-provider";
import { HttpError } from "./validation";

const materialError = () => new HttpError(422, "AI 첨삭에 사용할 PDF의 페이지 또는 이미지의 해상도를 확인하세요.", "AI_INVALID_MATERIAL");

function imageSize(bytes: Uint8Array, type: string): [number, number] | null {
  const b = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (type === "image/png" && bytes.length >= 24 && b.getUint32(0) === 0x89504e47 && b.getUint32(4) === 0x0d0a1a0a && b.getUint32(12) === 0x49484452) {
    return [b.getUint32(16), b.getUint32(20)];
  }
  if (type === "image/webp" && bytes.length >= 30 && b.getUint32(0) === 0x52494646 && b.getUint32(8) === 0x57454250) {
    const chunk = b.getUint32(12);
    if (chunk === 0x56503858) return [1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16)), 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16))];
    if (chunk === 0x5650384c && bytes[20] === 0x2f) {
      const packed = b.getUint32(21, true);
      return [1 + (packed & 0x3fff), 1 + ((packed >>> 14) & 0x3fff)];
    }
    if (chunk === 0x56503820 && bytes[23] === 0x9d && b.getUint16(24) === 0x012a) return [b.getUint16(26, true) & 0x3fff, b.getUint16(28, true) & 0x3fff];
    return null;
  }
  if (type !== "image/jpeg" || bytes.length < 4 || b.getUint16(0) !== 0xffd8) return null;
  for (let at = 2; at + 8 < bytes.length;) {
    if (bytes[at++] !== 0xff) return null;
    while (bytes[at] === 0xff) at++;
    if (at + 7 >= bytes.length) return null;
    const tag = bytes[at++];
    if (tag === 0xda || tag === 0xd9) return null;
    const length = b.getUint16(at);
    if (length < 2 || at + length > bytes.length) return null;
    if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(tag) && length >= 8) {
      return [b.getUint16(at + 5), b.getUint16(at + 3)];
    }
    at += length;
  }
  return null;
}

async function readPrefix(file: AiGradeInput["attachments"][number], limit: number) {
  const bytes = new Uint8Array(Math.min(file.size, limit));
  const reader = (await file.open()).getReader();
  let offset = 0;
  try {
    while (offset < bytes.length) {
      const next = await reader.read();
      if (next.done) break;
      const part = next.value.subarray(0, bytes.length - offset);
      bytes.set(part, offset);
      offset += part.length;
    }
    return bytes.subarray(0, offset);
  } finally { await reader.cancel().catch(() => undefined); }
}

export async function inspectGradingMaterials(input: AiGradeInput) {
  let pages = 0;
  const problemFiles = input.attachments.filter(file => file.role === "problem" || file.role === "mixed");
  const candidate = problemFiles.length === 1 && problemFiles[0].role === "problem" ? problemFiles[0] : null;
  let originalPdfSha256: string | undefined;
  for (const file of input.attachments) {
    if (file.type === "application/pdf") {
      if (file.size > 8_000_000) throw new HttpError(413, "고도화 채점용 PDF는 파일당 8MB까지 사용할 수 있습니다.", "AI_MATERIAL_TOO_LARGE");
      try {
        const bytes = await readPrefix(file, file.size);
        if (bytes.length !== file.size || new TextDecoder().decode(bytes.subarray(0, 5)) !== "%PDF-") throw materialError();
        const pdf = await PDFDocument.load(bytes, { throwOnInvalidObject: true, updateMetadata: false });
        const count = pdf.getPageCount();
        if (count < 1 || count > 12) throw materialError();
        pages += count;
        if (file === candidate) originalPdfSha256 = Buffer.from(await crypto.subtle.digest("SHA-256", bytes)).toString("hex");
      } catch { throw materialError(); }
    } else {
      const size = imageSize(await readPrefix(file, file.type === "image/jpeg" ? 512_000 : 32), file.type);
      if (!size || size[0] < 1 || size[1] < 1 || Math.max(...size) > 12_000 || size[0] * size[1] > 40_000_000) throw materialError();
      pages++;
    }
    if (pages > 24) throw new HttpError(413, "고도화 채점에는 이미지와 PDF를 합쳐 최대 24쪽을 사용할 수 있습니다.", "AI_MATERIAL_TOO_LARGE");
  }
  return originalPdfSha256;
}
