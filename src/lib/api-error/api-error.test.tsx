// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIntl } from "../../../test/render";
import { errorViewOf, type ErrorView } from "./read";
import { useErrorText } from "./use-error-text";

const http = (status: number, body: unknown) =>
  ({ kind: "http", status, requestId: "r", message: null, retryAfter: null, body }) as const;

const SECRET = "INTERNAL-ONLY uq_organizations_name violated";

function Text({ view, label }: { view: ErrorView; label?: string }) {
  const errors = useErrorText();
  const issue = view.issues?.[0];
  return <p>{issue === undefined ? errors.text(view) : errors.issueText(issue, label)}</p>;
}

describe("errorViewOf", () => {
  it("keeps the stable codes and never the info", () => {
    const view = errorViewOf(http(409, { data: { reason: "last_owner", limit: 2 }, info: SECRET }));
    expect(view).toMatchObject({ kind: "refused", reason: "last_owner", facts: { limit: 2 } });
    expect(JSON.stringify(view)).not.toContain("INTERNAL");
  });

  it("reads the wrong fields with their codes and parameters", () => {
    const view = errorViewOf(
      http(400, { data: { errors: [{ field: "name", code: "too_long", params: { max: 150 } }] } }),
    );
    expect(view.issues).toEqual([{ field: "name", code: "too_long", params: { max: 150 } }]);
  });

  it("leaves out a parameter that is a list or an object, and still reads the rest", () => {
    const view = errorViewOf(
      http(400, {
        data: {
          errors: [
            {
              field: "subject",
              code: "invalid",
              params: { reason: "unknown_variable", variable: "{name}", known: ["plan"], of: {} },
            },
          ],
        },
      }),
    );
    expect(view.issues).toEqual([
      {
        field: "subject",
        code: "invalid",
        params: { reason: "unknown_variable", variable: "{name}" },
      },
    ]);
  });

  it("keeps what a low contrast says about each theme and never the numbers of the info", () => {
    const view = errorViewOf(
      http(400, {
        data: {
          reason: "low_contrast",
          field: "accent_color",
          errors: [{ field: "accent_color", code: "invalid", params: { reason: "low_contrast" } }],
          details: [
            { theme: "light", ok: false, reason: "too_light", ratio: 1.4, required: 3 },
            { theme: "dark", ok: true, reason: null, ratio: 9 },
          ],
        },
        info: SECRET,
      }),
    );
    expect(view.reason).toBe("low_contrast");
    expect(view.details).toEqual([
      { theme: "light", ok: false, reason: "too_light" },
      { theme: "dark", ok: true, reason: null },
    ]);
    expect(view.facts).toBeUndefined();
    expect(JSON.stringify(view)).not.toContain("INTERNAL");
  });

  it("keeps the date a retired address is on hold until, as a fact for the text", () => {
    const view = errorViewOf(
      http(409, { data: { reason: "slug_retired", available_at: "2027-03-01" } }),
    );
    expect(view.facts).toEqual({ available_at: "2027-03-01" });
  });

  it("tells the kinds of failure apart", () => {
    expect(errorViewOf(http(403, null)).kind).toBe("forbidden");
    expect(errorViewOf(http(429, null)).kind).toBe("tooMany");
    expect(errorViewOf(http(404, null)).kind).toBe("notFound");
  });
});

describe("useErrorText", () => {
  it("writes the text of a reason, and a code it does not know gives the generic error", () => {
    renderIntl(<Text view={{ kind: "refused", reason: "last_owner" }} />);
    expect(screen.getByText(/last owner of this company/)).toBeInTheDocument();
  });

  it("puts the label in the text of a field error, and never the field name or the info", () => {
    const { container } = renderIntl(
      <Text
        view={{ kind: "refused", issues: [{ field: "name", code: "duplicate" }] }}
        label="Company name"
      />,
    );
    expect(container).toHaveTextContent("Company name is already taken.");
    expect(container).not.toHaveTextContent("INTERNAL");
  });

  it("shows the generic error for an unknown reason and an unknown field code", () => {
    const view = errorViewOf(http(409, { data: { reason: "brand_new" }, info: SECRET }));
    const { container, rerender } = renderIntl(<Text view={view} />);
    expect(container).toHaveTextContent("Something went wrong. Try again.");
    expect(container).not.toHaveTextContent("INTERNAL");
    rerender(
      <Text view={{ kind: "refused", issues: [{ field: "zzz_field", code: "new_code" }] }} />,
    );
    expect(container).toHaveTextContent("This is not valid.");
    expect(container).not.toHaveTextContent("zzz_field");
  });
});
