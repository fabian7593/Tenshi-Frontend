"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Accordion, Button, Dialog, Field, InlineAlert, Input, Textarea } from "@/components/ui";
import type { ErrorView } from "@/lib/api-error";
import { createPromptAction, describePromptAction } from "../actions/prompts";
import { promptHref } from "../nav";
import { keyFromName, MAX_ABOUT, MAX_KEY, PROMPT_KEY, readableKey } from "../rules";
import { settled } from "../settled";
import { usePromptError } from "../use-prompt-error";

/**
 * A new prompt: its name and what it is for. The identifier the code asks for it by comes from the name, and is folded for
 * the developer. With [prompt], only what it is for (the identifier is in the code, so it never changes). Closing the window keeps what was written until it is saved.
 */
export function PromptDialog({
  open,
  onOpenChange,
  prompt,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  prompt?: { key: string; about: string };
}) {
  const t = useTranslations("aiPrompts.dialog");
  const errorText = usePromptError();
  const router = useRouter();
  const [name, setName] = useState("");
  // null: it follows the name
  const [written, setWritten] = useState<string | null>(prompt?.key ?? null);
  const [unfolded, setUnfolded] = useState("");
  const key = written ?? keyFromName(name);
  const [about, setAbout] = useState(prompt?.about ?? "");
  const [wrongKey, setWrongKey] = useState(false);
  const [failure, setFailure] = useState<ErrorView | null>(null);
  const [pending, start] = useTransition();
  const taken = failure?.reason === "prompt_conflict";

  const save = () => {
    setFailure(null);
    const clean = key.trim();
    if (!PROMPT_KEY.test(clean) || clean.length > MAX_KEY) {
      setWrongKey(true);
      // A name that gives no identifier (or one written by hand that is wrong): the box that solves it is opened
      if (written !== null || name.trim() !== "") setUnfolded("developer");
      return;
    }
    start(async () => {
      const input = { key: clean, about };
      const result = await settled(
        prompt === undefined ? createPromptAction(input) : describePromptAction(input),
      );
      if (result.ok !== true) {
        setFailure(result.view);
        if (result.view.reason === "prompt_conflict" && written !== null) setUnfolded("developer");
        return;
      }
      onOpenChange(false);
      if (prompt === undefined) router.push(promptHref(clean));
      else router.refresh();
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t(prompt === undefined ? "new" : "edit")}
      description={prompt === undefined ? t("newBody") : undefined}
    >
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
        data-testid="prompt-dialog"
      >
        {prompt === undefined ? (
          <Field
            label={t("name")}
            required
            help={t("nameHelp")}
            example={t("nameExample")}
            helpLabel={t("helpLabel", { name: t("name") })}
            exampleLabel={t("example")}
            error={
              wrongKey && written === null && name.trim() === ""
                ? t("nameWrong")
                : taken && written === null
                  ? errorText({ kind: "refused", reason: "prompt_conflict" }, "create")
                  : undefined
            }
          >
            {(control) => (
              <Input
                {...control}
                value={name}
                maxLength={MAX_KEY}
                autoComplete="off"
                onChange={(event) => {
                  setName(event.target.value);
                  setWrongKey(false);
                  setFailure(null);
                }}
              />
            )}
          </Field>
        ) : null}
        <Field
          label={t("about")}
          help={t("aboutHelp")}
          example={t("aboutExample")}
          helpLabel={t("helpLabel", { name: t("about") })}
          exampleLabel={t("example")}
          hint={t("aboutHint")}
        >
          {(control) => (
            <Textarea
              {...control}
              rows={3}
              value={about}
              maxLength={MAX_ABOUT}
              onChange={(event) => {
                setAbout(event.target.value);
              }}
            />
          )}
        </Field>
        {prompt === undefined ? (
          <Accordion
            // Opened by a mistake in it: started again, open
            key={unfolded}
            headingLevel={3}
            defaultOpen={unfolded === "" ? [] : [unfolded]}
            items={[
              {
                value: "developer",
                title: t("developer"),
                content: (
                  <Field
                    label={t("key")}
                    help={t("keyHelp")}
                    example="support.reply"
                    helpLabel={t("helpLabel", { name: t("key") })}
                    exampleLabel={t("example")}
                    hint={
                      PROMPT_KEY.test(key.trim())
                        ? t("keyShown", { name: readableKey(key.trim()) })
                        : t("keyHint")
                    }
                    error={
                      wrongKey && (written !== null || name.trim() !== "")
                        ? t("keyWrong")
                        : taken && written !== null
                          ? errorText({ kind: "refused", reason: "prompt_conflict" }, "create")
                          : undefined
                    }
                  >
                    {(control) => (
                      <Input
                        {...control}
                        value={key}
                        maxLength={MAX_KEY}
                        autoComplete="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        onChange={(event) => {
                          setWritten(event.target.value.toLowerCase());
                          setWrongKey(false);
                          setFailure(null);
                        }}
                      />
                    )}
                  </Field>
                ),
              },
            ]}
          />
        ) : null}
        {failure === null || taken ? null : (
          <InlineAlert tone="danger">{errorText(failure, "create")}</InlineAlert>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            variant="ghost"
            onClick={() => {
              onOpenChange(false);
            }}
          >
            {t("cancel")}
          </Button>
          <Button type="submit" variant="primary" loading={pending} data-testid="prompt-save">
            {t(prompt === undefined ? "create" : "save")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
