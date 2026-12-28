import { buildSeoPageMetadata, SeoLandingPage } from "@/components/crm/SeoLandingPage";
import { getSeoPageBySlug } from "@/lib/crm/seo-pages";

const page = getSeoPageBySlug("crm-para-lojas-e-clinicas");
export const metadata = buildSeoPageMetadata(page);

export default function CrmParaLojasEClinicasPage() {
  return <SeoLandingPage page={page} />;
}
