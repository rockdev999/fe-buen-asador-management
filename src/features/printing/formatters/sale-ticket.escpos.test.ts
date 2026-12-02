import { describe, expect, it } from "vitest";
import {
  OrderTypeEnum,
  PaymentMethodEnum,
  SaleStatusEnum,
  ShiftStatusEnum,
} from "@/constants";
import type { Sale, SaleProductUnit } from "@/features/sales/models/sale";
import { ESCPOS } from "../escpos/escpos";
import { buildSaleTicket, saleTicketLines } from "./sale-ticket.escpos";

const plain = (base: number, notes = ""): SaleProductUnit => ({
  modifierLabel: "",
  basePrice: base,
  modifiers: [],
  subtotal: base,
  notes,
});

function makeSale(overrides: Partial<Sale> = {}): Sale {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    ticketCode: "CENT-20261201-A1B2C3D4",
    orderId: "e0131c53-aaaa-4bbb-8ccc-dddddddddddd",
    orderDailyNumber: 15,
    customerName: "Juan Pérez",
    orderType: OrderTypeEnum.TAKEAWAY,
    status: SaleStatusEnum.CLOSED,
    location: { id: "loc", name: "Casa Matriz" },
    cashier: { id: "u1", name: "Cajero Uno" } as Sale["cashier"],
    shift: { id: "s1", status: ShiftStatusEnum.OPEN },
    subtotal: 64,
    totalDiscount: 4,
    total: 60,
    receivedAmount: 100,
    change: 40,
    paymentMethod: PaymentMethodEnum.CASH,
    details: [],
    groups: [
      {
        productId: "p-chorizo",
        name: "Chorizo",
        unitCount: 3,
        total: 49,
        units: [
          {
            modifierLabel: "Queso, Sin cebolla",
            basePrice: 15,
            modifiers: [
              { name: "Queso", extraPrice: 2 },
              { name: "Sin cebolla", extraPrice: 0 },
            ],
            subtotal: 17,
            notes: "",
          },
          {
            modifierLabel: "Sin cebolla, Queso",
            basePrice: 15,
            // Mismo conjunto en otro orden: debe agruparse con la anterior.
            modifiers: [
              { name: "Sin cebolla", extraPrice: 0 },
              { name: "Queso", extraPrice: 2 },
            ],
            subtotal: 17,
            notes: "",
          },
          plain(15, "sin sal"),
        ],
      },
      {
        productId: "p-refresco",
        name: "Refresco",
        unitCount: 3,
        total: 15,
        units: [plain(5), plain(5), plain(5)],
      },
    ],
    annulmentReason: null,
    isOffline: false,
    priceMismatch: false,
    syncedAt: null,
    printCount: 0,
    lastPrintedAt: null,
    audit: { createdAt: "2026-12-01T15:30:00.000Z" } as Sale["audit"],
    ...overrides,
  };
}

describe("saleTicketLines", () => {
  it("agrupa unidades idénticas y suma precios por línea", () => {
    expect(saleTicketLines(makeSale())).toEqual([
      {
        quantity: 2,
        name: "Chorizo",
        baseTotal: 30,
        modifiers: [
          { name: "Queso", total: 4 },
          { name: "Sin cebolla", total: 0 },
        ],
        notes: "",
      },
      { quantity: 1, name: "Chorizo", baseTotal: 15, modifiers: [], notes: "sin sal" },
      { quantity: 3, name: "Refresco", baseTotal: 15, modifiers: [], notes: "" },
    ]);
  });
});

describe("buildSaleTicket", () => {
  const out = buildSaleTicket(makeSale(), { columns: 48 });

  it("pone 'FICHA N° 15' en doble alto como primera línea", () => {
    const afterInit = out.slice((ESCPOS.INIT + ESCPOS.CODEPAGE_PC858).length);
    expect(afterInit.startsWith(ESCPOS.ALIGN_CENTER + ESCPOS.SIZE_DOUBLE_HEIGHT)).toBe(true);
    expect(afterInit).toContain("FICHA N° 15");
  });

  it("marca y sucursal en una línea centrada; TOTAL en tamaño normal", () => {
    expect(out).toContain(`${ESCPOS.BOLD_ON}Buen Asador - Casa Matriz\n`);
    expect(out).not.toContain(ESCPOS.SIZE_DOUBLE); // nada en doble ancho
    expect(out.split(ESCPOS.SIZE_DOUBLE_HEIGHT).length - 1).toBe(1); // solo la ficha
  });

  it("no muestra el código del pedido ni el cajero", () => {
    expect(out).not.toContain("#E0131C53");
    expect(out).not.toContain("Pedido");
    expect(out).not.toContain("Cajero");
  });

  it("muestra el precio una vez por línea y solo los modificadores con costo", () => {
    expect(out).toMatch(/2 Chorizo\s+Bs\.\s?30\.00/);
    expect(out).toMatch(/\+ Queso\s+Bs\.\s?4\.00/);
    expect(out).toMatch(/\+ Sin cebolla\n/); // sin precio
    expect(out).toContain("! sin sal");
    expect(out).toMatch(/3 Refresco\s+Bs\.\s?15\.00/);
    expect(out).not.toContain("Sin modificadores");
  });

  it("termina con un mensaje corto y sin saltos extra antes del corte", () => {
    expect(out).toContain("¡Vuelva pronto!\n" + ESCPOS.ALIGN_LEFT + ESCPOS.FEED_AND_CUT);
    expect(out).not.toContain("Gracias");
  });

  it("parte la línea de marca y sucursal si no entra, centrada", () => {
    const narrow = buildSaleTicket(
      makeSale({ location: { id: "loc", name: "Sucursal Avenida Blanco Galindo" } }),
      { columns: 32 },
    );
    expect(narrow).toContain(
      `${ESCPOS.ALIGN_CENTER}${ESCPOS.BOLD_ON}Buen Asador - Sucursal Avenida\nBlanco Galindo\n`,
    );
  });

  it("sin nombre de cliente (vacío o espacios) no muestra la línea", () => {
    for (const customerName of [null, "", "   "]) {
      expect(buildSaleTicket(makeSale({ customerName }), { columns: 48 })).not.toContain(
        "Cliente",
      );
    }
  });

  it("marca las reimpresiones", () => {
    expect(buildSaleTicket(makeSale(), { columns: 48, isReprint: true })).toContain(
      "REIMPRESIÓN",
    );
  });

  it("omite recibido/cambio si no es efectivo y subtotal/descuento sin descuento", () => {
    const qr = buildSaleTicket(
      makeSale({ paymentMethod: PaymentMethodEnum.QR, totalDiscount: 0 }),
      { columns: 48 },
    );
    expect(qr).not.toContain("Recibido");
    expect(qr).not.toContain("Descuento");
    expect(qr).not.toContain("Subtotal");
  });

  it("sin número del día: sin titular; offline sin sincronizar: 'Sin conexión'", () => {
    const offline = buildSaleTicket(
      makeSale({ orderDailyNumber: null, isOffline: true, syncedAt: null }),
      { columns: 32 },
    );
    expect(offline).not.toContain("FICHA");
    expect(offline).toContain("Sin conexión");
  });
});
