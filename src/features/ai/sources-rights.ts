import { can, type SessionContext } from "@/lib/session";

/**
 * Who fills the sources of the space: a person alone always; in a company, who holds `rag.manage` (the owner and the
 * admin by default). The backend decides again on every call.
 */
export function managesSources(context: SessionContext): boolean {
  return context.tenancy !== "multi" || can(context, "rag.manage");
}

/** Who may add a file to the sources (the page, or "Save in the sources" of an attachment). */
export function addsSources(context: SessionContext): boolean {
  return managesSources(context) && can(context, "rag.create");
}

/** Who takes the files of the sources away (3.1.27): a person alone always; in a company, who holds `rag.download`. */
export function downloadsSources(context: SessionContext): boolean {
  return (
    can(context, "rag.get_by_id") && (context.tenancy !== "multi" || can(context, "rag.download"))
  );
}
