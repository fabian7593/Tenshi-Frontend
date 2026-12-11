import { legalMetadata, LegalPage } from "@/features/legal/server";

export const generateMetadata = () => legalMetadata("privacy");

export default function PrivacyRoute() {
  return <LegalPage kind="privacy" />;
}
