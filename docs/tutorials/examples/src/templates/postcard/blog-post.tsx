import type { TemplateModule } from "@/extension";
import { ArticleBody } from "@/components/blog/article-body";
import { postcardCopy } from "./copy";
import styles from "./postcard.module.css";

const BlogPost: TemplateModule["BlogPost"] = ({
  post,
  afterArticle,
  context,
}) => {
  const copy = postcardCopy(context.language.locale);
  return (
    <main className={styles.page}>
      <article>
        <h1>{post.title}</h1>
        <p className={styles.role}>
          {post.displayDate ?? post.date} · {post.readingMinutes} {copy.minutes}
        </p>
        <ArticleBody post={post} />
      </article>
      {afterArticle}
    </main>
  );
};
export default BlogPost;
