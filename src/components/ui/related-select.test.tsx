// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../test/render";
import { RelatedSelect, type RelatedSelectProps } from "./related-select";

const OPTIONS = [
  { value: "1", label: "Haircut" },
  { value: "2", label: "Beard" },
];

function Form({
  search,
  start = "",
  optional = false,
}: {
  search: RelatedSelectProps["search"];
  start?: string;
  optional?: boolean;
}) {
  const [value, setValue] = useState(start);
  return (
    <form data-testid="form">
      <RelatedSelect
        name="service_id"
        label="Service"
        value={value}
        onValueChange={setValue}
        options={OPTIONS}
        search={search}
        optional={optional}
      />
    </form>
  );
}
const sent = () => new FormData(screen.getByTestId<HTMLFormElement>("form")).get("service_id");

describe("RelatedSelect", () => {
  it("shows the name of the chosen row and sends its id", async () => {
    const { user } = renderIntl(<Form search={vi.fn()} start="2" />);
    expect(screen.getByRole("combobox")).toHaveTextContent("Beard");
    expect(sent()).toBe("2");
    await user.click(screen.getByRole("combobox"));
    await user.click(await screen.findByRole("option", { name: "Haircut" }));
    expect(screen.getByRole("combobox")).toHaveTextContent("Haircut");
    expect(sent()).toBe("1");
  });

  it("looks in the whole table, once, when the person stops writing", async () => {
    const search = vi.fn(() => Promise.resolve([{ value: "73", label: "Children haircut" }]));
    const { user } = renderIntl(<Form search={search} />);
    await user.click(screen.getByRole("combobox"));
    await user.type(await screen.findByPlaceholderText(/search/i), "chi");
    await user.click(await screen.findByRole("option", { name: "Children haircut" }));
    expect(search).toHaveBeenCalledOnce();
    expect(search).toHaveBeenCalledWith("chi");
    // A row that was not among the first ones keeps its name once it is chosen
    expect(screen.getByRole("combobox")).toHaveTextContent("Children haircut");
    expect(sent()).toBe("73");
  });

  it("says when nothing matches and when it could not look", async () => {
    const search = vi.fn<RelatedSelectProps["search"]>().mockResolvedValueOnce([]);
    const { user } = renderIntl(<Form search={search} />);
    await user.click(screen.getByRole("combobox"));
    const box = await screen.findByPlaceholderText(/search/i);
    await user.type(box, "zz");
    await waitFor(() => {
      expect(search).toHaveBeenCalledOnce();
    });
    expect(screen.queryByRole("option")).not.toBeInTheDocument();
    const nothing = document.body.textContent;
    search.mockRejectedValueOnce(new Error("offline"));
    await user.type(box, "z");
    await waitFor(() => {
      expect(search).toHaveBeenCalledTimes(2);
    });
    await waitFor(() => {
      expect(document.body.textContent).not.toBe(nothing);
    });
  });

  it("can go back to none only when the field may be empty", async () => {
    const { user, unmount } = renderIntl(<Form search={vi.fn()} start="1" optional />);
    await user.click(screen.getByRole("combobox"));
    await user.click(await screen.findByRole("option", { name: "None" }));
    expect(sent()).toBe("");
    unmount();
    renderIntl(<Form search={vi.fn()} start="1" />);
    await user.click(screen.getByRole("combobox"));
    expect(screen.queryByRole("option", { name: "None" })).not.toBeInTheDocument();
  });
});
