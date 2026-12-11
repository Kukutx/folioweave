import type { TemplateModule } from "@/core/contracts";
import { RefractBlogPost } from "@/templates/_refract/blog/views";

const BlogPost: TemplateModule["BlogPost"] = (props) => (
  <RefractBlogPost {...props} style="light" />
);
export default BlogPost;
