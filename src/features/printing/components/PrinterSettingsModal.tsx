import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Printer, RefreshCw, XCircle } from "lucide-react";
import { toast } from "sonner";
import { AppModal } from "@/components/shared/Overlay/AppModal";
import { PanelHeader } from "@/components/shared/Overlay/PanelHeader";
import { PanelFooter } from "@/components/shared/Overlay/PanelFooter";
import { Button } from "@/components/shared/Basics/Button";
import { encodeCp858 } from "../escpos/cp858";
import { PAPER_COLUMNS } from "../escpos/escpos";
import { buildTestTicket } from "../formatters/test-ticket.escpos";
import { listPrinters, printRaw, qzErrorText } from "../services/qz-tray.service";
import { usePrinterSettingsStore } from "../stores/printer-settings.store";

const BROWSER_OPTION = "__browser__";

const selectClass =
  "h-9 w-full rounded-xl border border-surface bg-white px-3 text-[13px] text-inkblack focus:border-brand/50 focus:outline-none";

/**
 * Configuración de impresión de ESTE equipo: impresora térmica (por QZ Tray)
 * o impresión del navegador, ancho de papel y ticket de prueba.
 */
export function PrinterSettingsModal({ onClose }: { onClose: () => void }) {
  const {
    printerName,
    columns,
    qzStatus,
    setPrinterName,
    setColumns,
  } = usePrinterSettingsStore();
  const [printers, setPrinters] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const found = await listPrinters();
      setPrinters(found);
      // Primera vez en este equipo: se preselecciona la térmica Epson.
      const { printerName: current, setPrinterName: select } =
        usePrinterSettingsStore.getState();
      const thermal = found.find((name) => /TM-T20/i.test(name));
      if (!current && thermal) select(thermal);
    } catch (e) {
      setPrinters([]);
      setError(qzErrorText(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // La impresora guardada pudo desinstalarse: se muestra igual para que se vea.
  const options =
    printerName && !printers.includes(printerName)
      ? [printerName, ...printers]
      : printers;

  async function handleTest() {
    if (!printerName) return;
    setTesting(true);
    try {
      await printRaw(printerName, encodeCp858(buildTestTicket(printerName, columns)));
      toast.success("Ticket de prueba enviado a la impresora");
    } catch (e) {
      toast.error("No se pudo imprimir la prueba", { description: qzErrorText(e) });
    } finally {
      setTesting(false);
    }
  }

  const connected = qzStatus === "connected";

  return (
    <AppModal size="md" onClose={onClose}>
      <PanelHeader
        icon={Printer}
        title="Impresora de este equipo"
        description="Se guarda en este navegador; cada caja configura la suya."
        onClose={onClose}
      />

      <div className="flex flex-col gap-4 px-5 py-4 text-[13px]">
        <div
          className={
            connected
              ? "flex items-start gap-2 rounded-xl border border-green-100 bg-green-50 px-3 py-2 text-green-800"
              : "flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-amber-800"
          }
        >
          {connected ? (
            <CheckCircle2 size={15} className="mt-0.5 shrink-0" />
          ) : (
            <XCircle size={15} className="mt-0.5 shrink-0" />
          )}
          <div className="min-w-0 flex-1 text-[12px]">
            {loading
              ? "Buscando QZ Tray..."
              : connected
                ? `QZ Tray conectado · ${printers.length} impresora(s) encontradas`
                : (error ??
                  "QZ Tray no está disponible. Se usará la impresión del navegador.")}
          </div>
          <Button
            size="icon-sm"
            variant="ghost"
            onClick={() => void refresh()}
            disabled={loading}
            title="Volver a buscar"
          >
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
          </Button>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="text-[12px] font-medium text-inkblack">Imprimir en</span>
          <select
            className={selectClass}
            value={printerName ?? BROWSER_OPTION}
            onChange={(e) =>
              setPrinterName(e.target.value === BROWSER_OPTION ? null : e.target.value)
            }
          >
            <option value={BROWSER_OPTION}>Impresión del navegador (sin QZ Tray)</option>
            {options.map((name) => (
              <option key={name} value={name}>
                {name}
                {!printers.includes(name) ? " (no encontrada)" : ""}
              </option>
            ))}
          </select>
          <span className="text-[11px] text-muted-foreground">
            Para la Epson elige la que se llama como "EPSON TM-T20III Receipt".
          </span>
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-[12px] font-medium text-inkblack">Ancho de papel</span>
          <select
            className={selectClass}
            value={columns}
            onChange={(e) => setColumns(Number(e.target.value))}
            disabled={!printerName}
          >
            <option value={PAPER_COLUMNS.MM_80}>80 mm (48 columnas)</option>
            <option value={PAPER_COLUMNS.MM_58}>58 mm (32 columnas)</option>
          </select>
        </label>
      </div>

      <PanelFooter align="between">
        <Button
          variant="outline"
          onClick={handleTest}
          disabled={!printerName || !connected}
          isLoading={testing}
          loadingText="Imprimiendo..."
        >
          <Printer size={13} />
          Imprimir prueba
        </Button>
        <Button onClick={onClose}>Listo</Button>
      </PanelFooter>
    </AppModal>
  );
}
