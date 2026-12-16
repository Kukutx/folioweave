"use client";

import { useState } from "react";
import { trackEvent } from "@/extension/analytics";
import styles from "./share-link.module.css";

type Props = { href: string; title: string; label: string; copied: string };

/** A link to the article that, with JavaScript, opens the device's share
 * menu or copies the address. Without JavaScript it stays a plain link the
 * visitor can copy. */
export function ShareButton({ href, title, label, copied }: Props) {
  const [message, setMessage] = useState("");

  async function share() {
    const url = new URL(href, window.location.href).href;
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        trackEvent("share", { method: "menu" });
        return;
      } catch (error) {
        // The visitor closed the menu; any other refusal falls back to a copy.
        if (error instanceof DOMException && error.name === "AbortError")
          return;
      }
    }
    // Cleared first, so a second copy is announced again.
    setMessage("");
    try {
      await navigator.clipboard.writeText(url);
      setMessage(copied);
      trackEvent("share", { method: "copy" });
    } catch {
      // No clipboard here (a page served without HTTPS) or the copy was
      // refused: show the address, for the visitor to copy by hand.
      setMessage(url);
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
      <span role="status">{message}</span>
    </p>
  );
}
