import type { SyntheticEvent } from "react";
import { ASSETS_URL } from "@/config/env";

export const PLACEHOLDER_IMG = "/img/placeholder-producto.svg";

/**
 * Resuelve la URL de una imagen que viene del backend:
 *  - Ruta relativa (`/uploads/products/<uuid>.jpg`) → se sirve desde el mismo origen.
 *  - URL absoluta (p. ej. Cloudinary antiguo), `data:` o `blob:` → se deja igual.
 *  - Vacía → placeholder.
 */
export function mediaUrl(path?: string | null): string {
  if (!path) return PLACEHOLDER_IMG;
  if (
    /^(https?:)?\/\//i.test(path) ||
    path.startsWith("data:") ||
    path.startsWith("blob:")
  ) {
    return path;
  }
  return `${ASSETS_URL}${path.startsWith("/") ? "" : "/"}${path}`;
}

/** Si la imagen no carga (sin internet, archivo borrado), muestra el placeholder. */
export function onImgError(e: SyntheticEvent<HTMLImageElement>) {
  const img = e.currentTarget;
  if (!img.src.endsWith(PLACEHOLDER_IMG)) img.src = PLACEHOLDER_IMG;
}
