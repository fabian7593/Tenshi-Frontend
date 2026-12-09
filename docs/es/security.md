# Seguridad

Las reglas están en [`specs/020-security.md`](../../specs/020-security.md); esta página es la versión corta.

- **Ningún secreto en el navegador.** La llave de la API y las llaves de sesión viven en el entorno del servidor.
  `npm run secret-scan` compila con valores canario y busca en la salida.
- **Sesiones selladas.** Los tokens del backend viajan en una cookie sellada (AES-GCM con llaves derivadas de
  `TENSHI_FRONTEND_SESSION_KEYS`), `httpOnly`, `SameSite`, y con el prefijo `__Host-` en https. La primera llave sella,
  todas abren, así que puedes rotarlas.
- **Renovación.** `proxy.ts` renueva la sesión antes de que venza; la renovación es de un solo vuelo dentro de un
  proceso. Con varias instancias configura `JWT.REFRESH_TOKEN.REUSE_GRACE_SECONDS` en el backend.
- **CSP estricta.** Un nonce nuevo por petición; sin `unsafe-inline` para scripts ni para elementos de estilo. Ver
  [Estilos y la CSP](#estilos-y-la-csp).
- **Revisión del origen** en cada mutación, redirecciones seguras (`returnTo`) y límites de tasa del backend que ven la
  IP real del visitante (`TENSHI_FRONTEND_TRUSTED_PROXY_HOPS`).
- **El archivo de configuración no lleva secretos.** Parte llega al navegador, así que una clave o un valor que parece un
  secreto se rechaza y los mensajes nunca imprimen valores.
- **Los logs** ocultan tokens, contraseñas y datos personales.
- **Dependencias**: `npm audit`, una revisión de la licencia de cada paquete (solo licencias permisivas) y un CI que no
  usa ningún secreto tuyo.
- **Ningún texto interno llega a una persona.** Los errores se muestran a partir de sus códigos estables con las
  palabras de la web; el `info` del backend, los nombres de campos y columnas, los códigos del motor y las trazas nunca
  aparecen en una pantalla ([Arquitectura](architecture.md)).
- **Las funciones son decisiones del servidor.** Una función oculta también la rechaza su página (404), y el backend
  sigue juzgando cada petición.

## Estilos y la CSP

La política lleva un nonce en `script-src` (con `strict-dynamic`) y en `style-src`: un `<style>` o un
`<script>` corre solo si el servidor le puso el nonce de esa petición. Lo que esto significa en el código:

- El CSS del tema y de la marca lo escribe el servidor en un `<style nonce>`. Nada escribe estilos con JavaScript en
  tiempo de ejecución salvo las librerías que se listan abajo, y a esas también les llega el nonce.
- El nonce llega a las librerías del cliente que insertan un estilo por su cuenta (el bloqueo de scroll de los diálogos y
  el viewport del select) mediante `__webpack_nonce__` y la propiedad `nonce` de ese viewport; ambos salen del nonce de la
  página (`src/instrumentation-client.ts` y `src/lib/security/page-nonce.ts`).
- Ningún código se construye desde texto (`eval`, `new Function`), así que `script-src` no lleva `unsafe-eval`. zod corre
  en modo `jitless` por eso.
- Una prueba de la suite mock (`e2e/console.spec.ts`) abre las pantallas principales en claro y oscuro, usa los menús y
  falla ante cualquier violación de la CSP o `console.error`.

**Una excepción, con su razón:** `style-src-attr` conserva `unsafe-inline`. Solo cubre el atributo `style="..."` de un
elemento, nunca un `<style>` ni un script. Los atributos vienen de Radix (posiciona menús y popovers con estilos en
línea, también en el HTML del servidor) y de anchos y colores que son valores, no código (una barra de progreso, el acento
de una marca). Reemplazarlos obligaría a una clase por cada valor posible o a dejar esas librerías; un atributo de estilo
no puede ejecutar código, y es la posición habitual de las apps que usan estas librerías. Si tu propia revisión lo
prohíbe, quita esa directiva en `src/lib/security/csp.ts` y corrige las violaciones que informe la prueba de consola.

> **¿Cuál elijo?** Conserva la excepción salvo que una norma de tu empresa o una certificación pida cero estilos en
> línea. Quitarla es seguro para los scripts pero cuesta trabajo en cada componente que fija un ancho o una posición.

Para reportar una vulnerabilidad, contacta en privado a los mantenedores (ver la política de seguridad del backend de
Tenshi); no abras un issue público.
