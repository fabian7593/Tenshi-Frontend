# Third-party notices

Tenshi Frontend is licensed under Apache-2.0 (see `LICENSE`). It uses the open-source packages below, each under its own
license. This file is written by `npm run licenses -- --notices`; do not edit it by hand.

## Runtime dependencies

| Package | Version | License |
|---------|---------|---------|
| @radix-ui/react-accordion | 1.3.1 | MIT |
| @radix-ui/react-avatar | 1.3.1 | MIT |
| @radix-ui/react-dialog | 1.3.1 | MIT |
| @radix-ui/react-dropdown-menu | 2.2.1 | MIT |
| @radix-ui/react-popover | 1.3.1 | MIT |
| @radix-ui/react-progress | 1.2.1 | MIT |
| @radix-ui/react-radio-group | 1.5.1 | MIT |
| @radix-ui/react-select | 2.4.1 | MIT |
| @radix-ui/react-slot | 1.5.0 | MIT |
| @radix-ui/react-tabs | 1.2.1 | MIT |
| @radix-ui/react-toast | 1.3.1 | MIT |
| @radix-ui/react-tooltip | 1.4.1 | MIT |
| @stripe/stripe-js | 10.5.0 | MIT |
| class-variance-authority | 0.7.1 | Apache-2.0 |
| clsx | 2.1.1 | MIT |
| cmdk | 1.1.1 | MIT |
| country-flag-icons | 1.6.20 | MIT |
| libphonenumber-js | 1.13.18 | MIT |
| lucide-react | 1.84.0 | ISC |
| next | 16.4.6 | MIT |
| next-intl | 4.16.2 | MIT |
| qrcode | 1.5.4 | MIT |
| react | 19.2.9 | MIT |
| react-dom | 19.2.9 | MIT |
| server-only | 0.0.1 | MIT |
| tailwind-merge | 3.7.1 | MIT |
| zod | 4.6.7 | MIT |

## Build and test dependencies (not shipped)

| Package | Version | License |
|---------|---------|---------|
| @axe-core/playwright | 4.14.1 | MPL-2.0 |
| @eslint/js | 9.39.5 | MIT |
| @playwright/test | 1.66.1 | Apache-2.0 |
| @tailwindcss/postcss | 4.3.5 | MIT |
| @testing-library/dom | 10.4.2 | MIT |
| @testing-library/jest-dom | 8.0.0 | MIT |
| @testing-library/react | 16.3.3 | MIT |
| @testing-library/user-event | 14.6.13 | MIT |
| @types/node | 22.20.7 | MIT |
| @types/pngjs | 6.0.5 | MIT |
| @types/qrcode | 1.5.6 | MIT |
| @types/react | 19.2.18 | MIT |
| @types/react-dom | 19.2.7 | MIT |
| @vitejs/plugin-react | 6.3.0 | MIT |
| @vitest/coverage-v8 | 5.1.2 | MIT |
| eslint | 9.39.5 | MIT |
| eslint-config-next | 16.4.6 | MIT |
| eslint-plugin-jsx-a11y | 6.10.2 | MIT |
| jsdom | 26.1.0 | MIT |
| openapi-typescript | 7.13.0 | MIT |
| pngjs | 5.0.0 | MIT |
| prettier | 3.10.1 | MIT |
| tailwindcss | 4.3.5 | MIT |
| tsx | 4.23.15 | MIT |
| typescript | 6.0.3 | Apache-2.0 |
| typescript-eslint | 8.74.0 | MIT |
| vite | 8.4.0 | MIT |
| vitest | 5.1.2 | MIT |

## Notes

- Only MIT, Apache-2.0, BSD and ISC are allowed. A few small transitive packages use equivalent permissive licenses
  (MIT-0, 0BSD, BlueOak-1.0.0, CC0-1.0, Python-2.0) and `caniuse-lite` ships data under CC-BY-4.0 (attribution:
  Alexis Deveria, Browserslist); `npm run licenses` checks the whole tree on every build.
- `lightningcss` (MPL-2.0, a build tool of Tailwind CSS 4) is a development dependency: it is never part of the
  image or the running application.
- `sharp` (an optional dependency of Next.js) brings prebuilt libvips binaries under LGPL-3.0-or-later. The
  application does not use image optimization (`images.unoptimized`), and the Docker image removes them.
- `axe-core` (MPL-2.0, used by the accessibility tests) is a development dependency: it is never part of the image
  or the running application.
- The components in `src/components/ui` are adapted from shadcn/ui (https://ui.shadcn.com), MIT License,
  Copyright (c) 2023 shadcn. They are built on Radix UI primitives, cmdk, class-variance-authority and lucide-react
  (all listed above under their own licenses).
