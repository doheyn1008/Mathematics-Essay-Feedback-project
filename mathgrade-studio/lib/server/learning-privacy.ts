export function redactDirectIdentifiers(text: string): string {
  return text.normalize("NFC").replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, "")
    .replace(/[\p{L}\p{N}._%+-]+[@＠][\p{L}\p{N}.-]+[.．][\p{L}]{2,}/gu, "[가림]")
    .replace(/\b\d{6}[\s-]?\d{7}\b/g, "[가림]")
    .replace(/(?:\+82[\s-]?|\b0)1[016789][\s.-]?\d{3,4}[\s.-]?\d{4}\b/g, "[가림]")
    .replace(/\b0(?:2|[3-6][1-5])[\s.-]?\d{3,4}[\s.-]?\d{4}\b/g, "[가림]")
    .replace(/https?:\/\/[^\s<>]+/gi, "[가림]");
}
