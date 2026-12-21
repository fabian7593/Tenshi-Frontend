# Webhooks: conecta tu SaaS con cualquier cosa

Un webhook es un aviso automático. Cuando algo pasa en la app (llega un pago, alguien entra al equipo, termina una
importación), la app envía un mensaje corto a una dirección que alguien eligió. Esa dirección es de otra herramienta: una hoja
de cálculo a través de Zapier, un canal de chat a través de Make, o tu propio servidor. La otra herramienta hace el resto.

Para los dos primeros casos nadie escribe código. Se pega una dirección, se elige qué enviar y se toca **Enviar una prueba**.

> **¿Así lo hacen los demás?** Sí. Stripe, GitHub, Shopify y Calendly envían webhooks igual: una dirección, una lista de
> eventos, un secreto para firmar cada aviso, reintentos y un historial de lo enviado. Es el estándar de la industria para
> «avísales a mis otras herramientas cuando algo pase aquí».

La parte del backend (rutas, firma, cola, protecciones) está en `docs/es/modules/webhooks.md` del backend. Esta página es la
parte web y cómo explicárselo a un cliente.

## Contenido

1. [Dónde está y quién lo ve](#1-dónde-está-y-quién-lo-ve)
2. [Quién decide qué: cuatro niveles](#2-quién-decide-qué-cuatro-niveles)
3. [¿Cuál elijo?](#3-cuál-elijo)
4. [Ejemplo sin código: una fila en una hoja cuando llega un pago](#4-ejemplo-sin-código-una-fila-en-una-hoja-cuando-llega-un-pago)
5. [Ejemplo sin código: un mensaje en el chat cuando alguien entra al equipo](#5-ejemplo-sin-código-un-mensaje-en-el-chat-cuando-alguien-entra-al-equipo)
6. [Ejemplo con código: tu propio servidor comprueba la firma](#6-ejemplo-con-código-tu-propio-servidor-comprueba-la-firma)
7. [Las pantallas, una por una](#7-las-pantallas-una-por-una)
8. [Qué se envía, y los reintentos](#8-qué-se-envía-y-los-reintentos)
9. [El catálogo de eventos](#9-el-catálogo-de-eventos)
10. [Agrega un evento de tu propia app](#10-agrega-un-evento-de-tu-propia-app)
11. [Archivos y pruebas](#11-archivos-y-pruebas)

## 1. Dónde está y quién lo ve

Hay tres lugares, y cada uno guarda sus propios destinos. Un destino de un lugar nunca recibe lo que pasa en otro.

| Tu SaaS                                                              | Lugar en la pantalla                                             | Quién lo administra                                                      | Qué reciben sus destinos                  |
| -------------------------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------ | ----------------------------------------- |
| **Con empresas** (B2B: paga un equipo, como Slack, Notion o HubSpot) | **Empresa → Integraciones → Webhooks** (`/org/webhooks`)         | El dueño y los administradores de la empresa                             | Solo lo que pasa en esa empresa           |
| **Sin empresas** (B2C: paga una persona, como Spotify o Duolingo)    | **Cuenta → Webhooks** (`/account/webhooks`)                      | Cada persona cuyo rol tiene `webhook.manage` (admin y owner por defecto) | Solo lo que tiene que ver con esa persona |
| **Cualquiera**                                                       | **Plataforma → Integraciones → Webhooks** (`/platform/webhooks`) | Solo el super admin                                                      | Lo que pasa en **todas** las empresas     |

**Quién es quién** (con empresas):

| Rol                          | Quién es                               | Qué puede hacer aquí                                                                                        | Qué debería hacer                                                                     |
| ---------------------------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Super admin                  | Tú, el dueño del SaaS                  | Sus propios destinos en la plataforma, que reciben todas las empresas; decidir qué planes incluyen webhooks | Enviar cada pago y cada suscripción nueva a tu propia hoja de contabilidad o a tu CRM |
| Dueño de una empresa         | Tu cliente, el que paga                | Los destinos de su empresa                                                                                  | Conectar sus herramientas: una hoja de cálculo, un canal de chat, su propio servidor  |
| Administrador de una empresa | Una persona de confianza de ese equipo | Lo mismo que el dueño                                                                                       | Mantener los destinos funcionando; reanudar uno que se pausó solo                     |
| Miembro                      | Una persona que usa el producto        | Nada: no ve esta página, las direcciones ni los secretos                                                    | Usar el producto; lo que hace produce los eventos                                     |

Un destino de una empresa **es de la empresa**, no del administrador que lo creó: los otros administradores lo ven y lo pueden
cambiar, y sigue funcionando cuando quien lo creó sale del equipo.

Sin empresas no hay nivel de empresa. Un SaaS B2C que quiere que cada cliente conecte sus propias herramientas (como una
herramienta de newsletters que envía los suscriptores nuevos a una hoja) le da `webhook.manage` al rol cliente en la pantalla de
roles.

## 2. Quién decide qué: cuatro niveles

Cada nivel solo puede achicar lo que permite el nivel de arriba.

| Nivel             | Quién                                                | Qué decide                                           | Dónde                                                                                                                   |
| ----------------- | ---------------------------------------------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| 1. El proyecto    | Quien construye y opera el SaaS (Tenshi lo enciende) | Si los webhooks existen, y qué eventos existen       | `MODULES.webhooks` y `WEBHOOKS.EVENTS` en `tenshi-config.json` del backend                                              |
| 2. El super admin | El dueño del SaaS                                    | Qué planes incluyen webhooks                         | La función **webhooks** de cada plan (Plataforma → Planes), cuando `WEBHOOKS.BY_PLAN` está encendido y el cobro también |
| 3. Una empresa    | Su dueño o un administrador                          | Sus destinos, qué recibe cada uno, pausar y reanudar | Empresa → Integraciones → Webhooks                                                                                      |
| 4. Una persona    | Cada una                                             | Sin empresas, sus propios destinos                   | Cuenta → Webhooks                                                                                                       |

**Apagado no es lo mismo que «no está en el plan».**

- **Apagado en el proyecto** (nivel 1): no existe. Ni menú, ni página (404), ni ruta.
- **No está en el plan** (nivel 2): la página abre, dice «Los webhooks no están en tu plan» con **Cambiar de plan**, y sigue
  mostrando los destinos que la empresa tenía, para que los vea o los borre. No se les envía nada hasta que el plan vuelva a
  incluir webhooks. Los destinos de la plataforma nunca dependen de un plan.

Ejemplo: un SaaS de gestión de proyectos vende Básico, Pro y Business. El super admin enciende **webhooks** solo en Pro y
Business. Una empresa en Básico ve **Cambiar de plan**; cuando pasa a Pro, sus destinos empiezan a recibir de inmediato.

## 3. ¿Cuál elijo?

| Quieres                                                                         | Elige                       | Por qué                                                                                              |
| ------------------------------------------------------------------------------- | --------------------------- | ---------------------------------------------------------------------------------------------------- |
| Una fila en Google Sheets o Excel, un correo, una tarjeta en Trello, sin código | **Zapier**                  | Lo más fácil; miles de apps; plan gratis para pocas tareas al mes                                    |
| Lo mismo con más pasos, filtros o ramas, y menor costo por tarea                | **Make**                    | Escenarios visuales; más control que Zapier por menos dinero                                         |
| Todo en tu propio servidor, sin pagar por tarea                                 | **n8n**                     | Código abierto; lo puedes alojar tú                                                                  |
| Un mensaje en Slack, Microsoft Teams o Discord                                  | Zapier, Make o n8n en medio | Las apps de chat esperan su propio formato de mensaje; la herramienta de en medio escribe el mensaje |
| Actualizar tu propia base de datos o tus sistemas                               | **Tu propio servidor**      | Control total; comprueba la firma (sección 6)                                                        |

## 4. Ejemplo sin código: una fila en una hoja cuando llega un pago

El dueño de una empresa quiere cada pago en una hoja de Google Sheets.

1. En **Zapier**, crea un Zap. Disparador: **Webhooks by Zapier → Catch Hook**. Zapier muestra una dirección como
   `https://hooks.zapier.com/hooks/catch/123/abc`. Cópiala.
2. En la app, **Empresa → Integraciones → Webhooks → Agregar un destino**.
3. **Dónde**: pega la dirección. Nombre: «Hoja de ventas». **Siguiente**.
4. **Qué**: desmarca **Todos los eventos** y marca **Se hizo un pago**. **Guardar y seguir**.
5. **Prueba**: **Enviar una prueba**. La ventana dice «La prueba llegó».
6. De vuelta en Zapier, **Test trigger**: aparece el aviso de prueba. Agrega la acción **Google Sheets → Create Spreadsheet
   Row** y une las columnas: `data.amount`, `data.currency`, `created_at`.
7. Enciende el Zap. Desde ahora, cada pago es una fila nueva.

Aquí no hace falta el secreto: Zapier no comprueba firmas. Guárdalo igual, por si después pasas a tu propio servidor.

## 5. Ejemplo sin código: un mensaje en el chat cuando alguien entra al equipo

Un administrador quiere un mensaje en el canal de Slack del equipo cada vez que una persona nueva entra a la empresa.

1. En **Make**, crea un escenario que empiece con **Webhooks → Custom webhook**. Copia su dirección.
2. En la app, **Agregar un destino**, pega la dirección y en **Qué** elige **Alguien entró al equipo** (grupo **Equipo**).
3. **Enviar una prueba**, para que Make aprenda la forma del aviso.
4. En Make, agrega **Slack → Create a Message**. Canal: `#equipo`. Texto: `¡Bienvenida! Una persona nueva entró al equipo.`
5. Enciende el escenario.

¿Por qué no pegar directo la dirección de Slack? Slack (igual que Teams y Discord) solo acepta mensajes en su propio formato.
Make, Zapier o n8n convierten el aviso a ese formato.

## 6. Ejemplo con código: tu propio servidor comprueba la firma

Cualquiera que conozca la dirección podría enviarle un aviso falso. El **secreto** prueba que un aviso viene de la app: cada
aviso trae el encabezado `Tenshi-Signature: t=<segundos>,v1=<firma>`, donde la firma es el HMAC-SHA256 (en hex) de
`"<t>.<cuerpo crudo>"` con el secreto. La comprobación tiene cuatro reglas:

1. Usa el **cuerpo crudo**, tal como llegó (no el JSON leído y escrito de nuevo).
2. Compara en **tiempo constante** (para que el tiempo de la respuesta no revele la firma).
3. Rechaza un `t` de hace más de **5 minutos** (para que un aviso copiado no se pueda reenviar después).
4. Acepta cualquiera de los valores `v1` (puede haber dos mientras se cambia un secreto).

Guarda el secreto fuera del código: en una variable de entorno como `WEBHOOK_SECRET`.

**Node.js** (Express):

```js
import crypto from "node:crypto";
import express from "express";

const app = express();

function isValid(rawBody, header, secret) {
  const parts = String(header ?? "")
    .split(",")
    .map((part) => part.split("="));
  const timestamp = Number(parts.find(([key]) => key === "t")?.[1]);
  if (!Number.isInteger(timestamp) || Math.abs(Date.now() / 1000 - timestamp) > 300) return false;
  const expected = crypto.createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest();
  return parts
    .filter(([key, value]) => key === "v1" && /^[0-9a-f]{64}$/i.test(value ?? ""))
    .some(([, value]) => crypto.timingSafeEqual(Buffer.from(value, "hex"), expected));
}

app.post("/hooks", express.raw({ type: "application/json" }), (req, res) => {
  const raw = req.body.toString("utf8");
  if (!isValid(raw, req.get("Tenshi-Signature"), process.env.WEBHOOK_SECRET)) {
    return res.status(400).send("bad signature");
  }
  const event = JSON.parse(raw); // { id, type, created_at, data }
  // The same event.id can arrive twice: skip it if you already handled it
  res.sendStatus(204);
});
```

**Python** (Flask):

```python
import hashlib
import hmac
import os
import time

from flask import Flask, abort, request

app = Flask(__name__)


def is_valid(raw_body: bytes, header: str | None, secret: str) -> bool:
    parts = [part.split("=", 1) for part in (header or "").split(",") if "=" in part]
    timestamp = next((value for key, value in parts if key == "t"), "")
    if not timestamp.isdigit() or abs(time.time() - int(timestamp)) > 300:
        return False
    expected = hmac.new(secret.encode(), timestamp.encode() + b"." + raw_body, hashlib.sha256).hexdigest()
    return any(hmac.compare_digest(expected, value) for key, value in parts if key == "v1")


@app.post("/hooks")
def hooks():
    if not is_valid(request.get_data(), request.headers.get("Tenshi-Signature"), os.environ["WEBHOOK_SECRET"]):
        abort(400)
    event = request.get_json()  # {"id", "type", "created_at", "data"}
    # The same event["id"] can arrive twice: skip it if you already handled it
    return "", 204
```

**PHP**:

```php
<?php
$secret = getenv('WEBHOOK_SECRET');
$raw = file_get_contents('php://input');
$timestamp = '';
$signatures = [];
foreach (explode(',', $_SERVER['HTTP_TENSHI_SIGNATURE'] ?? '') as $part) {
    [$key, $value] = array_pad(explode('=', $part, 2), 2, '');
    if ($key === 't') $timestamp = $value;
    if ($key === 'v1') $signatures[] = $value;
}
$expected = hash_hmac('sha256', $timestamp . '.' . $raw, $secret);
$valid = ctype_digit($timestamp)
    && abs(time() - (int) $timestamp) <= 300
    && count(array_filter($signatures, fn ($given) => hash_equals($expected, $given))) > 0;
if (!$valid) {
    http_response_code(400);
    exit('bad signature');
}
$event = json_decode($raw, true); // ['id', 'type', 'created_at', 'data']
// The same $event['id'] can arrive twice: skip it if you already handled it
http_response_code(204);
```

Responde con un estado **2xx** rápido (en menos de 10 segundos) y haz el trabajo lento después. Cualquier otra respuesta cuenta
como «no llegó» y se intenta de nuevo.

## 7. Las pantallas, una por una

Todo lo técnico queda plegado bajo **Detalles técnicos**. Cada campo tiene un (i) que lo explica con un ejemplo.

**Vacía.** Una frase dice qué es un webhook, con tres ejemplos (una hoja de cálculo con Zapier, Make o n8n; un canal de chat
como Slack; tu propio servidor) y un botón: **Agregar un destino**.

**Agregar un destino, en tres pasos.**

| Paso       | Qué hace la persona                                                                                                             | Qué comprueba la pantalla                                                                                                                                        |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Dónde**  | Pega la dirección que le dio la otra herramienta, y un nombre opcional                                                          | Que sea una dirección web (`https://...`). El servidor además rechaza direcciones privadas (como `localhost`) y lo dice en palabras                              |
| **Qué**    | Deja **Todos los eventos** (también los que se agreguen después) o elige algunos, agrupados, cada uno con un título y una frase | Al menos un evento                                                                                                                                               |
| **Prueba** | Copia el **secreto** (se muestra solo esta vez) y toca **Enviar una prueba**                                                    | Lo que respondió la otra herramienta, en palabras: «La prueba llegó», o «La prueba no llegó» con lo que pasó, **Qué hacer** y qué pasaría con un aviso de verdad |

Editar un destino tiene los dos primeros pasos.

**La lista.** Cada destino es una tarjeta con su nombre (o el sitio de su dirección), su estado en palabras, qué recibe, un
interruptor para pausarlo y un menú (**Enviar una prueba**, **Editar**, **Cambiar el secreto**, **Borrar**).

| Estado                     | Cuándo                                                                                       | Qué hacer                                                                                    |
| -------------------------- | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| **Funciona**               | La última entrega llegó                                                                      | Nada                                                                                         |
| **Sin probar**             | No se le ha enviado nada últimamente                                                         | Envía una prueba: el botón está en la tarjeta                                                |
| **Lo último no llegó**     | Una prueba falló                                                                             | Envía otra prueba: dice qué pasó y qué hacer                                                 |
| **Falla desde el** día tal | Las últimas entregas no llegaron; se intentan de nuevo                                       | Revisa la otra herramienta; envía una prueba                                                 |
| **En pausa**               | Alguien apagó el interruptor                                                                 | Enciéndelo para volver a enviar                                                              |
| **Se pausó solo**          | 20 entregas seguidas no llegaron (por defecto). Los administradores reciben un aviso una vez | Arregla la dirección, envía una prueba (la prueba se envía aun en pausa) y toca **Reanudar** |

**Cuando una prueba no llega.** La ventana se queda abierta y lo dice para alguien que nunca vio un webhook:

| Qué hizo la otra herramienta                      | Qué dice la ventana                                                  | Quién lo arregla                                           |
| ------------------------------------------------- | -------------------------------------------------------------------- | ---------------------------------------------------------- |
| Respondió 404 o 410                               | Esa dirección no existe ahí                                          | Tú: copia la dirección otra vez (**Cambiar la dirección**) |
| Respondió 401 o 403                               | No nos dejó entrar                                                   | Tú: usa la dirección hecha para recibir webhooks           |
| Respondió 405, o nos mandó a otra dirección (3xx) | Es una página normal, o se movió                                     | Tú: pega la dirección del webhook                          |
| Respondió 429                                     | Está recibiendo demasiados mensajes                                  | Nadie: espera unos minutos                                 |
| Respondió otro 4xx                                | No aceptó el mensaje                                                 | La configuración del webhook en la otra herramienta        |
| Respondió 5xx                                     | La dirección está bien y esa herramienta falló al leerlo             | La otra herramienta                                        |
| No respondió, o no se encontró                    | Tardó demasiado, no está en internet, o ahí no hay nada que responda | La otra herramienta, o la dirección                        |

Una prueba se intenta una vez y nunca cuenta como falla; la ventana dice cuántas veces se intenta un aviso de verdad. El código,
el tiempo y la respuesta están doblados en **Detalles técnicos**. **Enviar otra prueba** la repite desde la misma ventana.

**Entregas.** Un panel lateral con lo enviado, lo más nuevo primero: cuándo, qué evento, el resultado en palabras y los
intentos. **Enviar de nuevo** reenvía una entrega que no llegó (no mientras el destino está en pausa). **Detalles técnicos**
muestra el código de respuesta, el tiempo que tardó, el id del evento, lo que se envió y lo que respondió la dirección.

**El secreto.** Se muestra una vez, con **Copiar**. **Cambiar el secreto** pregunta antes, porque el secreto actual deja de
funcionar de inmediato, y muestra el nuevo una vez.

**Borrar** pregunta antes: no se envía nada más a la dirección y se borra su historial.

**No está en el plan.** «Los webhooks no están en tu plan» con **Cambiar de plan** (a `/billing/plans`, cuando la app vende
planes).

**El límite.** La página dice «2 de 10 destinos». En el límite, el botón se apaga y la página dice que primero borres uno.

## 8. Qué se envía, y los reintentos

Cada aviso es un `POST` con JSON:

```json
{
  "id": "evt_h5eVgRe7UHkqaJFOgPQ6eHAK",
  "type": "payment.succeeded",
  "created_at": "2026-12-20T15:04:05.000Z",
  "data": { "paymentId": 812, "amount": 2900, "currency": "USD", "organizationId": "6f1c2b8e-..." }
}
```

`data` lleva solo ids y datos pequeños, más `organizationId`: nunca un secreto, una contraseña ni un registro completo. Para
saber más, quien recibe le pregunta a la API con el id. Los encabezados: `Tenshi-Signature` (sección 6), `Tenshi-Event` (el
tipo), `Tenshi-Event-Id` (el mismo cuando un evento se reenvía: úsalo para saltar duplicados) y `Tenshi-Delivery`.

**Reintentos.** Una entrega que no recibe una respuesta 2xx en 10 segundos se intenta de nuevo, esperando más cada vez: hasta
**6 intentos** por defecto (`WEBHOOKS.MAX_ATTEMPTS`). Una dirección que no se permite no se reintenta. Después del último
intento la entrega dice **No llegó**, y la persona puede tocar **Enviar de nuevo** desde las entregas.

**Pausa sola.** Después de **20** entregas seguidas que no llegaron (`WEBHOOKS.PAUSE_AFTER_FAILURES`; 0 = nunca), el destino se
pausa y sus administradores reciben un aviso: el dueño y los administradores de la empresa, la persona, o el super admin. Una
prueba nunca cuenta. Stripe y GitHub hacen lo mismo con las direcciones que siguen fallando.

**Límites.** 10 destinos por empresa (`WEBHOOKS.MAX_ENDPOINTS_PER_ORGANIZATION`) y 10 por persona sin empresas
(`WEBHOOKS.MAX_ENDPOINTS_PER_USER`). Los ajustes están en `docs/es/CONFIGURATION.md` del backend.

## 9. El catálogo de eventos

La pantalla no tiene su propia lista: lee `GET /webhooks/events`, en el idioma de la persona, así que un evento nuevo del backend
aparece sin cambiar la web. Un evento cuyo módulo está apagado no se ofrece (por ejemplo, las importaciones sin subidas), y los
eventos del equipo existen solo con empresas.

| Grupo                      | Evento                             | Título en pantalla                  |
| -------------------------- | ---------------------------------- | ----------------------------------- |
| Pagos                      | `payment.succeeded`                | Se hizo un pago                     |
|                            | `payment.failed`                   | Falló un pago                       |
|                            | `payment.refunded`                 | Se devolvió un pago                 |
| Suscripciones              | `subscription.activated`           | Empezó una suscripción              |
|                            | `subscription.renewed`             | Se renovó una suscripción           |
|                            | `subscription.past_due`            | Una suscripción está sin pagar      |
|                            | `subscription.canceled`            | Se canceló una suscripción          |
|                            | `subscription.expired`             | Terminó una suscripción             |
| Equipo (solo con empresas) | `organization.member_added`        | Alguien entró al equipo             |
|                            | `organization.member_removed`      | Alguien salió del equipo            |
|                            | `organization.invitation_accepted` | Se aceptó una invitación            |
| Importaciones              | `import.finished`                  | Terminó una importación             |
|                            | `import.failed`                    | Falló una importación               |
| IA y tareas programadas    | `ai_run.waiting_approval`          | La IA espera una aprobación         |
|                            | `ai_run.finished`                  | Terminó una tarea de la IA          |
|                            | `schedule.finished`                | Una tarea programada está lista     |
|                            | `schedule.failed`                  | Una tarea programada no pudo correr |
| Chat con tus clientes      | `customer_chat.message_left`       | Un cliente dejó un mensaje          |

## 10. Agrega un evento de tu propia app

Tu app tiene sus propias cosas que pasan. Ejemplo: un SaaS de reservas para restaurantes quiere `reservation.created`. Todo está
en el backend (sección 3.3 de `docs/es/modules/webhooks.md`):

1. **Decláralo** con su grupo, sus textos en cada idioma y un ejemplo (`declareWebhookEvent` y `declareWebhookGroup`).
2. **Publícalo** en el bus de eventos con `organizationId`, para que llegue solo a los destinos de esa empresa.
3. **Agrégalo** a `WEBHOOKS.EVENTS` de `tenshi-config.json`.

La web no necesita nada: el evento nuevo aparece en **Qué**, dentro de su grupo, con su título y su frase. Un evento sin textos
va al grupo **Otros** con su nombre como título.

## 11. Archivos y pruebas

| Archivo                                     | Qué tiene                                                                                                   |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `src/features/webhooks/rules.ts`            | Lo que las pantallas deciden solas: la revisión de la dirección, los nombres, los grupos, «Enviar de nuevo» |
| `src/features/webhooks/dal/webhooks.ts`     | Las llamadas al backend, con sus formas comprobadas                                                         |
| `src/features/webhooks/actions/webhooks.ts` | Las acciones del servidor; cada una comprueba quién puede administrar el lugar                              |
| `src/features/webhooks/components/`         | El tablero, la tarjeta, la ventana de tres pasos, el panel de entregas                                      |
| `src/features/webhooks/page.tsx`            | La página de los tres lugares                                                                               |
| `src/features/webhooks/nav.ts`              | Las entradas del menú: Empresa, Plataforma → Integraciones, Cuenta                                          |
| `e2e/mock-backend/webhooks.ts`              | Los webhooks del backend de prueba (`POST /__webhooks` los enciende)                                        |

```bash
npx vitest run src/features/webhooks
npx playwright test e2e/webhooks.spec.ts
```

Las pruebas de Playwright cubren la página vacía, los tres pasos con el secreto y una prueba, los estados, las entregas y
«Enviar de nuevo», pausar y reanudar, borrar, una empresa que nunca ve los destinos de otra, el miembro sin acceso, la cuenta sin
empresas, la plataforma, el plan sin webhooks, la accesibilidad y una pantalla de teléfono.
