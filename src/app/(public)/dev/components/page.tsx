import { notFound } from "next/navigation";
import { Gallery } from "./gallery";

/** Read at request time: the page must not be baked into the production build. */
export const dynamic = "force-dynamic";

/** `/dev/components`: development only. In production it answers 404 unless the end-to-end tests ask for it. */
export default function ComponentsPage() {
  if (process.env.NODE_ENV === "production" && process.env.TENSHI_FRONTEND_COMPONENTS_PAGE !== "1")
    notFound();
  return <Gallery />;
}
