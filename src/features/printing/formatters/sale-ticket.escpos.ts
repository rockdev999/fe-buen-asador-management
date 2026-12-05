/**
 * Ficha (ticket de venta) en ESC/POS. El respaldo HTML es
 * `pos/components/reviewAndPayment/TicketPrint.tsx`: si se cambia el diseño
 * aquí, conviene reflejarlo allí.
 *
 *            FICHA N° 15          <- doble alto (lo que se dice en voz alta)
 *     Buen Asador - Casa Matriz   <- centrado; si no entra, en dos líneas
 *      CENT-20261201-A1B2C3D4
 *   ------------------------------
 *   Fecha            01/12/2026 13:05
 *   2 Chorizo               Bs. 30.00   <- precio una vez por línea
 *     + Queso                Bs. 4.00   <- solo si el modificador cuesta
 *     + Sin cebolla
 *     ! sin sal
 *   ------------------------------
 *   TOTAL                   Bs. 34.00
 *          ¡Vuelva pronto!
 */
import { OrderTypeEnum, PaymentMethodEnum } from "@/constants";
import type { Sale } from "@/features/sales/models/sale";
import { formatLocalDateTime } from "@/lib/formatters";
import { formatMoney } from "@/lib/utils";
import { ORDER_TYPE_LABELS } from "@/utils/generalStatus/order-display";
import { PAYMENT_LABELS } from "@/utils/generalStatus/sale-display";
import { TicketBuilder } from "../escpos/escpos";
import { groupTicketUnits, type TicketLine } from "./ticket-lines";

export interface SaleTicketOptions {
  columns: number;
  /** Agrega la marca "REIMPRESIÓN" para distinguirlo del original. */
  isReprint?: boolean;
}

/** Líneas de la ficha: unidades idénticas agrupadas, con sus precios. */
export function saleTicketLines(sale: Sale): TicketLine[] {
  return groupTicketUnits(
    sale.groups.flatMap((group) =>
      group.units.map((unit) => ({
        productId: group.productId,
        name: group.name,
        basePrice: unit.basePrice,
        modifiers: unit.modifiers,
        notes: unit.notes,
      })),
    ),
  );
}

/** "Buen Asador - Casa Matriz": marca y sucursal en una sola línea centrada. */
export function saleTicketBrand(sale: Sale): string {
  const location = sale.location.name?.trim();
  return location ? `Buen Asador - ${location}` : "Buen Asador";
}

/** Nombre del cliente, o null si no llegó (vacío o solo espacios). */
export function saleTicketCustomer(sale: Sale): string | null {
  return sale.customerName?.trim() || null;
}

/** Encabezado grande: número de ficha del día; null si la venta no lo tiene. */
export function saleTicketHeadline(sale: Sale): string | null {
  if (sale.orderDailyNumber != null) return `FICHA N° ${sale.orderDailyNumber}`;
  return null;
}

export function buildSaleTicket(
  sale: Sale,
  { columns, isReprint = false }: SaleTicketOptions,
): string {
  const t = new TicketBuilder(columns);
  const headline = saleTicketHeadline(sale);
  const localOnly = sale.isOffline && !sale.syncedAt;

  // Solo doble alto: destaca sin ocupar media línea como el doble ancho.
  if (headline) t.center(headline, { bold: true, tall: true });
  t.center(saleTicketBrand(sale), { bold: true });
  t.center(sale.ticketCode);
  if (localOnly) t.center("Sin conexión");
  if (isReprint) t.center("*** REIMPRESIÓN ***", { bold: true });
  t.divider();

  t.row(
    "Fecha",
    sale.audit.createdAt ? formatLocalDateTime(sale.audit.createdAt) : "--",
  );
  const customer = saleTicketCustomer(sale);
  if (customer) t.row("Cliente", customer);
  t.row(
    "Tipo",
    ORDER_TYPE_LABELS[sale.orderType as OrderTypeEnum] ?? sale.orderType,
  );
  t.divider();

  for (const line of saleTicketLines(sale)) {
    t.row(`${line.quantity} ${line.name}`, formatMoney(line.baseTotal));
    for (const modifier of line.modifiers) {
      if (modifier.total > 0) {
        t.row(`+ ${modifier.name}`, formatMoney(modifier.total), { indent: 2 });
      } else {
        t.text(`+ ${modifier.name}`, { indent: 2 });
      }
    }
    if (line.notes) t.text(`! ${line.notes}`, { indent: 2 });
  }
  t.divider();

  if (sale.totalDiscount > 0) {
    t.row("Subtotal", formatMoney(sale.subtotal));
    t.row("Descuento", `- ${formatMoney(sale.totalDiscount)}`);
  }
  t.row("TOTAL", formatMoney(sale.total), { bold: true });
  t.row("Pago", sale.paymentMethod ? PAYMENT_LABELS[sale.paymentMethod] : "--");
  // Recibido y cambio solo tienen sentido en efectivo.
  if (sale.paymentMethod === PaymentMethodEnum.CASH) {
    t.row("Recibido", formatMoney(sale.receivedAmount));
    t.row("Cambio", formatMoney(sale.change));
  }
  t.divider();
  t.center("¡Vuelva pronto!");

  return t.build();
}
