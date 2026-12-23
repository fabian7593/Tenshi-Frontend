# Templates

A template is a set of tokens: colors for both themes, radius, shadows and fonts. You pick one in
`tenshi-frontend-config.json` (`BRAND.TEMPLATE`) and every screen follows, because components only use tokens.

| Template         | Look                                                                                 | Radius |
| ---------------- | ------------------------------------------------------------------------------------ | ------ |
| `neon` (default) | Dark first, sky-blue accent with a blue glow, Unbounded titles (the approved design) | `md`   |
| `halo`           | Light first, minimal: black primary buttons, sky-blue details                        | `sm`   |
| `ink`            | A dark sidebar with light content, rounded cards, pink accent                        | `lg`   |
| `custom`         | Starts from `neon`; you set the tokens in `BRAND.COLORS`                             | `md`   |

## Try them

```bash
npm run tf -- preview --template=halo --mobile-navigation=drawer      # http://localhost:3401
npm run tf -- preview --template=ink --theme-mode=light
```

`preview` accepts `--template`, `--mobile-navigation`, `--theme-mode`, `--radius`, `--density`, `--name` and `--port`
(default 3401). It uses its own build folder and never touches your configuration file or a server you already run.

## What you can change

- `BRAND.COLORS.DARK` / `LIGHT` replace single tokens (`ACCENT`, `ACCENT_2`, `ON_ACCENT`, `BACKGROUND`, `SURFACE`,
  `TEXT`, `MUTED`, `BORDER`, `SIDEBAR`).
- Hover and pressed shades come from the accent, so changing the accent changes the whole set.
- **Text on a color is chosen for you.** With `ON_ACCENT: "auto"` the text and icons on the accent (and on danger) are
  black or white, whichever has the higher WCAG contrast. A yellow accent gets black text, a dark blue one gets white.
  `config check` shows the pick and its ratio. If you force a color and it fails AA (4.5), it warns.
- `BRAND.RADIUS`, `BRAND.DENSITY` and `BRAND.FONTS` change shape and type.
- The contrast test and `config check` refuse a combination below AA in either theme.

## Mobile navigation

`LAYOUT.MOBILE_NAVIGATION` is `tabs` (a bottom bar with up to four entries and "More") or `drawer` (a hamburger button
in the header that opens a menu on the left). Both use the same entries of the menu.

## Gallery

The screenshots are taken by a script (`npm run tf -- docs screenshots`, Playwright against the mock backend), so they
match the code. They are taken again when a phase closes, and the release fails when they are older than the templates
(`docs screenshots --check`). File names are
`docs/assets/templates/<template>-<navigation>-<device>-<theme>-<screen>.png`, with screens `sign-in`, `users` and
(phone with `drawer`) `menu`.

### neon

| Computer, dark                                                                | Computer, light                                                                 |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| ![neon, computer, dark](../assets/templates/neon-tabs-desktop-dark-users.png) | ![neon, computer, light](../assets/templates/neon-tabs-desktop-light-users.png) |

| Phone, tabs, dark                                                              | Phone, tabs, light                                                               | Phone, drawer menu                                                          |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| ![neon, phone, tabs, dark](../assets/templates/neon-tabs-phone-dark-users.png) | ![neon, phone, tabs, light](../assets/templates/neon-tabs-phone-light-users.png) | ![neon, phone, drawer](../assets/templates/neon-drawer-phone-dark-menu.png) |

Sign-in: ![neon sign-in](../assets/templates/neon-tabs-desktop-dark-sign-in.png)

### halo

| Computer, dark                                                                | Computer, light                                                                 |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| ![halo, computer, dark](../assets/templates/halo-tabs-desktop-dark-users.png) | ![halo, computer, light](../assets/templates/halo-tabs-desktop-light-users.png) |

| Phone, tabs, dark                                                              | Phone, tabs, light                                                               | Phone, drawer menu                                                           |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| ![halo, phone, tabs, dark](../assets/templates/halo-tabs-phone-dark-users.png) | ![halo, phone, tabs, light](../assets/templates/halo-tabs-phone-light-users.png) | ![halo, phone, drawer](../assets/templates/halo-drawer-phone-light-menu.png) |

Sign-in: ![halo sign-in](../assets/templates/halo-tabs-desktop-light-sign-in.png)

### ink

| Computer, dark                                                              | Computer, light                                                               |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| ![ink, computer, dark](../assets/templates/ink-tabs-desktop-dark-users.png) | ![ink, computer, light](../assets/templates/ink-tabs-desktop-light-users.png) |

| Phone, tabs, dark                                                            | Phone, tabs, light                                                             | Phone, drawer menu                                                         |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| ![ink, phone, tabs, dark](../assets/templates/ink-tabs-phone-dark-users.png) | ![ink, phone, tabs, light](../assets/templates/ink-tabs-phone-light-users.png) | ![ink, phone, drawer](../assets/templates/ink-drawer-phone-light-menu.png) |

Sign-in: ![ink sign-in](../assets/templates/ink-tabs-desktop-light-sign-in.png)
