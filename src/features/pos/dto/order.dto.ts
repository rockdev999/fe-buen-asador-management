import {
  OrderEnum,
  OrderItemStatusEnum,
  OrderStatusEnum,
  OrderTypeEnum,
} from "@/constants";
import { LocationDTO } from "@/features/locations/dto/location.dto";
import { Audit } from "@/types/audit.types";
import { UUID } from "@/types/common";

export interface ModifierItemDTO {
  id: UUID;
  modifier: {
    id: UUID;
    name: string;
  };
  extraPrice: number;
}

export interface CreateOrderItemDTO {
  productId: UUID;
  quantity: number;
  notes: string;
  modifiers:
    | {
        modifierId: UUID;
      }[]
    | [];
}

export interface CreateOrderDTO {
  type: OrderTypeEnum;
  channel: OrderEnum;
  initialStatus?: OrderStatusEnum;
  items: CreateOrderItemDTO[];
  customerName?: string | null;
  customerPhone?: string | null;
  deliveryAddress?: string | null;
  deliveryReference?: string | null;
  /**
   * Crear el pedido aunque falte stock. Se envía solo después de que el
   * usuario confirma los avisos del 409 INSUFFICIENT_STOCK.
   */
  forceCreate?: boolean;
}
export interface OrderItemDTO {
  id: UUID;
  product: {
    id: UUID;
    name: string;
    price: number;
  };
  quantity: number;
  unitPrice: number;
  notes: string;
  status?: OrderItemStatusEnum;
  modifiers: ModifierItemDTO[];
}

export interface OrderDTO {
  id: UUID;
  /** Número del día en la sucursal ("Pedido 15"). null: pedido antiguo u offline. */
  dailyNumber?: number | null;
  /** Día (YYYY-MM-DD, hora local) al que pertenece dailyNumber. */
  businessDate?: string | null;
  type: OrderTypeEnum;
  channel: OrderEnum;
  status: OrderStatusEnum;
  location: LocationDTO;
  customerName?: string | null;
  customerPhone?: string | null;
  deliveryAddress?: string | null;
  deliveryReference?: string | null;
  items: OrderItemDTO[];
  subtotal: number;
  total: number;
  /** Motivo al cancelar (o "Venta anulada: <motivo>"). null si no aplica. */
  cancellationReason?: string | null;
  audit: Audit;
}

export interface UpdateOrderStatusDTO {
  status: OrderStatusEnum;
  /** Obligatorio solo al cancelar (máx. 500); en otras transiciones se ignora. */
  reason?: string;
}

export interface OrderPageItemDTO {
  id: UUID;
  /** Número del día en la sucursal. null: pedido antiguo u offline. */
  dailyNumber?: number | null;
  customerName: string | null;
  channel: OrderEnum;
  type: OrderTypeEnum;
  status: OrderStatusEnum;
  subtotal: number;
  updatedAt: string | null;
  /** Motivo si está CANCELLED (los automáticos: "No fue confirmado a tiempo…"). */
  cancellationReason?: string | null;
}

export interface ManagerOrderPageItemDTO extends OrderPageItemDTO {
  location: {
    id: UUID;
    name: string;
  };
}
