import Link from "next/link";
import type { TemplateModule } from "@/extension";
import styles from "./postcard.module.css";

const BlogTag: TemplateModule["BlogTag"] = ({ tag }) => (
  <main className={styles.page}>
    <h1>{tag.label}</h1>
    <ul className={styles.posts}>
      {tag.posts.map((post) => (
        <li key={post.slug}>
          <Link href={post.href}>{post.title}</Link>
        </li>
      ))}
    </ul>
  </main>
);
export default BlogTag;
