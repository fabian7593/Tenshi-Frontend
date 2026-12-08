import { expect, test } from "./fixtures";
import { archiveTestPlans } from "./platform";

/**
 * The last file of the run (they run in alphabetical order, one worker): the plans the tests made stop being sold, so the
 * price page of the next run stays short. They are archived, never deleted: the companies that have them keep them, and
 * nothing is ever removed from the database.
 */
test("the plans of the tests stop being sold", async ({ real }) => {
  const archived = await archiveTestPlans(real);
  expect(archived).toBeGreaterThanOrEqual(0);
});
