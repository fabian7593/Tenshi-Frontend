import {
  MAX_OWNED,
  forbidden,
  invalid,
  ok,
  refuse,
  type CompaniesMock,
  type CompanyCall,
} from "./companies";
import type { Call, Reply } from "./platform";
import { roleOf, rolesOf } from "./roles";
import { tenancyState } from "./tenancy-state";
import { USERS } from "./users";

/**
 * The agency in the mock, answering like backend 2.1l.2: client workspaces (list, create, overview), the rules of the
 * team access, the assignments, the workspaces a person may enter, the transfer to the client and the decision of the
 * client about the agency. The rules are the real ones: the plan limit `client_workspaces` (`402`), a rule or an
 * assignment that ends access ends the sessions at once (`x-end-sessions-in`), the transfer needs a member of the
 * workspace who is not of the agency, and everything answers `404 sub_accounts_off` when the switch is off.
 * Test-only; the state lives in the companies mock and is rebuilt by its `reset`.
 */

const names = (email: string) => {
  const [first = "", ...rest] = (USERS.find((user) => user.email === email)?.name ?? "").split(
    /\s+/,
  );
  return {
    first_name: first === "" ? null : first,
    last_name: rest.join(" ") === "" ? null : rest.join(" "),
  };
};

const paged = (rows: readonly unknown[], query: URLSearchParams, info: string): Reply => {
  const size = Math.min(200, Math.max(1, Number(query.get("size") ?? 50) || 50));
  const page = Math.max(1, Number(query.get("page") ?? 1) || 1);
  return {
    status: 200,
    body: {
      status: { id: 1, message: "Success", http_code: 200 },
      data: rows.slice((page - 1) * size, page * size),
      info,
      pagination: {
        total: rows.length,
        page,
        size,
        total_pages: Math.max(1, Math.ceil(rows.length / size)),
      },
    },
  };
};

const bad = (field: string, reason: string): Reply => ({
  status: 400,
  body: {
    status: { id: 400, message: "Bad Request", http_code: 400 },
    data: { errors: [{ field, code: "invalid", params: { reason } }] },
    info: "INTERNAL-ONLY agency",
  },
});

export function createAgencyMock(companies: CompaniesMock) {
  const store = companies.store;

  /** The workspaces an agency has (a workspace given up for good is not its any more). */
  const workspacesOf = (agencyId: string) =>
    store.all().filter((company) => company.parentId === agencyId);

  const clientRow = (id: string) => {
    const company = store.company(id);
    if (company === undefined) return null;
    return {
      id: company.id,
      name: company.name,
      status: company.status,
      slug: null,
      transferred: company.transferred === true,
      collaborator_role: company.collaboratorRole ?? null,
      paused: company.paused === true,
      paused_reason: company.paused === true ? (company.pausedReason ?? "manual") : null,
      created_date: "2026-11-20T10:30:00.000Z",
    };
  };

  /** The workspaces that count against `client_workspaces`: not handed over, not paused, not closed (2.1p). */
  const counted = (agencyId: string) =>
    workspacesOf(agencyId).filter(
      (item) => item.transferred !== true && item.paused !== true && item.status !== "closed",
    );

  /** `402 client_workspaces_limit` when the plan of the agency has no free client workspace, else `null`. */
  const noRoom = (agencyId: string, planName: string): Reply | null => {
    const used = counted(agencyId).length;
    const limit = tenancyState.clientLimit;
    if (limit === null || used < limit) return null;
    return refuse(402, "client_workspaces_limit", {
      metric: "client_workspaces",
      limit,
      used,
      plan: planName.toLowerCase(),
      upgrade_available: true,
    });
  };

  /** Whether the agency pays for the workspace: `parent` billing and not handed over. */
  const covered = (id: string): boolean => {
    const company = store.company(id);
    return (
      company !== undefined &&
      (company.parentId ?? null) !== null &&
      company.billingMode === "parent" &&
      company.transferred !== true
    );
  };

  /** The sessions that end when the access of these people to these workspaces goes (`x-end-sessions-in`). */
  const endAccess = (
    entries: readonly { workspaceId: string; email: string }[],
  ): Record<string, string> =>
    entries.length === 0
      ? {}
      : {
          "x-end-sessions-in": entries.map((item) => `${item.workspaceId}|${item.email}`).join(","),
        };

  /** Who of the agency enters a workspace through a rule, as the rules stand. */
  const peopleOf = (agencyId: string, role: string) =>
    store
      .members()
      .filter(
        (item) =>
          item.organizationId === agencyId && item.role === role && item.status === "active",
      );

  return {
    covered,
    /** The count of `client_workspaces` against the plan (the workspaces the agency still covers). */
    used: (agencyId: string): number => counted(agencyId).length,
    /** The usage metric a `/me/usage` of an agency adds: `null` when it does not apply. */
    usageMetric(organizationId: string | null) {
      const company = organizationId === null ? undefined : store.company(organizationId);
      if (
        organizationId === null ||
        company === undefined ||
        !tenancyState.subAccounts ||
        (company.parentId ?? null) !== null ||
        tenancyState.billing !== "parent" ||
        tenancyState.clientLimit === null
      )
        return null;
      const used = counted(organizationId).length;
      return {
        metric: "client_workspaces",
        period: "lifetime",
        limit: tenancyState.clientLimit,
        used,
        remaining: Math.max(0, tenancyState.clientLimit - used),
        resets_at: null,
      };
    },
    /** Test control: two workspaces of Acme (the agency of the tests), made when the switch is first turned on. */
    seed(): void {
      if (workspacesOf("org-1").length > 0) return;
      store.addWorkspace("org-1", "Bella Bakery", tenancyState.billing);
      store.addWorkspace("org-1", "Casa Cafe", tenancyState.billing);
    },

    route(call: Call, who: CompanyCall): Reply | null {
      const { method, path, query, body } = call;
      const agencyRoute =
        path === "/organization/clients" ||
        path === "/organization/clients/overview" ||
        path === "/organization/agency_rules" ||
        /^\/organization\/clients\/[^/]+\/(assignments|possible_owners|transfer|pause|resume)$/.test(
          path,
        );
      const decisionRoute = path === "/organization/agency_access";
      if (!agencyRoute && !decisionRoute && path !== "/me/client_workspaces") return null;
      // Nothing of it exists when the switch is off, and the permission is not even checked
      if (!tenancyState.subAccounts) return refuse(404, "sub_accounts_off");
      if (path === "/me/client_workspaces") return myWorkspaces(call, who);
      const id = who.organizationId;
      if (id === null) return forbidden();
      const me = companies.effective(who.user, id, who.support === true);
      const holds = (permission: string): boolean => me.permissions[permission] !== undefined;
      const here = store.company(id);
      if (here === undefined) return refuse(404, "not_found");
      const inWorkspace = (here.parentId ?? null) !== null;

      if (decisionRoute) return decision(call, here, holds);
      // Inside a workspace the routes of the agency do not exist
      if (inWorkspace) return refuse(404, "not_found");
      const read = holds("organization.client_read");
      const manage = holds("organization.client_manage");
      const level = me.role.level;

      if (method === "GET" && path === "/organization/clients") {
        if (!read) return forbidden();
        const rows = workspacesOf(id)
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((item) => clientRow(item.id));
        return paged(rows, query, "The client workspaces");
      }
      if (method === "POST" && path === "/organization/clients") {
        if (!manage) return forbidden();
        const name = typeof body.name === "string" ? body.name.trim() : "";
        if (name === "") return invalid("name", "required");
        if (name.length > 150) return invalid("name", "too_long", { max: 150 });
        // Like the backend: the plan limit counts the spaces the agency still owns with both billings (parent and
        // each), except the paused ones (2.1p)
        const full = noRoom(id, here.planName);
        if (full !== null) return full;
        const created = store.addWorkspace(id, name, tenancyState.billing);
        return ok(clientRow(created.id), "Create a client workspace");
      }
      if (method === "GET" && path === "/organization/clients/overview") {
        if (!read) return forbidden();
        const all = workspacesOf(id).sort((a, b) => a.name.localeCompare(b.name));
        const items = all.map((item) => ({
          id: item.id,
          name: item.name,
          status: item.status,
          transferred: item.transferred === true,
          covered_by_agency: covered(item.id),
          members: { used: store.countMembers(item.id), limit: item.seatLimit },
          plan: covered(item.id)
            ? { code: here.planName.toLowerCase(), name: here.planName }
            : { code: item.planName.toLowerCase(), name: item.planName },
          subscription_status: covered(item.id) ? null : item.subscriptionStatus,
          paused: item.paused === true,
          paused_reason: item.paused === true ? (item.pausedReason ?? "manual") : null,
          created_date: "2026-11-20T10:30:00.000Z",
        }));
        // Each space counts once: a paused one is in `paused`, never in `active` (backend 2.1q)
        const statuses = new Map<string, number>([
          ["active", 0],
          ["paused", 0],
          ["suspended", 0],
          ["closed", 0],
        ]);
        const byPlan = new Map<string, number>();
        const planNames = new Map<string, string>();
        for (const item of items) {
          const state = item.paused && item.status === "active" ? "paused" : item.status;
          statuses.set(state, (statuses.get(state) ?? 0) + 1);
          byPlan.set(item.plan.code, (byPlan.get(item.plan.code) ?? 0) + 1);
          planNames.set(item.plan.code, item.plan.name);
        }
        const byStatus = Object.fromEntries(statuses);
        const reply = paged(items, query, "The overview");
        const data = (reply.body as { data: unknown }).data;
        (reply.body as { data: unknown }).data = {
          totals: {
            clients: items.length,
            by_status: byStatus,
            paused: items.filter((item) => item.paused).length,
            members: items.reduce((sum, item) => sum + item.members.used, 0),
            by_plan: [...byPlan.entries()].map(([plan_code, count]) => ({
              plan_code,
              plan_name: planNames.get(plan_code) ?? null,
              count,
            })),
          },
          items: data,
        };
        return reply;
      }

      if (path === "/organization/agency_rules") {
        const rows = () =>
          store
            .rules()
            .filter((item) => item.agencyId === id)
            .map((item) => ({
              agency_role: item.agencyRole,
              client_role: item.clientRole,
              scope: item.scope,
              updated_by: item.updatedBy,
              updated_date: item.updatedDate,
            }));
        if (method === "GET") return read ? ok(rows(), "The rules") : forbidden();
        if (!manage) return forbidden();
        if (method === "PUT") {
          const agencyRole = String(body.agency_role ?? "");
          const clientRole = String(body.client_role ?? "");
          const scope = body.scope === "all" ? "all" : "assigned";
          const mine = roleOf(id, agencyRole);
          const target = roleOf("ws-template", clientRole);
          if (mine === undefined) return invalid("agency_role", "not_found");
          if (target === undefined) return invalid("client_role", "not_found");
          // The owner may map the owner role; everybody else, only roles below their own
          if (
            mine.level >= level &&
            !(me.role.system_key === "owner" && mine.systemKey === "owner")
          )
            return refuse(403, "forbidden_level");
          if (!target.assignable || target.systemKey === "owner" || target.level >= level)
            return refuse(403, "forbidden_level");
          const others = store
            .rules()
            .filter((item) => !(item.agencyId === id && item.agencyRole === agencyRole));
          store.setRules([
            ...others,
            {
              agencyId: id,
              agencyRole,
              clientRole,
              scope,
              updatedBy: who.user.email,
              updatedDate: new Date().toISOString(),
            },
          ]);
          return {
            ...ok(rows(), "Set the rule of a role"),
            headers: endAccess(
              peopleOf(id, agencyRole).flatMap((member) =>
                workspacesOf(id).map((item) => ({ workspaceId: item.id, email: member.email })),
              ),
            ),
          };
        }
        if (method === "DELETE") {
          const agencyRole = query.get("agency_role") ?? "";
          if (!store.rules().some((item) => item.agencyId === id && item.agencyRole === agencyRole))
            return refuse(404, "not_found");
          store.setRules(
            store
              .rules()
              .filter((item) => !(item.agencyId === id && item.agencyRole === agencyRole)),
          );
          return {
            ...ok(rows(), "Remove the rule of a role"),
            headers: endAccess(
              peopleOf(id, agencyRole).flatMap((member) =>
                workspacesOf(id).map((item) => ({ workspaceId: item.id, email: member.email })),
              ),
            ),
          };
        }
      }

      const assignments = /^\/organization\/clients\/([^/]+)\/assignments$/.exec(path);
      if (assignments !== null) {
        const workspace = workspacesOf(id).find((item) => item.id === assignments[1]);
        if (workspace === undefined) return refuse(404, "not_found");
        const rows = () =>
          store
            .assignments()
            .filter((item) => item.workspaceId === workspace.id)
            .map((item) => ({
              user_id: item.email,
              ...names(item.email),
              email: item.email,
              assigned_by: item.assignedBy,
              created_date: item.createdDate,
            }));
        if (method === "GET") return read ? paged(rows(), query, "The assignments") : forbidden();
        if (!manage) return forbidden();
        if (method === "POST") {
          const email = String(body.user_id ?? "");
          const member = store
            .members()
            .find(
              (item) =>
                item.organizationId === id && item.email === email && item.status === "active",
            );
          if (member === undefined) return invalid("user_id", "not_found");
          if (email === who.user.email) return refuse(403, "forbidden_level");
          if ((roleOf(id, member.role)?.level ?? 0) >= level) return refuse(403, "forbidden_level");
          if (
            !store
              .assignments()
              .some((item) => item.email === email && item.workspaceId === workspace.id)
          )
            store.setAssignments([
              ...store.assignments(),
              {
                email,
                workspaceId: workspace.id,
                assignedBy: who.user.email,
                createdDate: new Date().toISOString(),
              },
            ]);
          return paged(rows(), query, "Assign a person");
        }
        if (method === "DELETE") {
          const email = query.get("user_id") ?? "";
          if (
            !store
              .assignments()
              .some((item) => item.email === email && item.workspaceId === workspace.id)
          )
            return refuse(404, "not_found");
          store.setAssignments(
            store
              .assignments()
              .filter((item) => !(item.email === email && item.workspaceId === workspace.id)),
          );
          return {
            ...paged(rows(), query, "Remove an assignment"),
            headers: endAccess([{ workspaceId: workspace.id, email }]),
          };
        }
      }

      // 2.1p: the agency pauses a workspace (nobody enters, it stops counting, nothing is deleted) or resumes it
      const pausing = /^\/organization\/clients\/([^/]+)\/(pause|resume)$/.exec(path);
      if (pausing !== null && method === "POST") {
        if (!manage) return forbidden();
        const workspace = workspacesOf(id).find((item) => item.id === pausing[1]);
        if (workspace === undefined || workspace.status === "closed")
          return refuse(404, "not_found");
        if (workspace.transferred === true) return refuse(409, "client_already_transferred");
        if (pausing[2] === "pause") {
          if (workspace.paused === true) return refuse(409, "workspace_paused");
          workspace.paused = true;
          workspace.pausedReason = "manual";
          // Every session inside ends; a refresh says why
          return {
            ...ok(clientRow(workspace.id), "Pause a client workspace"),
            headers: { "x-end-sessions-in": workspace.id, "x-end-reason": "workspace_paused" },
          };
        }
        if (workspace.paused !== true) return refuse(409, "workspace_not_paused");
        const full = noRoom(id, here.planName);
        if (full !== null) return full;
        workspace.paused = false;
        workspace.pausedReason = null;
        return ok(clientRow(workspace.id), "Resume a client workspace");
      }

      const owners = /^\/organization\/clients\/([^/]+)\/possible_owners$/.exec(path);
      if (owners !== null && method === "GET") {
        if (!holds("organization.client_transfer")) return forbidden();
        const workspace = workspacesOf(id).find((item) => item.id === owners[1]);
        if (workspace === undefined) return refuse(404, "not_found");
        if (workspace.transferred === true) return refuse(409, "client_already_transferred");
        const active = store.members().filter((item) => item.status === "active");
        const team = active.filter((item) => item.organizationId === id).map((item) => item.email);
        const rows = active
          .filter((item) => item.organizationId === workspace.id && !team.includes(item.email))
          .map((item) => ({ user_id: item.email, ...names(item.email), email: item.email }));
        return paged(rows, query, "The people it can be handed over to");
      }

      const transfer = /^\/organization\/clients\/([^/]+)\/transfer$/.exec(path);
      if (transfer !== null && method === "POST") {
        if (!holds("organization.client_transfer")) return forbidden();
        const workspace = workspacesOf(id).find((item) => item.id === transfer[1]);
        if (workspace === undefined) return refuse(404, "not_found");
        if (workspace.transferred === true) return refuse(409, "client_already_transferred");
        const field = typeof body.email === "string" ? "email" : "user_id";
        const who2 = String(body.email ?? body.user_id ?? "")
          .trim()
          .toLowerCase();
        if (who2 === "") return invalid(field, "required");
        if (typeof body.confirm !== "string" || body.confirm !== workspace.name)
          return invalid("confirm", "invalid");
        const inAgency = store
          .members()
          .some(
            (item) => item.organizationId === id && item.email === who2 && item.status === "active",
          );
        if (inAgency) return bad(field, "agency_member");
        const row = store
          .members()
          .find(
            (item) =>
              item.organizationId === workspace.id &&
              item.email === who2 &&
              item.status === "active",
          );
        if (row === undefined) return bad(field, "not_a_member");
        const owned = store
          .members()
          .filter((item) => item.email === who2 && item.role === "owner").length;
        if (owned >= MAX_OWNED) return refuse(409, "organization_limit");
        row.role = "owner";
        workspace.transferred = true;
        workspace.transferredAt = new Date().toISOString();
        workspace.collaboratorRole = null;
        // 2.1p: handing a paused workspace over resumes it (the client gets an active company)
        workspace.paused = false;
        workspace.pausedReason = null;
        const entries = store
          .members()
          .filter((item) => item.organizationId === id && item.status === "active")
          .map((item) => ({ workspaceId: workspace.id, email: item.email }));
        return {
          ...ok(clientRow(workspace.id), "Hand a client workspace over"),
          headers: endAccess(entries),
        };
      }
      return null;
    },
  };

  /** `GET /me/client_workspaces`: what the person may enter through the agencies they belong to. */
  function myWorkspaces(call: Call, who: CompanyCall): Reply {
    const rows = store
      .all()
      .filter((item) => (item.parentId ?? null) !== null && item.status !== "closed")
      .flatMap((item) => {
        const role = companies.accessRole(who.user.email, item.id);
        const agencyId = item.parentId as string;
        const mine = store
          .members()
          .find(
            (member) =>
              member.organizationId === agencyId &&
              member.email === who.user.email &&
              member.status === "active",
          );
        if (role === null || mine === undefined || item.status === "closed") return [];
        return [
          {
            id: item.id,
            name: item.name,
            status: item.status,
            agency_id: agencyId,
            agency_name: store.company(agencyId)?.name ?? "",
            agency_role: mine.role,
            client_role: role,
            // 2.1p: listed, but entering it answers `409 workspace_paused`
            paused: item.paused === true,
          },
        ];
      })
      .sort((a, b) => a.name.localeCompare(b.name));
    return paged(rows, call.query, "The client workspaces you may enter");
  }

  /** The client side: what the agency that handed the workspace over may do in it. */
  function decision(
    call: Call,
    here: NonNullable<ReturnType<typeof store.company>>,
    holds: (permission: string) => boolean,
  ): Reply {
    const { method, body } = call;
    if ((here.parentId ?? null) === null || here.transferred !== true)
      return refuse(404, "not_found");
    if (!holds("organization.transfer")) return forbidden();
    const agency = store.company(here.parentId as string);
    const read = () => ({
      agency_name: agency?.name ?? "",
      state:
        here.collaboratorRole === null || here.collaboratorRole === undefined
          ? "pending"
          : "collaborator",
      collaborator_role: here.collaboratorRole ?? null,
      transferred_at: here.transferredAt ?? new Date().toISOString(),
    });
    if (method === "GET") return ok(read(), "The agency of the workspace");
    if (method === "PUT") {
      const code = String(body.role_code ?? "");
      const role = rolesOf(here.id).find((item) => item.code === code);
      if (role === undefined) return invalid("role_code", "not_found");
      if (role.systemKey === "owner" || !role.assignable) return refuse(403, "forbidden_level");
      here.collaboratorRole = code;
      return ok(read(), "Keep the agency as a collaborator");
    }
    if (method === "DELETE") {
      const agencyId = here.parentId as string;
      store.setAssignments(store.assignments().filter((item) => item.workspaceId !== here.id));
      here.parentId = null;
      here.collaboratorRole = null;
      return {
        ...ok({ left: true }, "The agency leaves"),
        headers: endAccess(
          store
            .members()
            .filter((item) => item.organizationId === agencyId)
            .map((item) => ({ workspaceId: here.id, email: item.email })),
        ),
      };
    }
    return refuse(404, "not_found");
  }
}

export type AgencyMock = ReturnType<typeof createAgencyMock>;
