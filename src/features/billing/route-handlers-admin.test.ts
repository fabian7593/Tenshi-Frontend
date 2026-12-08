import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  session: ((): { at: string } | null => ({ at: "token" }))(),
  context: ((): { permissions: string[] } => ({ permissions: ["payment.get_by_id"] }))(),
  contextOk: true,
  proof: vi.fn(),
  pdf: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/session/server", () => ({ readSession: () => Promise.resolve(mocks.session) }));
vi.mock("@/features/auth/server", () => ({
  loadSessionContext: () =>
    Promise.resolve(
      mocks.contextOk
        ? { ok: true, value: mocks.context }
        : { ok: false, error: { kind: "network" } },
    ),
}));
vi.mock("@/lib/session", async (original) => {
  const real = await original<Record<string, unknown>>();
  return {
    ...real,
    can: (context: { permissions?: string[] }, key: string) =>
      context.permissions?.includes(key) === true,
  };
});
vi.mock("./dal/payments-admin", () => ({
  getAdminProofFile: mocks.proof,
  getAdminReceiptPdf: mocks.pdf,
}));

import { handleAdminProof, handleAdminReceiptPdf } from "./route-handlers-admin";

const bytes = Buffer.from([1, 2, 3]);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.session = { at: "token" };
  mocks.context = { permissions: ["payment.get_by_id"] };
  mocks.contextOk = true;
});

describe("the files of a payment that the platform opens", () => {
  it("answers 401 without a session, 403 without payment.get_by_id and 503 when the context fails", async () => {
    mocks.session = null;
    expect((await handleAdminProof("1", "2")).status).toBe(401);
    mocks.session = { at: "token" };
    mocks.context = { permissions: [] };
    expect((await handleAdminProof("1", "2")).status).toBe(403);
    expect((await handleAdminReceiptPdf("1")).status).toBe(403);
    mocks.contextOk = false;
    expect((await handleAdminReceiptPdf("1")).status).toBe(503);
    expect(mocks.proof).not.toHaveBeenCalled();
    expect(mocks.pdf).not.toHaveBeenCalled();
  });

  it("answers 404 for an id that is not a number, without asking the backend", async () => {
    expect((await handleAdminProof("abc", "2")).status).toBe(404);
    expect((await handleAdminProof("1", "0")).status).toBe(404);
    expect((await handleAdminReceiptPdf("1;drop")).status).toBe(404);
    expect(mocks.proof).not.toHaveBeenCalled();
  });

  it("shows an image of a receipt in the page, never cached and never sniffed", async () => {
    mocks.proof.mockResolvedValue({ ok: true, value: { bytes, contentType: "image/png" } });
    const response = await handleAdminProof("1", "2");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("content-disposition")).toBe("inline");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("downloads a file of a type it does not know instead of showing it", async () => {
    mocks.proof.mockResolvedValue({ ok: true, value: { bytes, contentType: "text/html" } });
    const response = await handleAdminProof("1", "2");
    expect(response.headers.get("content-type")).toBe("application/octet-stream");
    expect(response.headers.get("content-disposition")).toMatch(/^attachment/);
  });

  it("answers the receipt PDF as a download with a name of its own when the backend gives none", async () => {
    mocks.pdf.mockResolvedValue({
      ok: true,
      value: { bytes, contentType: "application/pdf", disposition: null },
    });
    const response = await handleAdminReceiptPdf("12");
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-disposition")).toBe(
      'attachment; filename="receipt-12.pdf"',
    );
  });

  it("passes a missing file as 404 and any other failure as 502 or 503", async () => {
    mocks.proof.mockResolvedValueOnce({ ok: false, error: { kind: "http", status: 404 } });
    expect((await handleAdminProof("1", "2")).status).toBe(404);
    mocks.proof.mockResolvedValueOnce({ ok: false, error: { kind: "http", status: 500 } });
    expect((await handleAdminProof("1", "2")).status).toBe(502);
    mocks.pdf.mockResolvedValueOnce({ ok: false, error: { kind: "network" } });
    expect((await handleAdminReceiptPdf("1")).status).toBe(503);
  });
});
