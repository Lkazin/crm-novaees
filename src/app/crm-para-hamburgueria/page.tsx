import { buildSeoPageMetadata, SeoLandingPage } from "@/components/crm/SeoLandingPage";
import { getSeoPageBySlug } from "@/lib/crm/seo-pages";

const page = getSeoPageBySlug("crm-para-hamburgueria");
export const metadata = buildSeoPageMetadata(page);

export default function CrmParaHamburgueriaPage() {
  return <SeoLandingPage page={page} />;
}
