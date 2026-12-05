/**
 * Comunicación con QZ Tray (servicio local que imprime en la Epson por USB).
 *
 * - La librería se carga recién en la primera impresión (import dinámico):
 *   no pesa en el bundle inicial ni conecta al abrir la app.
 * - Certificado y firma los entrega el backend (la clave privada nunca llega
 *   al navegador). Se piden con `httpClient`, que agrega el JWT y renueva la
 *   sesión; `silentErrors` evita toasts: si fallan, quien imprime decide.
 * - QZ solo pide firmar un hash SHA-256 de 64 caracteres, no el ticket.
 */
import type * as QzTray from "qz-tray";
import { httpClient } from "@/services/http.client";
import type { ApiResponse } from "@/types/api.types";
import { bytesToBase64 } from "../escpos/cp858";
import {
  type QzConnectionStatus,
  usePrinterSettingsStore,
} from "../stores/printer-settings.store";

type Qz = typeof QzTray;

const CONNECT_TIMEOUT_MS = 8000;

let qzPromise: Promise<Qz> | null = null;
let connecting: Promise<Qz> | null = null;

const setStatus = (status: QzConnectionStatus) =>
  usePrinterSettingsStore.getState().setQzStatus(status);

function errorText(error: unknown): string {
  if (error instanceof Error) return error.message;
  return typeof error === "string" ? error : "Error desconocido";
}

function loadQz(): Promise<Qz> {
  if (!qzPromise) {
    qzPromise = import("qz-tray")
      .then((mod) => {
        // UMD/CommonJS: según el empaquetado llega como default o como namespace.
        const qz = ((mod as { default?: Qz }).default ?? mod) as Qz;
        configureSecurity(qz);
        qz.websocket.setClosedCallbacks(() => setStatus("idle"));
        return qz;
      })
      .catch((error) => {
        qzPromise = null;
        throw error;
      });
  }
  return qzPromise;
}

/**
 * Si el backend no entrega certificado o firma (endpoint aún no desplegado,
 * 503 sin certificados, sin conexión), se resuelve vacío en lugar de rechazar:
 * QZ Tray trata la petición como anónima y le pide permiso al usuario con su
 * ventana "Allow". Rechazar cancelaría la impresión por completo.
 */
function configureSecurity(qz: Qz) {
  // Debe configurarse antes de qz.websocket.connect().
  qz.security.setCertificatePromise((resolve) => {
    httpClient
      .get<ApiResponse<{ certificate: string }>>("/printing/qz/certificate", {
        silentErrors: true,
      })
      .then((r) => resolve(r.data.data?.certificate))
      .catch((error) => {
        console.warn("[QZ] Sin certificado del servidor; modo anónimo:", errorText(error));
        resolve();
      });
  });

  qz.security.setSignatureAlgorithm("SHA512");

  qz.security.setSignaturePromise(
    (toSign: string) => (resolve: (v?: string) => void) => {
      httpClient
        .post<ApiResponse<{ signature: string }>>(
          "/printing/qz/sign",
          { request: toSign },
          { silentErrors: true },
        )
        .then((r) => resolve(r.data.data?.signature))
        .catch((error) => {
          console.warn("[QZ] Sin firma del servidor; QZ pedirá permiso:", errorText(error));
          resolve();
        });
    },
  );
}

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/** Conecta con QZ Tray (una sola conexión compartida). */
export async function connectQz(): Promise<Qz> {
  const qz = await loadQz();
  if (qz.websocket.isActive()) {
    setStatus("connected");
    return qz;
  }
  if (!connecting) {
    setStatus("connecting");
    connecting = withTimeout(
      qz.websocket.connect({ retries: 0, delay: 0 }),
      CONNECT_TIMEOUT_MS,
      "QZ Tray no respondió",
    )
      .then(() => {
        setStatus("connected");
        return qz;
      })
      .catch((error) => {
        setStatus("unavailable");
        throw new Error(
          `No se encontró QZ Tray en este equipo (${errorText(error)}). Verifica que esté instalado y abierto.`,
        );
      })
      .finally(() => {
        connecting = null;
      });
  }
  return connecting;
}

/** Impresoras instaladas en Windows, según QZ Tray. */
export async function listPrinters(): Promise<string[]> {
  const qz = await connectQz();
  const found = await qz.printers.find();
  return Array.isArray(found) ? found : [found];
}

/**
 * Envía bytes ESC/POS ya codificados a la impresora. Resolver significa que
 * QZ aceptó el trabajo, no que el papel haya salido.
 */
export async function printRaw(printerName: string, data: Uint8Array): Promise<void> {
  const qz = await connectQz();

  // Sin consultar antes la lista: cada llamada extra es otra ventana de
  // permiso mientras no haya firma. El nombre viene de la lista de QZ y, si
  // la impresora ya no existe, qz.print lo informa.
  const config = qz.configs.create(printerName);
  try {
    await qz.print(config, [
      { type: "raw", format: "command", flavor: "base64", data: bytesToBase64(data) },
    ]);
  } catch (error) {
    const message = errorText(error);
    if (/could not be found/i.test(message)) {
      throw new Error(`La impresora "${printerName}" no está instalada en este equipo.`);
    }
    if (/blocked|denied|rejected/i.test(message)) {
      throw new Error("Se rechazó el permiso en la ventana de QZ Tray.");
    }
    throw new Error(message);
  }
}

export { errorText as qzErrorText };
