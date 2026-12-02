"use client";

import { useState, type SyntheticEvent } from "react";
import type { z } from "zod";
import { fieldErrorsOf, type FieldErrors } from "../schemas";

/**
 * Validates a form in the browser with the same zod schema the Server Action uses. A wrong form is not sent; the
 * errors appear per field. A valid one goes to the server, which validates it again.
 */
export function useClientValidation(schema: z.ZodType) {
  const [errors, setErrors] = useState<FieldErrors>({});
  const onSubmit = (event: SyntheticEvent<HTMLFormElement>) => {
    const parsed = schema.safeParse(Object.fromEntries(new FormData(event.currentTarget)));
    if (parsed.success) {
      setErrors({});
      return;
    }
    event.preventDefault();
    setErrors(fieldErrorsOf(parsed.error));
  };
  return { errors, onSubmit };
}
