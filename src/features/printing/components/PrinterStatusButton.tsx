import { useState } from "react";
import { Printer } from "lucide-react";
import { cn } from "@/lib/utils";
import { usePrinterSettingsStore } from "../stores/printer-settings.store";
import { PrinterSettingsModal } from "./PrinterSettingsModal";

/** Botón de la barra superior: estado de la impresora y acceso a su configuración. */
export function PrinterStatusButton() {
  const [open, setOpen] = useState(false);
  const printerName = usePrinterSettingsStore((s) => s.printerName);
  const qzStatus = usePrinterSettingsStore((s) => s.qzStatus);

  const dot = !printerName
    ? "bg-gray-300"
    : qzStatus === "connected"
      ? "bg-green-500"
      : qzStatus === "unavailable"
        ? "bg-red-500"
        : "bg-amber-400";

  const title = !printerName
    ? "Impresión del navegador"
    : qzStatus === "unavailable"
      ? `${printerName} · QZ Tray no disponible`
      : printerName;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={title}
        aria-label={`Impresora: ${title}`}
        className="relative flex h-8 w-8 items-center justify-center rounded-lg text-inkblack/70 hover:bg-surface"
      >
        <Printer size={17} />
        <span
          className={cn(
            "absolute right-1 top-1 h-2 w-2 rounded-full ring-2 ring-white",
            dot,
          )}
        />
      </button>
      {open && <PrinterSettingsModal onClose={() => setOpen(false)} />}
    </>
  );
}
