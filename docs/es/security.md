# Seguridad

Las reglas están en [`specs/020-security.md`](../../specs/020-security.md); esta página es la versión corta.

- **Ningún secreto en el navegador.** La llave de la API y las llaves de sesión viven en el entorno del servidor.
  `npm run secret-scan` compila con valores canario y busca en la salida.
- **Sesiones selladas.** Los tokens del backend viajan en una cookie sellada (AES-GCM con llaves derivadas de
  `TENSHI_FRONTEND_SESSION_KEYS`), `httpOnly`, `SameSite`, y con el prefijo `__Host-` en https. La primera llave sella,
  todas abren, así que puedes rotarlas.
- **Renovación.** `proxy.ts` renueva la sesión antes de que venza; la renovación es de un solo vuelo dentro de un
  proceso. Con varias instancias configura `JWT.REFRESH_TOKEN.REUSE_GRACE_SECONDS` en el backend.
- **CSP estricta.** Un nonce nuevo por petición; sin `unsafe-inline` para scripts ni estilos en producción. El CSS de una
  plantilla se inyecta con ese nonce.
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

Para reportar una vulnerabilidad, contacta en privado a los mantenedores (ver la política de seguridad del backend de
Tenshi); no abras un issue público.
