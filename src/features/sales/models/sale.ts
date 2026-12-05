import {
  OrderTypeEnum,
  PaymentMethodEnum,
  SaleStatusEnum,
  ShiftStatusEnum,
} from "@/constants";
import { Location } from "@/features/locations/models/location.model";
import { UserShort } from "@/features/users/models/user.model";
import { UUID } from "@/types/common";
import { OrderSaleItem } from "../../pos/models/order";
import { Audit } from "@/types/audit.types";

export interface SaleUnitModifier {
  name: string;
  extraPrice: number;
}

export interface SaleProductUnit {
  /** Nombres de los modificadores separados por coma; "" si no tiene. */
  modifierLabel: string;
  /** Precio del producto sin modificadores. */
  basePrice: number;
  modifiers: SaleUnitModifier[];
  /** basePrice + modificadores. */
  subtotal: number;
  notes: string;
}

export interface SaleProductGroup {
  productId: string;
  name: string;
  unitCount: number;
  total: number;
  units: SaleProductUnit[];
}

export interface Sale {
  id: UUID;
  ticketCode: string;
  /** Pedido cobrado; su código corto es el que ve el cliente (#E0131C53). */
  orderId: UUID;
  /** Número del día del pedido ("N° 15"). null: venta antigua u offline. */
  orderDailyNumber: number | null;
  customerName: string | null;
  orderType: OrderTypeEnum;
  status: SaleStatusEnum;
  location: Location;
  cashier: UserShort;
  shift: {
    id: UUID;
    status: ShiftStatusEnum;
  };
  subtotal: number;
  totalDiscount: number;
  total: number;
  receivedAmount: number;
  change: number;
  paymentMethod: PaymentMethodEnum;
  details: OrderSaleItem[] | [];
  groups: SaleProductGroup[] | [];
  annulmentReason: string | null;
  /** Registrada sin conexión y sincronizada después (o aún en la cola local). */
  isOffline: boolean;
  /** Algún precio cobrado offline difería del catálogo: revisar. */
  priceMismatch: boolean;
  syncedAt: string | null;
  /** Veces que se envió a imprimir (intentos SUBMITTED). */
  printCount: number;
  lastPrintedAt: string | null;
  audit: Audit;
}

export interface SalePageItem {
  id: UUID;
  ticketCode: UUID;
  customerName: string | null;
  status: SaleStatusEnum;
  total: number;
  paymentMethod: PaymentMethodEnum;
  cashier: UserShort;
  createdAt: Date;
  isOffline: boolean;
}

export interface ManagerSalePageItem extends SalePageItem {
  locationId: UUID;
  locationName: string;
}
