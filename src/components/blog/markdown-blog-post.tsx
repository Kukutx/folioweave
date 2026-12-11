import Link from "next/link";
import Image from "next/image";
import { type Components } from "react-markdown";
import { ArticleBody } from "./article-body";
import { ArrowLeft } from "lucide-react";
import {
  formatBlogDate,
  type BlogHeading,
  type MarkdownBlogPost,
} from "@/blog";
import { SiteCalendarIcon, SiteClockIcon } from "@/components/site-icons";
import type { TemplateContext } from "@/core/contracts";
import { format } from "@/i18n/format";
import { localizeHref } from "@/i18n/site";
import { BlogTags } from "./blog-tags";
import { CopyCodeButton } from "./copy-code-button";
import { blogMessages, type BlogMessages } from "./messages";
import { mediaDimensions } from "@/site/media";
import type { ReactNode } from "react";
import "@/styles/blogs.css";

// An outline only helps once there is enough article to get lost in.
const OUTLINE_MIN_HEADINGS = 3;

const markdownComponents = (
  messages: BlogMessages,
): Pick<Components, "pre"> => ({
  pre({ children }) {
    return (
      <div className="code-block">
        <pre>{children}</pre>
        <CopyCodeButton
          labels={{ copy: messages.copy, copied: messages.copied }}
        />
      </div>
    );
  },
});

function ArticleOutline({
  headings,
  title,
}: {
  headings: readonly BlogHeading[];
  title: string;
}) {
  if (headings.length < OUTLINE_MIN_HEADINGS) return null;
  return (
    <nav className="blog-outline" aria-labelledby="blog-outline-title">
      <p className="blog-outline-title" id="blog-outline-title">
        {title}
      </p>
      <ol>
        {headings.map((item) => (
          <li
            className={item.depth === 3 ? "blog-outline-sub" : undefined}
            key={item.id}
          >
            <a href={`#${item.id}`}>{item.text}</a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** An article page in the page's language (`context.language`). */
export function MarkdownBlogPostPage({
  post,
  afterArticle,
  context,
}: {
  post: MarkdownBlogPost;
  afterArticle?: ReactNode;
  context: TemplateContext;
}) {
  const { language, site } = context;
  const messages = blogMessages(language.locale);
  return (
    <div className="writing-container blog-post-page markdown-blog-post-page">
      <div className="reading-progress-bar" aria-hidden />
      <nav className="writing-nav">
        <Link href={localizeHref("/blogs", language)} className="back-link">
          <ArrowLeft size={18} /> {messages.backToBlog}
        </Link>
      </nav>
      <article className="blog-post-container">
        <header className="blog-post-header">
          <div className="blog-post-meta">
            <span className="blog-date">
              <SiteCalendarIcon size={14} />
              <time dateTime={post.date}>
                {formatBlogDate(post.date, language.locale)}
              </time>
            </span>
            <span className="blog-read-time">
              <SiteClockIcon size={14} />{" "}
              {format(messages.minRead, { n: post.readingMinutes })}
            </span>
          </div>
          <h1 className="blog-post-title">
            {post.title}
            {post.subtitle ? (
              <span className="blog-post-title-secondary">{post.subtitle}</span>
            ) : null}
          </h1>
          <p className="writing-subtitle">{post.description}</p>
          <BlogTags
            tags={post.tags}
            language={language}
            className="blog-post-tags"
            label={messages.articleTags}
          />
        </header>
        {post.cover ? (
          <Image
            src={post.cover}
            alt=""
            className="blog-post-hero-image"
            {...mediaDimensions(post.cover)}
            sizes="(max-width: 900px) 100vw, 900px"
            preload
          />
        ) : null}
        <ArticleOutline headings={post.headings} title={messages.onThisPage} />
        <div className="blog-post-content markdown-blog-content">
          <ArticleBody post={post} components={markdownComponents(messages)} />
        </div>
      </article>
      {afterArticle}
      <footer className="writing-footer">
        <p>
          {format(messages.copyright, {
            year: site.copyrightYear,
            name: site.identity.name,
          })}
        </p>
      </footer>
    </div>
  );
}
