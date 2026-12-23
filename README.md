# Supplier API

NestJS API para gestionar evaluaciones de:
- **Compras** (cierre comercial)
- **Bodega** (recepción / validaciones en bodega)
- **Calidad** (dictamen de calidad)

## Base URL
- Por defecto la app escucha en: `http://localhost:3000`

## Auth (JWT Bearer)
Las rutas de evaluación están protegidas con JWT (`JwtAuthGuard`). `GET /bodega-evaluations` y `PATCH /calidad-evaluations/:id` también aceptan la API key `BODEGA_READ_API_KEY` en el header `X-API-Key`.

### Login
`POST /auth/login`

**Body** (`LoginDto`):
- `correo` (string, email)
- `password` (string, min 3)

**Response (200):**
```json
{
  "access_token": "<jwt>",
  "user": {
    "id": "<uuid>",
    "nombre": "<string>",
    "correo": "<string>",
    "rol": "<string>"
  }
}
```

**Ejemplo (curl):**
```bash
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d "{ \"correo\": \"usuario@empresa.com\", \"password\": \"tu_password\" }"
```

### Header para endpoints protegidos
Incluye el token:
```http
Authorization: Bearer <access_token>
```

---

## Conceptos / IDs
- `purchase_order_item_id` (UUID v4): id del ítem en la orden de compra.
  - Usado como relación lógica para **crear** evaluaciones.
- `orderItemId` (UUID v4): mismo concepto, pero en endpoints de consulta: `GET .../item/:orderItemId`.
- `id` (UUID): id de la fila en la tabla de evaluación (por ejemplo `bodega_evaluations.id`, `calidad_evaluations.id`, `compras_evaluations.id`).
  - Usado en `PUT :id`.

---

## Endpoints - Compras
Base path: **`/compras-evaluations`**

> Requiere `Authorization: Bearer <token>`

### 1) Crear evaluación (cierre comercial)
`POST /compras-evaluations`

**Body** (`CreateComprasDto`):
- `purchase_order_item_id` (UUID v4)
- `cumple_entrega` (`0-3`, `4-6`, `7-9`, `10-12`, `13-15`, `15+`)
- `cumple_servicio` (`Excelente`, `Regular`, `Malo`)
- `producto_finalizado` (boolean)
- `comentarios` (string, opcional)

**Response:** `ComprasEvaluation` (guardada en `compras_evaluations`). Si `producto_finalizado` es `true`, el backend genera o actualiza automáticamente el registro correspondiente en `rendimientos`.

### 2) Listado historial (panel)
`GET /compras-evaluations`

Devuelve un listado con joins contra `purchase_orders`, `purchase_order_items`, `suppliers`, `products` y left joins a evaluaciones de bodega/calidad/compras.

### 3) Obtener detalle para formulario
`GET /compras-evaluations/item/:orderItemId`

- `orderItemId` (UUID v4)

### 4) Actualizar evaluación por id
`PUT /compras-evaluations/:id`

- `id` (UUID de `compras_evaluations`)

**Body** (`UpdateComprasDto`): todos los campos son opcionales (PartialType), mismos tipos que `CreateComprasDto`.

### 5) Lista “pura” ordenada
`GET /compras-evaluations/pure-list`

---

## Endpoints - Bodega
Base path: **`/bodega-evaluations`**

> Requiere `Authorization: Bearer <token>`

### 1) Crear evaluación
`POST /bodega-evaluations`

**Body** (`CreateBodegaDto`):
- `purchase_order_item_id` (UUID v4)
- `limpieza` (boolean)
- `equipo_proteccion` (boolean)
- `identificacion_producto_ok` (boolean)
- `libre_plagas` (boolean)
- `estado_completitud` (string enum): `"Completo" | "Incompleto" | "Excedente"`
- `tiene_fecha_vencimiento` (boolean)
- `embalaje_ok` (boolean)
- `revisado` (boolean)
- `ingreso_aprobado` (boolean)
- `comentarios` (string, opcional)

### 2) Listado historial (panel)
`GET /bodega-evaluations`

Por defecto, devuelve todas las compras. Acepta los filtros opcionales `categorias`, `fecha_inicio` y `fecha_fin`. Las fechas usan formato `YYYY-MM-DD` y los límites son inclusivos; si se envían, filtran por fecha prevista de entrega.

Ejemplos:
```http
GET /bodega-evaluations
GET /bodega-evaluations?categorias=Materia%20Prima,Material%20de%20Empaque
GET /bodega-evaluations?fecha_inicio=2026-12-01&fecha_fin=2026-12-21
```

La autenticación puede hacerse con JWT como antes o con el header `X-API-Key` para integraciones externas. Para habilitar la API key, configura `BODEGA_READ_API_KEY` en el entorno del servidor con un valor aleatorio y secreto. Puedes generar uno con:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Si `BODEGA_READ_API_KEY` no está configurada, el acceso JWT continúa funcionando, pero la autenticación por API key no está disponible.
Al ejecutar con Docker Compose, define `BODEGA_READ_API_KEY` en el archivo `.env` del proyecto; Compose la pasa al contenedor.

Ejemplo de consumo con API key:
```bash
curl -G "https://api.ejemplo.com/bodega-evaluations" \
  --data-urlencode "categorias=Materia Prima,Material de Empaque" \
  -H "X-API-Key: $BODEGA_READ_API_KEY"
```

La misma API key también autoriza `PATCH /calidad-evaluations/:id`. No la incluyas en código de frontend o apps móviles públicas y usa HTTPS en producción.

### 3) Obtener detalle para formulario
`GET /bodega-evaluations/item/:orderItemId`

### 4) Actualizar evaluación por id
`PUT /bodega-evaluations/:id`

**Body** (`UpdateBodegaDto`): opcional (PartialType), mismos tipos que `CreateBodegaDto`.

### 5) Lista “pura” ordenada
`GET /bodega-evaluations/pure-list`

---

## Endpoints - Calidad
Base path: **`/calidad-evaluations`**

> Requiere `Authorization: Bearer <token>`. El `PATCH /:id` también acepta `X-API-Key`.

### 1) Crear evaluación
`POST /calidad-evaluations`

**Body** (`CreateCalidadDto`):
- `purchase_order_item_id` (UUID v4)
- `cumple_calidad` (boolean)
- `cumple_norma` (boolean)
- `accion_tomada` (string, requerido y no vacío)
- `revisado` (boolean)
- `comentarios` (string, opcional)

### 2) Listado historial (panel)
`GET /calidad-evaluations`

### 3) Obtener detalle para formulario
`GET /calidad-evaluations/item/:orderItemId`

### 4) Actualizar o crear evaluación por ítem
`PATCH /calidad-evaluations/:id`

`:id` puede ser el UUID de `calidad_evaluations.id` o el `purchase_order_item_id` de la orden de compra asociada. Si no hay evaluación y el id existe en `purchase_order_items`, se crea la fila. Si ese ítem no existe, responde 404.

Al crear, los campos omitidos quedan así: `cumple_calidad` `false`, `accion_tomada` `""`, `revisado` `false`. `fecha_evaluacion` queda con la fecha actual.

**Body** (`UpdateCalidadDto`): opcional (PartialType), mismos tipos que `CreateCalidadDto` más `evaluado_por` (string, opcional).

La autenticación acepta el JWT de `ADMIN_CALIDAD` o el header `X-API-Key` con el mismo valor que `GET /bodega-evaluations` (`BODEGA_READ_API_KEY`). Con JWT, `evaluado_por` queda con el nombre del token. Con API key, solo cambia si se envía en el body; si se omite en un PATCH existente, conserva el valor guardado. Al crear una evaluación nueva sin evaluador se usa `integracion-externa`.

```bash
curl -X PATCH "https://api.ejemplo.com/calidad-evaluations/<id>" \
  -H "X-API-Key: $BODEGA_READ_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"cumple_norma": true, "evaluado_por": "Nombre del evaluador"}'
```

### 5) Lista “pura” ordenada
`GET /calidad-evaluations/pure-list`

---

## Ejemplo de consumo (compras)
```bash
TOKEN="<access_token>"

curl -X POST http://localhost:3000/compras-evaluations \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d "{
    \"purchase_order_item_id\": \"00000000-0000-0000-0000-000000000000\",
    \"cumple_entrega\": true,
    \"cumple_servicio\": true,
    \"producto_finalizado\": true,
    \"comentarios\": \"Ok\"
  }"
```

## Errores comunes
- `401/403`: falta o token inválido (JWT).
- `404 Not Found`: cuando no existe el `orderItemId` consultado o el `id` de la evaluación a actualizar.

---

## Flujo entre módulos (resumen)
- Un usuario crea/actualiza evaluaciones en:
  - `POST /compras-evaluations` (cierre comercial)
  - `POST /bodega-evaluations` (recepción/validaciones)
  - `POST /calidad-evaluations` (dictamen de calidad)
- Cuando en **Compras** `producto_finalizado` es `true`, el backend ejecuta el cálculo y crea/actualiza el registro en `rendimientos`.

---

## Scripts

```bash
npm install
npm run start
npm run start:dev
```

