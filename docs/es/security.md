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
- **Revisión del origen** en cada mutación (la dirección de la app o [el dominio de la empresa](#el-dominio-de-una-empresa)), redirecciones seguras (`returnTo`) y límites de tasa del backend que ven la
  IP real del visitante (`TENSHI_FRONTEND_TRUSTED_PROXY_HOPS`).
- **El archivo de configuración no lleva secretos.** Parte llega al navegador, así que una clave o un valor que parece un
  secreto se rechaza y los mensajes nunca imprimen valores.
- **Un archivo de la empresa se descarga a través de la web.** El navegador se lo pide a esta web, nunca al backend: el token no viaja
  hasta él. Leer una fuente en la pantalla y llevarse su archivo son dos permisos: el segundo es `rag.download`, que el dueño y el
  administrador tienen por defecto. Cada descarga queda escrita en el registro de auditoría, siempre llega como un archivo para guardar
  (nunca como una página de este sitio) y no se guarda nada en el camino. Mira
  [abrir y descargar un archivo](ai.md#abrir-y-descargar-un-archivo).
- **Los logs** ocultan tokens, contraseñas y datos personales.
- **Dependencias**: `npm audit`, una revisión de la licencia de cada paquete (solo licencias permisivas) y un CI que no
  usa ningún secreto tuyo.
- **Ningún texto interno llega a una persona.** Los errores se muestran a partir de sus códigos estables con las
  palabras de la web; el `info` del backend, los nombres de campos y columnas, los códigos del motor y las trazas nunca
  aparecen en una pantalla ([Arquitectura](architecture.md)).
- **Las funciones son decisiones del servidor.** Una función oculta también la rechaza su página (404), y el backend
  sigue juzgando cada petición.

## El dominio de una empresa

Cuando una empresa abre la app en [su propio dominio](branding-and-agency.md#tu-propio-dominio), la misma web contesta en varias
direcciones. Esto es lo que mantiene separada a cada una:

- **Una sola función dice de quién es la dirección**, para cada página, formulario y archivo. Un nombre que no es el tuyo ni un
  dominio comprobado no abre nada, y si el backend no contesta, nadie adivina.
- **Cada dirección tiene su sesión.** La cookie es solo de ese nombre: entrar en una no te deja dentro en otra, y una cookie copiada
  a mano no abre nada en otra empresa.
- **Un formulario solo vale si salió de la misma dirección.** Una página en el dominio de una empresa no puede mandar nada a la
  dirección principal ni a otra empresa.
- **Solo entra la gente de esa empresa** y, si es una agencia, la de sus espacios de cliente. A los demás se les cierra la sesión al
  instante y leen por qué.
- **Ninguna redirección sale de la dirección**, y nada de lo que un visitante escriba en una cabecera decide a dónde va.
- **Los nombres inventados no cuestan nada.** Las respuestas del backend se recuerdan unos segundos y las preguntas tienen un límite
  por cada visitante (por dirección IP): quien prueba mil nombres no le cierra la puerta a un cliente que acaba de llegar.
- **Cuando el backend no contesta** y no hay nada guardado, el visitante lee «No pudimos cargar esta página» con un botón para
  intentarlo de nuevo, y los buscadores leen un `503`: vuelve más tarde, no hay nada roto.
- **El certificado de un nombre solo se pide para un dominio comprobado** y en uso
  ([Despliegue](deployment.md#el-candado-de-tu-dominio)).

Dos cosas dependen de ti: el proxy de delante tiene que escribir él mismo `X-Forwarded-Host` (o dejar solo `Host`), y
`TENSHI_FRONTEND_TRUSTED_PROXY_HOPS` tiene que ser el número real de proxies. Con las dos líneas del `.env` ya quedan bien.

> **¿Es estándar?** Sí. Una app en muchas direcciones, una sesión para cada una y una revisión de dónde sale cada formulario es lo
> que recomienda OWASP y lo que hacen Shopify o Vercel con los dominios de sus clientes.

## Dos pestañas del mismo navegador

La dueña tiene dos empresas, A y B. Tiene la empresa A abierta en una pestaña, y en otra cambia a la empresa B. La sesión es una sola
para todo el navegador: desde ese momento está en la empresa B, aunque la primera pestaña siga diciendo empresa A. Si ahí pulsara **Pagar**, ¿qué se
cobraría?

**Nada.** Cada página lleva escrito para quién se dibujó: la cuenta, la empresa y si es una visita de soporte. El navegador lo manda
con todo lo que esa página pide, y el servidor lo compara con la sesión **antes de que corra ningún código de la app**. Si no es lo
mismo, no se escribe, no se cobra, no se lee y no se descarga nada.

Lo que la dueña ve en la primera pestaña, casi siempre antes de tocar nada:

> **Cambiaste a la empresa B en otra pestaña.** Esta pestaña todavía muestra la empresa A.
> [Volver a la empresa A] [Seguir en la empresa B]

- **Volver a la empresa A** deja la página como estaba, con lo que ella estaba escribiendo. Ahora es la otra pestaña la que avisa.
- **Seguir en la empresa B** abre el inicio de la empresa B.
- Si ya había pulsado algo antes de que saliera la ventana, agrega: «No se hizo ni se cobró nada.»
- La ventana no se puede cerrar sin elegir: la página que está debajo es de alguien para quien la sesión ya no trabaja.
- Quien trabaja en una sola empresa, o una app sin empresas, solo la ve cuando se cierra la sesión o entra otra cuenta.

**¿Y si la sesión se cierra en la otra pestaña?** La dueña cierra la sesión en una pestaña al terminar el día. La otra, que todavía
muestra la empresa A, lo dice enseguida:

> **Tu sesión se cerró.** Esta pestaña todavía muestra la empresa A.
> Se cerró en otra pestaña de este navegador. Inicia sesión para seguir.
> [Iniciar sesión]

**Iniciar sesión** le pide su cuenta y vuelve a la misma página. Quien se siente después en esa computadora no puede hacer nada con la
página que quedó abierta: sin sesión, todo lo que pida termina en el inicio de sesión.

**¿Y si nadie la cerró ahí?** Una sesión también termina sola después de un tiempo sin uso, y se puede cerrar desde otro dispositivo.
Entonces la ventana no dice que fue otra pestaña:

> **Tu sesión terminó.** Esta pestaña todavía muestra la empresa A.
> Inicia sesión de nuevo para seguir.
> [Iniciar sesión]

La web distingue una cosa de la otra con una cookie pequeña (`tenshi_signed_out`, httpOnly, un día, solo un `1`): se escribe cuando la
sesión se cierra desde este navegador y se borra cuando empieza una nueva.

| Qué pasó en la otra pestaña                                  | La ventana dice                                                                        | Ella puede                                     |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Cambió de empresa                                            | «Cambiaste a la empresa B en otra pestaña»                                             | Volver a la empresa A o seguir en la empresa B |
| Cerró la sesión                                              | «Tu sesión se cerró»                                                                   | **Iniciar sesión**                             |
| Nada: la sesión se venció, o se cerró desde otro dispositivo | «Tu sesión terminó»                                                                    | **Iniciar sesión**                             |
| Entró otra cuenta                                            | «Iniciaste sesión como … en otra pestaña»                                              | **Continuar** con esa cuenta                   |
| Empezó o terminó una visita de soporte                       | «Entraste a la empresa B como soporte en otra pestaña», «La visita de soporte terminó» | Continuar, o volver cuando se puede            |
| Ya no está en ninguna empresa                                | «Ya no estás en la empresa A»                                                          | **Continuar**                                  |
| La web no pudo saber qué cambió                              | «Esta página quedó desactualizada»                                                     | **Recargar**                                   |

**¿Qué hago en mis propias pantallas?** Nada. Una acción nueva, también las que escribe el generador, queda detrás de esa puerta desde el
primer día, porque la puerta está delante de todas y no dentro de cada una. Solo un **archivo para descargar** necesita algo: su
dirección pasa por `useFileAddress` y su ruta va en la lista de `src/lib/drawn-for/mark.ts`. Si se te olvida, falla una prueba.

**¿Y lo que una página lee sola, cada cierto tiempo?** Usa `peekContext()` en vez de `requireContext()`: contesta `null` cuando la sesión ya no
sirve, y nunca manda a la persona a iniciar sesión mientras escribe.

**¿Qué funciona sin una página?** Abrir algo que solo lee: un archivo cuyo enlace está en un correo o en favoritos (un recibo, una
exportación) se descarga como siempre, para la empresa de la sesión, porque ninguna página prometía otra cosa. Nada que escriba funciona
sin la marca, venga de donde venga.

> **¿Es estándar?** El problema es muy conocido (es el «confused deputy» de OWASP). Muchas apps ponen la empresa en la dirección
> (`/acme/billing`); esta compara la página con la sesión, que protege lo mismo y deja las direcciones cortas.

## Estilos y la CSP

La política lleva un nonce en `script-src` (con `strict-dynamic`) y en `style-src`: un `<style>` o un
`<script>` corre solo si el servidor le puso el nonce de esa petición. Lo que esto significa en el código:

- El CSS del tema y de la marca lo escribe el servidor en un `<style nonce>`. Nada escribe estilos con JavaScript en
  tiempo de ejecución salvo las librerías que se listan abajo, y a esas también les llega el nonce.
- El nonce llega a las librerías del cliente que insertan un estilo por su cuenta (el bloqueo de scroll de los diálogos y
  el viewport del select) mediante `__webpack_nonce__` y la propiedad `nonce` de ese viewport; ambos salen del nonce de la
  página (`src/instrumentation-client.ts` y `src/lib/security/page-nonce.ts`).
- **El nonce que cuenta es el del documento, no el de la última petición.** Cuando una persona se mueve dentro de la app (entra,
  cambia de empresa), la página no se vuelve a cargar y el navegador conserva el primer nonce, mientras el servidor ya trabaja
  con uno nuevo. Un `<style>` de un layout o de una página que pueda llegar así se escribe con `BrandStyle`
  (`src/components/shell/brand-style.tsx`), que conserva el nonce del documento; un `<style nonce>` suelto sería rechazado en
  silencio. Lo cubre `e2e/brand-color.spec.ts`.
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
