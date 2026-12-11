import type { TemplateModule } from "@/extension";
import { RefractLayout } from "@/templates/_refract/layout";

const Layout: TemplateModule["Layout"] = (props) => (
  <RefractLayout {...props} style="dark" />
);
export default Layout;
