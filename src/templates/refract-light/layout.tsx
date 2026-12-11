import type { TemplateModule } from "@/core/contracts";
import { RefractLayout } from "@/templates/_refract/layout";

const Layout: TemplateModule["Layout"] = (props) => (
  <RefractLayout {...props} style="light" />
);
export default Layout;
