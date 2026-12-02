import { useState } from "react";
import { Printer } from "lucide-react";
import { TicketPrint } from "@/features/pos/components/reviewAndPayment/TicketPrint";
import type { Sale } from "@/features/sales/models/sale";
import { useTicketPrinter } from "../hooks/useTicketPrinter";

/**
 * Reimprime el ticket de una venta existente (no vuelve a registrar nada).
 * Incluye el ticket HTML oculto que usa el respaldo del navegador.
 */
export function ReprintTicketButton({ sale }: { sale: Sale }) {
  const { ticketRef, printSale } = useTicketPrinter();
  const [printing, setPrinting] = useState(false);

  async function handleClick() {
    setPrinting(true);
    try {
      await printSale(sale, { isReprint: true });
    } finally {
      setPrinting(false);
    }
  }

  return (
    <>
      <div style={{ position: "absolute", left: "-9999px", top: 0 }}>
        <TicketPrint ref={ticketRef} sale={sale} isReprint />
      </div>
      <button
        type="button"
        onClick={handleClick}
        disabled={printing}
        className="w-full h-9 rounded-xl border border-surface text-muted-foreground text-[14px] font-medium bg-white hover:bg-surface hover:text-brand flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
      >
        <Printer size={13} />
        {printing ? "Imprimiendo..." : "Reimprimir ticket"}
      </button>
    </>
  );
}
