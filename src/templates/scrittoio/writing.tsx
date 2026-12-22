import Link from "next/link";
import type { BlogPostSummary } from "@/blog/types";
import { ArticleBody } from "@/components/blog/article-body";
import type { TemplateContext, TemplateModule } from "@/extension";
import styles from "./scrittoio.module.css";
import { scrittoioOf, type Scrittoio } from "./scrittoio";

function dateLabel(date: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(date));
}

function Topics({
  labels,
  active,
  scrittoio,
}: {
  labels: readonly string[];
  active?: string;
  scrittoio: Scrittoio;
}) {
  if (!labels.length) return null;
  return (
    <nav className={styles.topics} aria-label={scrittoio.copy.articleTopics}>
      <Link
        href={scrittoio.blogHref}
        className={styles.topic}
        aria-current={active ? undefined : "page"}
      >
        {scrittoio.copy.allTopics}
      </Link>
      {labels.map((label) => (
        <Link
          key={label}
          href={scrittoio.topicHref(label)}
          className={styles.topic}
          aria-current={active === label ? "page" : undefined}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}

function IndexView({
  context,
  eyebrow,
  title,
  text,
  labels,
  active,
  posts,
}: {
  context: TemplateContext;
  eyebrow: string;
  title: string;
  text?: string;
  labels: readonly string[];
  active?: string;
  posts: readonly BlogPostSummary[];
}) {
  const scrittoio = scrittoioOf(context);
  return (
    <main id="content" className={styles.page}>
      <header className={`${styles.container} ${styles.pageHead}`}>
        <p className={styles.eyebrow}>{eyebrow}</p>
        <h1 className={styles.pageTitle}>{title}</h1>
        {text && <p className={styles.lead}>{text}</p>}
        <Topics labels={labels} active={active} scrittoio={scrittoio} />
      </header>
      <div className={styles.container}>
        {posts.length ? (
          <ol className={styles.posts}>
            {posts.map((post) => (
              <li key={post.slug}>
                <Link className={styles.post} href={post.href}>
                  <span className={styles.postMeta}>
                    <time dateTime={post.date}>
                      {dateLabel(post.date, scrittoio.locale)}
                    </time>
                    <span>
                      {post.readingMinutes} {scrittoio.copy.minRead}
                    </span>
                  </span>
                  <span className={styles.postTitle}>{post.title}</span>
                  {post.description && (
                    <span className={styles.postText}>{post.description}</span>
                  )}
                </Link>
              </li>
            ))}
          </ol>
        ) : (
          <p className={styles.lead}>{scrittoio.copy.noArticles}</p>
        )}
      </div>
    </main>
  );
}

export const BlogIndexView: TemplateModule["BlogIndex"] = ({
  posts,
  context,
}) => {
  const labels = [...new Set(posts.flatMap((post) => [...post.tags]))].sort(
    (a, b) => a.localeCompare(b, context.language.locale),
  );
  return (
    <IndexView
      context={context}
      eyebrow={context.site.identity.name}
      title={context.writing.heading ?? context.writing.title}
      text={context.writing.description}
      labels={labels}
      posts={posts}
    />
  );
};

export const BlogTagView: TemplateModule["BlogTag"] = ({ tag, context }) => (
  <IndexView
    context={context}
    eyebrow={context.writing.title}
    title={tag.label}
    labels={tag.labels}
    active={tag.label}
    posts={tag.posts}
  />
);

export const BlogPostView: TemplateModule["BlogPost"] = ({
  post,
  afterArticle,
  context,
}) => {
  const scrittoio = scrittoioOf(context);
  const { copy } = scrittoio;
  return (
    <main id="content" className={styles.page}>
      <article className={`${styles.container} ${styles.article}`}>
        <Link href={scrittoio.blogHref} className={styles.textLink}>
          ← {copy.allArticles}
        </Link>
        <header className={styles.articleHead}>
          <p className={styles.postMeta}>
            <time dateTime={post.date}>
              {dateLabel(post.date, scrittoio.locale)}
            </time>
            <span>
              {post.readingMinutes} {copy.minRead}
            </span>
          </p>
          <h1 className={styles.pageTitle}>{post.title}</h1>
          {post.subtitle && <p className={styles.lead}>{post.subtitle}</p>}
          {post.tags.length > 0 && (
            <div className={styles.topics}>
              {post.tags.map((tag) => (
                <Link
                  key={tag}
                  href={scrittoio.topicHref(tag)}
                  className={styles.topic}
                >
                  {tag}
                </Link>
              ))}
            </div>
          )}
        </header>
        {post.headings.length > 1 && (
          <details className={styles.outline}>
            <summary>{copy.onThisPage}</summary>
            <nav aria-label={copy.onThisPage}>
              <ol>
                {post.headings.map((heading) => (
                  <li key={heading.id} data-depth={heading.depth}>
                    <a href={`#${heading.id}`}>{heading.text}</a>
                  </li>
                ))}
              </ol>
            </nav>
          </details>
        )}
        <div className={styles.prose}>
          <ArticleBody post={post} />
        </div>
        <div className={styles.after}>{afterArticle}</div>
        <p className={styles.articleEnd}>
          <Link href={scrittoio.blogHref} className={styles.textLink}>
            ← {copy.allArticles}
          </Link>
          <a href="#content" className={styles.textLink}>
            {copy.backToTop}
          </a>
        </p>
      </article>
    </main>
  );
};
