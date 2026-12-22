// @vitest-environment jsdom
import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { trackFetch, useTray } from "./tray-store";

/** The tray shows what another screen sends: a file the server refused is not a lost connection. */
describe("an upload another screen sends", () => {
  it("refused by the server, it says the page where it was added tells why; lost on the way, it says the connection", async () => {
    const { result } = renderHook(() => useTray());
    await trackFetch(
      { name: "empty.pdf", size: 0 },
      Promise.resolve(new Response(null, { status: 400 })),
    );
    const lost = trackFetch({ name: "far.pdf", size: 10 }, Promise.reject(new Error("offline")));
    await lost.catch(() => undefined);
    await waitFor(() => {
      expect(result.current.map((item) => [item.name, item.state, item.problem])).toEqual([
        ["empty.pdf", "failed", "refused"],
        ["far.pdf", "failed", "failed"],
      ]);
    });
  });
});
