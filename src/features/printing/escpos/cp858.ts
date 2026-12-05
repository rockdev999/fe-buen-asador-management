/**
 * Codificación a la página de códigos PC858 (PC850 + €) de Epson.
 *
 * Se codifica en el navegador y se envía a QZ Tray en base64, en lugar de
 * pedirle a QZ que convierta con un `encoding` de Java: así no dependemos de
 * qué charsets incluya el runtime de QZ y el resultado se puede probar.
 * La impresora debe tener la misma tabla activa (`ESC t 19`, ver escpos.ts).
 */

/** Caracteres 0x80–0xFF de PC858, en orden. */
const CP858_HIGH =
  "ÇüéâäàåçêëèïîìÄÅ" +
  "ÉæÆôöòûùÿÖÜø£Ø×ƒ" +
  "áíóúñÑªº¿®¬½¼¡«»" +
  "░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐" +
  "└┴┬├─┼ãÃ╚╔╩╦╠═╬¤" +
  "ðÐÊËÈ€ÍÎÏ┘┌█▄¦Ì▀" +
  "ÓßÔÒõÕµþÞÚÛÙýÝ¯´" +
  "­±‗¾¶§÷¸°¨·¹³²■ ";

const UNICODE_TO_BYTE = new Map<string, number>(
  [...CP858_HIGH].map((char, i) => [char, 0x80 + i]),
);

/** Sustitutos de una sola columna para lo que no existe en PC858. */
const REPLACEMENTS: Record<string, string> = {
  " ": " ", // espacio duro (lo genera Intl.NumberFormat)
  " ": " ",
  "—": "-", // —
  "–": "-", // –
  "−": "-", // −
  "‘": "'",
  "’": "'",
  "“": '"',
  "”": '"',
  "•": "*", // •
  "…": ".", // … (una columna para no romper el ancho)
};

/**
 * Deja el texto solo con caracteres imprimibles en PC858, sin cambiar su
 * cantidad de columnas. Lo que no existe se reemplaza por su letra base
 * (ā → a) o por "?".
 */
export function normalizeForPrinter(text: string): string {
  let out = "";
  for (const char of text) {
    const replaced = REPLACEMENTS[char] ?? char;
    const code = replaced.charCodeAt(0);
    if (code < 0x80 || UNICODE_TO_BYTE.has(replaced)) {
      out += replaced;
      continue;
    }
    const base = replaced.normalize("NFD")[0];
    out += base && base.charCodeAt(0) < 0x80 ? base : "?";
  }
  return out;
}

/**
 * Convierte el contenido ESC/POS a bytes PC858. Los comandos (ESC, GS, …) y
 * el ASCII pasan sin cambios; el resto se normaliza primero.
 */
export function encodeCp858(content: string): Uint8Array {
  const normalized = normalizeForPrinter(content);
  const bytes = new Uint8Array(normalized.length);
  for (let i = 0; i < normalized.length; i++) {
    const char = normalized[i];
    const code = char.charCodeAt(0);
    bytes[i] = code < 0x80 ? code : (UNICODE_TO_BYTE.get(char) ?? 0x3f);
  }
  return bytes;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
