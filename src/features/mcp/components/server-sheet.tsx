"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  Button,
  Field,
  InlineAlert,
  Input,
  PasswordInput,
  RadioGroup,
  Sheet,
  Textarea,
} from "@/components/ui";
import { issuesOf, type ErrorView } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { saveServerAction } from "../actions/mcp";
import { isHeaderName, isServerUrl, serverNameOf, type AuthType, type ServerView } from "../rules";

const WAYS = ["bearer", "header"] as const;
type Way = (typeof WAYS)[number];

/**
 * Adds an external MCP server, or changes the address, the description or the key of one ([server]). Its name never
 * changes (the agents see its tools with it in front). Saving checks its tools at once: the caller then opens the choice.
 */
export function ServerSheet({
  open,
  server,
  onClose,
  onSaved,
}: {
  open: boolean;
  /** Null: a new one. */
  server: ServerView | null;
  onClose: () => void;
  onSaved: (server: ServerView, checked: boolean) => void;
}) {
  const t = useTranslations("mcp.server");
  const help = useTranslations("mcp");
  const errors = useErrorText();
  const [name, setName] = useState("");
  const [url, setUrl] = useState(server?.url ?? "");
  const [description, setDescription] = useState(server?.description ?? "");
  // How the key is sent: the usual way for almost every system, so the choice stays folded
  const [way, setWay] = useState<Way>(server?.authType === "header" ? "header" : "bearer");
  const [header, setHeader] = useState(server?.authHeader ?? "");
  const [key, setKey] = useState("");
  const [removed, setRemoved] = useState(false);
  const [shown, setShown] = useState(false);
  const [failure, setFailure] = useState<ErrorView | null>(null);
  const [pending, startTransition] = useTransition();
  const creating = server === null;
  const slug = serverNameOf(name);
  const keptKey = server?.hasCredentials === true && !removed;
  const auth: AuthType = key === "" && !keptKey && way === "bearer" ? "none" : way;
  const problems = {
    name: creating && slug === "" ? t("nameMissing") : null,
    url: isServerUrl(url) ? null : t("urlWrong"),
    header: auth === "header" && !isHeaderName(header) ? t("headerWrong") : null,
    key: way === "header" && key === "" && !keptKey ? t("keyMissing") : null,
  };
  const serverIssue = (field: string) => {
    const [first] = issuesOf(failure ?? undefined, field);
    return first === undefined ? undefined : errors.issueText(first);
  };
  const shownProblem = (field: keyof typeof problems, wire: string) =>
    shown && problems[field] !== null ? problems[field] : serverIssue(wire);

  const submit = () => {
    setShown(true);
    if (Object.values(problems).some((problem) => problem !== null)) return;
    const body = {
      ...(creating ? { name: slug } : {}),
      url: url.trim(),
      description: description.trim() === "" ? null : description.trim(),
      auth_type: auth,
      auth_header: auth === "header" ? header.trim() : null,
      ...(key === "" ? (removed ? { credentials: null } : {}) : { credentials: key }),
    };
    startTransition(async () => {
      const answer = await saveServerAction(server?.id ?? null, body);
      if (answer.ok === true) {
        setKey("");
        setFailure(null);
        onSaved(answer.value.server, answer.value.checked);
      } else {
        setFailure(answer.view);
      }
    });
  };

  return (
    <Sheet
      open={open}
      onOpenChange={(value) => {
        if (!value) onClose();
      }}
      title={creating ? t("addTitle") : t("editTitle", { name: server.name })}
      description={t("body")}
    >
      <form
        className="flex flex-col gap-4"
        // The checks of the form say what is wrong in words, next to each field: not the bubble of the browser
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        {creating ? (
          <Field
            label={t("name")}
            required
            hint={slug === "" ? undefined : t("nameAs", { name: slug })}
            help={t("nameHelp")}
            example={t("nameExample")}
            helpLabel={help("moreAbout", { field: t("name") })}
            exampleLabel={help("example")}
            error={shownProblem("name", "name")}
          >
            {(control) => (
              <Input
                {...control}
                value={name}
                maxLength={40}
                autoComplete="off"
                onChange={(event) => {
                  setName(event.target.value);
                }}
              />
            )}
          </Field>
        ) : null}
        <Field
          label={t("url")}
          required
          help={t("urlHelp")}
          example="https://docs.example.com/mcp"
          helpLabel={help("moreAbout", { field: t("url") })}
          exampleLabel={help("example")}
          error={shownProblem("url", "url")}
        >
          {(control) => (
            <Input
              {...control}
              type="url"
              value={url}
              autoComplete="off"
              onChange={(event) => {
                setUrl(event.target.value);
              }}
            />
          )}
        </Field>
        <Field
          label={t("description")}
          help={t("descriptionHelp")}
          example={t("descriptionExample")}
          helpLabel={help("moreAbout", { field: t("description") })}
          exampleLabel={help("example")}
          error={serverIssue("description")}
        >
          {(control) => (
            <Textarea
              {...control}
              value={description}
              maxLength={2000}
              rows={2}
              onChange={(event) => {
                setDescription(event.target.value);
              }}
            />
          )}
        </Field>
        <Field
          label={t("key")}
          hint={removed && key === "" ? t("keyRemoved") : keptKey ? t("keyKept") : t("keyHint")}
          help={t("keyHelp")}
          helpLabel={help("moreAbout", { field: t("key") })}
          error={shownProblem("key", "credentials")}
        >
          {(control) => (
            <PasswordInput
              {...control}
              value={key}
              maxLength={4000}
              autoComplete="new-password"
              onChange={(event) => {
                setKey(event.target.value);
              }}
            />
          )}
        </Field>
        {keptKey && key === "" ? (
          <Button
            variant="ghost"
            size="sm"
            className="self-start"
            onClick={() => {
              setRemoved(true);
              setWay("bearer");
            }}
          >
            {t("keyRemove")}
          </Button>
        ) : null}
        <details open={server?.authType === "header" ? true : undefined}>
          <summary className="min-h-11 cursor-pointer content-center text-sm font-medium text-muted">
            {t("advanced")}
          </summary>
          <div className="flex flex-col gap-4 pt-2">
            <Field
              label={t("auth")}
              help={t("authHelp")}
              helpLabel={help("moreAbout", { field: t("auth") })}
            >
              {(control) => (
                <RadioGroup
                  {...control}
                  label={t("auth")}
                  value={way}
                  onValueChange={(value) => {
                    const found = WAYS.find((one) => one === value);
                    if (found !== undefined) setWay(found);
                  }}
                  options={WAYS.map((one) => ({ value: one, label: t(`authTypes.${one}`) }))}
                />
              )}
            </Field>
            {way === "header" ? (
              <Field
                label={t("header")}
                required
                help={t("headerHelp")}
                example="X-Api-Key"
                helpLabel={help("moreAbout", { field: t("header") })}
                exampleLabel={help("example")}
                error={shownProblem("header", "auth_header")}
              >
                {(control) => (
                  <Input
                    {...control}
                    value={header}
                    maxLength={100}
                    autoComplete="off"
                    onChange={(event) => {
                      setHeader(event.target.value);
                    }}
                  />
                )}
              </Field>
            ) : null}
          </div>
        </details>
        {failure === null || failure.issues !== undefined ? null : (
          <InlineAlert tone="danger">
            {failure.kind === "refused" ? t("refused") : errors.text(failure)}
          </InlineAlert>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button type="submit" variant="primary" loading={pending} data-testid="mcp-server-save">
            {creating ? t("add") : t("save")}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
