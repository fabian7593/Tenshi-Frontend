import { randomUUID } from "node:crypto";
import {
  envelope,
  forbidden,
  invalid,
  ok,
  refuse,
  type CompaniesMock,
  type CompanyCall,
  type Invitation,
  type Member,
} from "./companies";
import type { Call, Reply } from "./platform";
import { routeRoles } from "./company-roles";
import { MEMBER, OWNER, roleOf, rolesOf } from "./roles";
import { USERS } from "./users";

/**
 * The people of the company in the mock, answering like backend 2.1j: members (list, change role, remove, hand over),
 * the roles a person may see, invitations (list, invite, cancel, send again), and the seats of `/me/usage`. The rules
 * are the real ones: nobody acts on a role at their level or above (those answer `404` as if they were not there),
 * nobody gives a role they cannot, and the plan limit counts members plus pending invitations (`402 seats_limit`).
 */

const INVITATION_TTL_MS = 72 * 3_600_000;
const MAX_RESENDS = 3;

/** First and last name of an account: the first word, and the rest. */
const splitName = (full: string): { first: string; last: string } => {
  const [first = "", ...rest] = full.trim().split(/\s+/);
  return { first, last: rest.join(" ") };
};

/** What the backend takes from the account of a member: names and email, all `null` when the account is gone. */
const accountOf = (member: Member) => {
  if (member.deleted === true) return { first_name: null, last_name: null, email: null };
  if (member.firstName !== undefined) {
    return {
      first_name: member.firstName,
      last_name: member.lastName ?? null,
      email: member.email,
    };
  }
  const user = USERS.find((item) => item.email === member.email);
  const names = splitName(user?.name ?? "");
  return {
    first_name: names.first === "" ? null : names.first,
    last_name: names.last === "" ? null : names.last,
    email: member.email,
  };
};

const paged = (
  rows: readonly unknown[],
  query: URLSearchParams,
  extra: Record<string, unknown>,
) => {
  const size = Math.min(200, Math.max(1, Number(query.get("size") ?? 50) || 50));
  const page = Math.max(1, Number(query.get("page") ?? 1) || 1);
  return {
    status: 200,
    body: {
      ...envelope(200, "Success", rows.slice((page - 1) * size, page * size), "The list"),
      pagination: {
        total: rows.length,
        page,
        size,
        total_pages: Math.max(1, Math.ceil(rows.length / size)),
        ...extra,
      },
    },
  } satisfies Reply;
};

/** `held`: the seats a company has by its subscription (a plan paid per person, or a gift), or `null`: the plan says. */
export function createMembersMock(
  companies: CompaniesMock,
  held: (organizationId: string) => { perSeat: boolean; quantity: number } | null = () => null,
) {
  const store = companies.store;
  /** How many people fit in a company (`null`: no cap). */
  const limitOf = (organizationId: string): number | null =>
    held(organizationId)?.quantity ?? store.company(organizationId)?.seatLimit ?? null;

  const memberRow = (member: Member) => ({
    id: member.id,
    organization_id: member.organizationId,
    user_id: member.email,
    ...accountOf(member),
    role_code: member.role,
    status: member.status,
    // 2.1p: why a member is suspended (`plan_limit`: the plan shrank; null: a person did it)
    suspended_reason: member.status === "suspended" ? (member.suspendedReason ?? null) : null,
    added_by: null,
    last_used_at: null,
    created_date: member.createdDate,
    updated_date: member.createdDate,
  });

  const invitationRow = (item: Invitation) => {
    const status = store.statusOf(item);
    return {
      id: item.id,
      organization_id: item.organizationId,
      email: item.email,
      role_code: item.roleCode,
      status,
      expires_at: item.expiresAt,
      can_resend: status === "pending" || status === "expired",
      resend_count: item.resendCount ?? 0,
      last_sent_at: item.createdDate ?? null,
      invited_by: item.invitedByEmail ?? null,
      invited_by_name: item.invitedBy === "" ? null : item.invitedBy,
      accepted_by: item.acceptedBy ?? null,
      accepted_date: item.used ? item.expiresAt : null,
      revoked_date: item.canceled === true ? item.expiresAt : null,
      created_date: item.createdDate ?? "2026-11-20T10:30:00.000Z",
    };
  };

  const pendingOf = (organizationId: string) =>
    store
      .invitations()
      .filter(
        (item) => item.organizationId === organizationId && store.statusOf(item) === "pending",
      );

  /** `402 seats_limit` when the company has no free seat (members plus pending invitations), else `null`. */
  const noSeat = (organizationId: string): Reply | null => {
    const company = store.company(organizationId);
    const limit = limitOf(organizationId);
    if (company === undefined || limit === null) return null;
    const members = store.countMembers(organizationId);
    const invitations = pendingOf(organizationId).length;
    if (members + invitations < limit) return null;
    return refuse(402, "seats_limit", {
      metric: "members",
      limit,
      used: members + invitations,
      members,
      invitations,
      plan: company.planName.toLowerCase(),
      upgrade_available: false,
      // 2.1r: the way out is to buy more seats, not another plan
      per_seat: held(organizationId)?.perSeat === true,
    });
  };

  return {
    route(call: Call, who: CompanyCall & { origin: string }): Reply | null {
      const { method, path, query, body } = call;
      const organizationId = who.organizationId;
      const isMine = /^\/(organization_member|organization_invitation|organization_role)\//.test(
        path,
      );
      if (!isMine && path !== "/me/usage") return null;
      if (organizationId === null || store.active(organizationId) === undefined) {
        return path === "/me/usage" ? ok({ plan: "none", metrics: [] }) : forbidden();
      }
      const me = store
        .members()
        .find(
          (item) =>
            item.organizationId === organizationId &&
            item.email === who.user.email &&
            item.status === "active",
        );
      const myRole = me === undefined ? undefined : roleOf(organizationId, me.role);
      const permissions = companies.effective(
        who.user,
        organizationId,
        who.support === true,
      ).permissions;
      const allowed = (key: string) => permissions[key] !== undefined;
      const level = myRole?.level ?? (who.support === true ? OWNER.level : 0);
      const company = store.company(organizationId);

      if (method === "GET" && path === "/me/usage") {
        if (company === undefined) return ok({ plan: "none", metrics: [] });
        const used = store.countMembers(organizationId) + pendingOf(organizationId).length;
        const limit = limitOf(organizationId);
        return ok({
          plan: company.planName.toLowerCase(),
          metrics: [
            {
              metric: "members",
              period: "lifetime",
              limit,
              used,
              remaining: limit === null ? null : Math.max(0, limit - used),
              resets_at: null,
            },
          ],
        });
      }

      if (path.startsWith("/organization_role/")) {
        return routeRoles(call, {
          organizationId,
          level,
          roleCode: myRole?.code ?? null,
          permissions,
          holders: (code) =>
            store
              .members()
              .filter(
                (item) =>
                  item.organizationId === organizationId &&
                  item.status === "active" &&
                  item.role === code,
              ).length,
          waiting: (code) =>
            pendingOf(organizationId).filter((item) => item.roleCode === code).length,
        });
      }

      if (method === "GET" && path === "/organization_member/get_all") {
        if (!allowed("organization.member_read")) return forbidden();
        // Like the backend: `q` looks in first name, last name and email (each on its own); without `status` only the
        // active and suspended people are listed (the total counts only them); `name` orders by first, then last name
        const q = (query.get("q") ?? "").trim().toLowerCase();
        const status = query.get("status") ?? "";
        const roleCode = query.get("role_code") ?? "";
        const created = query.get("created_date") ?? "";
        const sort = query.get("sort") ?? "id";
        const direction = query.get("order") === "desc" ? -1 : 1;
        const rows = store
          .members()
          .filter((item) => item.organizationId === organizationId)
          .filter((item) => (status === "" ? item.status !== "removed" : item.status === status))
          .map(memberRow)
          .filter(
            (row) =>
              q === "" ||
              [row.first_name, row.last_name, row.email].some(
                (part) => part !== null && part.toLowerCase().includes(q),
              ),
          )
          .filter((row) => roleCode === "" || row.role_code === roleCode)
          .filter((row) => created === "" || row.created_date.startsWith(created));
        const key = (row: ReturnType<typeof memberRow>): string => {
          const values: Record<string, string> = {
            id: String(row.id).padStart(8, "0"),
            user_id: row.user_id,
            role_code: row.role_code,
            status: row.status,
            created_date: row.created_date,
            name: `${row.first_name ?? ""} ${row.last_name ?? ""}`.trim().toLowerCase(),
            email: (row.email ?? "").toLowerCase(),
          };
          return values[sort] ?? values.id ?? "";
        };
        // Ties break by id so a page is stable
        rows.sort(
          (a, b) =>
            direction * key(a).localeCompare(key(b)) ||
            String(a.id).padStart(8, "0").localeCompare(String(b.id).padStart(8, "0")),
        );
        return paged(rows, query, {});
      }

      /** The membership an id points to, when the person may act on it: below their level (else it "does not exist"). */
      const target = (): Member | Reply => {
        const found = store
          .members()
          .find(
            (item) =>
              String(item.id) === (query.get("id") ?? "") &&
              item.organizationId === organizationId &&
              item.status !== "removed",
          );
        if (found === undefined) return refuse(404, "not_found");
        if (found === me) return refuse(403, "self_change");
        const role = roleOf(organizationId, found.role);
        if (role === undefined || role.level >= level) return refuse(404, "not_found");
        return found;
      };
      const isReply = (value: Member | Reply): value is Reply =>
        "status" in value && "body" in value;
      /** The role of the request when the person may give it: it exists, the company gives it, and it is below them. */
      const grantable = (code: unknown, ceiling: number) => {
        if (typeof code !== "string") return refuse(400, "unknown_role");
        const role = roleOf(organizationId, code);
        if (role === undefined) return refuse(400, "unknown_role");
        if (!role.assignable) return refuse(403, "not_assignable");
        if (role.level >= ceiling) return refuse(403, "forbidden_level");
        return role;
      };

      if (method === "PUT" && path === "/organization_member/edit") {
        if (!allowed("organization.member_manage")) return forbidden();
        const found = target();
        if (isReply(found)) return found;
        if (body.role_code === undefined && body.status === undefined)
          return invalid("role_code", "required");
        // 2.1p: the state by hand (`active` or `suspended`); a state set here clears `suspended_reason`
        if (body.status !== undefined) {
          if (body.status !== "active" && body.status !== "suspended")
            return invalid("status", "invalid");
          // Back to active takes a seat again
          if (body.status === "active" && found.status === "suspended") {
            const full = noSeat(organizationId);
            if (full !== null) return full;
          }
          found.status = body.status;
          found.suspendedReason = null;
        }
        if (body.role_code !== undefined) {
          const role = grantable(body.role_code, level);
          if ("status" in role) return role;
          found.role = role.code;
        }
        return {
          ...ok(memberRow(found), "Change a member"),
          headers: { "x-end-sessions-in": `${organizationId}|${found.email}` },
        };
      }

      if (method === "DELETE" && path === "/organization_member/delete") {
        if (!allowed("organization.member_manage")) return forbidden();
        const own = me !== undefined && String(me.id) === (query.get("id") ?? "");
        if (own && myRole?.code === OWNER.code) return refuse(409, "last_owner");
        const found = target();
        if (isReply(found)) return found;
        found.status = "removed";
        return {
          ...ok(memberRow(found), "Remove a member"),
          headers: { "x-end-sessions-in": `${organizationId}|${found.email}` },
        };
      }

      const transfer = /^\/organization_member\/([^/]+)\/transfer_ownership$/.exec(path);
      if (method === "POST" && transfer !== null) {
        if (!allowed("organization.transfer") || me === undefined) return forbidden();
        const next = store
          .members()
          .find(
            (item) =>
              String(item.id) === transfer[1] &&
              item.organizationId === organizationId &&
              item.status === "active",
          );
        if (next === undefined || next === me) return refuse(404, "not_found");
        // Without a choice: the administrator role when the company has it, else a member
        const fallback = rolesOf(organizationId).find(
          (role) => role.code === "admin" && role.assignable,
        );
        const chosen =
          body.previous_owner_role === undefined
            ? (fallback ?? MEMBER)
            : grantable(body.previous_owner_role, OWNER.level);
        if ("status" in chosen) return chosen;
        next.role = OWNER.code;
        me.role = chosen.code;
        return {
          ...ok(memberRow(next), "Hand over the company"),
          headers: {
            "x-end-sessions-in": `${organizationId}|${me.email},${organizationId}|${next.email}`,
          },
        };
      }

      // The invitations of the company
      if (method === "GET" && path === "/organization_invitation/get_all") {
        if (!allowed("organization.invite")) return forbidden();
        const q = (query.get("q") ?? "").toLowerCase();
        const status = query.get("status") ?? "";
        const sort = query.get("sort") ?? "created_date";
        const direction = query.get("order") === "asc" ? 1 : -1;
        const rows = store
          .invitations()
          .filter((item) => item.organizationId === organizationId)
          .map(invitationRow)
          .filter((row) => q === "" || row.email.toLowerCase().includes(q))
          .filter((row) => status === "" || row.status === status);
        const key = (row: ReturnType<typeof invitationRow>): string => {
          const values: Record<string, string> = {
            email: row.email,
            role_code: row.role_code,
            status: row.status,
            expires_at: row.expires_at,
            created_date: `${row.created_date}-${String(row.id).padStart(6, "0")}`,
          };
          return values[sort] ?? row.created_date;
        };
        rows.sort((a, b) => direction * key(a).localeCompare(key(b)));
        return paged(rows, query, {});
      }

      /** The answer of an invitation made or sent again: the link is shown only now. */
      const delivery = (item: Invitation, sendEmail: boolean): Reply => {
        const token = `inv-${randomUUID()}`;
        item.token = token;
        return ok(
          {
            ...invitationRow(item),
            token,
            accept_url: `${who.origin}/accept-invitation/${token}`,
            email_sent: sendEmail,
          },
          "The invitation",
        );
      };

      if (method === "POST" && path === "/organization_invitation/add") {
        if (!allowed("organization.invite")) return forbidden();
        const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
        if (email === "") return invalid("email", "required");
        if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(email)) return invalid("email", "invalid");
        const role = grantable(body.role_code ?? "member", level);
        if ("status" in role) return role;
        const already = store
          .members()
          .some(
            (item) =>
              item.organizationId === organizationId &&
              item.status === "active" &&
              item.email === email,
          );
        if (already) return refuse(409, "already_member");
        if (pendingOf(organizationId).some((item) => item.email === email))
          return invalid("email", "duplicate");
        const full = noSeat(organizationId);
        if (full !== null) return full;
        const item: Invitation = {
          id: Math.max(0, ...store.invitations().map((entry) => entry.id)) + 1,
          token: "",
          email,
          organizationId,
          roleCode: role.code,
          roleName: role.name,
          invitedBy: who.user.name,
          invitedByEmail: who.user.email,
          expiresAt: new Date(Date.now() + INVITATION_TTL_MS).toISOString(),
          createdDate: new Date().toISOString(),
          resendCount: 0,
          used: false,
        };
        store.invitations().push(item);
        return delivery(item, body.send_email !== false);
      }

      const invitationOf = (id: string | null): Invitation | undefined =>
        store
          .invitations()
          .find((item) => String(item.id) === id && item.organizationId === organizationId);

      if (method === "DELETE" && path === "/organization_invitation/delete") {
        if (!allowed("organization.invite")) return forbidden();
        const item = invitationOf(query.get("id"));
        if (item === undefined) return refuse(404, "not_found");
        if (item.used) return refuse(409, "invitation_used");
        if (item.canceled === true) return refuse(409, "invitation_revoked");
        item.canceled = true;
        return ok(invitationRow(item), "Cancel a pending invitation");
      }

      const resend = /^\/organization_invitation\/([^/]+)\/resend$/.exec(path);
      if (method === "POST" && resend !== null) {
        if (!allowed("organization.invite")) return forbidden();
        const item = invitationOf(resend[1] ?? null);
        if (item === undefined) return refuse(404, "not_found");
        if (item.used) return refuse(409, "invitation_used");
        if (item.canceled === true) return refuse(409, "invitation_revoked");
        if ((item.resendCount ?? 0) >= MAX_RESENDS) return refuse(409, "resend_limit");
        // An expired invitation takes its seat again
        if (store.statusOf(item) === "expired") {
          const full = noSeat(organizationId);
          if (full !== null) return full;
        }
        item.expiresAt = new Date(Date.now() + INVITATION_TTL_MS).toISOString();
        item.resendCount = (item.resendCount ?? 0) + 1;
        return delivery(item, body.send_email !== false);
      }

      return null;
    },
  };
}
