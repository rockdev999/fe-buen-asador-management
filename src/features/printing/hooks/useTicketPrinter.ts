import { useCallback } from "react";
import { toast } from "sonner";
import type { ShiftReceipt } from "@/features/pos/models/shift";
import { usePrintTicket } from "@/features/pos/hooks/usePrintTicket";
import type { Sale } from "@/features/sales/models/sale";
import { useOfflineStore } from "@/features/offline/stores/offline.store";
import { encodeCp858 } from "../escpos/cp858";
import { buildSaleTicket } from "../formatters/sale-ticket.escpos";
import { buildShiftReceipt } from "../formatters/shift-receipt.escpos";
import {
  buildKitchenTicket,
  type KitchenTicketData,
} from "../formatters/kitchen-ticket.escpos";
import {
  logPrintAttempt,
  PrintMethodEnum,
  PrintStatusEnum,
} from "../services/print-attempts.service";
import { printRaw, qzErrorText } from "../services/qz-tray.service";
import { usePrinterSettingsStore } from "../stores/printer-settings.store";

export type PrintOutcome = "qz" | "browser";

interface PrintJob {
  /** Contenido ESC/POS para el ancho configurado. */
  build: (columns: number) => string;
  /** Saltar QZ Tray (p. ej. sin backend no hay firma). */
  skipQz: boolean;
  onAttempt?: (attempt: {
    method: PrintMethodEnum;
    status: PrintStatusEnum;
    printerName?: string;
    errorMessage?: string;
  }) => void;
}

/**
 * Imprime tickets en la impresora térmica por QZ Tray y, si no hay impresora
 * configurada o QZ falla, con el diálogo del navegador (ticket HTML).
 *
 * Quien lo usa debe renderizar el ticket HTML oculto con `ticketRef`
 * (`TicketPrint` o `ShiftReceiptPrint`): es el respaldo.
 */
export function useTicketPrinter() {
  const { ticketRef, print: browserPrint } = usePrintTicket();

  const run = useCallback(
    async ({ build, skipQz, onAttempt }: PrintJob): Promise<PrintOutcome> => {
      const { printerName, columns } = usePrinterSettingsStore.getState();

      if (printerName && !skipQz) {
        try {
          await printRaw(printerName, encodeCp858(build(columns)));
          onAttempt?.({
            method: PrintMethodEnum.QZ_TRAY,
            status: PrintStatusEnum.SUBMITTED,
            printerName,
          });
          return "qz";
        } catch (error) {
          const message = qzErrorText(error);
          onAttempt?.({
            method: PrintMethodEnum.QZ_TRAY,
            status: PrintStatusEnum.FAILED,
            printerName,
            errorMessage: message,
          });
          toast.warning("No se pudo imprimir en la impresora térmica", {
            id: "qz-print-failed",
            description: `${message} Se abrió la impresión del navegador.`,
          });
        }
      }

      browserPrint();
      onAttempt?.({
        method: PrintMethodEnum.BROWSER,
        status: PrintStatusEnum.SUBMITTED,
      });
      return "browser";
    },
    [browserPrint],
  );

  const printSale = useCallback(
    (sale: Sale, { isReprint = false }: { isReprint?: boolean } = {}) => {
      // Venta aún solo en este equipo: su id no existe en el servidor.
      const localOnly = sale.isOffline && !sale.syncedAt;
      return run({
        build: (columns) => buildSaleTicket(sale, { columns, isReprint }),
        skipQz: localOnly || useOfflineStore.getState().isOffline,
        onAttempt: localOnly
          ? undefined
          : (attempt) => logPrintAttempt(sale.id, { ...attempt, isReprint }),
      });
    },
    [run],
  );

  const printShiftReceipt = useCallback(
    (receipt: ShiftReceipt) =>
      run({
        build: (columns) => buildShiftReceipt(receipt, { columns }),
        skipQz: useOfflineStore.getState().isOffline,
      }),
    [run],
  );

  /**
   * Comanda de cocina (solo a pedido, con el botón del detalle del pedido).
   * No se registra en print-attempts (se imprime antes de
   * que exista la venta); si falla, el aviso y el respaldo los da `run`.
   */
  const printKitchenTicket = useCallback(
    (data: KitchenTicketData, { isReprint = false }: { isReprint?: boolean } = {}) =>
      run({
        build: (columns) => buildKitchenTicket(data, { columns, isReprint }),
        skipQz: useOfflineStore.getState().isOffline,
      }),
    [run],
  );

  return { ticketRef, printSale, printShiftReceipt, printKitchenTicket };
}
