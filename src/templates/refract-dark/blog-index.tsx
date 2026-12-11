import type { TemplateModule } from "@/core/contracts";
import { RefractBlogIndex } from "@/templates/_refract/blog/views";

const BlogIndex: TemplateModule["BlogIndex"] = (props) => (
  <RefractBlogIndex {...props} style="dark" />
);
export default BlogIndex;
