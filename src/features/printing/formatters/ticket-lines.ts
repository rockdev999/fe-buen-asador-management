/**
 * Agrupa unidades idénticas para imprimir: mismo producto + mismos
 * modificadores (ordenados por nombre) + misma nota → una sola línea "2x".
 * El backend guarda cada unidad como una fila, así "1 con queso y 1 sin"
 * quedan en líneas separadas.
 */
// En centavos para no acumular errores de coma flotante (0.1 + 0.2).
const toCents = (amount: number) => Math.round(amount * 100);
const fromCents = (cents: number) => cents / 100;

export interface TicketUnit {
  productId: string;
  name: string;
  /** Precio del producto sin modificadores (0 en la comanda). */
  basePrice: number;
  modifiers: { name: string; extraPrice: number }[];
  notes: string;
}

export interface TicketLine {
  quantity: number;
  name: string;
  /** basePrice × cantidad. */
  baseTotal: number;
  /** Cada modificador con su precio × cantidad (0 = sin costo). */
  modifiers: { name: string; total: number }[];
  notes: string;
}

export function groupTicketUnits(units: TicketUnit[]): TicketLine[] {
  const lines = new Map<string, TicketLine & { unitBase: number; unitExtras: number[] }>();

  for (const unit of units) {
    const modifiers = [...unit.modifiers].sort((a, b) => a.name.localeCompare(b.name));
    const notes = unit.notes?.trim() ?? "";
    const key = JSON.stringify([
      unit.productId,
      unit.basePrice,
      modifiers.map((m) => [m.name, m.extraPrice]),
      notes,
    ]);

    const line = lines.get(key);
    if (line) {
      line.quantity += 1;
      continue;
    }
    lines.set(key, {
      quantity: 1,
      name: unit.name,
      baseTotal: 0,
      modifiers: modifiers.map((m) => ({ name: m.name, total: 0 })),
      notes,
      unitBase: unit.basePrice,
      unitExtras: modifiers.map((m) => m.extraPrice),
    });
  }

  return [...lines.values()].map(({ unitBase, unitExtras, ...line }) => ({
    ...line,
    baseTotal: fromCents(toCents(unitBase) * line.quantity),
    modifiers: line.modifiers.map((m, i) => ({
      name: m.name,
      total: fromCents(toCents(unitExtras[i]) * line.quantity),
    })),
  }));
}
