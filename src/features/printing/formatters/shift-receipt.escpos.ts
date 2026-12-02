/**
 * Comprobante de cierre de caja en ESC/POS. Replica
 * `shifts/components/ShiftReceiptPrint.tsx` (respaldo del navegador).
 */
import { PaymentMethodEnum, ShiftStatusEnum } from "@/constants";
import type { ShiftReceipt } from "@/features/pos/models/shift";
import { formatLocalDateTime } from "@/lib/formatters";
import { t as i18n } from "@/locales/es";
import { PAYMENT_LABELS } from "@/utils/generalStatus/sale-display";
import { TicketBuilder } from "../escpos/escpos";

const METHOD_ORDER = [
  PaymentMethodEnum.CASH,
  PaymentMethodEnum.BANK_TRANSFER,
  PaymentMethodEnum.QR,
];

const STATUS_LABEL: Partial<Record<ShiftStatusEnum, string>> = {
  [ShiftStatusEnum.PENDING]: "PENDIENTE DE APROBACIÓN",
  [ShiftStatusEnum.CLOSED]: "APROBADO",
};

const CATEGORY_LABELS = i18n.finances.expense.categories as Record<string, string>;

/** Monto sin símbolo, formato local ("15 034,00"); "-" si no hay dato. */
function num(value: number | null | undefined): string {
  if (value == null) return "-";
  return value.toLocaleString("es-BO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function buildShiftReceipt(
  receipt: ShiftReceipt,
  { columns }: { columns: number },
): string {
  const t = new TicketBuilder(columns);
  const methods = METHOD_ORDER.map((method) => ({
    method,
    sales: receipt.sales.byPaymentMethod.find((m) => m.method === method),
    rec: receipt.reconciliation.find((r) => r.method === method),
  }));
  const { cashDrawer, totals } = receipt;

  t.center("CIERRE DE CAJA", { bold: true, double: true });
  t.center(
    receipt.location.address
      ? `${receipt.location.name} - ${receipt.location.address}`
      : receipt.location.name,
  );
  t.row("Cajero", receipt.cashier.name);
  t.row("Apertura", formatLocalDateTime(receipt.openedAt));
  t.row("Cierre", receipt.closedAt ? formatLocalDateTime(receipt.closedAt) : "-");
  t.row("Estado", STATUS_LABEL[receipt.status] ?? receipt.status);

  t.divider();
  t.row(`VENTAS (${receipt.sales.count})`, num(receipt.sales.total), { bold: true });
  for (const { method, sales } of methods) {
    t.row(`${PAYMENT_LABELS[method]} (${sales?.count ?? 0})`, num(sales?.total ?? 0), {
      indent: 2,
    });
  }
  t.row(
    `Anuladas (${receipt.sales.annulled.count})`,
    num(receipt.sales.annulled.total),
  );

  t.divider();
  t.row(`EGRESOS (${receipt.expenses.count})`, num(receipt.expenses.total), {
    bold: true,
  });
  for (const item of receipt.expenses.items) {
    const category = CATEGORY_LABELS[item.category] ?? item.category;
    t.row(`${item.description} - ${category}`, num(item.amount), { indent: 2 });
  }
  t.row(`NÓMINA (${receipt.payroll.count})`, num(receipt.payroll.total), {
    bold: true,
  });
  for (const item of receipt.payroll.items) {
    t.row(
      item.roleDescription
        ? `${item.employeeName} - ${item.roleDescription}`
        : item.employeeName,
      num(item.amount),
      { indent: 2 },
    );
  }

  t.divider();
  t.text("CUADRE DE CAJA (EFECTIVO)", { bold: true });
  t.row("Fondo inicial", num(cashDrawer.initialAmount), { indent: 2 });
  t.row("+ Ventas en efectivo", num(cashDrawer.cashSales), { indent: 2 });
  t.row("- Egresos", num(cashDrawer.expenses), { indent: 2 });
  t.row("- Nómina", num(cashDrawer.payroll), { indent: 2 });
  t.row("= Esperado", num(cashDrawer.expected), { indent: 2, bold: true });
  t.row("Declarado", num(cashDrawer.declared), { indent: 2 });
  t.row("Diferencia", num(cashDrawer.difference), { indent: 2, bold: true });

  t.divider();
  // Tres columnas numéricas; en 58 mm quedan más angostas.
  const cell = columns >= 42 ? 11 : 8;
  t.columnsRow(["CONCILIACIÓN", "Declarado", "Esperado", "Dif."], cell, {
    bold: true,
  });
  for (const { method, rec } of methods) {
    t.columnsRow(
      [PAYMENT_LABELS[method], num(rec?.declared), num(rec?.expected), num(rec?.difference)],
      cell,
    );
  }
  t.columnsRow(
    ["TOTAL", num(totals.declared), num(totals.expected), num(totals.difference)],
    cell,
    { bold: true },
  );

  t.divider();
  if (receipt.notes) t.text(`Nota cajero: ${receipt.notes}`);
  if (receipt.review) {
    const review = receipt.review;
    t.text(
      `Aprobado por ${review.reviewedBy.name} · ${formatLocalDateTime(review.reviewedAt)}` +
        (review.notes ? ` - ${review.notes}` : ""),
    );
  }

  t.feed(2);
  t.text("Firma cajero: ____________________");
  t.feed(1);
  t.center(`Impreso: ${formatLocalDateTime(receipt.generatedAt)}`);

  return t.build();
}
