/**
 * Comanda de cocina en ESC/POS (sin precios). Respaldo HTML:
 * `printing/components/KitchenTicketPrint.tsx`.
 *
 *   ================================
 *           FICHA N° 15             <- doble tamaño
 *   ================================
 *   PARA LLEVAR                13:05
 *   Cliente: Juan
 *   --------------------------------
 *   2x CHORIZO
 *      + Queso
 *      ! sin sal
 *   1x REFRESCO
 *   --------------------------------
 */
import { OrderTypeEnum } from "@/constants";
import type { OrderDTO } from "@/features/pos/dto/order.dto";
import type { OrderSnapshot } from "@/features/pos/models/order-snapshot";
import { formatLocalDateTime } from "@/lib/formatters";
import { orderLabel } from "@/lib/order-code";
import { ORDER_TYPE_LABELS } from "@/utils/generalStatus/order-display";
import { TicketBuilder } from "../escpos/escpos";
import { groupTicketUnits, type TicketLine, type TicketUnit } from "./ticket-lines";

/** Lo que necesita la comanda, venga de un pedido nuevo o de uno existente. */
export interface KitchenTicketData {
  orderId: string;
  dailyNumber: number | null;
  orderType: OrderTypeEnum;
  customerName: string | null;
  deliveryAddress: string | null;
  deliveryReference: string | null;
  createdAt: string | null;
  /** Una por unidad (el agrupado se hace al imprimir). */
  units: TicketUnit[];
}

export function kitchenDataFromOrderDTO(dto: OrderDTO): KitchenTicketData {
  return {
    orderId: dto.id,
    dailyNumber: dto.dailyNumber ?? null,
    orderType: dto.type,
    customerName: dto.customerName ?? null,
    deliveryAddress: dto.deliveryAddress ?? null,
    deliveryReference: dto.deliveryReference ?? null,
    createdAt: dto.audit?.createdAt ?? null,
    units: dto.items.flatMap((item) =>
      Array.from({ length: Math.max(1, item.quantity) }, () => ({
        productId: item.product.id,
        name: item.product.name,
        basePrice: 0,
        modifiers: item.modifiers.map((m) => ({ name: m.modifier.name, extraPrice: 0 })),
        notes: item.notes ?? "",
      })),
    ),
  };
}

export function kitchenDataFromSnapshot(
  snapshot: OrderSnapshot,
  orderId: string,
): KitchenTicketData {
  return {
    orderId,
    dailyNumber: snapshot.dailyNumber ?? null,
    orderType: snapshot.orderType,
    customerName: snapshot.customerName,
    deliveryAddress: snapshot.customerAddress,
    deliveryReference: snapshot.deliveryReference,
    createdAt: snapshot.createdAt ?? null,
    units: snapshot.items.flatMap((item) => {
      const units = item.units.map((unit) => ({
        productId: item.productId,
        name: item.name,
        basePrice: 0,
        modifiers: unit.modifiers.map((m) => ({ name: m.name, extraPrice: 0 })),
        notes: unit.notes || item.notes || "",
      }));
      // Cantidad sin detalle por unidad: el resto, sin modificadores.
      const missing = Math.max(0, item.quantity - units.length);
      for (let i = 0; i < missing; i++) {
        units.push({
          productId: item.productId,
          name: item.name,
          basePrice: 0,
          modifiers: [],
          notes: item.notes || "",
        });
      }
      return units;
    }),
  };
}

export function kitchenTicketLines(data: KitchenTicketData): TicketLine[] {
  return groupTicketUnits(data.units);
}

export function kitchenHeadline(data: KitchenTicketData): string {
  return data.dailyNumber != null
    ? `FICHA N° ${data.dailyNumber}`
    : `PEDIDO ${orderLabel(null, data.orderId)}`;
}

export function buildKitchenTicket(
  data: KitchenTicketData,
  { columns, isReprint = false }: { columns: number; isReprint?: boolean },
): string {
  const t = new TicketBuilder(columns);

  t.divider("=");
  t.center(kitchenHeadline(data), { bold: true, double: true });
  t.divider("=");
  if (isReprint) t.center("*** REIMPRESIÓN ***", { bold: true });

  const type = (ORDER_TYPE_LABELS[data.orderType] ?? data.orderType).toUpperCase();
  t.row(type, data.createdAt ? formatLocalDateTime(data.createdAt).slice(-5) : "", { bold: true });
  if (data.customerName) t.text(`Cliente: ${data.customerName}`);
  if (data.orderType === OrderTypeEnum.DELIVERY) {
    if (data.deliveryAddress) t.text(`Dirección: ${data.deliveryAddress}`);
    if (data.deliveryReference) t.text(`Ref.: ${data.deliveryReference}`);
  }
  t.divider();

  for (const line of kitchenTicketLines(data)) {
    t.text(`${line.quantity}x ${line.name.toUpperCase()}`, { bold: true });
    for (const modifier of line.modifiers) t.text(`+ ${modifier.name}`, { indent: 3 });
    if (line.notes) t.text(`! ${line.notes}`, { indent: 3 });
  }
  t.divider();

  return t.build();
}
