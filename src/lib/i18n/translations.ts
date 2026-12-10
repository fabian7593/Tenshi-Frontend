import { z } from "zod";

/**
 * The texts a SaaS writes and its customers read (a plan, a pack of credits, an action that costs credits), in other languages:
 * `{ "es": { "name": "Equipo" } }`. Only the console of the platform gets them (backend 2.1r.2): the name and the description of
 * the row are the original, and everybody else already gets the text of their language. What is not translated is not there,
 * and `{}` is "nothing translated". An edit that does not send them leaves them as they are.
 */
export const translationsWire = z.record(
  z.string(),
  z.object({ name: z.string().optional(), description: z.string().optional() }),
);

/** Language -> its texts. */
export type Translations = z.infer<typeof translationsWire>;
