import { randomUUID } from "node:crypto";
import type { Call, Reply } from "./platform";
import { effectiveOf, resetRoles, roleOf } from "./roles";
import { tenancyState } from "./tenancy-state";
import { roleNameIn } from "./texts";
import { USERS, type MockUser } from "./users";

/**
 * The companies of the mock backend, answering like Tenshi 2.1j: create, rename, close (preview, schedule, undo),
 * leave, join with an invitation, the list of the platform and the limits. Test-only; the state is rebuilt by `reset`.
 * The `info` of every answer is on purpose a text that must never reach a screen.
 */

/** The most companies an account may own (`TENANCY.MAX_OWNED_ORGANIZATIONS`). */
export const MAX_OWNED = 2;
/** The token of the invitation of Ivan, as the web gets it in the link of the email. */
export const INVITATION = {
  token: "inv-good-token-abcdefghijkl",
  email: "ivan.invited@example.com",
  organizationId: "org-1",
};
/** The invitation of Wes, whose email is not proven: his list is empty and only the link (the token) lets him in. */
export const UNPROVEN_INVITATION = {
  token: "inv-unproven-token-abcdefghij",
  email: "wes.waiting@example.com",
  organizationId: "org-1",
};
/** The `info` of the refusals: developer text, never shown (the tests look for it on the screen). */
export const HIDDEN_INFO = "INTERNAL-ONLY uq_organizations_name violated";

interface Company {
  id: string;
  name: string;
  /** As the backend: a scheduled closing keeps the company `active` and sets `closesAt` (`closing_at`). */
  status: "active" | "suspended" | "closed";
  closesAt: string | null;
  suspendedAt: string | null;
  suspendedReason: string | null;
  planName: string;
  subscriptionStatus: string | null;
  /** Last day already paid; the closing waits for it. */
  paidUntil: string | null;
  /** The plan limit `members` (active members plus pending invitations); `null`: no cap. */
  seatLimit: number | null;
  /** A client workspace belongs to an agency (`parent_id`); `null` for every other company. */
  parentId?: string | null;
  /** Who pays a client workspace; fixed when it is made (`billing_mode`). */
  billingMode?: "parent" | "each";
  /** The agency handed the workspace over to its client. */
  transferred?: boolean;
  transferredAt?: string | null;
  /** After a transfer: the role the agency keeps as a collaborator; `null` while the client has not decided. */
  collaboratorRole?: string | null;
  /** 2.1p: a client workspace its agency paused (nobody enters it), and why. */
  paused?: boolean;
  pausedReason?: "plan_limit" | "manual" | null;
}
/** A rule of the team access of an agency: its role `agencyRole` enters the workspaces with the role `clientRole`. */
export interface AgencyRule {
  agencyId: string;
  agencyRole: string;
  clientRole: string;
  scope: "all" | "assigned";
  updatedBy: string | null;
  updatedDate: string;
}
export interface Assignment {
  email: string;
  workspaceId: string;
  assignedBy: string | null;
  createdDate: string;
}
export interface Invitation {
  id: number;
  token: string;
  email: string;
  organizationId: string;
  roleCode: string;
  roleName: string;
  invitedBy: string;
  expiresAt: string;
  used: boolean;
  /** Who accepted it (an email), once used. */
  acceptedBy?: string;
  canceled?: boolean;
  resendCount?: number;
  createdDate?: string;
  /** The email of whoever invited (the name shows in `invitedBy`). */
  invitedByEmail?: string;
  /** The company has no free seat: accepting answers `402 seats_limit`. */
  noSeats?: boolean;
}
export interface Member {
  id: number;
  email: string;
  organizationId: string;
  role: string;
  status: "active" | "suspended" | "removed";
  /** 2.1p: `plan_limit` when the plan of the company shrank (it comes back by itself); `null` otherwise. */
  suspendedReason?: string | null;
  createdDate: string;
  /** Names for a member that is not one of the mock users (the list shows the ones of the account). */
  firstName?: string;
  lastName?: string;
  /** The account is gone: the row comes with no names and no email, as in the backend. */
  deleted?: boolean;
}

const SEED_COMPANIES: Record<
  string,
  Omit<Company, "id" | "name" | "status" | "closesAt" | "suspendedAt" | "suspendedReason">
> = {
  "org-1": {
    planName: "Pro",
    subscriptionStatus: "active",
    paidUntil: "2027-02-28T23:59:59.000Z",
    seatLimit: 8,
  },
  "org-2": { planName: "Free", subscriptionStatus: null, paidUntil: null, seatLimit: 3 },
  "org-3": { planName: "Free", subscriptionStatus: null, paidUntil: null, seatLimit: null },
  "org-5": {
    planName: "Pro",
    subscriptionStatus: "active",
    paidUntil: "2027-01-31T23:59:59.000Z",
    seatLimit: null,
  },
};

export const envelope = (status: number, message: string, data: unknown, info: string | null) => ({
  status: { id: status === 200 ? 1 : status, message, http_code: status },
  data,
  info,
});
export const ok = (data: unknown, info = "Success"): Reply => ({
  status: 200,
  body: envelope(200, "Success", data, info),
});
const STATUS_TEXT: Record<number, string> = {
  400: "Bad Request",
  402: "Payment Required",
  403: "Forbidden",
  404: "Not Found",
  409: "Conflict",
};
export const refuse = (
  status: number,
  reason: string,
  extra: Record<string, unknown> = {},
): Reply => ({
  status,
  body: envelope(status, STATUS_TEXT[status] ?? "Bad Request", { reason, ...extra }, HIDDEN_INFO),
});
export const invalid = (field: string, code: string, params?: Record<string, number>): Reply => ({
  status: 400,
  body: envelope(
    400,
    "Bad Request",
    { errors: [{ field, code, ...(params === undefined ? {} : { params }) }] },
    HIDDEN_INFO,
  ),
});
export const forbidden = (): Reply => ({
  status: 403,
  body: envelope(403, "Forbidden", null, HIDDEN_INFO),
});

export interface CompanyCall {
  user: MockUser;
  /** The company the session works in. */
  organizationId: string | null;
  /** The session is a support visit of the platform (it has the permissions of the owner, and no membership). */
  support?: boolean;
}

export function createCompaniesMock() {
  let companies = new Map<string, Company>();
  let members: Member[] = [];
  let invitations: Invitation[] = [];
  let rules: AgencyRule[] = [];
  let assignments: Assignment[] = [];
  let nextMemberId = 1;
  const addMember = (email: string, organizationId: string, role: string): Member => {
    const member: Member = {
      id: nextMemberId,
      email,
      organizationId,
      role,
      status: "active",
      createdDate: "2026-11-20T10:30:00.000Z",
    };
    nextMemberId += 1;
    members.push(member);
    return member;
  };

  const reset = () => {
    resetRoles();
    companies = new Map();
    members = [];
    rules = [];
    assignments = [];
    nextMemberId = 1;
    invitations = [
      {
        id: 12,
        token: INVITATION.token,
        email: INVITATION.email,
        organizationId: INVITATION.organizationId,
        roleCode: "member",
        roleName: "Member",
        invitedBy: "Olga Owner",
        expiresAt: "2027-02-10T10:30:00.000Z",
        used: false,
      },
      {
        id: 13,
        token: "inv-full-token-abcdefghijklmn",
        email: INVITATION.email,
        organizationId: "org-3",
        roleCode: "member",
        roleName: "",
        invitedBy: "Omar Owner",
        expiresAt: "2027-02-12T10:30:00.000Z",
        used: false,
        noSeats: true,
      },
      {
        id: 14,
        token: UNPROVEN_INVITATION.token,
        email: UNPROVEN_INVITATION.email,
        organizationId: UNPROVEN_INVITATION.organizationId,
        roleCode: "member",
        roleName: "Member",
        invitedBy: "Olga Owner",
        expiresAt: "2027-02-10T10:30:00.000Z",
        used: false,
      },
      // History of Acme: one accepted, one expired and one canceled (they hold no seat)
      {
        id: 15,
        token: "inv-accepted-token-abcdefghijk",
        email: "sol.support@example.com",
        organizationId: "org-1",
        roleCode: "support",
        roleName: "Support",
        invitedBy: "Olga Owner",
        expiresAt: "2026-11-25T10:30:00.000Z",
        used: true,
        acceptedBy: "sol.support@example.com",
      },
      {
        id: 16,
        token: "inv-expired-token-abcdefghijkl",
        email: "late.reply@example.com",
        organizationId: "org-1",
        roleCode: "member",
        roleName: "Member",
        invitedBy: "Olga Owner",
        expiresAt: "2026-11-01T10:30:00.000Z",
        used: false,
      },
      {
        id: 17,
        token: "inv-canceled-token-abcdefghijk",
        email: "changed.mind@example.com",
        organizationId: "org-1",
        roleCode: "member",
        roleName: "Member",
        invitedBy: "Olga Owner",
        expiresAt: "2027-02-10T10:30:00.000Z",
        used: false,
        canceled: true,
      },
    ].map((item) => ({
      createdDate: "2026-11-20T10:30:00.000Z",
      invitedByEmail:
        item.invitedBy === "Omar Owner" ? "omar.owner@example.com" : "olga.owner@example.com",
      ...item,
    }));
    const names: Record<string, string> = {};
    for (const user of USERS) {
      for (const item of user.organizations) {
        names[item.id] = item.name;
        addMember(user.email, item.id, item.role);
      }
    }
    for (const [id, name] of Object.entries(names)) {
      companies.set(id, {
        id,
        name,
        status: "active",
        closesAt: null,
        suspendedAt: null,
        suspendedReason: null,
        ...(SEED_COMPANIES[id] ?? {
          planName: "Free",
          subscriptionStatus: null,
          paidUntil: null,
          seatLimit: null,
        }),
      });
    }
  };
  reset();

  const active = (id: string): Company | undefined => {
    const company = companies.get(id);
    return company === undefined || company.status === "closed" ? undefined : company;
  };
  const membershipsOf = (email: string) =>
    members.filter(
      (member) =>
        member.email === email &&
        member.status === "active" &&
        active(member.organizationId) !== undefined,
    );
  /** The companies a person can work in: a suspended one is listed but cannot be entered. */
  const enterableOf = (email: string) =>
    membershipsOf(email).filter(
      (member) =>
        companies.get(member.organizationId)?.status === "active" &&
        companies.get(member.organizationId)?.paused !== true,
    );
  const ownedBy = (email: string) =>
    membershipsOf(email).filter((member) => member.role === "owner").length;
  const isSuper = (user: MockUser) => user.role.system_key === "super_admin";

  /** `can_create_organization` of `/me/context`. */
  const canCreate = (user: MockUser): boolean => {
    if (user.tenancy !== "multi") return false;
    if (user.canCreateCompany === false) return false;
    return isSuper(user) || ownedBy(user.email) < MAX_OWNED;
  };

  /** `create_organization_denied` of `/me/context`: why `can_create_organization` is false. */
  const createDenied = (user: MockUser): "organization_limit" | "creation_not_allowed" | null => {
    if (canCreate(user)) return null;
    if (user.tenancy !== "multi" || user.canCreateCompany === false) return "creation_not_allowed";
    return "organization_limit";
  };

  /** pending, accepted, canceled or expired (worked out from the date, as the backend does). */
  const statusOf = (item: Invitation): "pending" | "accepted" | "canceled" | "expired" => {
    if (item.used) return "accepted";
    if (item.canceled === true) return "canceled";
    return Date.parse(item.expiresAt) <= Date.now() ? "expired" : "pending";
  };

  /** The invitations waiting for the email of the account: none when the email is not proven (as the backend). */
  const pendingFor = (user: MockUser): Invitation[] =>
    user.tenancy === "multi" && user.emailVerified === true
      ? invitations.filter(
          (item) =>
            statusOf(item) === "pending" &&
            item.email === user.email &&
            !members.some(
              (m) => m.email === user.email && m.organizationId === item.organizationId,
            ),
        )
      : [];

  const countMembers = (id: string) =>
    members.filter((member) => member.organizationId === id && member.status === "active").length;

  /** The active owners of a company, the oldest first. */
  const ownersOf = (id: string) =>
    members
      .filter(
        (item) => item.organizationId === id && item.role === "owner" && item.status === "active",
      )
      .sort((a, b) => a.createdDate.localeCompare(b.createdDate) || a.id - b.id);
  const nameOf = (member: Member): string =>
    member.firstName !== undefined
      ? `${member.firstName} ${member.lastName ?? ""}`.trim()
      : (USERS.find((user) => user.email === member.email)?.name ?? "");

  /**
   * What a company is (backend 2.1p, `OrganizationKinds`): an agency owns a client workspace (paused counts), a client
   * workspace its agency still owns is `client` for the platform (`viewer` null) and for the agency people, and
   * everything else is `standard` (the client's own people never learn there is an agency).
   */
  const kindOf = (company: Company, viewer: string | null) => {
    if (!tenancyState.subAccounts) return { kind: "standard", agency: null };
    const parentId = company.parentId ?? null;
    if (parentId === null) {
      const owns = [...companies.values()].some(
        (item) =>
          item.parentId === company.id && item.transferred !== true && item.status !== "closed",
      );
      return { kind: owns ? "agency" : "standard", agency: null };
    }
    const throughAgency =
      viewer === null ||
      members.some(
        (item) =>
          item.email === viewer && item.organizationId === parentId && item.status === "active",
      );
    if (company.transferred === true || !throughAgency) return { kind: "standard", agency: null };
    return {
      kind: "client",
      agency: { id: parentId, name: companies.get(parentId)?.name ?? "" },
    };
  };

  const rowOf = (company: Company, viewer: string | null = null) => {
    const owners = ownersOf(company.id);
    const first = owners[0];
    const kind = kindOf(company, viewer);
    // 2.1w: a client space shows the plan of the agency that pays for it
    const agency =
      kind.kind === "client" && company.billingMode === "parent"
        ? companies.get(company.parentId ?? "")
        : undefined;
    const plan = (agency ?? company).planName;
    return {
      id: company.id,
      name: company.name,
      status: company.status,
      closing_at: company.closesAt,
      suspended_at: company.suspendedAt,
      suspended_reason: company.suspendedReason,
      plan_code: plan.toLowerCase(),
      plan_name: plan,
      covered_by_agency: agency !== undefined,
      members_count: countMembers(company.id),
      subscription_status: agency === undefined ? company.subscriptionStatus : null,
      owner:
        first === undefined ? null : { id: first.email, name: nameOf(first), email: first.email },
      owners_count: owners.length,
      ...kind,
      paused: company.paused === true,
      created_date: "2026-01-15T10:30:00.000Z",
      updated_date: "2026-01-15T10:30:00.000Z",
    };
  };

  /**
   * The role an agency person gets inside a client workspace: worked out from the rules, never stored (as the backend
   * does). A person who is a direct member does not come here. `null`: no access.
   */
  const accessRole = (email: string, id: string | null): string | null => {
    const workspace = id === null ? undefined : companies.get(id);
    if (
      id === null ||
      workspace === undefined ||
      !tenancyState.subAccounts ||
      (workspace.parentId ?? null) === null ||
      workspace.status === "closed"
    )
      return null;
    // A workspace handed over has no agency access until the client decides
    if (workspace.transferred === true && (workspace.collaboratorRole ?? null) === null)
      return null;
    const inAgency = members.find(
      (item) =>
        item.email === email &&
        item.organizationId === workspace.parentId &&
        item.status === "active",
    );
    if (inAgency === undefined) return null;
    const rule = rules.find(
      (item) => item.agencyId === workspace.parentId && item.agencyRole === inAgency.role,
    );
    if (rule === undefined) return null;
    if (
      rule.scope === "assigned" &&
      !assignments.some((item) => item.email === email && item.workspaceId === id)
    )
      return null;
    if (workspace.transferred !== true) return rule.clientRole;
    // A collaborator gets the lower of the rule and what the client left
    const collaborator = workspace.collaboratorRole ?? rule.clientRole;
    const ruleLevel = roleOf(id, rule.clientRole)?.level ?? 0;
    const leftLevel = roleOf(id, collaborator)?.level ?? 0;
    return ruleLevel <= leftLevel ? rule.clientRole : collaborator;
  };

  /** The role and permissions a person has in a company (`/me/context`, and the permission of each route). */
  const effective = (user: MockUser, organizationId: string | null, support = false) =>
    effectiveOf(
      user,
      organizationId,
      support
        ? "owner"
        : (membershipsOf(user.email).find((item) => item.organizationId === organizationId)?.role ??
            accessRole(user.email, organizationId)),
    );
  const isDirect = (email: string, id: string | null): boolean =>
    membershipsOf(email).some((item) => item.organizationId === id);

  return {
    reset,
    effective,
    /** What the member routes (`members.ts`) work on. */
    store: {
      members: () => members,
      invitations: () => invitations,
      company: (id: string) => companies.get(id),
      addMember,
      statusOf,
      countMembers,
      active: (id: string) => active(id),
      rules: () => rules,
      setRules: (next: AgencyRule[]) => {
        rules = next;
      },
      assignments: () => assignments,
      setAssignments: (next: Assignment[]) => {
        assignments = next;
      },
      all: () => [...companies.values()],
      /** Makes a client workspace of an agency: a company of its own, with no members and no owner. */
      addWorkspace(parentId: string, name: string, billingMode: "parent" | "each"): Company {
        const id = `ws-${randomUUID().slice(0, 8)}`;
        const company: Company = {
          id,
          name,
          status: "active",
          closesAt: null,
          suspendedAt: null,
          suspendedReason: null,
          planName: "Free",
          subscriptionStatus: null,
          paidUntil: null,
          seatLimit: 5,
          parentId,
          billingMode,
          transferred: false,
          transferredAt: null,
          collaboratorRole: null,
        };
        companies.set(id, company);
        return company;
      },
    },
    accessRole,
    /** The agency and the role of the person, for an agency person inside a workspace they entered through it. */
    agencyAccessOf(email: string, id: string | null) {
      const workspace = id === null ? undefined : companies.get(id);
      if (workspace === undefined || (workspace.parentId ?? null) === null) return null;
      if (isDirect(email, id) || accessRole(email, id) === null) return null;
      const parentId = workspace.parentId as string;
      const inAgency = members.find(
        (item) =>
          item.email === email && item.organizationId === parentId && item.status === "active",
      );
      return {
        agency_id: parentId,
        agency_name: companies.get(parentId)?.name ?? "",
        agency_role: inAgency?.role ?? "",
      };
    },
    /** Why a person may not enter a workspace of an agency they belong to (`not_member`), or `null`. */
    notAssigned(email: string, id: unknown): boolean {
      const workspace = typeof id === "string" ? companies.get(id) : undefined;
      if (workspace === undefined || (workspace.parentId ?? null) === null) return false;
      if (!tenancyState.subAccounts || isDirect(email, workspace.id)) return false;
      return (
        members.some(
          (item) =>
            item.email === email &&
            item.organizationId === workspace.parentId &&
            item.status === "active",
        ) && accessRole(email, workspace.id) === null
      );
    },
    /** Test control: adds `count` generated members (Person 01, Person 02...) and, when asked, one deleted account. */
    addPeople(id: string, count: number, deleted: boolean): boolean {
      if (companies.get(id) === undefined) return false;
      for (let index = 1; index <= count; index += 1) {
        const number = String(index).padStart(2, "0");
        const member = addMember(`person${number}@example.com`, id, "member");
        member.firstName = "Person";
        member.lastName = number;
        member.createdDate = `2026-10-${String((index % 28) + 1).padStart(2, "0")}T10:30:00.000Z`;
      }
      if (deleted) {
        const member = addMember("gone@example.com", id, "member");
        member.deleted = true;
      }
      return true;
    },
    /** Test control: gives a person `count` more companies (Extra 01, Extra 02...), one name with an accent. */
    addCompanies(email: string, count: number): void {
      for (let index = 1; index <= count; index += 1) {
        const number = String(index).padStart(2, "0");
        const id = `org-extra-${number}`;
        companies.set(id, {
          id,
          name: index === 2 ? "Café Extra 02" : `Extra ${number}`,
          status: "active",
          closesAt: null,
          suspendedAt: null,
          suspendedReason: null,
          planName: "Free",
          subscriptionStatus: null,
          paidUntil: null,
          seatLimit: 3,
        });
        addMember(email, id, "member");
      }
    },
    /** Test control: makes a person a member of a company. */
    addPerson(email: string, id: string, role: string): boolean {
      if (companies.get(id) === undefined) return false;
      addMember(email, id, role);
      return true;
    },
    /** Test control: the plan limit of a company's seats (`null`: no cap). */
    setSeatLimit(id: string, limit: number | null): boolean {
      const company = companies.get(id);
      if (company === undefined) return false;
      company.seatLimit = limit;
      return true;
    },
    canCreate,
    createDenied,
    /** `pending_invitations` of `/me/context`. */
    pendingInvitations: (user: MockUser): number => pendingFor(user).length,
    /** Test control: sets the last paid day of a company (and schedules its closing when asked). */
    setPaidUntil(id: string, paidUntil: string | null, schedule: boolean): boolean {
      const company = companies.get(id);
      if (company === undefined) return false;
      company.paidUntil = paidUntil;
      if (schedule && paidUntil !== null) company.closesAt = paidUntil;
      return true;
    },
    /** Where the user belongs: `GET /me/organizations`. */
    organizationsOf: (email: string, current: string | null, language = "en") =>
      membershipsOf(email).map((member) => {
        const company = companies.get(member.organizationId);
        return {
          organization_id: member.organizationId,
          name: company?.name ?? "",
          role_code: member.role,
          // The name of the role as the company sees it (backend 2.1m.4); the mock names only the system roles
          role_name:
            member.role === "owner"
              ? roleNameIn("Owner", language)
              : (({ admin: "Admin", member: "Member" } as Record<string, string>)[member.role] ??
                null),
          current: member.organizationId === current,
          status: company?.status ?? "active",
          // Only the owner learns why (the rest only see that it is suspended)
          suspended_reason: member.role === "owner" ? (company?.suspendedReason ?? null) : null,
          ...(company === undefined ? { kind: "standard", agency: null } : kindOf(company, email)),
          paused: company?.paused === true,
        };
      }),
    /** A client workspace its agency paused: nobody enters it (`409 workspace_paused`). */
    isPaused: (id: unknown): boolean =>
      typeof id === "string" && companies.get(id)?.paused === true,
    /** The status of a company, or null when it does not exist. */
    statusOf: (id: string): Company["status"] | null => companies.get(id)?.status ?? null,
    /** The company of a support visit: it has no membership, so it is read straight from the table. */
    supportOrganization: (id: string) => {
      const company = companies.get(id);
      return company === undefined
        ? null
        : { id, name: company.name, role: "owner", closes_at: company.closesAt };
    },
    /** The company the context shows, or null when the account is in none. */
    contextOrganization: (email: string, id: string | null) => {
      const member = membershipsOf(email).find((item) => item.organizationId === id);
      const company = id === null ? undefined : companies.get(id);
      if (member === undefined) {
        // An agency person inside a client workspace (no row: the role comes from the rules)
        const role = accessRole(email, id);
        if (role === null || company === undefined) return null;
        return {
          id: company.id,
          name: company.name,
          role,
          closes_at: company.closesAt,
          kind: "client",
        };
      }
      const isWorkspace = (company?.parentId ?? null) !== null;
      return {
        id: member.organizationId,
        name: company?.name ?? null,
        role: member.role,
        closes_at: company?.closesAt ?? null,
        kind: !isWorkspace && tenancyState.subAccounts ? "agency" : "standard",
      };
    },
    firstOrganizationOf: (email: string): string | null =>
      enterableOf(email)[0]?.organizationId ?? null,
    /** Whether the person belongs to the company (suspended or not). */
    isMemberOf: (email: string, id: unknown): boolean =>
      typeof id === "string" && membershipsOf(email).some((item) => item.organizationId === id),
    canEnter: (email: string, id: unknown): boolean =>
      typeof id === "string" &&
      (enterableOf(email).some((item) => item.organizationId === id) ||
        (accessRole(email, id) !== null &&
          companies.get(id)?.status === "active" &&
          companies.get(id)?.paused !== true)),

    /** The routes of the companies; `null` when the call is not one of them. */
    /** `POST /public/invitation`: what the link of an invitation says, to anybody who has it. */
    publicRoute(call: Call): Reply | null {
      if (call.method !== "POST" || call.path !== "/public/invitation") return null;
      const item = invitations.find((one) => one.token === call.body.token);
      const company = item === undefined ? undefined : companies.get(item.organizationId);
      if (item === undefined || company === undefined || company.status === "closed")
        return refuse(404, "not_found");
      const agency = company.parentId == null ? undefined : companies.get(company.parentId);
      return ok({
        id: item.id,
        organization_name: company.name,
        agency_name: agency?.name ?? null,
        role_name: item.roleName === "" ? null : item.roleName,
        email_hint: `${item.email.slice(0, 1)}***${item.email.slice(item.email.lastIndexOf("@"))}`,
        status: statusOf(item),
        expires_at: item.expiresAt,
      });
    },

    route(call: Call, who: CompanyCall): Reply | null {
      const { method, path, body, query } = call;
      const name = (value: unknown): string | Reply => {
        if (typeof value !== "string" || value.trim() === "") return invalid("name", "required");
        const trimmed = value.trim();
        if (trimmed.length > 150) return invalid("name", "too_long", { max: 150 });
        if (trimmed === "Duplicate Co") return invalid("name", "duplicate");
        if (trimmed === "Weird Co") return invalid("name", "brand_new_code");
        return trimmed;
      };
      const allowed = (permission: string) =>
        effective(who.user, who.organizationId, who.support === true).permissions[permission] !==
        undefined;

      if (method === "POST" && path === "/organization/add") {
        if (who.user.tenancy !== "multi" || who.user.canCreateCompany === false)
          return refuse(403, "creation_not_allowed");
        if (!isSuper(who.user) && ownedBy(who.user.email) >= MAX_OWNED)
          return refuse(409, "organization_limit");
        const named = name(body.name);
        if (typeof named !== "string") return named;
        const id = `org-${randomUUID().slice(0, 8)}`;
        const company: Company = {
          id,
          name: named,
          status: "active",
          closesAt: null,
          suspendedAt: null,
          suspendedReason: null,
          planName: "Free",
          subscriptionStatus: null,
          paidUntil: null,
          seatLimit: 3,
        };
        companies.set(id, company);
        addMember(who.user.email, id, "owner");
        return ok({ ...rowOf(company), created_by: who.user.email }, "Create an organization");
      }

      if (method === "PUT" && path === "/organization/edit") {
        if (!allowed("organization.update")) return forbidden();
        // `?id=` names another company: only the platform may (the rest get a plain 404)
        const asked = query.get("id");
        if (asked !== null && asked !== who.organizationId && !isSuper(who.user))
          return refuse(404, "not_found");
        const key = asked ?? who.organizationId;
        const found = key === null ? undefined : companies.get(key);
        if (found === undefined) return refuse(404, "not_found");
        const company = active(found.id);
        if (company === undefined) return refuse(409, "organization_closed");
        const named = name(body.name);
        if (typeof named !== "string") return named;
        company.name = named;
        return ok(rowOf(company), "Rename the organization");
      }

      /** The company of `?id=`: one the person belongs to, or any of them for the platform. */
      const target = (): Company | Reply => {
        const company = companies.get(query.get("id") ?? who.organizationId ?? "");
        // 2.1p: the agency may close a PAUSED workspace of its own from outside (it has no owner to do it)
        const pausedOfMine =
          company !== undefined &&
          company.paused === true &&
          company.transferred !== true &&
          (company.parentId ?? null) === who.organizationId;
        if (
          company === undefined ||
          !(
            isSuper(who.user) ||
            pausedOfMine ||
            members.some((m) => m.organizationId === company.id && m.email === who.user.email)
          )
        )
          return refuse(400, "not_found");
        return company;
      };

      if (method === "GET" && path === "/organization/get") {
        const company = companies.get(query.get("id") ?? who.organizationId ?? "");
        const platform =
          effective(who.user, null).permissions["organization.get_all"] !== undefined;
        const own = company !== undefined && company.id === who.organizationId;
        if (company === undefined || !(platform || (own && company.status !== "closed")))
          return refuse(404, "not_found");
        const owner = members.some(
          (m) =>
            m.organizationId === company.id && m.email === who.user.email && m.role === "owner",
        );
        const row = rowOf(company, platform ? null : who.user.email);
        return ok(
          platform || owner ? row : { ...row, suspended_reason: null },
          "Get an organization",
        );
      }

      if (
        method === "POST" &&
        (path === "/organization/suspend" || path === "/organization/reactivate")
      ) {
        if (!allowed("organization.suspend")) return forbidden();
        const company = target();
        if (!("planName" in company)) return refuse(404, "not_found");
        if (company.status === "closed") return refuse(409, "organization_closed");
        if (path === "/organization/reactivate") {
          if (company.status !== "suspended") return refuse(409, "not_suspended");
          company.status = "active";
          company.suspendedAt = null;
          company.suspendedReason = null;
          return ok(rowOf(company), "Reactivate an organization");
        }
        if (company.status === "suspended") return refuse(409, "already_suspended");
        const reason = typeof body.reason === "string" ? body.reason.trim() : "";
        if (reason === "") return invalid("reason", "required");
        if (reason.length < 3) return invalid("reason", "too_short", { min: 3 });
        if (reason.length > 500) return invalid("reason", "too_long", { max: 500 });
        company.status = "suspended";
        company.suspendedAt = new Date().toISOString();
        company.suspendedReason = reason;
        // Every session of the company ends, except the support visits (those may still look at it)
        return {
          ...ok(rowOf(company), "Suspend an organization"),
          headers: { "x-end-sessions-in": company.id, "x-keep-support": "1" },
        };
      }

      if (method === "GET" && path === "/organization/close_preview") {
        if (!allowed("organization.close")) return forbidden();
        const company = target();
        if (!("planName" in company)) return company;
        const later = company.paidUntil !== null;
        return ok(
          {
            organization_id: company.id,
            closing: later ? "at_period_end" : "now",
            reason: later ? "paid_period" : "no_paid_period",
            closes_at: later ? company.paidUntil : null,
            paid_until: company.paidUntil,
            recurring_charge_active: later,
            credits_lost: later ? 120 : null,
            members_losing_access: countMembers(company.id),
            plan_code: company.planName.toLowerCase(),
            subscription_status: company.subscriptionStatus,
            already_scheduled: company.closesAt !== null,
          },
          "What closing the organization would do",
        );
      }

      if (method === "DELETE" && path === "/organization/delete") {
        if (!allowed("organization.close")) return forbidden();
        const company = target();
        if (!("planName" in company)) return company;
        if (company.status === "closed") return refuse(409, "organization_closed");
        if (company.closesAt !== null) return refuse(409, "closing_scheduled");
        if (company.paidUntil !== null) {
          company.closesAt = company.paidUntil;
          return ok(
            {
              id: company.id,
              status: company.status,
              closes_at: company.closesAt,
              sessions_ended: 0,
              credits_lost: 0,
            },
            "Close the organization",
          );
        }
        company.status = "closed";
        return {
          ...ok(
            {
              id: company.id,
              status: "closed",
              closes_at: null,
              sessions_ended: 1,
              credits_lost: 0,
            },
            "Close the organization",
          ),
          headers: { "x-end-sessions-in": company.id },
        };
      }

      if (method === "POST" && path === "/organization/close_undo") {
        if (!allowed("organization.close")) return forbidden();
        const company = target();
        if (!("planName" in company)) return company;
        if (company.closesAt === null) return refuse(409, "closing_not_scheduled");
        company.closesAt = null;
        return ok(rowOf(company), "Undo a scheduled closing");
      }

      if (method === "POST" && path === "/me/organization/leave") {
        const id =
          typeof body.organization_id === "string" ? body.organization_id : who.organizationId;
        const member = members.find(
          (item) => item.organizationId === id && item.email === who.user.email,
        );
        if (id === null || member === undefined) return refuse(403, "not_member");
        const owners = members.filter(
          (item) => item.organizationId === id && item.role === "owner",
        );
        if (member.role === "owner" && owners.length === 1) return refuse(409, "last_owner");
        members = members.filter((item) => item !== member);
        return {
          ...ok({ organization_id: id, left: true }, "Leave a company"),
          headers: { "x-end-sessions-in": `${id}|${who.user.email}` },
        };
      }

      /** Joins with an invitation; the checks and the answer are the same with the token or with the id. */
      const join = (invitation: Invitation): Reply => {
        if (invitation.used) return refuse(409, "invitation_used");
        if (invitation.canceled === true) return refuse(409, "invitation_revoked");
        if (statusOf(invitation) === "expired") return refuse(409, "invitation_expired");
        if (invitation.noSeats === true)
          return refuse(402, "seats_limit", {
            metric: "members",
            limit: 10,
            used: 10,
            members: 8,
            invitations: 2,
            upgrade_available: false,
          });
        invitation.used = true;
        invitation.acceptedBy = who.user.email;
        addMember(who.user.email, invitation.organizationId, invitation.roleCode);
        return ok(
          { organization_id: invitation.organizationId, role_code: invitation.roleCode },
          "The invited user joins the organization",
        );
      };

      if (method === "POST" && path === "/organization_invitation/accept") {
        const token = typeof body.token === "string" ? body.token : "";
        if (token.length < 20) return invalid("token", token === "" ? "required" : "invalid");
        const invitation = invitations.find((item) => item.token === token);
        if (invitation === undefined) return refuse(400, "not_found");
        if (invitation.used) return refuse(409, "invitation_used");
        if (who.user.email !== invitation.email) return refuse(403, "invitation_email");
        return join(invitation);
      }

      // The invitations waiting for the email of the account: only when that email is proven (else an empty list)
      if (method === "GET" && path === "/me/invitations") {
        const list = pendingFor(who.user);
        return ok(
          list.map((item) => ({
            id: item.id,
            organization_id: item.organizationId,
            organization_name: companies.get(item.organizationId)?.name ?? "",
            role_code: item.roleCode,
            role_name: item.roleName === "" ? null : item.roleName,
            invited_by_name: item.invitedBy,
            expires_at: item.expiresAt,
          })),
          "The invitations waiting for you",
        );
      }

      const mine = /^\/me\/invitations\/([^/]+)\/accept$/.exec(path);
      if (method === "POST" && mine !== null) {
        const invitation = invitations.find((item) => String(item.id) === mine[1]);
        // Another email, or an email not proven, is a plain not found
        if (
          invitation === undefined ||
          invitation.email !== who.user.email ||
          who.user.emailVerified !== true
        )
          return refuse(404, "not_found");
        return join(invitation);
      }

      if (method === "GET" && path === "/organization/get_all") {
        if (!allowed("organization.get_all")) return forbidden();
        const q = (query.get("q") ?? "").toLowerCase();
        const status = query.get("status");
        if (status !== null && status !== "" && !["active", "suspended", "closed"].includes(status))
          return invalid("status", "invalid");
        // 2.1p: `kind` filters (an unknown value is ignored) and `q` also finds the email of an active owner
        const kind = query.get("kind");
        const kindFilter =
          kind !== null && ["agency", "client", "standard"].includes(kind) ? kind : null;
        const sort = query.get("sort") ?? "name";
        const dir = query.get("order") === "desc" ? -1 : 1;
        let rows = [...companies.values()]
          .filter(
            (company) =>
              q === "" ||
              company.name.toLowerCase().includes(q) ||
              ownersOf(company.id).some((owner) => owner.email.toLowerCase().includes(q)),
          )
          .filter((company) => status === null || status === "" || company.status === status)
          .map((company) => rowOf(company))
          .filter((row) => kindFilter === null || row.kind === kindFilter);
        const key =
          sort === "status" ? "status" : sort === "created_date" ? "created_date" : "name";
        rows = rows.sort((a, b) => dir * a[key].localeCompare(b[key]));
        return {
          status: 200,
          body: {
            ...envelope(200, "Success", rows, "Every organization of the platform"),
            pagination: { total: rows.length, page: 1, size: 50, total_pages: 1 },
          },
        };
      }

      // 2.1p: the members of any company, read only, for the platform (`organization.get_all`)
      const consoleMembers = /^\/organization\/console\/([^/]+)\/members$/.exec(path);
      if (method === "GET" && consoleMembers !== null) {
        if (!allowed("organization.get_all")) return forbidden();
        const company = companies.get(consoleMembers[1] ?? "");
        if (company === undefined) return refuse(404, "not_found");
        const q = (query.get("q") ?? "").trim().toLowerCase();
        const status = query.get("status") ?? "";
        const rows = members
          .filter((item) => item.organizationId === company.id)
          .filter((item) => (status === "" ? item.status !== "removed" : item.status === status))
          .map((item) => {
            const user = USERS.find((entry) => entry.email === item.email);
            const [first = "", ...rest] = (user?.name ?? "").split(" ");
            const firstName = item.deleted === true ? null : (item.firstName ?? (first || null));
            const lastName =
              item.deleted === true ? null : (item.lastName ?? (rest.join(" ") || null));
            return {
              id: item.id,
              user_id: item.email,
              first_name: firstName,
              last_name: lastName,
              email: item.deleted === true ? null : item.email,
              role_code: item.role,
              role_name:
                (
                  {
                    owner: "Owner",
                    admin: "Admin",
                    member: "Member",
                    manager: "Manager",
                    support: "Support",
                  } as Record<string, string>
                )[item.role] ?? null,
              status: item.status,
              suspended_reason: item.status === "suspended" ? (item.suspendedReason ?? null) : null,
              joined_at: item.createdDate,
            };
          })
          .filter(
            (row) =>
              q === "" ||
              [row.first_name, row.last_name, row.email].some(
                (part) => part !== null && part.toLowerCase().includes(q),
              ),
          )
          .sort((a, b) => a.joined_at.localeCompare(b.joined_at) || a.id - b.id);
        const size = Math.min(200, Math.max(1, Number(query.get("size") ?? 50) || 50));
        const page = Math.max(1, Number(query.get("page") ?? 1) || 1);
        return {
          status: 200,
          body: {
            ...envelope(
              200,
              "Success",
              rows.slice((page - 1) * size, page * size),
              "The members of a company",
            ),
            pagination: {
              total: rows.length,
              page,
              size,
              total_pages: Math.max(1, Math.ceil(rows.length / size)),
            },
          },
        };
      }
      return null;
    },
  };
}

export type CompaniesMock = ReturnType<typeof createCompaniesMock>;
