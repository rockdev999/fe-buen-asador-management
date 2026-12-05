import { OrderEnum, OrderStatusEnum, OrderTypeEnum } from "@/constants";
import { CartItem } from "./cart";

export interface OrderSnapshot {
  id?: string;
  /** Número del día en la sucursal (pedidos existentes). */
  dailyNumber?: number | null;
  /** Fecha de creación (pedidos existentes): para la comanda. */
  createdAt?: string | null;
  items: CartItem[];
  orderType: OrderTypeEnum;
  orderChannel: OrderEnum;
  customerName: string | null;
  customerPhone: string | null;
  customerAddress: string | null;
  deliveryReference: string | null;
  status?: OrderStatusEnum;
  cancellationReason?: string | null;
  /** Creado por el bot de WhatsApp (ONLINE sin createdBy). */
  isWhatsapp?: boolean;
  subtotal: number;
  discount?: number;
  total: number;
}
