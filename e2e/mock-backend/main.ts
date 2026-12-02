import { createMockBackend } from "./server";
import { E2E } from "../env";

const mock = createMockBackend({ apiKey: E2E.apiKey, webOrigin: E2E.webOrigin });
await mock.listen(E2E.mockPort);
console.log(`Mock backend listening on ${E2E.mockPort}`);
