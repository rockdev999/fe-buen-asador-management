/**
 * Constructor de tickets ESC/POS para impresoras térmicas Epson (TM-T20III).
 *
 * Trabaja con texto Unicode y anchos en columnas; la conversión a bytes se
 * hace al final con `encodeCp858`. Todo texto que entra se normaliza para que
 * cada carácter ocupe exactamente una columna.
 */
import { normalizeForPrinter } from "./cp858";

const ESC = "\x1B";
const GS = "\x1D";

export const ESCPOS = {
  INIT: `${ESC}@`,
  /** Tabla de caracteres PC858 (n = 19) en la TM-T20III. */
  CODEPAGE_PC858: `${ESC}t\x13`,
  ALIGN_LEFT: `${ESC}a\x00`,
  ALIGN_CENTER: `${ESC}a\x01`,
  BOLD_ON: `${ESC}E\x01`,
  BOLD_OFF: `${ESC}E\x00`,
  SIZE_NORMAL: `${GS}!\x00`,
  /** Doble alto: no cambia la cantidad de columnas. */
  SIZE_DOUBLE_HEIGHT: `${GS}!\x01`,
  /** Doble alto y ancho: la mitad de columnas. */
  SIZE_DOUBLE: `${GS}!\x11`,
  /** Avanza solo hasta la cuchilla (sin margen extra) y hace corte parcial. */
  FEED_AND_CUT: `${GS}V\x42\x00`,
} as const;

/** Columnas por línea con la fuente A por defecto. */
export const PAPER_COLUMNS = {
  MM_80: 48,
  MM_58: 32,
} as const;

/** Parte un texto en líneas de `width` columnas, cortando por palabras. */
export function wrapText(text: string, width: number): string[] {
  const safeWidth = Math.max(1, width);
  const lines: string[] = [];
  let current = "";

  for (const word of text.split(/\s+/).filter(Boolean)) {
    let rest = word;
    // Palabra más larga que la línea: se corta a la fuerza.
    while (rest.length > safeWidth) {
      if (current) {
        lines.push(current);
        current = "";
      }
      lines.push(rest.slice(0, safeWidth));
      rest = rest.slice(safeWidth);
    }
    if (!rest) continue;
    if (!current) current = rest;
    else if (current.length + 1 + rest.length <= safeWidth)
      current += ` ${rest}`;
    else {
      lines.push(current);
      current = rest;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [""];
}

/**
 * "Texto ........ valor" en una línea; si no entra, el texto se parte y el
 * valor queda alineado a la derecha en la primera línea.
 */
export function formatRow(left: string, right: string, width: number): string[] {
  const value = right.slice(0, width);
  if (left.length + 1 + value.length <= width) {
    return [left + " ".repeat(width - left.length - value.length) + value];
  }
  const available = width - value.length - 1;
  if (available < 8) {
    // Valor demasiado largo: texto en sus líneas y valor solo a la derecha.
    return [...wrapText(left, width), value.padStart(width)];
  }
  const [first, ...rest] = wrapText(left, available);
  return [
    first + " ".repeat(width - first.length - value.length) + value,
    ...rest,
  ];
}

interface RowOptions {
  indent?: number;
  bold?: boolean;
}

export class TicketBuilder {
  private readonly parts: string[] = [];

  constructor(readonly columns: number) {
    this.parts.push(ESCPOS.INIT, ESCPOS.CODEPAGE_PC858);
  }

  raw(command: string): this {
    this.parts.push(command);
    return this;
  }

  /** Texto envuelto al ancho del papel. */
  text(value: string, { indent = 0, bold = false }: RowOptions = {}): this {
    const pad = " ".repeat(indent);
    const lines = wrapText(normalizeForPrinter(value), this.columns - indent);
    return this.withBold(bold, () => {
      for (const line of lines) this.parts.push(`${pad}${line}\n`);
    });
  }

  /**
   * Texto centrado (envuelto si no entra).
   * - `double`: doble ancho y alto (la mitad de columnas).
   * - `tall`: solo doble alto (mismo ancho y columnas).
   */
  center(value: string, { bold = false, double = false, tall = false } = {}): this {
    const width = double ? Math.floor(this.columns / 2) : this.columns;
    const size = double ? ESCPOS.SIZE_DOUBLE : tall ? ESCPOS.SIZE_DOUBLE_HEIGHT : null;
    this.parts.push(ESCPOS.ALIGN_CENTER);
    if (size) this.parts.push(size);
    this.withBold(bold, () => {
      for (const line of wrapText(normalizeForPrinter(value), width)) {
        this.parts.push(`${line}\n`);
      }
    });
    if (size) this.parts.push(ESCPOS.SIZE_NORMAL);
    this.parts.push(ESCPOS.ALIGN_LEFT);
    return this;
  }

  /** Etiqueta a la izquierda y valor a la derecha. */
  row(label: string, value: string, { indent = 0, bold = false }: RowOptions = {}): this {
    const pad = " ".repeat(indent);
    const lines = formatRow(
      normalizeForPrinter(label),
      normalizeForPrinter(value),
      this.columns - indent,
    );
    return this.withBold(bold, () => {
      for (const line of lines) this.parts.push(`${pad}${line}\n`);
    });
  }

  /** Fila destacada (doble alto y negrita), p. ej. el TOTAL. */
  highlightRow(label: string, value: string): this {
    this.parts.push(ESCPOS.SIZE_DOUBLE_HEIGHT);
    this.row(label, value, { bold: true });
    this.parts.push(ESCPOS.SIZE_NORMAL);
    return this;
  }

  /** Columnas de ancho fijo; la primera ocupa el espacio sobrante. */
  columnsRow(cells: string[], cellWidth: number, { bold = false } = {}): this {
    const [first, ...others] = cells.map(normalizeForPrinter);
    const firstWidth = this.columns - cellWidth * others.length;
    const line =
      first.slice(0, firstWidth).padEnd(firstWidth) +
      others.map((cell) => cell.slice(0, cellWidth).padStart(cellWidth)).join("");
    return this.withBold(bold, () => this.parts.push(`${line}\n`));
  }

  divider(char = "-"): this {
    this.parts.push(`${char.repeat(this.columns)}\n`);
    return this;
  }

  feed(lines = 1): this {
    this.parts.push("\n".repeat(lines));
    return this;
  }

  /** Corta el papel y devuelve el contenido completo. */
  build(): string {
    return [...this.parts, ESCPOS.FEED_AND_CUT].join("");
  }

  private withBold(bold: boolean, write: () => void): this {
    if (bold) this.parts.push(ESCPOS.BOLD_ON);
    write();
    if (bold) this.parts.push(ESCPOS.BOLD_OFF);
    return this;
  }
}
