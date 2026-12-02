// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../test/render";
import { Button } from "./button";
import { IconButton } from "./icon-button";
import { Field } from "./field";
import { Input } from "./input";
import { PasswordInput } from "./password-input";
import { OtpInput } from "./otp-input";

describe("Button", () => {
  it("has the name of its text and runs onClick", async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Save</Button>);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("blocks itself and says it is busy while loading", async () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Save
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Save" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("is disabled when asked, works with the keyboard and can wear the look on a link", async () => {
    const onClick = vi.fn();
    const { rerender } = render(<Button onClick={onClick}>Go</Button>);
    await userEvent.tab();
    await userEvent.keyboard("{Enter}");
    expect(onClick).toHaveBeenCalledOnce();
    rerender(<Button disabled>Go</Button>);
    expect(screen.getByRole("button", { name: "Go" })).toBeDisabled();
    rerender(
      <Button asChild variant="primary">
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/x">Link</a>
      </Button>,
    );
    expect(screen.getByRole("link", { name: "Link" })).toHaveAttribute("href", "/x");
  });
});

describe("IconButton", () => {
  it("takes its accessible name from the label", () => {
    render(
      <IconButton label="Notifications" tooltip={false}>
        <svg aria-hidden="true" />
      </IconButton>,
    );
    expect(screen.getByRole("button", { name: "Notifications" })).toBeInTheDocument();
  });

  it("shows the label as a tooltip on keyboard focus", async () => {
    render(
      <IconButton label="Theme">
        <svg aria-hidden="true" />
      </IconButton>,
    );
    await userEvent.tab();
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Theme");
  });
});

describe("Field", () => {
  it("ties label, hint and error to the control", () => {
    render(
      <Field label="Email" hint="We never share it" error="Not a valid email">
        {(control) => <Input {...control} />}
      </Field>,
    );
    const input = screen.getByLabelText("Email");
    expect(input).toHaveAccessibleDescription("We never share it Not a valid email");
    expect(input).toBeInvalid();
    expect(screen.getByRole("alert")).toHaveTextContent("Not a valid email");
  });

  it("is valid and quiet without an error", () => {
    render(<Field label="Name">{(control) => <Input {...control} />}</Field>);
    expect(screen.getByLabelText("Name")).toBeValid();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("PasswordInput", () => {
  it("hides the password by default and shows it with the button", async () => {
    const { user } = renderIntl(
      <Field label="Password">{(control) => <PasswordInput {...control} />}</Field>,
    );
    const input = screen.getByLabelText("Password", { selector: "input" });
    expect(input).toHaveAttribute("type", "password");
    const toggle = screen.getByRole("button", { name: "Show password" });
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    await user.click(toggle);
    expect(input).toHaveAttribute("type", "text");
    expect(screen.getByRole("button", { name: "Hide password" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("speaks Spanish with the Spanish messages", () => {
    renderIntl(<PasswordInput aria-label="Contraseña" />, { locale: "es" });
    expect(screen.getByRole("button", { name: "Mostrar la contraseña" })).toBeInTheDocument();
  });
});

describe("OtpInput", () => {
  const boxes = () => screen.getAllByRole("textbox");

  it("is a group with one named box per digit", () => {
    renderIntl(<OtpInput name="code" label="Verification code" />);
    expect(screen.getByRole("group", { name: "Verification code" })).toBeInTheDocument();
    expect(boxes()).toHaveLength(6);
    expect(screen.getByRole("textbox", { name: "Digit 1 of 6" })).toBeInTheDocument();
  });

  it("moves to the next box while typing and carries the whole code in a hidden field", async () => {
    const onComplete = vi.fn();
    const { user, container } = renderIntl(
      <OtpInput name="code" label="Code" onComplete={onComplete} focusOnMount />,
    );
    expect(boxes()[0]).toHaveFocus();
    await user.keyboard("123456");
    expect(boxes().map((box) => (box as HTMLInputElement).value)).toEqual(Array.from("123456"));
    expect(container.querySelector<HTMLInputElement>('input[name="code"]')?.value).toBe("123456");
    expect(onComplete).toHaveBeenCalledWith("123456");
  });

  it("ignores letters, fills from a pasted code and deletes backwards", async () => {
    const { user, container } = renderIntl(<OtpInput name="code" label="Code" />);
    await user.click(boxes()[0] as HTMLElement);
    await user.keyboard("a");
    expect(boxes()[0]).toHaveValue("");
    await user.paste("12 34-56");
    expect(container.querySelector<HTMLInputElement>('input[name="code"]')?.value).toBe("123456");
    await user.keyboard("{Backspace}");
    expect(boxes()[5]).toHaveValue("");
    await user.keyboard("{ArrowLeft}{ArrowLeft}{ArrowRight}");
    expect(boxes()[4]).toHaveFocus();
  });

  it("marks the boxes invalid", () => {
    renderIntl(<OtpInput name="code" label="Code" invalid />);
    expect(boxes()[0]).toBeInvalid();
  });
});
