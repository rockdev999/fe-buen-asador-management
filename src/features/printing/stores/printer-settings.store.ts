import { create } from "zustand";
import { persist } from "zustand/middleware";
import { PAPER_COLUMNS } from "../escpos/escpos";

export type QzConnectionStatus =
  | "idle"
  | "connecting"
  | "connected"
  | "unavailable";

interface PrinterSettingsState {
  /**
   * Impresora de Windows a la que se envía el ticket por QZ Tray, tal como la
   * lista QZ (p. ej. "EPSON TM-T20III Receipt"). null = usar la impresión del
   * navegador. Se guarda por equipo (localStorage), no por usuario.
   */
  printerName: string | null;
  /** Columnas por línea: 48 para papel de 80 mm, 32 para 58 mm. */
  columns: number;
  /** Estado de la conexión con QZ Tray. No se persiste. */
  qzStatus: QzConnectionStatus;

  setPrinterName: (name: string | null) => void;
  setColumns: (columns: number) => void;
  setQzStatus: (status: QzConnectionStatus) => void;
}

export const usePrinterSettingsStore = create<PrinterSettingsState>()(
  persist(
    (set) => ({
      printerName: null,
      columns: PAPER_COLUMNS.MM_80,
      qzStatus: "idle",
      setPrinterName: (printerName) => set({ printerName }),
      setColumns: (columns) => set({ columns }),
      setQzStatus: (qzStatus) => set({ qzStatus }),
    }),
    {
      name: "printer-settings",
      partialize: ({ printerName, columns }) => ({ printerName, columns }),
    },
  ),
);
