import { useState } from "react";
import { Printer } from "lucide-react";
import { Button } from "@/components/shared/Basics/Button";
import { useTicketPrinter } from "../hooks/useTicketPrinter";
import type { KitchenTicketData } from "../formatters/kitchen-ticket.escpos";
import { KitchenTicketPrint } from "./KitchenTicketPrint";

/** Contenedor fuera de pantalla para el respaldo HTML. */
const offscreen = { position: "absolute", left: "-9999px", top: 0 } as const;

/** Botón "Reimprimir comanda" para un pedido existente. */
export function ReprintKitchenButton({ data }: { data: KitchenTicketData }) {
  const { ticketRef, printKitchenTicket } = useTicketPrinter();
  const [printing, setPrinting] = useState(false);

  async function handleClick() {
    setPrinting(true);
    try {
      await printKitchenTicket(data, { isReprint: true });
    } finally {
      setPrinting(false);
    }
  }

  return (
    <>
      <div style={offscreen}>
        <KitchenTicketPrint ref={ticketRef} data={data} isReprint />
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleClick}
        isLoading={printing}
        loadingText="Imprimiendo..."
      >
        <Printer size={13} />
        Comanda
      </Button>
    </>
  );
}
