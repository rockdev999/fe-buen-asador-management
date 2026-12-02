# Impresión directa (Epson TM-T20III + QZ Tray) — Especificación para el Backend

Destinatario: quien implemente el lado NestJS (`be-buen-asador-management`).
Estado del frontend: **implementado** contra este contrato (`src/features/printing/`).
Mientras el BE no tenga estos endpoints, el FE imprime con el navegador y el
registro de intentos falla en silencio (404), sin afectar al cajero.

---

## 0. Resumen: qué se hace y qué NO

| Tema | Decisión |
|---|---|
| Datos del ticket | **NO crear `/receipts/:saleId`.** `POST /api/sales` ya devuelve el `SaleDTO` completo (ticketCode, location, cashier, details con modificadores, totales, receivedAmount, change) y `GET /api/sales/:id` ya existe con control de rol y sucursal. La reimpresión usa `GET /api/sales/:id`. |
| Idempotencia de ventas | **Ya existe**: `order_id` único en `sales`, `ConflictException(ALREADY_PAID)` y `@Throttle` en `POST /sales`. No hay nada que agregar. |
| CORS | **Sin cambios.** El FE llama con rutas relativas `/api/...` (mismo origen vía Nginx en la instalación y proxy de Vite en desarrollo). |
| Autenticación | JWT Bearer (el FE usa su `httpClient` con renovación de token). **No cookies.** |
| Formato de respuesta | El de siempre: `ResponseHelper.success(...)` → `{ code, message, data }`. **No `text/plain`.** |
| Nuevo | 1) Módulo `printing` con `GET certificate` y `POST sign`. 2) Tabla `print_attempts` + 2 endpoints bajo `/sales/:id`. 3) Certificados fuera del repo. |

---

## 1. Certificado y clave (gratis, sin comprar licencia)

QZ Tray solo imprime **sin preguntar** si confía en el certificado del sitio. Hay
dos caminos:

- **Certificado emitido por QZ (de pago)**: confiable en cualquier PC sin tocar nada.
- **Certificado autofirmado + `override.crt` (gratis)** ← **el que usamos.**
  Como cada caja la instala nuestro instalador, copiamos el certificado público
  en cada PC y QZ Tray lo trata como confiable.

> Corrección a la guía original: no hace falta "el proceso de certificados de
> QZ" ni un certificado de pago. Un par RSA autofirmado sirve **siempre que** su
> certificado público se instale como `override.crt` en cada PC con QZ Tray.

### 1.1 Generar el par (una sola vez, en una máquina de confianza)

Opción A — desde QZ Tray: icono de la bandeja → *Advanced* → *Site Manager* →
`+` → *Create New*. Genera `digital-certificate.txt` y `private-key.pem`.

Opción B — OpenSSL:

```bash
openssl req -x509 -newkey rsa:2048 -sha256 -nodes \
  -keyout private-key.pem \
  -out digital-certificate.txt \
  -days 7300 \
  -subj "/CN=El Buen Asador/O=El Buen Asador/C=BO"
```

- `private-key.pem` → **solo el backend**. Nunca al FE, nunca a git.
- `digital-certificate.txt` → público: lo sirve el backend y se copia a cada caja.

### 1.2 En cada PC de caja (lo hace el instalador)

1. Instalar QZ Tray de escritorio (versión 2.2.x o superior, compatible con la librería 2.3.0).
2. Copiar `digital-certificate.txt` como `C:\Program Files\QZ Tray\override.crt`.
3. Reiniciar QZ Tray.
4. Primera impresión: aparece el diálogo con el sitio como confiable → marcar
   *Remember this decision* → *Allow*. Desde ahí imprime en silencio.

### 1.3 Repositorio y despliegue

`.gitignore` del BE:

```
/certificates
*.pem
```

Docker / instalador: montar la carpeta como volumen de solo lectura, p. ej.
`./certificates:/app/certificates:ro`.

---

## 2. Variables de entorno

```env
QZ_CERTIFICATE_PATH=./certificates/digital-certificate.txt
QZ_PRIVATE_KEY_PATH=./certificates/private-key.pem
```

**Si faltan o no se pueden leer, el backend debe arrancar igual** (corrección a la
guía, que lanzaba un error en `onModuleInit` y tumbaba toda la API). Se registra
un `Logger.warn` y los endpoints de firma responden `503` con
`errorCode: 'PRINT_SIGNING_NOT_CONFIGURED'`. El FE, ante eso, usa la impresión
del navegador (la actual) como respaldo.

---

## 3. Módulo `printing`

```
src/modules/printing/
├── printing.module.ts
├── controllers/printing.controller.ts
├── services/qz-signing.service.ts
├── services/qz-signing.service.spec.ts
└── dto/sign-qz-request.dto.ts
```

Registrar `PrintingModule` en `app.module.ts`.

### 3.1 Qué firma realmente QZ (importante para validar)

La librería **no envía el contenido del ticket a firmar**. Construye
`{ call, params, timestamp }`, calcula su **SHA-256 en hexadecimal** y manda
**solo ese hash** (64 caracteres) a la función de firma (ver
`node_modules/qz-tray/qz-tray.js`, `_qz.tools.hash(...)` → `callSign(hashed)`).

Por eso:
- El DTO debe exigir exactamente `^[a-f0-9]{64}$`. (La guía proponía
  `MaxLength(100000)`: innecesario y más permisivo.)
- El backend no puede "revisar qué se imprime": la autorización es por usuario
  autenticado + rol + límite de frecuencia.

### 3.2 DTO

```ts
// dto/sign-qz-request.dto.ts
import { IsString, Matches } from 'class-validator';

export class SignQzRequestDto {
  /** SHA-256 hex del mensaje que arma qz-tray. */
  @IsString()
  @Matches(/^[a-f0-9]{64}$/i)
  request: string;
}
```

### 3.3 Servicio

```ts
// services/qz-signing.service.ts
import {
  Injectable,
  Logger,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createPrivateKey, createSign, KeyObject } from 'crypto';
import { readFileSync } from 'fs';

@Injectable()
export class QzSigningService implements OnModuleInit {
  private readonly logger = new Logger(QzSigningService.name);
  private privateKey: KeyObject | null = null;
  private certificate: string | null = null;

  constructor(private readonly config: ConfigService) {}

  onModuleInit() {
    const certPath = this.config.get<string>('QZ_CERTIFICATE_PATH');
    const keyPath = this.config.get<string>('QZ_PRIVATE_KEY_PATH');
    if (!certPath || !keyPath) {
      this.logger.warn('QZ Tray: certificado/clave no configurados; firma deshabilitada');
      return;
    }
    try {
      this.certificate = readFileSync(certPath, 'utf8');
      // Valida el PEM al arrancar (PKCS#1 o PKCS#8), no en la primera venta.
      this.privateKey = createPrivateKey(readFileSync(keyPath, 'utf8'));
    } catch (error) {
      this.certificate = null;
      this.privateKey = null;
      this.logger.warn(`QZ Tray: no se pudo leer certificado/clave: ${(error as Error).message}`);
    }
  }

  getCertificate(): string {
    if (!this.certificate) throw this.notConfigured();
    return this.certificate;
  }

  /** Firma RSA-SHA512 en base64 (el FE usa setSignatureAlgorithm('SHA512')). */
  sign(request: string): string {
    if (!this.privateKey) throw this.notConfigured();
    const signer = createSign('RSA-SHA512');
    signer.update(request, 'utf8');
    signer.end();
    return signer.sign(this.privateKey, 'base64');
  }

  private notConfigured() {
    return new ServiceUnavailableException({
      errorCode: 'PRINT_SIGNING_NOT_CONFIGURED',
      message: 'La impresión directa no está configurada en el servidor.',
    });
  }
}
```

(Mover el mensaje a `ERROR_MESSAGES` según la convención del proyecto.)

### 3.4 Controlador

```ts
// controllers/printing.controller.ts
@Controller('printing/qz')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(RoleEnum.CASHIER, RoleEnum.ADMIN, RoleEnum.MANAGER)
export class PrintingController {
  constructor(private readonly qz: QzSigningService) {}

  @Get('certificate')
  getCertificate() {
    return ResponseHelper.success({ certificate: this.qz.getCertificate() });
  }

  @Post('sign')
  @HttpCode(HttpStatus.OK)
  @Throttle({ short: { ttl: 1000, limit: 10 } })
  sign(@Body() dto: SignQzRequestDto) {
    return ResponseHelper.success({ signature: this.qz.sign(dto.request) });
  }
}
```

- **Sin `LocationRequiredGuard`**: MANAGER no tiene sucursal en el token y
  también imprime (cierres de caja, reimpresiones).
- Cada ticket genera ~2–4 firmas (`printers.find`, `print`, …); el throttle de
  10/s por IP y el global de 200/min alcanzan.

### 3.5 Contrato

| Método | Ruta | Roles | Body | Respuesta `data` |
|---|---|---|---|---|
| GET | `/api/printing/qz/certificate` | CASHIER, ADMIN, MANAGER | — | `{ certificate: string }` (PEM completo) |
| POST | `/api/printing/qz/sign` | CASHIER, ADMIN, MANAGER | `{ request: string /* 64 hex */ }` | `{ signature: string /* base64 */ }` |

Errores: `401` sin token · `403` rol · `400 VALIDATION_ERROR` hash inválido ·
`429` throttle · `503 PRINT_SIGNING_NOT_CONFIGURED`.

---

## 4. Historial de impresiones (`print_attempts`)

Registrar una venta y registrar su impresión son cosas distintas. El FE avisa el
resultado de cada intento (sin bloquear al cajero si falla el aviso).

### 4.1 Entidad / migración (TypeORM)

Tabla `print_attempts`:

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `sale_id` | uuid FK → `sales.id` | `ON DELETE CASCADE`, índice |
| `user_id` | uuid FK → `users.id` | quien imprimió (del token, no del body) |
| `location_id` | uuid FK → `locations.id` | la de la venta |
| `status` | enum `SUBMITTED` \| `FAILED` | ver nota abajo |
| `method` | enum `QZ_TRAY` \| `BROWSER` | `BROWSER` = respaldo con `window.print()` |
| `printer_name` | varchar(120) null | nombre de la impresora en Windows |
| `is_reprint` | boolean default false | |
| `error_message` | varchar(500) null | solo si `FAILED` |
| `created_at` | timestamptz default now() | |

Enums en `src/common/enums/print.enum.ts`. Generar con `npm run migration:generate`.

> `SUBMITTED` significa "QZ Tray aceptó el trabajo", **no** que el papel salió.
> No existe un estado "impreso": no hay forma fiable de confirmarlo.

### 4.2 Endpoints (en `SalesController` o un controlador propio con el mismo prefijo)

**`POST /api/sales/:id/print-attempts`** — Roles: CASHIER, ADMIN, MANAGER.
Debe reutilizar la misma verificación de acceso que `salesService.findOne(id, user)`
(la venta tiene que existir y pertenecer a una sucursal accesible por el usuario).

```ts
export class CreatePrintAttemptDto {
  @IsEnum(PrintStatusEnum) status: PrintStatusEnum;
  @IsEnum(PrintMethodEnum) method: PrintMethodEnum;
  @IsOptional() @IsString() @MaxLength(120) printerName?: string;
  @IsBoolean() isReprint: boolean;
  @IsOptional() @IsString() @MaxLength(500) errorMessage?: string;
}
```

Respuesta `201`, `data`:

```json
{
  "id": "uuid",
  "saleId": "uuid",
  "status": "SUBMITTED",
  "method": "QZ_TRAY",
  "printerName": "EPSON TM-T20III Receipt",
  "isReprint": false,
  "errorMessage": null,
  "user": { "id": "uuid", "name": "Cajero 1" },
  "createdAt": "2026-11-30T15:00:00.000Z"
}
```

Throttle sugerido: `{ short: { ttl: 1000, limit: 5 } }`.

**`GET /api/sales/:id/print-attempts`** — Roles: CASHIER, ADMIN, MANAGER, misma
verificación de acceso. `data`: arreglo con la forma anterior, orden `createdAt DESC`.

**Opcional (recomendado):** agregar a `SaleDTO` (findOne/create) `printCount: number`
y `lastPrintedAt: string | null` (solo intentos `SUBMITTED`), para que el FE muestre
"Reimpresión" o avise si una venta nunca se imprimió.

### 4.3 Ventas offline

Las ventas hechas sin conexión no tienen `id` del servidor hasta sincronizarse, y
sin backend tampoco hay firma; el FE las imprime con el respaldo del navegador y
no registra intento. No se requiere nada del BE para esto.

---

## 5. Pruebas mínimas del BE

1. `qz-signing.service.spec.ts`: generar un par con `crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })`
   en el test, firmar un hash de 64 hex y verificarlo con `createVerify('RSA-SHA512')` y la clave pública.
2. Sin variables de entorno → el módulo arranca y `sign()` lanza `ServiceUnavailableException`.
3. DTO: rechaza strings que no sean 64 hex.
4. `POST /sales/:id/print-attempts`: 404 si la venta no existe, 403/404 si es de otra sucursal, 201 en el caso feliz con `user_id` tomado del token.

---

## 6. Checklist BE

- [ ] Generar `private-key.pem` + `digital-certificate.txt` y guardarlos fuera del repo.
- [ ] `.gitignore`: `/certificates`, `*.pem`.
- [ ] Variables `QZ_CERTIFICATE_PATH` / `QZ_PRIVATE_KEY_PATH` (+ `.env.example`).
- [ ] `PrintingModule` con `GET /printing/qz/certificate` y `POST /printing/qz/sign`.
- [ ] Arranque tolerante a certificados ausentes (503, no crash).
- [ ] Entidad + migración `print_attempts`.
- [ ] `POST` y `GET /sales/:id/print-attempts`.
- [ ] (Opcional) `printCount` / `lastPrintedAt` en `SaleDTO`.
- [ ] Volumen `certificates` en Docker / instalador.
- [ ] Instalador: QZ Tray + `override.crt` en cada PC de caja.
- [ ] Pruebas de la sección 5.
