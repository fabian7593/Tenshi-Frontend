import "server-only";
import { z } from "zod";
import { envelope, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";

const moduleWire = z.object({
  name: z.string(),
  description: z.string(),
  core: z.boolean(),
  state: z.enum(["on", "off", "needs_restart", "not_in_mode"]),
  depends_on: z.array(z.string()),
  has_data: z.boolean(),
  since: z.string().nullable(),
});

export type ModuleState = z.infer<typeof moduleWire>["state"];

export interface ModuleRow {
  name: string;
  /** What the module says about itself, in English: shown only when the web has no text of its own for it. */
  description: string;
  core: boolean;
  state: ModuleState;
  needs: string[];
  keepsData: boolean;
  since: string | null;
}

/** `GET /app/modules`: every module of the application, on or off, and since when (`module.read`). */
export async function listModules(session: SessionData): Promise<Result<ModuleRow[], ApiError>> {
  const result = await tenshi().request({
    path: "/app/modules",
    accessToken: session.at,
    schema: envelope(z.object({ modules: z.array(moduleWire) })),
  });
  if (!result.ok) return result;
  return {
    ok: true,
    value: result.value.data.modules.map((row) => ({
      name: row.name,
      description: row.description,
      core: row.core,
      state: row.state,
      needs: row.depends_on,
      keepsData: row.has_data,
      since: row.since,
    })),
  };
}
