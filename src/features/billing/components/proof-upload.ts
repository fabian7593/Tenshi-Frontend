import { proofFailureOf, type ProofResult } from "../proof-rules";

/**
 * Sends the receipt of a payment made by hand from the browser to the route of this web (`/billing/payments/{id}/proof`),
 * which sends it to the backend with the token of the session (the token never reaches the browser). It uses
 * `XMLHttpRequest` because `fetch` cannot tell how much of a file has gone. A closed network or an answer that is not
 * understood is a failure the person may try again with the same file.
 */
export function uploadProofFile(
  paymentId: number,
  file: File,
  onProgress: (percent: number) => void,
  make: () => XMLHttpRequest = () => new XMLHttpRequest(),
): Promise<ProofResult> {
  return new Promise((resolve) => {
    const request = make();
    request.open("POST", `/billing/payments/${String(paymentId)}/proof`);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0)
        onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
    };
    request.onerror = () => {
      resolve({ ok: false, reason: "network" });
    };
    request.ontimeout = () => {
      resolve({ ok: false, reason: "network" });
    };
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) {
        onProgress(100);
        resolve({ ok: true });
      } else resolve({ ok: false, reason: proofFailureOf(request.status) });
    };
    request.timeout = 120_000;
    const form = new FormData();
    form.append("file", file, file.name);
    request.send(form);
  });
}
