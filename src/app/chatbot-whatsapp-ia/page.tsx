import { buildSeoPageMetadata, SeoLandingPage } from "@/components/crm/SeoLandingPage";
import { getSeoPageBySlug } from "@/lib/crm/seo-pages";

const page = getSeoPageBySlug("chatbot-whatsapp-ia");
export const metadata = buildSeoPageMetadata(page);

export default function ChatbotWhatsappIaPage() {
  return <SeoLandingPage page={page} />;
}
