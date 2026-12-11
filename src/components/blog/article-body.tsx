import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import type { MarkdownBlogPost } from "@/blog/types";
import { mediaDimensions } from "@/portfolio/media";
import { rehypeHeadingIds } from "./heading-ids";

const semanticComponents: Components = {
  a({ href, children, ...props }) {
    const external = typeof href === "string" && /^https?:\/\//.test(href);
    return (
      <a
        {...props}
        href={href}
        {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      >
        {children}
      </a>
    );
  },
  // A GitHub task list's checkbox shows a state and does nothing, so it says
  // which state it is instead of going unnamed.
  input({ type, checked, ...props }) {
    if (type !== "checkbox") return <input {...props} type={type} />;
    return (
      <input
        {...props}
        type="checkbox"
        checked={checked}
        disabled
        aria-label={checked ? "Done" : "Not done"}
      />
    );
  },
  img({ src, alt, ...props }) {
    if (typeof src !== "string") return null;
    return (
      <img
        {...props}
        src={src}
        {...mediaDimensions(src)}
        alt={alt ?? ""}
        loading="lazy"
        decoding="async"
        className="markdown-blog-image"
      />
    );
  },
};

/** Shared content semantics; templates supply presentation without importing a theme. */
export function ArticleBody({
  post,
  components,
}: {
  post: MarkdownBlogPost;
  components?: Pick<Components, "pre" | "code" | "table">;
}) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={[[rehypeHeadingIds, post.headings]]}
      components={{ ...semanticComponents, ...components }}
    >
      {post.content}
    </ReactMarkdown>
  );
}
