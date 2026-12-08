import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks: { upload: ReturnType<typeof vi.fn>; session: { at: string } | null } = vi.hoisted(
  () => ({ upload: vi.fn(), session: { at: "token" } }),
);

vi.mock("server-only", () => ({}));
vi.mock("@/lib/config/server", () => ({
  getConfig: () => ({ origin: "http://localhost:3001", production: false }),
}));
vi.mock("@/lib/session/server", () => ({ readSession: () => Promise.resolve(mocks.session) }));
vi.mock("@/features/auth/server", () => ({
  loadSessionContext: () => Promise.resolve({ ok: true, value: {} }),
}));
vi.mock("./access", () => ({ canManageBilling: () => true }));
vi.mock("./dal/payments", () => ({ uploadProof: mocks.upload }));
vi.mock("./dal/receipts", () => ({ getReceiptPdf: vi.fn() }));

import { handleProofUpload } from "./route-handlers";
import { PROOF_MAX_BYTES } from "./proof-rules";

/** A same-origin POST like the one the browser sends; `length` is the Content-Length header (null: none). */
function proofRequest(length: string | null, body: BodyInit | null = null): Request {
  const headers = new Headers({ origin: "http://localhost:3001", "sec-fetch-site": "same-origin" });
  if (length !== null) headers.set("content-length", length);
  return new Request("http://localhost:3001/billing/payments/7/proof", {
    method: "POST",
    headers,
    body,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.session = { at: "token" };
});

describe("the upload of a receipt: the size is known before the body is read", () => {
  it("refuses a body without its length (chunked) with 411, without reading it or calling the backend", async () => {
    expect((await handleProofUpload(proofRequest(null), "7")).status).toBe(411);
    expect((await handleProofUpload(proofRequest("abc"), "7")).status).toBe(411);
    expect((await handleProofUpload(proofRequest("-1"), "7")).status).toBe(411);
    expect(mocks.upload).not.toHaveBeenCalled();
  });

  it("refuses a declared length above the limit with 413", async () => {
    const tooBig = String(PROOF_MAX_BYTES + 64 * 1024 + 1);
    expect((await handleProofUpload(proofRequest(tooBig), "7")).status).toBe(413);
    expect(mocks.upload).not.toHaveBeenCalled();
  });

  it("sends a valid file to the backend", async () => {
    mocks.upload.mockResolvedValue({ ok: true, value: undefined });
    const form = new FormData();
    form.set(
      "file",
      new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "proof.png", { type: "image/png" }),
    );
    const encoded = new Request("http://localhost/", { method: "POST", body: form });
    const bytes = new Uint8Array(await encoded.arrayBuffer());
    const request = new Request("http://localhost:3001/billing/payments/7/proof", {
      method: "POST",
      headers: {
        origin: "http://localhost:3001",
        "sec-fetch-site": "same-origin",
        "content-type": encoded.headers.get("content-type") ?? "",
        "content-length": String(bytes.byteLength),
      },
      body: bytes,
    });
    expect((await handleProofUpload(request, "7")).status).toBe(201);
    expect(mocks.upload).toHaveBeenCalledTimes(1);
  });

  it("answers 401 without a session and 404 for an id that is not one", async () => {
    mocks.session = null;
    expect((await handleProofUpload(proofRequest("10"), "7")).status).toBe(401);
    mocks.session = { at: "token" };
    expect((await handleProofUpload(proofRequest("10"), "x")).status).toBe(404);
  });
});
