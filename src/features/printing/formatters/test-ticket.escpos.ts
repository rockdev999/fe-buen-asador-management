import { formatLocalDateTime } from "@/lib/formatters";
import { formatMoney } from "@/lib/utils";
import { TicketBuilder } from "../escpos/escpos";

/** Ticket para verificar ancho, tildes, negrita y corte. */
export function buildTestTicket(printerName: string, columns: number): string {
  const t = new TicketBuilder(columns);
  t.center("FICHA N° 99", { bold: true, tall: true });
  t.center("Buen Asador - Prueba", { bold: true });
  t.center("Prueba de impresión");
  t.divider();
  t.row("Impresora", printerName);
  t.row("Columnas", String(columns));
  t.row("Fecha", formatLocalDateTime(new Date()));
  t.divider();
  t.text("Acentos: áéíóú ÁÉÍÓÚ ñÑ ü ¡Hola! ¿Qué tal?");
  t.text("Regla:");
  t.text("1234567890".repeat(Math.ceil(columns / 10)).slice(0, columns));
  t.row("Producto con un nombre bastante largo para envolver", formatMoney(1234.5));
  t.divider();
  t.row("TOTAL", formatMoney(1234.5), { bold: true });
  t.divider();
  t.center("Si lees esto completo, la impresora está lista.");
  return t.build();
}
