import Link from "next/link";
import type { TemplateModule } from "@/extension";
import styles from "./postcard.module.css";

const BlogIndex: TemplateModule["BlogIndex"] = ({ posts, context }) => (
  <main className={styles.page}>
    <h1>{context.writing.title}</h1>
    <ul className={styles.posts}>
      {posts.map((post) => (
        <li key={post.slug}>
          <Link href={post.href}>{post.title}</Link>
          <p>{post.description}</p>
        </li>
      ))}
    </ul>
  </main>
);
export default BlogIndex;
