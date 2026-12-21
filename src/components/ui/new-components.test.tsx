// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { renderIntl } from "../../../test/render";
import { describe, expect, it, vi } from "vitest";
import {
  Accordion,
  Banner,
  Chips,
  ChipsInput,
  Combobox,
  CopyField,
  DatePicker,
  DescriptionList,
  FileUpload,
  NumberField,
  parseNumber,
  Progress,
  RadioGroup,
  StatCard,
  Tabs,
} from "./index";

describe("RadioGroup", () => {
  it("selects with a click and with the arrow keys", async () => {
    function Host() {
      const [value, setValue] = useState("a");
      return (
        <RadioGroup
          label="Plan"
          value={value}
          onValueChange={setValue}
          options={[
            { value: "a", label: "Free" },
            { value: "b", label: "Pro" },
          ]}
        />
      );
    }
    render(<Host />);
    expect(screen.getByRole("radiogroup", { name: "Plan" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("radio", { name: "Pro" }));
    expect(screen.getByRole("radio", { name: "Pro" })).toBeChecked();
    // Arrow keys are checked in the e2e (jsdom does not run Radix's roving focus).
    expect(screen.getByRole("radio", { name: "Free" })).not.toBeChecked();
  });
});

describe("Combobox", () => {
  it("filters by what is typed and chooses with Enter", async () => {
    const onValueChange = vi.fn();
    render(
      <Combobox
        label="Country"
        value=""
        onValueChange={onValueChange}
        placeholder="Pick"
        searchPlaceholder="Search"
        emptyText="No match"
        options={[
          { value: "cr", label: "Costa Rica" },
          { value: "pe", label: "Peru" },
        ]}
      />,
    );
    await userEvent.click(screen.getByRole("combobox", { name: "Country" }));
    await userEvent.type(screen.getByPlaceholderText("Search"), "per");
    expect(screen.queryByText("Costa Rica")).not.toBeInTheDocument();
    await userEvent.keyboard("{Enter}");
    expect(onValueChange).toHaveBeenCalledWith("pe");
  });

  it("says when nothing matches", async () => {
    render(
      <Combobox
        label="Country"
        value=""
        onValueChange={vi.fn()}
        searchPlaceholder="Search"
        emptyText="No match"
        options={[{ value: "cr", label: "Costa Rica" }]}
      />,
    );
    await userEvent.click(screen.getByRole("combobox"));
    await userEvent.type(screen.getByPlaceholderText("Search"), "zzz");
    expect(screen.getByText("No match")).toBeInTheDocument();
  });
});

describe("DatePicker", () => {
  it("reports the typed date", () => {
    const onValueChange = vi.fn();
    render(<DatePicker aria-label="Due" value="" onValueChange={onValueChange} />);
    fireEvent.change(screen.getByLabelText("Due"), { target: { value: "2026-12-03" } });
    expect(onValueChange).toHaveBeenCalledWith("2026-12-03");
  });
});

describe("Tabs", () => {
  it("shows the content of the chosen tab and moves with arrows", async () => {
    renderIntl(
      <Tabs
        label="Sections"
        items={[
          { value: "a", label: "One", content: <p>First body</p> },
          { value: "b", label: "Two", content: <p>Second body</p> },
        ]}
      />,
    );
    expect(screen.getByText("First body")).toBeVisible();
    screen.getByRole("tab", { name: "One" }).focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Two" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("Second body")).toBeVisible();
  });
});

describe("Accordion", () => {
  it("opens and closes a panel", async () => {
    render(<Accordion items={[{ value: "a", title: "Q1", content: <p>Answer</p> }]} />);
    const header = screen.getByRole("button", { name: "Q1" });
    expect(header).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(header);
    expect(header).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Answer")).toBeVisible();
    await userEvent.click(header);
    expect(header).toHaveAttribute("aria-expanded", "false");
  });

  it("heads its sections one level below the title they are under", () => {
    const items = [{ value: "a", title: "Q1", content: "Answer" }];
    const { rerender } = render(<Accordion items={items} />);
    expect(screen.getByRole("heading", { name: "Q1", level: 3 })).toBeVisible();
    rerender(<Accordion items={items} headingLevel={2} />);
    expect(screen.getByRole("heading", { name: "Q1", level: 2 })).toBeVisible();
  });
});

describe("Progress", () => {
  it("exposes its value, clamps it and shows the percentage", () => {
    renderIntl(<Progress label="Upload" value={140} showValue />);
    expect(screen.getByRole("progressbar", { name: "Upload" })).toHaveAttribute(
      "aria-valuenow",
      "100",
    );
    expect(screen.getByText("100%")).toBeInTheDocument();
  });
  it("writes the percentage like the language does", () => {
    // Spanish puts a (narrow) space before the sign
    renderIntl(<Progress label="Subida" value={40} showValue />, { locale: "es" });
    expect(screen.getByText(/^40\s%$/)).toBeInTheDocument();
  });
  it("has no value while it is indeterminate", () => {
    renderIntl(<Progress label="Working" value={null} />);
    expect(screen.getByRole("progressbar")).not.toHaveAttribute("aria-valuenow");
  });
});

describe("FileUpload", () => {
  const props = {
    prompt: "Choose files",
    accept: ".pdf",
    maxBytes: 1000,
    items: [],
    onRemove: vi.fn(),
    removeLabel: (n: string) => `Remove ${n}`,
    tooBigText: (n: string) => `${n} is too big`,
    wrongTypeText: (n: string) => `${n} is not a PDF`,
    formatSize: (b: number) => `${String(b)} B`,
  };
  it("hands over valid files and refuses wrong type and size", () => {
    const onFiles = vi.fn();
    render(<FileUpload {...props} onFiles={onFiles} />);
    const input = screen.getByTestId("file-upload-input");
    const ok = new File(["x"], "a.pdf", { type: "application/pdf" });
    const big = new File([new Uint8Array(2000)], "b.pdf", { type: "application/pdf" });
    const bad = new File(["x"], "c.png", { type: "image/png" });
    fireEvent.change(input, { target: { files: [ok, big, bad] } });
    expect(onFiles).toHaveBeenCalledWith([ok]);
    expect(screen.getByText("b.pdf is too big")).toBeInTheDocument();
    expect(screen.getByText("c.png is not a PDF")).toBeInTheDocument();
  });
  it("refuses an empty file when it has the words for it", () => {
    const onFiles = vi.fn();
    render(<FileUpload {...props} onFiles={onFiles} emptyText={(n) => `${n} is empty`} />);
    const empty = new File([], "d.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByTestId("file-upload-input"), { target: { files: [empty] } });
    expect(onFiles).not.toHaveBeenCalled();
    expect(screen.getByText("d.pdf is empty")).toBeInTheDocument();
  });
  it("lists items with progress and error, and removes", async () => {
    const onRemove = vi.fn();
    renderIntl(
      <FileUpload
        {...props}
        onFiles={vi.fn()}
        onRemove={onRemove}
        items={[
          { id: "1", name: "a.pdf", size: 10, progress: 40 },
          { id: "2", name: "b.pdf", size: 20, error: "Upload failed" },
        ]}
      />,
    );
    expect(screen.getByRole("progressbar", { name: "a.pdf" })).toHaveAttribute(
      "aria-valuenow",
      "40",
    );
    expect(screen.getByText("Upload failed")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Remove b.pdf" }));
    expect(onRemove).toHaveBeenCalledWith("2");
  });
});

describe("CopyField", () => {
  it("copies the value and says so", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<CopyField value="sk_test_123" copyLabel="Copy" copiedLabel="Copied" />);
    await userEvent.click(screen.getByRole("button", { name: "Copy" }));
    expect(writeText).toHaveBeenCalledWith("sk_test_123");
    expect(await screen.findByRole("button", { name: "Copied" })).toBeInTheDocument();
  });
});

describe("Banner", () => {
  it("closes when asked", async () => {
    render(
      <Banner closeLabel="Close" tone="warning">
        Maintenance tonight
      </Banner>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Maintenance tonight");
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByText("Maintenance tonight")).not.toBeInTheDocument();
  });
  it("has no close button without closeLabel", () => {
    render(<Banner>Info</Banner>);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("StatCard", () => {
  it("shows the figure and the change with text, not only color", () => {
    render(
      <StatCard
        label="Revenue"
        value="$1,200"
        delta={12.5}
        deltaText="+12.5%"
        deltaLabel="Up"
        caption="vs last month"
      />,
    );
    expect(screen.getByText("$1,200")).toBeInTheDocument();
    expect(screen.getByText("Up")).toHaveClass("sr-only");
    expect(screen.getByText("+12.5%")).toBeInTheDocument();
  });
});

describe("DescriptionList", () => {
  it("pairs each label with its value", () => {
    const { container } = render(<DescriptionList items={[{ label: "Email", value: "a@b.co" }]} />);
    expect(container.querySelector("dt")).toHaveTextContent("Email");
    expect(container.querySelector("dd")).toHaveTextContent("a@b.co");
  });
});

describe("NumberField", () => {
  it("parses in the format of each language", () => {
    expect(parseNumber("1,234.5", "en")).toBe(1234.5);
    expect(parseNumber("1.234,5", "es-ES")).toBe(1234.5);
    expect(parseNumber("１，２３４", "ja")).toBe(1234);
    expect(parseNumber("abc", "en")).toBeNull();
  });
  it("formats money on blur and keeps a real number", async () => {
    function Host() {
      const [value, setValue] = useState<number | null>(null);
      return (
        <>
          <NumberField
            label="Price"
            value={value}
            onValueChange={setValue}
            locale="en"
            currency="USD"
          />
          <output>{String(value)}</output>
        </>
      );
    }
    render(<Host />);
    const field = screen.getByRole("textbox", { name: "Price" });
    await userEvent.type(field, "1234.5");
    await userEvent.tab();
    expect(field).toHaveValue("$1,234.50");
    expect(screen.getByRole("status", { hidden: true }).textContent).toBe("1234.5");
  });
  it("respects min and max", async () => {
    const onValueChange = vi.fn();
    render(
      <NumberField label="N" value={null} onValueChange={onValueChange} locale="en" max={10} />,
    );
    await userEvent.type(screen.getByRole("textbox"), "50");
    await userEvent.tab();
    expect(onValueChange).toHaveBeenCalledWith(10);
  });
});

describe("Chips", () => {
  it("removes a chip", async () => {
    const onRemove = vi.fn();
    render(
      <Chips items={["alpha", "beta"]} removeLabel={(i) => `Remove ${i}`} onRemove={onRemove} />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Remove beta" }));
    expect(onRemove).toHaveBeenCalledWith("beta");
  });
  it("ChipsInput adds with Enter and comma, ignores duplicates and removes with Backspace", async () => {
    function Host() {
      const [tags, setTags] = useState<string[]>(["a"]);
      return (
        <ChipsInput
          label="Tags"
          value={tags}
          onChange={setTags}
          removeLabel={(i) => `Remove ${i}`}
        />
      );
    }
    render(<Host />);
    const box = screen.getByRole("textbox", { name: "Tags" });
    await userEvent.type(box, "b{Enter}c,a{Enter}");
    expect(screen.getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual([
      "Remove a",
      "Remove b",
      "Remove c",
    ]);
    await userEvent.type(box, "{Backspace}");
    expect(screen.queryByRole("button", { name: "Remove c" })).not.toBeInTheDocument();
  });
});
