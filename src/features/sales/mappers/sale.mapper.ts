import { mapLocationDTOToModel } from "@/features/locations/mappers/location.mapper";
import { ManagerSalePageItemDTO, SaleDTO, SalePageItemDTO } from "../dto/sale.dto";
import {
  ManagerSalePageItem,
  Sale,
  SalePageItem,
  SaleProductGroup,
} from "../models/sale";
import { mapOrderSaleItemDTOToModel } from "../../pos/mappers/order.mapper";
import { OrderSaleItem } from "../../pos/models/order";

function groupDetails(details: OrderSaleItem[]): SaleProductGroup[] {
  const map = new Map<string, SaleProductGroup>();

  for (const detail of details) {
    const pid = detail.product.id;

    if (!map.has(pid)) {
      map.set(pid, {
        productId: pid,
        name: detail.product.name,
        unitCount: 0,
        total: 0,
        units: [],
      });
    }

    const group = map.get(pid)!;
    group.unitCount += detail.quantity;
    group.total += detail.itemSubtotal;
    group.units.push({
      // Vacío si no hay: cada vista decide si muestra un texto de relleno.
      modifierLabel: detail.modifiers.map((m) => m.modifier.name).join(", "),
      basePrice: detail.unitPrice,
      modifiers: detail.modifiers.map((m) => ({
        name: m.modifier.name,
        extraPrice: m.extraPrice,
      })),
      subtotal: detail.itemSubtotal,
      notes: detail.notes ?? "",
    });
  }

  return Array.from(map.values());
}

export const mapSaleDTOtoModel = (dto: SaleDTO): Sale => {
  const details = dto.details.map((detail) =>
    mapOrderSaleItemDTOToModel(detail, detail.itemSubtotal),
  );
  return {
    id: dto.id,
    ticketCode: dto.ticketCode,
    orderId: dto.order?.id ?? "",
    orderDailyNumber: dto.order?.dailyNumber ?? null,
    customerName: dto.customerName ?? null,
    orderType: dto.orderType,
    status: dto.status,
    location: mapLocationDTOToModel(dto.location),
    cashier: {
      id: dto.cashier.id,
      name: dto.cashier.name,
    },
    shift: {
      id: dto.shift.id,
      status: dto.shift.status,
    },
    subtotal: dto.subtotal,
    totalDiscount: dto.totalDiscount,
    total: dto.total,
    receivedAmount: dto.receivedAmount,
    change: dto.change,
    paymentMethod: dto.paymentMethod,
    details: dto.details.map((detail) =>
      mapOrderSaleItemDTOToModel(detail, detail.itemSubtotal),
    ),
    groups: groupDetails(details),
    annulmentReason: dto.annulmentReason,
    isOffline: dto.isOffline ?? false,
    priceMismatch: dto.priceMismatch ?? false,
    syncedAt: dto.syncedAt ?? null,
    printCount: dto.printCount ?? 0,
    lastPrintedAt: dto.lastPrintedAt ?? null,
    audit: dto.audit,
  };
};

export const mapSalePageItemDTOToModel = (
  dto: SalePageItemDTO,
): SalePageItem => ({
  id: dto.id,
  ticketCode: dto.ticketCode,
  customerName: dto.customerName ?? null,
  status: dto.status,
  total: dto.total,
  paymentMethod: dto.paymentMethod,
  cashier: {
    id: dto.cashier.id,
    name: dto.cashier.name,
  },
  createdAt: new Date(dto.createdAt),
  isOffline: dto.isOffline ?? false,
});

export const mapManagerSalePageItemDTOToModel = (
  dto: ManagerSalePageItemDTO,
): ManagerSalePageItem => ({
  ...mapSalePageItemDTOToModel(dto),
  locationId: dto.location.id,
  locationName: dto.location.name,
});
