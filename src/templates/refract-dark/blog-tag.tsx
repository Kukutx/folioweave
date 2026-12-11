import type { TemplateModule } from "@/core/contracts";
import { RefractBlogTag } from "@/templates/_refract/blog/views";

const BlogTag: TemplateModule["BlogTag"] = (props) => (
  <RefractBlogTag {...props} style="dark" />
);
export default BlogTag;
