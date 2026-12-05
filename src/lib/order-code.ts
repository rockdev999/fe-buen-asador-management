/**
 * Código corto del pedido: primeros 8 caracteres del id en mayúsculas.
 * Es el mismo que el bot de WhatsApp le envía al cliente (#E0131C53), así
 * cliente y cajero hablan del mismo pedido.
 */
export const shortOrderId = (id: string) => id.slice(0, 8).toUpperCase();

/**
 * Etiqueta del pedido: el número del día en la sucursal ("N° 15") o, si no
 * tiene (pedido antiguo u offline), el código corto ("#E0131C53").
 */
export function orderLabel(
  dailyNumber: number | null | undefined,
  orderId: string,
): string {
  return dailyNumber != null ? `N° ${dailyNumber}` : `#${shortOrderId(orderId)}`;
}
