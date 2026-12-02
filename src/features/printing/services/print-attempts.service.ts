import { httpClient } from "@/services/http.client";
import type { UUID } from "@/types/common";

export enum PrintStatusEnum {
  /** QZ Tray aceptó el trabajo (no garantiza que el papel haya salido). */
  SUBMITTED = "SUBMITTED",
  FAILED = "FAILED",
}

export enum PrintMethodEnum {
  QZ_TRAY = "QZ_TRAY",
  /** Respaldo: diálogo de impresión del navegador. */
  BROWSER = "BROWSER",
}

export interface CreatePrintAttemptDTO {
  status: PrintStatusEnum;
  method: PrintMethodEnum;
  printerName?: string;
  isReprint: boolean;
  errorMessage?: string;
}

/**
 * Registra un intento de impresión de una venta (POST /sales/:id/print-attempts).
 * Nunca interrumpe al cajero: sin toasts y sin propagar errores.
 */
export function logPrintAttempt(saleId: UUID, dto: CreatePrintAttemptDTO): void {
  httpClient
    .post(
      `/sales/${saleId}/print-attempts`,
      {
        ...dto,
        errorMessage: dto.errorMessage?.slice(0, 500),
        printerName: dto.printerName?.slice(0, 120),
      },
      { silentErrors: true },
    )
    .catch(() => undefined);
}
