import { buildSeoPageMetadata, SeoLandingPage } from "@/components/crm/SeoLandingPage";
import { getSeoPageBySlug } from "@/lib/crm/seo-pages";

const page = getSeoPageBySlug("crm-whatsapp-multiatendente");
export const metadata = buildSeoPageMetadata(page);

export default function CrmWhatsappMultiatendentePage() {
  return <SeoLandingPage page={page} />;
}
