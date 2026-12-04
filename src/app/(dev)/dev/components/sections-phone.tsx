"use client";

import { useState } from "react";
import { Field, PhoneInput } from "@/components/ui";
import { Showcase, Variant } from "./parts";

export function PhoneShowcase() {
  const [phone, setPhone] = useState("");
  return (
    <Showcase id="phone">
      <Variant label="Normal" narrow>
        <Field label="Phone" hint="Type the number; the value is E.164" required>
          {(control) => (
            <PhoneInput
              {...control}
              label="Phone"
              value={phone}
              onValueChange={setPhone}
              defaultCountry="CR"
            />
          )}
        </Field>
        <p data-testid="phone-e164" className="m-0 mt-2 font-mono text-xs text-muted">
          {phone === "" ? "(empty)" : phone}
        </p>
      </Variant>
      <Variant label="With a value" narrow>
        <Field label="Phone with a value">
          {(control) => <PhoneInput {...control} label="Phone" defaultValue="+14155552671" />}
        </Field>
      </Variant>
      <Variant label="Disabled" narrow>
        <Field label="Disabled phone">
          {(control) => (
            <PhoneInput {...control} label="Phone" defaultValue="+50688887777" disabled />
          )}
        </Field>
      </Variant>
    </Showcase>
  );
}
