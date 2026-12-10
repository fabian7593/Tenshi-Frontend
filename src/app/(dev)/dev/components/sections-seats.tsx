"use client";

import { useState } from "react";
import { QuantityField, TranslationsField, type TranslationsFieldProps } from "@/components/ui";
import { Showcase, Variant } from "./parts";

export function QuantityShowcase() {
  const [people, setPeople] = useState(5);
  return (
    <Showcase id="quantity">
      <Variant label="Between 1 and 20" narrow>
        <QuantityField
          label="People"
          lessLabel="One person less"
          moreLabel="One person more"
          value={people}
          onValueChange={setPeople}
          locale="en"
          min={1}
          max={20}
        />
      </Variant>
      <Variant label="Disabled" narrow>
        <QuantityField
          label="Seats"
          lessLabel="One seat less"
          moreLabel="One seat more"
          value={5}
          onValueChange={() => undefined}
          locale="en"
          disabled
        />
      </Variant>
    </Showcase>
  );
}

export function TranslationsShowcase() {
  const [value, setValue] = useState<TranslationsFieldProps["value"]>({
    es: { name: "Equipo", description: "" },
  });
  return (
    <Showcase id="translations">
      <Variant label="One tab per language" narrow>
        <TranslationsField
          languages={["en", "es", "ja"]}
          original={{ name: "Team", description: "For companies that grow" }}
          value={value}
          onChange={setValue}
        />
      </Variant>
    </Showcase>
  );
}
