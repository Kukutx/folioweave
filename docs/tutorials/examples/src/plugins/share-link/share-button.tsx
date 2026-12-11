"use client";

import { useState } from "react";
import { trackEvent } from "@/extension/analytics";
import styles from "./share-link.module.css";

type Props = { href: string; title: string; label: string; copied: string };

/** A link to the article that, with JavaScript, opens the device's share
 * menu or copies the address. Without JavaScript it stays a plain link the
 * visitor can copy. */
export function ShareButton({ href, title, label, copied }: Props) {
  const [done, setDone] = useState(false);

  async function share() {
    const url = new URL(href, window.location.href).href;
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        trackEvent("share", { method: "menu" });
      } else {
        await navigator.clipboard.writeText(url);
        setDone(true);
        trackEvent("share", { method: "copy" });
      }
    } catch {
      // The visitor closed the share menu, or the browser refused the copy.
    }
  }

  return (
    <p className={styles.share}>
      <a
        href={href}
        onClick={(event) => {
          event.preventDefault();
          void share();
        }}
      >
        {label}
      </a>
      <span role="status">{done ? copied : ""}</span>
    </p>
  );
}
