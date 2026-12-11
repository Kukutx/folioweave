import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import type { MarkdownBlogPost } from "@/blog/types";
import { mediaDimensions } from "@/portfolio/media";
import { rehypeHeadingIds } from "./heading-ids";

// react-markdown hands each component its syntax-tree `node`; it is left out of
// the props spread onto the element, where it would print as an attribute.
const semanticComponents: Components = {
  a({ node, href, children, ...props }) {
    void node;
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
  input({ node, type, checked, ...props }) {
    void node;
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
  // A code block wider than the column scrolls sideways, so the keyboard can
  // reach it and scroll it too. A template's own `pre` replaces this one.
  pre({ node, ...props }) {
    void node;
    return <pre {...props} tabIndex={0} />;
  },
  img({ node, src, alt, ...props }) {
    void node;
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
