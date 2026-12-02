import { startTransition, type SyntheticEvent } from "react";

/**
 * `onSubmit` for a form that calls a Server Action without React clearing it afterwards. A form given to `action=`
 * is reset after the action answers, which erases what the person typed when the server refuses one field. Sending
 * the data from `onSubmit` keeps the fields as they are; the action still runs in a transition (pending state, no
 * full reload).
 */
export function submitKeeping(
  action: (data: FormData) => void,
): (event: SyntheticEvent<HTMLFormElement>) => void {
  return (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => {
      action(data);
    });
  };
}
