// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CREDITS_CHANGED } from "@/lib/credits-changed";
import { renderIntl } from "../../../../test/render";
import type { AiField as Shape, AiForm, AiOffer, AiValues } from "../rules";

const ask = vi.hoisted(() => vi.fn());
vi.mock("../actions/complete", () => ({ completeFormAction: ask }));

import { AiComplete, AiField, AiPendingNote, isTexts, useAiComplete } from "../index";

const field = (over: Partial<Shape> & Pick<Shape, "name">): Shape => ({
  type: "text",
  translatable: false,
  options: [],
  maxLength: 100,
  ...over,
});
const form: AiForm = {
  key: "crm.lead",
  charged: true,
  languages: ["en", "es"],
  fields: [
    field({ name: "greeting", translatable: true }),
    field({ name: "company" }),
    field({ name: "urgent", type: "boolean" }),
  ],
};
const ON: AiOffer = { kind: "on", form, paid: true };
const PROPOSAL: AiValues = {
  greeting: { en: "Hello Ana", es: "Hola, Ana" },
  company: "Panadería Luna",
  urgent: true,
};
const LABELS = { greeting: "Greeting", company: "Company", urgent: "Urgent" };
const fieldOf = (name: string) => LABELS[name as keyof typeof LABELS];

/** A small form of somebody else, as the guide says to write it: one language of the greeting on screen. */
function Lead({ offer, onSave }: { offer: AiOffer; onSave: (values: AiValues) => void }) {
  const [greeting, setGreeting] = useState<Record<string, string>>({});
  const [company, setCompany] = useState("Estudio Norte");
  const ai = useAiComplete({
    offer,
    values: { greeting, company, urgent: false },
    onAccept: (accepted) => {
      const texts = accepted.greeting;
      if (isTexts(texts)) setGreeting((now) => ({ ...now, ...texts }));
      if (typeof accepted.company === "string") setCompany(accepted.company);
    },
  });
  const shown = (name: string, own: string, language?: string) => {
    const value = ai.suggested(name, language);
    return typeof value === "string" ? value : own;
  };
  return (
    <>
      <AiComplete ai={ai} labels={{ fieldOf }} example="Greet a new client" />
      <AiField ai={ai} name="greeting" label="Greeting" language="es">
        <input
          aria-label="Greeting"
          value={shown("greeting", greeting.es ?? "", "es")}
          onChange={(event) => {
            ai.edited("greeting", "es");
            setGreeting({ ...greeting, es: event.target.value });
          }}
        />
      </AiField>
      <AiField ai={ai} name="company" label="Company">
        <input
          aria-label="Company"
          value={shown("company", company)}
          onChange={(event) => {
            ai.edited("company");
            setCompany(event.target.value);
          }}
        />
      </AiField>
      <button
        disabled={ai.pending.length > 0}
        onClick={() => {
          onSave({ greeting, company });
        }}
      >
        Save
      </button>
      <AiPendingNote shown={ai.pending.length > 0} />
    </>
  );
}

const onSave = vi.fn();
const value = (name: string) => screen.getByRole<HTMLInputElement>("textbox", { name }).value;
const press = (name: string | RegExp) => screen.getByRole("button", { name });

async function proposed() {
  const view = renderIntl(<Lead offer={ON} onSave={onSave} />);
  await view.user.click(press("Complete with AI"));
  await view.user.type(screen.getByLabelText("Describe what you need"), "Greet Ana");
  await view.user.click(press("Write a proposal"));
  await screen.findByTestId("ai-complete-ready");
  return view;
}

beforeEach(() => {
  vi.resetAllMocks();
  ask.mockResolvedValue({ ok: true, proposal: PROPOSAL, credits: 3 });
});

describe("Complete with AI", () => {
  it("draws nothing without an offer, and says it in one line when it is of another plan", () => {
    const { unmount } = renderIntl(<Lead offer={null} onSave={onSave} />);
    expect(screen.queryByRole("button", { name: "Complete with AI" })).toBeNull();
    expect(screen.queryByTestId("ai-complete")).toBeNull();
    unmount();
    renderIntl(<Lead offer={{ kind: "not_in_plan" }} onSave={onSave} />);
    expect(screen.getByText(/A higher plan can fill this form/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Complete with AI" })).toBeNull();
  });

  it("sends what is described and what the form has, and says how many credits it spent", async () => {
    const heard = vi.fn();
    window.addEventListener(CREDITS_CHANGED, heard);
    await proposed();
    expect(ask).toHaveBeenCalledWith("crm.lead", "Greet Ana", {
      greeting: {},
      company: "Estudio Norte",
      urgent: false,
    });
    expect(screen.getByTestId("ai-complete-ready")).toHaveTextContent(
      "The AI suggested 3 fields. They are marked in the form. It used 3 credits.",
    );
    expect(heard).toHaveBeenCalledTimes(1);
    window.removeEventListener(CREDITS_CHANGED, heard);
  });

  it("marks the suggestions in the fields and does not let the form be saved until they are decided", async () => {
    const { user } = await proposed();
    expect(value("Greeting")).toBe("Hola, Ana");
    const group = screen.getByRole("group", { name: "Suggested by the AI: Greeting" });
    expect(within(group).getByText("Suggested by the AI in 2 languages")).toBeInTheDocument();
    expect(press("Save")).toBeDisabled();
    expect(screen.getByText(/Accept or discard what the AI suggested/)).toBeInTheDocument();

    await user.click(press("Accept all"));
    expect(screen.queryByRole("group", { name: /Suggested by the AI/ })).toBeNull();
    expect(screen.getByText(/nothing is saved yet/)).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
    await user.click(press("Save"));
    expect(onSave).toHaveBeenCalledWith({
      greeting: { en: "Hello Ana", es: "Hola, Ana" },
      company: "Panadería Luna",
    });
  });

  it("gives the form back as it was when everything is discarded", async () => {
    const { user } = await proposed();
    await user.click(press("Discard"));
    expect(value("Company")).toBe("Estudio Norte");
    expect(value("Greeting")).toBe("");
    expect(screen.getByText("Discarded. The form is as you had it.")).toBeInTheDocument();
    await waitFor(() => {
      expect(press("Complete with AI")).toHaveFocus();
    });
  });

  it("decides one field beside it, and keeps the focus in the field", async () => {
    const { user } = await proposed();
    await user.click(press("Discard the suggestion for Company"));
    expect(value("Company")).toBe("Estudio Norte");
    expect(screen.getByRole("textbox", { name: "Company" })).toHaveFocus();
    await user.click(press("Accept the suggestion for Greeting"));
    expect(value("Greeting")).toBe("Hola, Ana");
    expect(screen.getByTestId("ai-complete-ready")).toHaveTextContent("suggested 1 field");
  });

  it("takes what the person writes over a suggestion, only in that language", async () => {
    const { user } = await proposed();
    await user.type(screen.getByRole("textbox", { name: "Greeting" }), "!");
    expect(value("Greeting")).toBe("Hola, Ana!");
    expect(screen.queryByRole("group", { name: "Suggested by the AI: Greeting" })).toBeNull();
    // The English one is still to decide
    expect(screen.getByTestId("ai-complete-ready")).toHaveTextContent("suggested 3 fields");
    await user.click(press("Accept all"));
    await user.click(press("Save"));
    expect(onSave).toHaveBeenCalledWith({
      greeting: { en: "Hello Ana", es: "Hola, Ana!" },
      company: "Panadería Luna",
    });
  });

  it("reviews field by field, with every language and what the form says now", async () => {
    const { user } = await proposed();
    await user.click(press("Review field by field"));
    const dialog = within(screen.getByRole("dialog", { name: "Review what the AI suggested" }));
    expect(dialog.getByText("1 of 3")).toBeInTheDocument();
    expect(dialog.getByText("Hello Ana")).toBeInTheDocument();
    expect(dialog.getByText("Hola, Ana")).toBeInTheDocument();
    await user.click(dialog.getByRole("button", { name: "Accept and go on" }));
    expect(dialog.getByText("2 of 3")).toBeInTheDocument();
    expect(dialog.getByText("Panadería Luna")).toBeInTheDocument();
    expect(dialog.getByText("Now it says: Estudio Norte")).toBeInTheDocument();
    await user.click(dialog.getByRole("button", { name: "Discard" }));
    expect(dialog.getByText("Yes")).toBeInTheDocument();
    await user.click(dialog.getByRole("button", { name: "Accept" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(value("Greeting")).toBe("Hola, Ana");
    expect(value("Company")).toBe("Estudio Norte");
    expect(screen.getByText(/nothing is saved yet/)).toBeInTheDocument();
  });

  it("says when there is nothing to change, and what to do when the AI could not", async () => {
    ask.mockResolvedValue({ ok: true, proposal: { company: "Estudio Norte" }, credits: 1 });
    const { user } = renderIntl(<Lead offer={ON} onSave={onSave} />);
    await user.click(press("Complete with AI"));
    expect(screen.getByLabelText("Describe what you need")).toHaveFocus();
    expect(press("Write a proposal")).toBeDisabled();
    await user.type(screen.getByLabelText("Describe what you need"), "The same");
    await user.click(press("Write a proposal"));
    expect(
      await screen.findByText(/there is nothing to change\. It used 1 credit\./),
    ).toBeInTheDocument();
    expect(press("Save")).toBeEnabled();

    ask.mockResolvedValue({ ok: false, view: { kind: "refused", reason: "structured_output" } });
    await user.click(press("Write a proposal"));
    expect(await screen.findByText(/Say it in another way/)).toBeInTheDocument();
    // What was described is still there to change it
    expect(screen.getByLabelText("Describe what you need")).toHaveValue("The same");

    ask.mockRejectedValue(new Error("offline"));
    await user.click(press("Write a proposal"));
    await waitFor(() => {
      expect(screen.queryByText(/Say it in another way/)).toBeNull();
    });
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });
});
