# Plantillas

Una plantilla es un juego de tokens: colores para los dos temas, radio, sombras y fuentes. La eliges en
`tenshi-frontend-config.json` (`BRAND.TEMPLATE`) y todas las pantallas la siguen, porque los componentes solo usan
tokens.

| Plantilla        | Aspecto                                                                                      | Radio |
| ---------------- | -------------------------------------------------------------------------------------------- | ----- |
| `neon` (defecto) | Oscura primero, acento celeste con un brillo azul, títulos en Unbounded (el diseño aprobado) | `md`  |
| `halo`           | Clara primero, minimalista: botones primarios negros, detalles celestes                      | `sm`  |
| `ink`            | Barra lateral oscura con contenido claro, tarjetas redondeadas, acento rosa                  | `lg`  |
| `custom`         | Parte de `neon`; tú defines los tokens en `BRAND.COLORS`                                     | `md`  |

## Probarlas

```bash
npm run tf -- preview --template=halo --mobile-navigation=drawer      # http://localhost:3401
npm run tf -- preview --template=ink --theme-mode=light
```

`preview` acepta `--template`, `--mobile-navigation`, `--theme-mode`, `--radius`, `--density`, `--name` y `--port`
(3401 por defecto). Usa su propia carpeta de compilación y nunca toca tu archivo de configuración ni un servidor que ya
tengas corriendo.

## Qué puedes cambiar

- `BRAND.COLORS.DARK` / `LIGHT` reemplazan tokens sueltos (`ACCENT`, `ACCENT_2`, `ON_ACCENT`, `BACKGROUND`, `SURFACE`,
  `TEXT`, `MUTED`, `BORDER`, `SIDEBAR`).
- Los tonos de hover y presionado salen del acento, así que cambiar el acento cambia todo el juego.
- **El texto sobre un color se elige solo.** Con `ON_ACCENT: "auto"`, el texto y los iconos sobre el acento (y sobre
  peligro) son negros o blancos, el que tenga mayor contraste WCAG. Un acento amarillo recibe texto negro; uno azul
  oscuro, texto blanco. `config check` muestra la elección y su razón de contraste. Si fuerzas un color y no pasa AA
  (4.5), avisa.
- `BRAND.RADIUS`, `BRAND.DENSITY` y `BRAND.FONTS` cambian la forma y la tipografía.
- La prueba de contraste y `config check` rechazan una combinación por debajo de AA en cualquiera de los dos temas.

## Navegación en el teléfono

`LAYOUT.MOBILE_NAVIGATION` es `tabs` (una barra abajo con hasta cuatro entradas y "Más") o `drawer` (un botón de
hamburguesa en la cabecera que abre un menú a la izquierda). Las dos usan las mismas entradas del menú.

## Galería

Las capturas las toma un script (`npm run tf -- docs screenshots`, Playwright contra el backend falso), así que
coinciden con el código. Se vuelven a tomar al cerrar una fase, y el lanzamiento falla si están más viejas que las plantillas
(`docs screenshots --check`). Los nombres
son `docs/assets/templates/<plantilla>-<navegación>-<dispositivo>-<tema>-<pantalla>.png`, con las pantallas `sign-in`,
`users` y (teléfono con `drawer`) `menu`.

### neon

| Computadora, oscuro                                                                | Computadora, claro                                                                 |
| ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| ![neon, computadora, oscuro](../assets/templates/neon-tabs-desktop-dark-users.png) | ![neon, computadora, claro](../assets/templates/neon-tabs-desktop-light-users.png) |

| Teléfono, tabs, oscuro                                                              | Teléfono, tabs, claro                                                               | Teléfono, menú drawer                                                          |
| ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| ![neon, teléfono, tabs, oscuro](../assets/templates/neon-tabs-phone-dark-users.png) | ![neon, teléfono, tabs, claro](../assets/templates/neon-tabs-phone-light-users.png) | ![neon, teléfono, drawer](../assets/templates/neon-drawer-phone-dark-menu.png) |

Entrada: ![neon, entrada](../assets/templates/neon-tabs-desktop-dark-sign-in.png)

### halo

| Computadora, oscuro                                                                | Computadora, claro                                                                 |
| ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| ![halo, computadora, oscuro](../assets/templates/halo-tabs-desktop-dark-users.png) | ![halo, computadora, claro](../assets/templates/halo-tabs-desktop-light-users.png) |

| Teléfono, tabs, oscuro                                                              | Teléfono, tabs, claro                                                               | Teléfono, menú drawer                                                           |
| ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| ![halo, teléfono, tabs, oscuro](../assets/templates/halo-tabs-phone-dark-users.png) | ![halo, teléfono, tabs, claro](../assets/templates/halo-tabs-phone-light-users.png) | ![halo, teléfono, drawer](../assets/templates/halo-drawer-phone-light-menu.png) |

Entrada: ![halo, entrada](../assets/templates/halo-tabs-desktop-light-sign-in.png)

### ink

| Computadora, oscuro                                                              | Computadora, claro                                                               |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| ![ink, computadora, oscuro](../assets/templates/ink-tabs-desktop-dark-users.png) | ![ink, computadora, claro](../assets/templates/ink-tabs-desktop-light-users.png) |

| Teléfono, tabs, oscuro                                                            | Teléfono, tabs, claro                                                             | Teléfono, menú drawer                                                         |
| --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| ![ink, teléfono, tabs, oscuro](../assets/templates/ink-tabs-phone-dark-users.png) | ![ink, teléfono, tabs, claro](../assets/templates/ink-tabs-phone-light-users.png) | ![ink, teléfono, drawer](../assets/templates/ink-drawer-phone-light-menu.png) |

Entrada: ![ink, entrada](../assets/templates/ink-tabs-desktop-light-sign-in.png)
