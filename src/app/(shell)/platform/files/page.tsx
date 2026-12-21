import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { FilesPage } from "@/features/uploads/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("uploads.files"))("title") };
}

/** The storage of the platform and the limits of the files (super admin). */
export default function Route() {
  return <FilesPage />;
}
