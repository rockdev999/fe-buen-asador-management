import { describe, expect, it } from "vitest";
import { OrderEnum, OrderStatusEnum, OrderTypeEnum } from "@/constants";
import type { OrderDTO, OrderItemDTO } from "@/features/pos/dto/order.dto";
import { buildKitchenTicket, kitchenDataFromOrderDTO } from "./kitchen-ticket.escpos";

let seq = 0;
function item(
  name: string,
  modifiers: string[] = [],
  notes = "",
): OrderItemDTO {
  seq += 1;
  return {
    id: `i${seq}`,
    product: { id: `p-${name}`, name, price: 15 },
    quantity: 1,
    unitPrice: 15,
    notes,
    modifiers: modifiers.map((m, i) => ({
      id: `m${seq}-${i}`,
      modifier: { id: `mod-${m}`, name: m },
      extraPrice: 2,
    })),
  };
}

function makeOrder(overrides: Partial<OrderDTO> = {}): OrderDTO {
  return {
    id: "e0131c53-aaaa-4bbb-8ccc-dddddddddddd",
    dailyNumber: 15,
    type: OrderTypeEnum.TAKEAWAY,
    channel: Object.values(OrderEnum)[0],
    status: OrderStatusEnum.READY,
    location: { id: "loc", name: "Casa Matriz" } as OrderDTO["location"],
    customerName: "Juan",
    items: [
      item("Chorizo", ["Queso"], "sin sal"),
      item("Chorizo", ["Queso"], "sin sal"),
      item("Chorizo"),
      item("Refresco", [], "sin hielo"),
    ],
    subtotal: 64,
    total: 64,
    audit: { createdAt: "2026-12-01T17:05:00.000Z" } as OrderDTO["audit"],
    ...overrides,
  };
}

describe("buildKitchenTicket", () => {
  const out = buildKitchenTicket(kitchenDataFromOrderDTO(makeOrder()), { columns: 32 });

  it("agrupa unidades idénticas con modificadores y notas", () => {
    expect(out).toContain("2x CHORIZO\n");
    expect(out).toContain("   + Queso\n");
    expect(out).toContain("   ! sin sal\n");
    expect(out).toContain("1x CHORIZO\n");
    expect(out).toContain("1x REFRESCO\n");
    expect(out).toContain("   ! sin hielo\n");
  });

  it("muestra número, tipo de pedido y hora local, sin precios", () => {
    expect(out).toContain("FICHA N° 15");
    expect(out).toMatch(/PARA LLEVAR\s+13:05/);
    expect(out).toContain("Cliente: Juan");
    expect(out).not.toContain("Bs.");
  });

  it("sin número del día usa el código corto", () => {
    const old = buildKitchenTicket(kitchenDataFromOrderDTO(makeOrder({ dailyNumber: null })), {
      columns: 32,
    });
    expect(old).toContain("PEDIDO #E0131C53");
  });

  it("delivery agrega dirección y referencia; reimpresión se marca", () => {
    const delivery = buildKitchenTicket(
      kitchenDataFromOrderDTO(
        makeOrder({
          type: OrderTypeEnum.DELIVERY,
          deliveryAddress: "Av. Siempre Viva 742",
          deliveryReference: "Portón verde",
        }),
      ),
      { columns: 48, isReprint: true },
    );
    expect(delivery).toContain("Dirección: Av. Siempre Viva 742");
    expect(delivery).toContain("Ref.: Portón verde");
    expect(delivery).toContain("REIMPRESIÓN");
  });
});
