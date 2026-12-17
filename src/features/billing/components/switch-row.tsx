import { InfoTip, Switch } from "@/components/ui";
import type { FieldHelp } from "./use-field-help";

/** A switch with its title, its (i) and a short line at the left: the switches of the plan editor. */
export function SwitchRow({
  title,
  hint,
  help,
  checked,
  onChange,
  testId,
}: {
  title: string;
  hint: string;
  help?: FieldHelp;
  checked: boolean;
  onChange: (value: boolean) => void;
  testId?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4" data-testid={testId}>
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="flex items-center gap-1.5">
          <span className="text-sm font-semibold">{title}</span>
          {help === undefined ? null : (
            <InfoTip
              label={help.helpLabel}
              help={help.help}
              example={help.example}
              exampleLabel={help.exampleLabel}
            />
          )}
        </span>
        <span className="text-[13px] text-muted">{hint}</span>
      </div>
      <Switch label={title} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
