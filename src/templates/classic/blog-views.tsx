import { Fragment } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { BlogCardList } from "@/components/blog/blog-card-list";
import { BlogTags } from "@/components/blog/blog-tags";
import { BlogSearch } from "@/components/blog/blog-search";
import {
  blogMessages,
  blogSearchMessages,
} from "@/components/blog/messages";
import { blogSearchDocuments } from "@/blog/search";
import type { BlogPostSummary } from "@/blog/types";
import type { TemplateContext, BlogTagView as TagView } from "@/core/contracts";
import { format } from "@/i18n/format";
import { localizeHref } from "@/i18n/site";
import "@/styles/blogs.css";

function Copyright({ context }: { context: TemplateContext }) {
  return (
    <footer className="writing-footer">
      <p>
        {format(blogMessages(context.language.locale).copyright, {
          year: context.site.copyrightYear,
          name: context.site.identity.name,
        })}
      </p>
    </footer>
  );
}

export function BlogIndexView({
  posts,
  context,
}: {
  posts: BlogPostSummary[];
  context: TemplateContext;
}) {
  const blog = context.writing;
  return (
    <div className="writing-container">
      <header className="writing-header">
        <div>
          <h1 className="writing-title">{blog.heading ?? blog.title}</h1>
          <p className="writing-subtitle">
            {blog.intro?.length
              ? blog.intro.map((segment, index) =>
                  segment.tone === "highlight" ? (
                    <span className="highlight-yellow" key={index}>
                      {segment.text}
                    </span>
                  ) : (
                    <Fragment key={index}>{segment.text}</Fragment>
                  ),
                )
              : blog.description}
          </p>
        </div>
      </header>
      <main className="writing-list-container">
        <BlogCardList posts={posts} language={context.language} />
      </main>
      <Copyright context={context} />
      <BlogSearch
        posts={blogSearchDocuments(posts)}
        messages={blogSearchMessages(context.language.locale)}
      />
    </div>
  );
}

export function BlogTagView({
  tag,
  context,
}: {
  tag: TagView;
  context: TemplateContext;
}) {
  const { language } = context;
  const messages = blogMessages(language.locale);
  return (
    <div className="writing-container">
      <header className="writing-header blog-tag-header">
        <Link href={localizeHref("/blogs", language)} className="back-link">
          <ArrowLeft size={18} /> {messages.allPosts}
        </Link>
        <h1 className="writing-title">{tag.label}</h1>
        <p className="writing-subtitle">
          {format(
            tag.posts.length === 1 ? messages.tagCountOne : messages.tagCountMany,
            { count: tag.posts.length },
          )}
        </p>
        <BlogTags
          tags={tag.labels}
          language={language}
          current={tag.label}
          className="blog-tag-browser"
          label={messages.allTags}
        />
      </header>
      <main className="writing-list-container">
        <BlogCardList posts={tag.posts} language={language} />
      </main>
      <Copyright context={context} />
    </div>
  );
}
