/** The translator of the namespace `audit`, as much of it as this file needs. */
interface Say {
  (key: string, values?: Record<string, string>): string;
  has: (key: string) => boolean;
}

/** `invoice_lines` becomes "invoice lines": what a project added and has no text. */
const humanize = (name: string): string => name.replace(/[_.:-]+/g, " ").trim();

/** "UserNotification" and "user_notification" are the same thing. */
const thingKey = (name: string): string =>
  name.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();

/**
 * What an action of the log says to a person. Three steps: its own sentence (`actions.user.logged_in`); what was done to
 * which thing (`verbs.created` + `things.plan`, also for `entity.updated` with the name of the entity); and for an
 * action that a project added without a text, its name without dots.
 */
export function actionInWords(
  t: Say,
  { action, entity }: { action: string; entity: string },
): string {
  if (t.has(`actions.${action}`)) return t(`actions.${action}`);
  const dot = action.indexOf(".");
  if (dot === -1) return humanize(action);
  const thing = action.startsWith("entity.") ? thingKey(entity) : action.slice(0, dot);
  const verb = action.slice(dot + 1);
  if (!t.has(`verbs.${verb}`)) return humanize(action);
  return t(`verbs.${verb}`, {
    thing: t.has(`things.${thing}`) ? t(`things.${thing}`) : humanize(thing),
  });
}
