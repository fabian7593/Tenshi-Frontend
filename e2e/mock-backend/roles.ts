import type { MockUser } from "./users";

/**
 * The roles of the companies in the mock, as backend 2.1j has them: only the owner and the member are in every
 * company. Acme (org-1) also has a manager (a template the company may edit), a support role of its own and a billing
 * role that the company cannot give. There is NO administrator anywhere: the web must never assume one exists.
 *
 * What a company changes (the copy of a template, a role of its own, a deleted one) lives in `overlay` and is thrown
 * away by `resetRoles`. Whether the app lets companies edit their roles is `ORG_CUSTOM_ROLES` (`org_custom_roles`).
 */
export type Scope = "all" | "own";

export interface MockRole {
  code: string;
  name: string;
  description: string | null;
  level: number;
  /** The company can give it to members and in invitations. */
  assignable: boolean;
  /** The code and system key that `/me/context` shows for a person who holds it. */
  contextCode: string;
  systemKey: "owner" | null;
  permissions: Readonly<Record<string, Scope>>;
  kind: "template" | "customized" | "own";
  basedOn: string | null;
  /** A template that the company may copy and edit (an own role or a copy is always editable). */
  orgEditable: boolean;
}

const everywhere = (keys: readonly string[]): Record<string, Scope> =>
  Object.fromEntries(keys.map((key) => [key, "all" as const]));

/** A permission of the catalog: where the texts come from, and whether it can be limited to the rows of the person. */
export interface CatalogEntry {
  key: string;
  module: string;
  scoped: boolean;
  texts: {
    en: { name: string; description: string };
    es: { name: string; description: string };
  } | null;
}

const entry = (
  key: string,
  module: string,
  scoped: boolean,
  en: [string, string],
  es: [string, string],
): CatalogEntry => ({
  key,
  module,
  scoped,
  texts: {
    en: { name: en[0], description: en[1] },
    es: { name: es[0], description: es[1] },
  },
});

/** The permissions of the organization scope, as `GET /organization_role/permissions` lists them. */
export const CATALOG: readonly CatalogEntry[] = [
  entry(
    "organization.update",
    "organizations",
    false,
    ["Rename the company", "Change the name of the company."],
    ["Renombrar la empresa", "Cambiar el nombre de la empresa."],
  ),
  entry(
    "organization.close",
    "organizations",
    false,
    ["Close the company", "Schedule the closing of the company."],
    ["Cerrar la empresa", "Programar el cierre de la empresa."],
  ),
  entry(
    "organization.member_read",
    "organizations",
    false,
    ["See the members", "List the people of the company and its roles."],
    ["Ver los miembros", "Listar las personas de la empresa y sus roles."],
  ),
  entry(
    "organization.member_manage",
    "organizations",
    false,
    ["Manage the members", "Change roles and remove people."],
    ["Gestionar los miembros", "Cambiar roles y quitar personas."],
  ),
  entry(
    "organization.invite",
    "organizations",
    false,
    ["Invite people", "Send and cancel invitations."],
    ["Invitar personas", "Enviar y cancelar invitaciones."],
  ),
  entry(
    "organization.transfer",
    "organizations",
    false,
    ["Hand the company over", "Make another member the owner."],
    ["Traspasar la empresa", "Hacer dueña a otra persona."],
  ),
  entry(
    "organization.role_manage",
    "organizations",
    false,
    ["Manage the roles", "Make, edit and delete the roles of the company."],
    ["Gestionar los roles", "Crear, editar y borrar los roles de la empresa."],
  ),
  entry(
    "project.get_all",
    "project",
    false,
    ["See the projects", "List the projects of the company."],
    ["Ver los proyectos", "Listar los proyectos de la empresa."],
  ),
  entry(
    "project.add",
    "project",
    false,
    ["Create projects", "Add a project."],
    ["Crear proyectos", "Agregar un proyecto."],
  ),
  entry(
    "project.edit",
    "project",
    true,
    ["Edit projects", "Change a project."],
    ["Editar proyectos", "Cambiar un proyecto."],
  ),
  entry(
    "project.delete",
    "project",
    false,
    ["Delete projects", "Remove a project for good."],
    ["Borrar proyectos", "Quitar un proyecto para siempre."],
  ),
  // No texts: the web must show the key
  { key: "project.archive", module: "project", scoped: false, texts: null },
];
export const CATALOG_KEYS = CATALOG.map((item) => item.key);

const OWNER_PERMISSIONS = CATALOG_KEYS;

export const OWNER: MockRole = {
  code: "owner",
  name: "Owner",
  description: "Runs the company",
  level: 70,
  assignable: false,
  contextCode: "org_owner",
  systemKey: "owner",
  // `organization.billing` is the permission of the subscription of the company: the owner has it; it is not in the
  // editable catalog of the mock, so the roles screens stay as they were
  permissions: {
    ...everywhere(OWNER_PERMISSIONS),
    "organization.billing": "all",
    // The agency permissions are not in the editable catalog either (the backend gives them to the owner and the admin)
    "organization.client_read": "all",
    "organization.client_manage": "all",
    "organization.client_transfer": "all",
    // The AI (phase 3): the backend gives it to the owner; the menu shows it only with the module `ai` on
    "ai.create": "all",
    "ai.get_all": "all",
    "ai.get_by_id": "all",
    "ai.update": "all",
    "ai.delete": "all",
    // What the AI follows and reads (step 4): the instructions and the sources of the company
    "ai.instructions": "all",
    // What the AI may use (4c): the files, the general knowledge and the web
    "ai.knowledge": "all",
    // The rules of the AI and the questions they stopped (4d)
    "ai.rules": "all",
    // How much AI the company used (step 7)
    "ai.usage_organization": "all",
    // The tasks in cards of the company (5c)
    "ai.tasks": "all",
    "rag.create": "all",
    "rag.get_all": "all",
    "rag.get_by_id": "all",
    "rag.delete": "all",
    "rag.manage": "all",
    "rag.download": "all",
  },
  kind: "template",
  basedOn: null,
  orgEditable: false,
};
export const MEMBER: MockRole = {
  code: "member",
  name: "Member",
  description: null,
  level: 20,
  assignable: true,
  contextCode: "member",
  systemKey: null,
  permissions: {},
  kind: "template",
  basedOn: null,
  orgEditable: true,
};
const MANAGER: MockRole = {
  code: "manager",
  name: "Manager",
  description: "Looks after the team",
  level: 50,
  assignable: true,
  contextCode: "manager",
  systemKey: null,
  permissions: {
    ...everywhere([
      "organization.member_read",
      "organization.member_manage",
      "organization.invite",
      "organization.role_manage",
      "project.get_all",
    ]),
    "project.edit": "own",
  },
  kind: "template",
  basedOn: null,
  orgEditable: true,
};
const SUPPORT: MockRole = {
  code: "support",
  name: "Support",
  description: "Answers customers",
  level: 30,
  assignable: true,
  contextCode: "support",
  systemKey: null,
  permissions: everywhere(["organization.member_read"]),
  kind: "own",
  basedOn: null,
  orgEditable: true,
};
const BILLING: MockRole = {
  code: "billing",
  name: "Billing viewer",
  description: null,
  level: 25,
  assignable: false,
  contextCode: "billing",
  systemKey: null,
  permissions: {},
  kind: "template",
  basedOn: null,
  orgEditable: false,
};

// ---- what each company changed ----

let overlay = new Map<string, MockRole[]>();
let removed = new Map<string, Set<string>>();
let customRoles = false;

/** Back to the roles of the start: no copies, no roles of the company's own, custom roles off. */
export function resetRoles(): void {
  overlay = new Map();
  removed = new Map();
  customRoles = false;
}
/** `ORG_CUSTOM_ROLES`: whether a company may edit its roles. */
export const customRolesOn = (): boolean => customRoles;
export const setCustomRoles = (on: boolean): void => {
  customRoles = on;
};

const baseRoles = (organizationId: string): readonly MockRole[] => {
  if (organizationId === "org-1") return [OWNER, MANAGER, SUPPORT, BILLING, MEMBER];
  // The client workspaces of an agency have the owner, a manager and the member
  if (organizationId.startsWith("ws-")) return [OWNER, MANAGER, MEMBER];
  return [OWNER, MEMBER];
};

/** The role the platform offers under this code, before any change of the company. */
export const templateOf = (organizationId: string, code: string): MockRole | undefined =>
  baseRoles(organizationId).find((role) => role.code === code);

/** The roles a company has: its own version of each template and the roles it made. */
export function rolesOf(organizationId: string): readonly MockRole[] {
  const changed = overlay.get(organizationId) ?? [];
  const codes = new Set(changed.map((role) => role.code));
  const gone = removed.get(organizationId) ?? new Set<string>();
  return [
    ...baseRoles(organizationId).filter((role) => !codes.has(role.code) && !gone.has(role.code)),
    ...changed,
  ];
}

export const roleOf = (organizationId: string, code: string): MockRole | undefined =>
  rolesOf(organizationId).find((role) => role.code === code);

/** Saves a role of the company: a copy of a template, or one of its own (new or changed). */
export function putRole(organizationId: string, role: MockRole): void {
  const others = (overlay.get(organizationId) ?? []).filter((item) => item.code !== role.code);
  overlay.set(organizationId, [...others, role]);
  removed.get(organizationId)?.delete(role.code);
}

/** Takes away the company's version of a role (the copy goes back to the template; an own role is gone). */
export function dropRole(organizationId: string, code: string): void {
  overlay.set(
    organizationId,
    (overlay.get(organizationId) ?? []).filter((item) => item.code !== code),
  );
  if (templateOf(organizationId, code)?.kind === "own") {
    removed.set(organizationId, (removed.get(organizationId) ?? new Set<string>()).add(code));
  }
}

/**
 * What `/me/context` says for a person working in a company: the role they hold there and what it allows. Someone
 * with no membership (the people who run the platform) keeps what their account has.
 */
export function effectiveOf(
  user: MockUser,
  organizationId: string | null,
  membershipRole: string | null,
): { role: MockUser["role"]; permissions: Record<string, Scope> } {
  const role =
    organizationId === null || membershipRole === null
      ? undefined
      : roleOf(organizationId, membershipRole);
  // A company person outside every company (they left it, or it is suspended or closed) has the platform role of the
  // account, as the backend does: a customer, who lands on the welcome screen
  if (user.tenancy === "multi" && organizationId === null && user.organizations.length > 0)
    return {
      role: { code: "client", name: "Client", level: 10, system_key: "client" },
      permissions: {},
    };
  if (user.tenancy !== "multi" || role === undefined)
    return { role: user.role, permissions: user.permissions };
  return {
    role: {
      code: role.contextCode,
      name: role.name,
      level: role.level,
      system_key: role.systemKey,
    },
    permissions: { ...role.permissions },
  };
}
