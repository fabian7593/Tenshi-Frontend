"use client";

import { Pencil } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui";
import { PromptDialog } from "./prompt-dialog";

/** Changes what a prompt of the project is for; the ones of Tenshi have their explanation in every language. */
export function DescribeButton({ promptKey, about }: { promptKey: string; about: string }) {
  const t = useTranslations("aiPrompts.dialog");
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        onClick={() => {
          setOpen(true);
        }}
        data-testid="prompt-describe"
      >
        <Pencil aria-hidden="true" />
        {t("edit")}
      </Button>
      <PromptDialog open={open} onOpenChange={setOpen} prompt={{ key: promptKey, about }} />
    </>
  );
}
