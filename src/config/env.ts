/**
 * Único lugar donde se arman las URLs del backend.
 *
 * En producción el frontend, la API (`/api/*`) y las imágenes (`/uploads/*`)
 * se sirven desde el mismo origen (Nginx), así que todo usa rutas relativas:
 * el mismo build funciona con cualquier IP del servidor sin recompilar.
 * En desarrollo, el proxy de `vite.config.ts` redirige esas rutas al backend.
 */
export const API_URL = (import.meta.env.VITE_API_URL || "/api").replace(
  /\/$/,
  "",
);
export const ASSETS_URL = (import.meta.env.VITE_ASSETS_URL || "").replace(
  /\/$/,
  "",
);

/** URL del stream de notificaciones (SSE). */
export function notificationsStreamUrl(token?: string): string {
  const base = `${API_URL}/notifications/stream`;
  return token ? `${base}?token=${encodeURIComponent(token)}` : base;
}

export const env = {
  API_URL,
  ASSETS_URL,
  APP_NAME: import.meta.env.VITE_APP_NAME ?? "Buen Asador",
  VERSION: import.meta.env.VITE_VERSION ?? "1.0.0",
} as const;
