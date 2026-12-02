import {
  OrderTypeEnum,
  PaymentMethodEnum,
  SaleStatusEnum,
  ShiftStatusEnum,
} from "@/constants";
import { LocationDTO } from "@/features/locations/dto/location.dto";
import { UserShortDTO } from "@/features/users/dto/user.dto";
import { ISODateTimeString, UUID } from "@/types/common";
import { OrderItemDTO } from "../../pos/dto/order.dto";
import { Audit } from "@/types/audit.types";

export interface CreateSaleDTO {
  orderId: UUID;
  paymentMethod: PaymentMethodEnum;
  receivedAmount: number;
  totalDiscount: number;
}

export interface AnnulSaleDTO {
  reason: string;
}

export interface SaleDTO {
  id: UUID;
  ticketCode: string;
  customerName: string | null;
  orderType: OrderTypeEnum;
  status: SaleStatusEnum;
  location: LocationDTO;
  cashier: UserShortDTO;
  shift: {
    id: UUID;
    // Se usa para deshabilitar la anulación de ventas de turnos no abiertos.
    status: ShiftStatusEnum;
  };
  order: {
    id: UUID;
    /** Número de pedido del día. null: venta sin número (antigua u offline). */
    dailyNumber?: number | null;
  } | null;
  subtotal: number;
  totalDiscount: number;
  total: number;
  receivedAmount: number;
  change: number;
  paymentMethod: PaymentMethodEnum;
  details:
    | (OrderItemDTO & {
        itemSubtotal: number;
      })[]
    | [];
  annulmentReason: string | null;
  /** Registrada sin conexión y sincronizada después. */
  isOffline?: boolean;
  /** Algún precio cobrado offline difería del catálogo al sincronizar. */
  priceMismatch?: boolean;
  /** Cuándo llegó al servidor (solo ventas offline). */
  syncedAt?: ISODateTimeString | null;
  /** Veces que se envió a imprimir (intentos SUBMITTED). */
  printCount?: number;
  /** Fecha del último intento SUBMITTED. */
  lastPrintedAt?: ISODateTimeString | null;
  audit: Audit;
}

export interface SalePageItemDTO {
  id: UUID;
  ticketCode: UUID;
  customerName: string | null;
  status: SaleStatusEnum;
  total: number;
  paymentMethod: PaymentMethodEnum;
  cashier: UserShortDTO;
  createdAt: ISODateTimeString;
  isOffline?: boolean;
}

export interface ManagerSalePageItemDTO extends SalePageItemDTO {
  location: {
    id: UUID;
    name: string;
  };
}
