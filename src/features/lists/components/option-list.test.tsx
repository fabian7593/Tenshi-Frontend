// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { EditableOption, ListState } from "../rules";

const mocks = vi.hoisted(() => ({
  save: vi.fn(),
  remove: vi.fn(),
  order: vi.fn(),
  refresh: vi.fn(),
  toast: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));
vi.mock("../actions", () => ({
  saveOptionAction: mocks.save,
  removeOptionAction: mocks.remove,
  orderOptionsAction: mocks.order,
}));
vi.mock("@/components/ui", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  toast: mocks.toast,
}));

import { ListCards } from "./list-cards";
import { OptionList } from "./option-list";

const option = (id: number, name: string, more: Partial<EditableOption> = {}): EditableOption => ({
  id,
  name,
  description: null,
  translations: {},
  ...more,
});
const pets = [
  option(1, "Dog", { translations: { es: { name: "Perro" } }, description: "Includes puppies" }),
  option(2, "Cat"),
  option(3, "Bird"),
];
const ALL = { create: true, update: true, remove: true };
const draw = (
  options: readonly EditableOption[] = pets,
  may = ALL,
  locale: "en" | "es" = "en",
  languages: readonly string[] = ["en", "es"],
) =>
  renderIntl(<OptionList type="PET_KIND" options={options} languages={languages} may={may} />, {
    locale,
  });
const names = () =>
  within(screen.getByTestId("option-list"))
    .getAllByRole("listitem")
    .map((item) => item.querySelector("p")?.textContent);
const button = (name: string) => screen.getByRole("button", { name });

beforeEach(() => {
  vi.clearAllMocks();
  for (const action of [mocks.save, mocks.remove, mocks.order])
    action.mockResolvedValue({ ok: true });
});

describe("adding and editing an option", () => {
  it("asks only for a name, and says it when it is missing or already there", async () => {
    const { user } = draw();
    await user.click(screen.getByTestId("option-add"));
    const name = screen.getByRole("textbox", { name: "Name" });
    expect(name).toHaveFocus();
    await user.click(screen.getByTestId("option-save"));
    expect(name).toHaveAccessibleDescription("Name is required.");
    await user.type(name, "dog");
    await user.click(screen.getByTestId("option-save"));
    expect(name).toHaveAccessibleDescription("This list already has an option with that name.");
    expect(mocks.save).not.toHaveBeenCalled();
    await user.clear(name);
    await user.type(name, "Fish{Enter}");
    expect(mocks.save).toHaveBeenCalledWith(
      "PET_KIND",
      null,
      { name: "Fish", description: "" },
      null,
    );
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(mocks.toast).toHaveBeenCalledWith({ tone: "success", title: "The option was added" });
    expect(mocks.refresh).toHaveBeenCalled();
  });

  it("edits the original name and sends only the languages that changed", async () => {
    const { user } = draw(pets, ALL, "es");
    expect(names()).toEqual(["Perro", "Cat", "Bird"]);
    await user.click(button("Editar Perro"));
    expect(screen.getByRole("textbox", { name: "Nombre" })).toHaveValue("Dog");
    const inSpanish = document.querySelector<HTMLInputElement>('input[name="name-es"]');
    expect(inSpanish).toHaveValue("Perro");
    if (inSpanish !== null) {
      await user.clear(inSpanish);
      await user.type(inSpanish, "Can");
    }
    await user.click(screen.getByTestId("option-save"));
    expect(mocks.save).toHaveBeenCalledWith(
      "PET_KIND",
      1,
      { name: "Dog", description: "Includes puppies" },
      { es: { name: "Can" } },
    );
  });

  it("shows a refusal in its field, and any other one above the buttons", async () => {
    const issue = { field: "name", code: "too_long", params: { max: 100 } };
    mocks.save.mockResolvedValueOnce({ view: { kind: "refused", issues: [issue] } });
    const { user } = draw();
    await user.click(button("Edit Cat"));
    await user.click(screen.getByTestId("option-save"));
    expect(await screen.findByText("Name must be at most 100 characters.")).toBeVisible();
    mocks.save.mockResolvedValueOnce({ view: { kind: "forbidden" } });
    await user.click(screen.getByTestId("option-save"));
    expect(await screen.findByRole("alert")).toHaveTextContent(/permission/i);
    expect(screen.getByRole("dialog")).toBeVisible();
  });

  it("each field says what it is for", async () => {
    const { user } = draw([], ALL, "en", ["en"]);
    expect(screen.getByText("This list has no options yet")).toBeVisible();
    await user.click(screen.getByTestId("option-add"));
    expect(screen.queryByTestId("translations")).toBeNull();
    await user.click(button("About Description"));
    expect(screen.getByRole("note")).toHaveTextContent("do not see it");
  });
});

describe("moving an option", () => {
  it("works with the keyboard: the focus goes with it, and its new place is said", async () => {
    const { user } = draw();
    expect(button("Move Dog up")).toBeDisabled();
    expect(button("Move Bird down")).toBeDisabled();
    button("Move Bird up").focus();
    await user.keyboard("{Enter}");
    expect(names()).toEqual(["Dog", "Bird", "Cat"]);
    expect(button("Move Bird up")).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent("Bird is now number 2 of 3.");
    await user.keyboard("{Enter}");
    // It is the first one now: its "up" is off, and the focus is not lost
    expect(names()).toEqual(["Bird", "Dog", "Cat"]);
    expect(button("Move Bird down")).toHaveFocus();
    await waitFor(() => {
      expect(mocks.order).toHaveBeenLastCalledWith("PET_KIND", [3, 1, 2]);
    });
  });

  it("saves one order at a time, and the last one wins", async () => {
    let finish: (state: ListState) => void = () => undefined;
    mocks.order.mockImplementationOnce(
      () =>
        new Promise<ListState>((resolve) => {
          finish = resolve;
        }),
    );
    const { user } = draw();
    await user.click(button("Move Dog down"));
    await user.click(button("Move Dog down"));
    await user.click(button("Move Bird up"));
    expect(mocks.order).toHaveBeenCalledTimes(1);
    finish({ ok: true });
    await waitFor(() => {
      expect(mocks.order).toHaveBeenCalledTimes(2);
    });
    expect(mocks.order).toHaveBeenLastCalledWith("PET_KIND", [3, 2, 1]);
  });

  it("goes back to the saved order when it could not be saved, and says it", async () => {
    mocks.order.mockRejectedValueOnce(new Error("offline"));
    const { user } = draw();
    await user.click(button("Move Dog down"));
    await waitFor(() => {
      expect(names()).toEqual(["Dog", "Cat", "Bird"]);
    });
    expect(mocks.toast).toHaveBeenCalledWith(
      expect.objectContaining({ tone: "danger", title: "The order was not saved" }),
    );
  });
});

describe("removing an option", () => {
  it("says what happens to the forms and to what already has it, and asks first", async () => {
    const { user } = draw();
    await user.click(button("Remove Cat"));
    const dialog = screen.getByRole("dialog", { name: "Remove Cat?" });
    expect(dialog).toHaveTextContent("Forms stop offering this option.");
    expect(dialog).toHaveTextContent("still shows its name");
    expect(mocks.remove).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "Remove" }));
    expect(mocks.remove).toHaveBeenCalledWith("PET_KIND", 2);
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  it("a person without the permissions only reads", () => {
    draw(pets, { create: false, update: false, remove: false });
    expect(names()).toEqual(["Dog", "Cat", "Bird"]);
    expect(screen.queryAllByRole("button")).toEqual([]);
  });
});

describe("the lists", () => {
  it("say how many options they have and which ones no form uses, without a code", () => {
    renderIntl(
      <ListCards
        lists={[
          { type: "PET_KIND", name: "Kinds of pet", description: null, items: 1, used: true },
          { type: "OLD_LIST", name: "Reasons", description: "Why", items: 0, used: false },
        ]}
      />,
    );
    const [kinds, reasons] = screen.getAllByRole("link");
    expect(kinds).toHaveTextContent("Kinds of pet1 option");
    expect(kinds).toHaveAttribute("href", "/platform/lists/PET_KIND");
    expect(reasons).toHaveTextContent("No form uses it");
    expect(reasons).toHaveTextContent("No options yet");
    expect(screen.queryByText(/PET_KIND|OLD_LIST/)).toBeNull();
  });

  it("say where they come from when there are none", () => {
    renderIntl(<ListCards lists={[]} />, { locale: "es" });
    expect(screen.getByText("No hay listas")).toBeVisible();
  });
});
