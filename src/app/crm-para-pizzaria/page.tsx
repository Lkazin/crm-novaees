import { buildSeoPageMetadata, SeoLandingPage } from "@/components/crm/SeoLandingPage";
import { getSeoPageBySlug } from "@/lib/crm/seo-pages";

const page = getSeoPageBySlug("crm-para-pizzaria");
export const metadata = buildSeoPageMetadata(page);

export default function CrmParaPizzariaPage() {
  return <SeoLandingPage page={page} />;
}
