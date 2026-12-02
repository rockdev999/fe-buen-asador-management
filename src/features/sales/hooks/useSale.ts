import { toUtcDateRangeParams } from "@/lib/formatters";
import {
  useGetHandler,
  usePaginatedGetHandler,
  usePostHandler,
  usePutHandler,
} from "@/hooks/api.handlers";
import {
  AnnulSaleDTO,
  CreateSaleDTO,
  ManagerSalePageItemDTO,
  SaleDTO,
  SalePageItemDTO,
} from "../dto/sale.dto";
import { ApiResponse } from "@/types/api.types";
import { DATA_TABLE, QUERY_KEYS } from "@/constants";
import { httpClient, NO_TIMEOUT } from "@/services/http.client";
import { useMemo } from "react";
import {
  mapManagerSalePageItemDTOToModel,
  mapSaleDTOtoModel,
  mapSalePageItemDTOToModel,
} from "../mappers/sale.mapper";
import { SortDirectionEnum } from "@/constants/enums/sort.enum";
import { useAuthStore } from "@/stores/auth.store";
import { useWhatsappOrdersStore } from "@/features/whatsapp/stores/whatsapp-orders.store";

interface UseSalesPageParams {
  page: number;
  search?: string;
  status?: string;
  dateFrom?: string;
  dateTo?: string;
  shiftId?: string;
  sortKey?: string;
  sortDir?: SortDirectionEnum | null;
}

export function useSalesPage({
  page,
  search,
  status,
  dateFrom,
  dateTo,
  shiftId,
  sortKey,
  sortDir,
}: UseSalesPageParams) {
  const locationId = useAuthStore((s) => s.user?.locationId);

  const params = {
    page,
    limit: DATA_TABLE.SALES.limit ?? 10,
    ...(search && { search }),
    ...(status && { status }),
    ...toUtcDateRangeParams(dateFrom, dateTo),
    ...(shiftId && { shiftId }),
    ...(sortKey && { sortBy: sortKey }),
    ...(sortDir && { sortOrder: sortDir.toUpperCase() }),
  };

  return usePaginatedGetHandler<
    SalePageItemDTO,
    ReturnType<typeof mapSalePageItemDTOToModel>
  >({
    queryKey: QUERY_KEYS.PAGINATION_SALES(params),
    queryFn: () =>
      httpClient
        .get<ApiResponse<SalePageItemDTO[]>>(
          `/sales/${locationId}/page-by-location`,
          { params },
        )
        .then((r) => r.data),
    select: mapSalePageItemDTOToModel,
    params,
    enabled: !!locationId,
    staleTime: 30 * 1000, // 30 seconds
  });
}

interface UseManagerSalesPageParams {
  page: number;
  search?: string;
  status?: string;
  paymentMethod?: string;
  cashierId?: string;
  locationId?: string;
  dateFrom?: string;
  dateTo?: string;
  shiftId?: string;
  sortKey?: string;
  sortDir?: SortDirectionEnum | null;
}

// Vista global (todas las sucursales) exclusiva de MANAGER — /sales/page,
// a diferencia de /sales/:locationId/page-by-location que depende del
// locationId del token (null para MANAGER).
export function useManagerSalesPage({
  page,
  search,
  status,
  paymentMethod,
  cashierId,
  locationId,
  dateFrom,
  dateTo,
  shiftId,
  sortKey,
  sortDir,
}: UseManagerSalesPageParams) {
  const params = {
    page,
    limit: DATA_TABLE.SALES.limit ?? 10,
    ...(search && { search }),
    ...(status && { status }),
    ...(paymentMethod && { paymentMethod }),
    ...(cashierId && { cashierId }),
    ...(locationId && { locationId }),
    ...toUtcDateRangeParams(dateFrom, dateTo),
    ...(shiftId && { shiftId }),
    ...(sortKey && { sortBy: sortKey }),
    ...(sortDir && { sortOrder: sortDir.toUpperCase() }),
  };

  return usePaginatedGetHandler<
    ManagerSalePageItemDTO,
    ReturnType<typeof mapManagerSalePageItemDTOToModel>
  >({
    queryKey: QUERY_KEYS.PAGINATION_SALES_MANAGER(params),
    queryFn: () =>
      httpClient
        .get<ApiResponse<ManagerSalePageItemDTO[]>>("/sales/page", {
          params,
        })
        .then((r) => r.data),
    select: mapManagerSalePageItemDTOToModel,
    params,
    enabled: true,
    staleTime: 0,
  });
}

export const useCreateSale = () => {
  const handler = usePostHandler({
    mutationFn: (dto: CreateSaleDTO) =>
      httpClient
        .post<ApiResponse<SaleDTO>>("/sales", dto, NO_TIMEOUT)
        .then((r) => r.data.data!),

    // El pedido pasa a PAID: también se refrescan pedidos (y su detalle).
    invalidateKeys: [QUERY_KEYS.SALES, QUERY_KEYS.ORDERS],
    // El backend también emite `order-status` PAID por SSE; quitarlo aquí de
    // la bandeja de WhatsApp evita esperar al evento.
    onSuccessCallback: (sale) => {
      if (sale.order) useWhatsappOrdersStore.getState().remove(sale.order.id);
    },
  });

  const data = useMemo(
    () => (handler.data ? mapSaleDTOtoModel(handler.data) : null),
    [handler.data],
  );

  return { ...handler, data };
};

export const useGetSaleById = (id: string | null) => {
  const handler = useGetHandler({
    queryKey: QUERY_KEYS.SALE(id ?? ""),
    queryFn: () =>
      httpClient
        .get<ApiResponse<SaleDTO>>(`/sales/${id}`)
        .then((r) => r.data.data!),
    enabled: !!id,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });

  const data = useMemo(
    () => (handler.data ? mapSaleDTOtoModel(handler.data) : null),
    [handler.data],
  );

  return { ...handler, data };
};

// PUT /sales/:id/annul — devuelve el stock de productos e insumos y pasa el
// pedido asociado a CANCELLED, por eso también se invalidan pedidos y stock.
export const useAnnulSale = () => {
  const handler = usePutHandler({
    mutationFn: ({ id, ...dto }: AnnulSaleDTO & { id: string }) =>
      httpClient
        .put<ApiResponse<SaleDTO>>(`/sales/${id}/annul`, dto)
        .then((r) => r.data.data!),

    successMessage: "Venta anulada",
    invalidateKeys: [
      QUERY_KEYS.SALES,
      QUERY_KEYS.ORDERS,
      QUERY_KEYS.INVENTORY,
      QUERY_KEYS.INGREDIENTS,
    ],
  });

  const data = useMemo(
    () => (handler.data ? mapSaleDTOtoModel(handler.data) : null),
    [handler.data],
  );

  return { ...handler, data };
};
