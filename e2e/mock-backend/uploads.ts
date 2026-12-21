import { forbidden, ok, refuse } from "./companies";
import type { FeatureMock } from "./feature-mocks";
import type { MockUser } from "./users";

/*
  Phase 4 (spec 130, d5): the uploads of the mock. `POST /__uploads` turns the module on. The bytes go to the small tus
  server of the mock (`branding.ts`, `/uploads/files`); this file answers the rest: the limits of an upload, pause,
  resume and cancel (by the id of the upload), and the storage of the platform for the super admin. Test-only.

  The mock does not see the parts that arrived (the tus server keeps them), so resume answers 0 bytes: a test pauses an
  upload before its first part reaches the server (it holds the part with `page.route`).
*/

const MB = 1024 * 1024;
const TUS_ID = /^\/uploads\/([a-f0-9]{32})\/(pause|resume|cancel)$/;
const STATUS_OF = { pause: "paused", resume: "uploading", cancel: "canceled" } as const;

const isSuper = (user: MockUser) => user.role.system_key === "super_admin";

/** What a test changes with `POST /__uploads`. */
interface UploadsSetup {
  on?: boolean;
  /** The largest file a person may upload, in bytes. */
  maxFileBytes?: number;
  /** Only reads what happened (`changes`), without changing anything. */
  read?: boolean;
}

const storage = (maxFileMb: number) => ({
  provider: "local",
  used_bytes: 734 * MB,
  files: 1289,
  in_progress: { count: 2, bytes: 18 * MB },
  top_owners: [
    { id: "org-1", name: "Acme Inc.", used_bytes: 512 * MB, files: 802 },
    { id: "org-2", name: "Globex", used_bytes: 190 * MB, files: 401 },
    { id: "org-9", name: null, used_bytes: 32 * MB, files: 86 },
  ],
  limits: {
    default_max_file_mb: maxFileMb,
    chunk_size_mb: 5,
    resumable_threshold_mb: 10,
    expiration_hours: 24,
    import_max_errors: 1000,
    import_preview_rows: 1000,
  },
  plans: [
    { code: "free", name: "Free", max_file_mb: 10 },
    { code: "pro", name: "Pro", max_file_mb: null },
  ],
});

export function createUploadsMock(): FeatureMock {
  let on = false;
  let maxFileBytes = 100 * MB;
  /** Pause, resume and cancel, in order: what a test reads back. */
  let changes: { id: string; action: string; by: string }[] = [];

  return {
    control: "uploads",
    setup: (body) => {
      const setup = body as UploadsSetup;
      if (setup.read !== true) {
        on = setup.on !== false;
        if (typeof setup.maxFileBytes === "number") maxFileBytes = setup.maxFileBytes;
      }
      return { ok: true, changes };
    },
    reset: () => {
      on = false;
      maxFileBytes = 100 * MB;
      changes = [];
    },
    modules: () => (on ? ["uploads"] : []),
    permissions: (user, organizationId) =>
      on && isSuper(user) && organizationId === null
        ? [{ key: "upload.storage", scope: "all" as const }]
        : [],
    route: (call, context) => {
      if (!on) return null;
      const { method, path } = call;
      if (method === "GET" && path === "/uploads/settings")
        return ok({
          chunk_size_bytes: 5 * MB,
          max_file_bytes: maxFileBytes,
          resumable_threshold_bytes: 10 * MB,
        });
      if (method === "GET" && path === "/uploads/storage") {
        if (!isSuper(context.user) || context.organizationId !== null) return forbidden();
        return ok(storage(Math.round(maxFileBytes / MB)));
      }
      const change = method === "POST" ? TUS_ID.exec(path) : null;
      if (change !== null) {
        const [, id = "", action = "pause"] = change;
        const verb = action as keyof typeof STATUS_OF;
        if (changes.some((one) => one.id === id && one.action === "cancel"))
          return refuse(404, "not_found");
        changes.push({ id, action: verb, by: context.user.email });
        return ok({ upload_id: id, status: STATUS_OF[verb], bytes_received: 0, size: null });
      }
      return null;
    },
  };
}
