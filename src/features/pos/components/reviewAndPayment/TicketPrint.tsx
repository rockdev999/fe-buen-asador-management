import { forwardRef } from "react";
import { formatMoney } from "@/lib/utils";
import { Sale } from "../../../sales/models/sale";
import { formatLocalDateTime } from "@/lib/formatters";
import { OrderTypeEnum, PaymentMethodEnum } from "@/constants";
import { ORDER_TYPE_LABELS } from "@/utils/generalStatus/order-display";
import { PAYMENT_LABELS } from "@/utils/generalStatus/sale-display";
import {
  saleTicketBrand,
  saleTicketCustomer,
  saleTicketHeadline,
  saleTicketLines,
} from "@/features/printing/formatters/sale-ticket.escpos";

interface TicketPrintProps {
  sale: Sale;
  isReprint?: boolean;
}

/**
 * Ficha HTML: respaldo de la impresión por QZ Tray (diálogo del navegador).
 * Mismo diseño y mismas líneas que `printing/formatters/sale-ticket.escpos.ts`.
 */
export const TicketPrint = forwardRef<HTMLDivElement, TicketPrintProps>(
  ({ sale, isReprint = false }, ref) => {
    const headline = saleTicketHeadline(sale);
    const localOnly = sale.isOffline && !sale.syncedAt;
    const customer = saleTicketCustomer(sale);

    return (
      <div ref={ref} className="ticket-print">
        {/* Encabezado */}
        <div className="ticket-center">
          {headline && <p className="ticket-headline">{headline}</p>}
          <p className="ticket-brand">{saleTicketBrand(sale)}</p>
          <p className="ticket-code">{sale.ticketCode}</p>
          {localOnly && <p className="ticket-sub">Sin conexión</p>}
          {isReprint && <p className="ticket-strong">*** REIMPRESIÓN ***</p>}
        </div>
        <div className="ticket-divider" />

        <div className="ticket-row">
          <span>Fecha</span>
          <span>
            {sale.audit.createdAt
              ? formatLocalDateTime(sale.audit.createdAt)
              : "--"}
          </span>
        </div>
        {customer && (
          <div className="ticket-row">
            <span>Cliente</span>
            <span>{customer}</span>
          </div>
        )}
        <div className="ticket-row">
          <span>Tipo</span>
          <span>
            {ORDER_TYPE_LABELS[sale.orderType as OrderTypeEnum] ??
              sale.orderType}
          </span>
        </div>
        <div className="ticket-divider" />

        {/* Detalle: precio una vez por línea; modificadores con su precio si cuestan */}
        {saleTicketLines(sale).map((line, idx) => (
          <div key={idx} className="ticket-item">
            <div className="ticket-row">
              <span>
                {line.quantity} {line.name}
              </span>
              <span>{formatMoney(line.baseTotal)}</span>
            </div>
            {line.modifiers.map((modifier) => (
              <div key={modifier.name} className="ticket-unit-row">
                <span>+ {modifier.name}</span>
                {modifier.total > 0 && <span>{formatMoney(modifier.total)}</span>}
              </div>
            ))}
            {line.notes && <div className="ticket-note">! {line.notes}</div>}
          </div>
        ))}

        <div className="ticket-divider" />

        {sale.totalDiscount > 0 && (
          <>
            <div className="ticket-row">
              <span>Subtotal</span>
              <span>{formatMoney(sale.subtotal)}</span>
            </div>
            <div className="ticket-row">
              <span>Descuento</span>
              <span>- {formatMoney(sale.totalDiscount)}</span>
            </div>
          </>
        )}
        <div className="ticket-row ticket-strong">
          <span>TOTAL</span>
          <span>{formatMoney(sale.total)}</span>
        </div>
        <div className="ticket-row">
          <span>Pago</span>
          <span>
            {sale.paymentMethod ? PAYMENT_LABELS[sale.paymentMethod] : "--"}
          </span>
        </div>
        {/* Recibido y cambio solo tienen sentido en efectivo */}
        {sale.paymentMethod === PaymentMethodEnum.CASH && (
          <>
            <div className="ticket-row">
              <span>Recibido</span>
              <span>{formatMoney(sale.receivedAmount)}</span>
            </div>
            <div className="ticket-row">
              <span>Cambio</span>
              <span>{formatMoney(sale.change)}</span>
            </div>
          </>
        )}
        <div className="ticket-divider" />

        <div className="ticket-center ticket-footer">
          <p className="ticket-sub">¡Vuelva pronto!</p>
        </div>
      </div>
    );
  },
);

TicketPrint.displayName = "TicketPrint";
