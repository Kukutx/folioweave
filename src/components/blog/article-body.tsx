import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import type { MarkdownBlogPost } from "@/blog/types";
import { mediaDimensions } from "@/site/media";
import { localizeHref, splitPathname, type SiteLanguage } from "@/i18n/site";
import { rehypeHeadingIds } from "./heading-ids";
import { blogMessages } from "./messages";

/** An element's props without the syntax-tree `node` react-markdown adds;
 * spread onto the DOM it would render as node="[object Object]". */
function domProps<T extends { node?: unknown }>(props: T): Omit<T, "node"> {
  const rest = { ...props };
  delete rest.node;
  return rest;
}

/**
 * Links and images. An internal link in a translated post points at its
 * language's page where the language has one, so an author can write
 * `/projects` once and the Italian article opens `/it/projects`.
 */
function semanticComponents(language: SiteLanguage): Components {
  return {
    a({ href, children, ...props }) {
      const external = typeof href === "string" && /^https?:\/\//.test(href);
      return (
        <a
          {...domProps(props)}
          href={typeof href === "string" ? localizeHref(href, language) : href}
          {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
        >
          {children}
        </a>
      );
    },
    img({ src, alt, ...props }) {
      if (typeof src !== "string") return null;
      return (
        <img
          {...domProps(props)}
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
}

/** Shared content semantics; templates supply presentation without importing a theme. */
export function ArticleBody({
  post,
  components,
}: {
  post: MarkdownBlogPost;
  components?: Pick<Components, "pre" | "code">;
}) {
  // A post's address carries its language.
  const { language } = splitPathname(post.href);
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={[
        [
          rehypeHeadingIds,
          post.headings,
          blogMessages(language.locale).linkToSection,
        ],
      ]}
      components={{ ...semanticComponents(language), ...components }}
    >
      {post.content}
    </ReactMarkdown>
  );
}
