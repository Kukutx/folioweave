import { requirePublishedRoute } from "@/portfolio/route-guard";
import { demoRouteMetadata } from "@/demo/seo";
import { CliptPage } from "@/demo/components/clipt-page";
import "@/demo/styles/clipt.css";

export const metadata = demoRouteMetadata.clipt;
export default async function Page() {
  await requirePublishedRoute("/clipt");
  return <CliptPage />;
}
