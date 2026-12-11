import { legalMetadata, LegalPage } from "@/features/legal/server";

export const generateMetadata = () => legalMetadata("terms");

export default function TermsRoute() {
  return <LegalPage kind="terms" />;
}
