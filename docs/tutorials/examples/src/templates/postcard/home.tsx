import type { TemplateModule } from "@/extension";
import { postcardCopy } from "./copy";
import styles from "./postcard.module.css";

const Home: TemplateModule["Home"] = ({ context }) => {
  const { identity, socialLinks, contact } = context.site;
  const copy = postcardCopy(context.language.locale);
  // The summary is a list of segments: plain text, or a brand with its name.
  const summary = context.introduction.summary
    .map((part) => ("text" in part ? part.text : part.brand.name))
    .join("");
  return (
    <main id="home" className={styles.card}>
      <h1>{identity.name}</h1>
      <p className={styles.role}>{identity.role}</p>
      <p>{summary}</p>
      <ul className={styles.links}>
        {socialLinks
          .filter((link) => link.icon !== "email")
          .map((link) => (
            <li key={link.href}>
              <a href={link.href}>{link.label}</a>
            </li>
          ))}
      </ul>
      {contact && (
        <section id="contact">
          <h2>{copy.contact}</h2>
          <a href={`mailto:${contact.email}`}>{contact.email}</a>
        </section>
      )}
    </main>
  );
};
export default Home;
