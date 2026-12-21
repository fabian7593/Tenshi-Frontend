// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../test/render";

const zone = vi.hoisted(() => ({ now: undefined as string | undefined }));
vi.mock("./browser-zone", () => ({ useBrowserZone: () => zone.now }));

import { useMoment } from "./use-moment";

function When() {
  const moment = useMoment();
  return <p>{moment("2026-12-22T01:08:00.000Z", { dateStyle: "medium", timeStyle: "short" })}</p>;
}

describe("when something happened", () => {
  afterEach(() => {
    zone.now = undefined;
  });

  it("is written on the clock of the person: her evening is still today", () => {
    zone.now = "America/Costa_Rica";
    renderIntl(<When />);
    expect(screen.getByText(/Dec 21, 2026, 7:08/)).toBeInTheDocument();
  });

  it("uses the zone of the app until the browser says its own", () => {
    renderIntl(<When />);
    expect(screen.getByText(/Dec 22, 2026, 1:08/)).toBeInTheDocument();
  });
});
