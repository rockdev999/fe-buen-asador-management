import { describe, expect, it } from "vitest";
import { bytesToBase64, encodeCp858, normalizeForPrinter } from "./cp858";
import { ESCPOS, formatRow, TicketBuilder, wrapText } from "./escpos";

describe("encodeCp858", () => {
  it("codifica acentos, eñe y signos de apertura con la tabla PC858", () => {
    expect([...encodeCp858("áéíóúñÑ¡¿€")]).toEqual([
      0xa0, 0x82, 0xa1, 0xa2, 0xa3, 0xa4, 0xa5, 0xad, 0xa8, 0xd5,
    ]);
    expect([...encodeCp858("ÁÉÍÓÚ")]).toEqual([0xb5, 0x90, 0xd6, 0xe0, 0xe9]);
  });

  it("deja pasar los comandos ESC/POS sin cambios", () => {
    expect([...encodeCp858(ESCPOS.CODEPAGE_PC858)]).toEqual([0x1b, 0x74, 0x13]);
  });

  it("reemplaza lo que no existe en PC858 sin cambiar el ancho", () => {
    expect(normalizeForPrinter("a—b−c d…ā漢")).toBe("a-b-c d.a?");
  });

  it("convierte a base64", () => {
    expect(bytesToBase64(new Uint8Array([0x1b, 0x40]))).toBe("G0A=");
  });
});

describe("wrapText", () => {
  it("parte por palabras y corta las demasiado largas", () => {
    expect(wrapText("Hamburguesa doble con queso", 12)).toEqual([
      "Hamburguesa",
      "doble con",
      "queso",
    ]);
    expect(wrapText("abcdefghij", 4)).toEqual(["abcd", "efgh", "ij"]);
  });
});

describe("formatRow", () => {
  it("alinea el valor a la derecha en el ancho exacto", () => {
    const [line] = formatRow("Total", "Bs. 50.00", 20);
    expect(line).toBe("Total      Bs. 50.00");
    expect(line).toHaveLength(20);
  });

  it("envuelve la etiqueta larga y deja el valor en la primera línea", () => {
    const lines = formatRow("Pique macho para cuatro personas", "Bs. 120.00", 24);
    expect(lines[0]).toHaveLength(24);
    expect(lines[0].endsWith("Bs. 120.00")).toBe(true);
    expect(lines.every((l) => l.length <= 24)).toBe(true);
  });
});

describe("TicketBuilder", () => {
  it("inicia, selecciona PC858 y termina con corte", () => {
    const out = new TicketBuilder(48).text("Hola").build();
    expect(out.startsWith(ESCPOS.INIT + ESCPOS.CODEPAGE_PC858)).toBe(true);
    expect(out.endsWith(ESCPOS.FEED_AND_CUT)).toBe(true);
  });

  it("ninguna línea de texto supera las columnas", () => {
    const out = new TicketBuilder(32)
      .row("Un producto con nombre larguísimo de verdad", "Bs. 1,234.50", { indent: 2 })
      .text("x".repeat(70))
      .divider()
      .build();
    const printable = Object.values(ESCPOS).reduce(
      (text, command) => text.split(command).join(""),
      out,
    );
    for (const line of printable.split("\n")) {
      expect(line.length).toBeLessThanOrEqual(32);
    }
  });
});
