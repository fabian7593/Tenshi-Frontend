import { getLocale } from "next-intl/server";
import { hasModule } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import { ImportButton } from "./components/import-button";
import { getImporter } from "./dal/imports";
import { IMPORTER_NAME } from "./rules";

/**
 * The "Import" button of a list, only where it works: the uploads and the queue are on and the app registered an
 * importer called [importer] (a SaaS registers its own: "customers", "products"...). Anything else draws nothing.
 */
export async function ImportAction({ importer }: { importer: string }) {
  if (!IMPORTER_NAME.test(importer)) return null;
  const { session, context } = await requireContext();
  if (!hasModule(context, "uploads") || !hasModule(context, "queue")) return null;
  const found = await getImporter(session, importer, await getLocale());
  if (!found.ok) return null;
  const view = found.value;
  return (
    <ImportButton
      importer={{
        name: view.name,
        label: view.label,
        delimiter: view.delimiter ?? null,
        fields: view.columns.map((column) => ({
          field: column.field,
          label: column.label,
          hint: column.hint,
          required: column.required,
        })),
      }}
    />
  );
}
