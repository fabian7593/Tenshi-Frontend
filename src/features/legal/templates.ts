import type { LegalKind } from "./links";

/**
 * The example texts shown while a project has not written its own (`content/legal/<name>.<language>.md`). They are a
 * starting point to be replaced, not legal advice, and the page says so. English and Spanish only, like the docs: a legal
 * text is written by each project, so the template never translates it (specs/090, section 8).
 */
export const TEMPLATES: Record<LegalKind, Record<"en" | "es", string>> = {
  terms: {
    en: `# Terms of service

These are example terms. Replace them with the terms of your own service before you publish it.

## 1. The service

Describe here what your product does and who may use it.

## 2. Accounts

Each person is responsible for the safety of their account and for what happens with it.

## 3. Plans, payments and refunds

Describe your plans, how and when each one is charged, how to cancel and what you refund.

## 4. Acceptable use

Describe what people may not do with the service.

## 5. Changes and contact

Say how you announce a change of these terms and how people can write to you.`,
    es: `# Términos del servicio

Estos son términos de ejemplo. Reemplázalos por los términos de tu propio servicio antes de publicarlo.

## 1. El servicio

Describe aquí qué hace tu producto y quién puede usarlo.

## 2. Cuentas

Cada persona es responsable de la seguridad de su cuenta y de lo que ocurra con ella.

## 3. Planes, pagos y reembolsos

Describe tus planes, cómo y cuándo se cobra cada uno, cómo se cancela y qué reembolsas.

## 4. Uso aceptable

Describe lo que las personas no pueden hacer con el servicio.

## 5. Cambios y contacto

Explica cómo anuncias un cambio de estos términos y cómo pueden escribirte.`,
  },
  privacy: {
    en: `# Privacy policy

This is an example policy. Replace it with the privacy policy of your own service before you publish it.

## 1. What we keep

List the personal data your product keeps: the account, the payments, the use of the service.

## 2. Why we keep it

Say what each piece of data is used for.

## 3. Who receives it

List the companies that process data for you, such as the payment provider and the email provider.

## 4. Your rights

People can export their data and delete their account from the privacy page of their account.

## 5. Contact

Say how people can write to you about their data.`,
    es: `# Política de privacidad

Esta es una política de ejemplo. Reemplázala por la política de privacidad de tu propio servicio antes de publicarlo.

## 1. Qué guardamos

Enumera los datos personales que guarda tu producto: la cuenta, los pagos, el uso del servicio.

## 2. Para qué lo guardamos

Explica para qué sirve cada dato.

## 3. Quién lo recibe

Enumera las empresas que tratan datos por ti, como el proveedor de pagos y el de correo.

## 4. Tus derechos

Las personas pueden exportar sus datos y eliminar su cuenta desde la página de privacidad de su cuenta.

## 5. Contacto

Explica cómo pueden escribirte sobre sus datos.`,
  },
};
