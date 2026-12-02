import { forwardRef } from "react";
import { formatLocalDateTime } from "@/lib/formatters";
import { OrderTypeEnum } from "@/constants";
import { ORDER_TYPE_LABELS } from "@/utils/generalStatus/order-display";
import {
  type KitchenTicketData,
  kitchenHeadline,
  kitchenTicketLines,
} from "../formatters/kitchen-ticket.escpos";

interface KitchenTicketPrintProps {
  data: KitchenTicketData;
  isReprint?: boolean;
}

/**
 * Comanda HTML: respaldo de la impresión por QZ Tray. Mismo contenido que
 * `formatters/kitchen-ticket.escpos.ts` (sin precios).
 */
export const KitchenTicketPrint = forwardRef<HTMLDivElement, KitchenTicketPrintProps>(
  ({ data, isReprint = false }, ref) => {
    const isDelivery = data.orderType === OrderTypeEnum.DELIVERY;
    return (
      <div ref={ref} className="ticket-print">
        <div className="ticket-center">
          <p className="ticket-headline">{kitchenHeadline(data)}</p>
          {isReprint && <p className="ticket-strong">*** REIMPRESIÓN ***</p>}
        </div>
        <div className="ticket-row ticket-strong">
          <span>{(ORDER_TYPE_LABELS[data.orderType] ?? data.orderType).toUpperCase()}</span>
          <span>{data.createdAt ? formatLocalDateTime(data.createdAt).slice(-5) : ""}</span>
        </div>
        {data.customerName && <p className="ticket-free">Cliente: {data.customerName}</p>}
        {isDelivery && data.deliveryAddress && (
          <p className="ticket-free">Dirección: {data.deliveryAddress}</p>
        )}
        {isDelivery && data.deliveryReference && (
          <p className="ticket-free">Ref.: {data.deliveryReference}</p>
        )}
        <div className="ticket-divider" />

        {kitchenTicketLines(data).map((line, idx) => (
          <div key={idx} className="ticket-item">
            <p className="ticket-kitchen-item">
              {line.quantity}x {line.name.toUpperCase()}
            </p>
            {line.modifiers.map((modifier) => (
              <p key={modifier.name} className="ticket-mod">
                + {modifier.name}
              </p>
            ))}
            {line.notes && <p className="ticket-note">! {line.notes}</p>}
          </div>
        ))}
        <div className="ticket-divider" />
      </div>
    );
  },
);

KitchenTicketPrint.displayName = "KitchenTicketPrint";
