"use client";

// The edition's envelope (and, once it is torn open, the letter stack) under the page's header, as the
// original's Edition lays it out: on a wide screen scaled down (never up) to fit under the header; on a
// phone at its own size, the page scrolls. Inside, as in the original: the letter, then the golden ticket and
// its hole punch as the stack's second page. The stack's × and Escape go back to the line. An inline script
// right after them places the envelope and fits the page while the HTML is parsed, so the first paint shows
// the envelope where it rests (its opening is CSS) instead of waiting for the page's scripts.

import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { Envelope, Letter, LetterStack, placeStage, STAGE } from "./kit/envelope";
import type { EnvelopeContent, LetterContent } from "./kit/envelope/content";
import env from "./kit/envelope/envelope.module.css";
import s from "./edition.module.css";

const FOLD = { anchor: 1 / 3 };
// the stack's second page (the golden ticket and its punch) is built at the first idle moment after the
// letter, never on the server, so its code is a chunk of its own instead of part of the page's first load
const TicketPunch = dynamic(() => import("./kit/ticket-punch").then((m) => m.TicketPunch), { ssr: false });

/** On a wide screen the envelope and the letter are scaled down (never up) to fit under the header; on a
 *  phone they keep their size and the page scrolls. Self-contained: the inline script runs its source. */
function fit(sc: HTMLElement, outer: HTMLElement, inner: HTMLElement) {
  const head = outer.parentElement?.previousElementSibling as HTMLElement | null;
  const avail = window.innerHeight - (head ? head.getBoundingClientRect().bottom - sc.getBoundingClientRect().top : 0) - 24;
  const h = inner.offsetHeight;
  const f = sc.clientWidth < 700 || !h ? 1 : Math.max(0.6, Math.min(1, avail / h));
  inner.style.transform = f < 1 ? `scale(${f})` : "";
  outer.style.height = `${h * f}px`;
}

/** The inline script's body: the envelope's stage first (it sets the envelope's height), then the fit. */
function placeFirst(sc: HTMLElement | null | undefined, place: typeof placeStage, fitIn: typeof fit, w: number, h: number) {
  const outer = sc?.querySelector<HTMLElement>("[data-edition-fit]"), inner = outer?.firstElementChild as HTMLElement | null;
  const root = sc?.querySelector<HTMLElement>("[data-env-root]");
  if (!sc || !outer || !inner) return;
  if (root) place(root, w, h);
  fitIn(sc, outer, inner);
}
const placeFirstScript = `(${placeFirst.toString()})(document.currentScript&&document.currentScript.parentElement,${placeStage.toString()},${fit.toString()},${STAGE.width},${STAGE.height})`;

export function EditionView({ home, header, envelope, letter, stack }: {
  /** The line's address in the page's language, where × and Escape go. */
  home: string;
  header: ReactNode;
  envelope: EnvelopeContent;
  letter: LetterContent;
  stack: { close: string; prev: string; next: string };
}) {
  const router = useRouter();
  const scroll = useRef<HTMLDivElement>(null);
  const fitBox = useRef<HTMLDivElement>(null);
  const fitInBox = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) router.push(home); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, home]);

  // (before the first paint too when the page is not loaded from server HTML)
  useLayoutEffect(() => {
    const sc = scroll.current!, outer = fitBox.current!, inner = fitInBox.current!;
    const layout = () => fit(sc, outer, inner);
    layout();
    const ro = new ResizeObserver(layout);
    ro.observe(sc);
    ro.observe(inner);
    window.addEventListener("resize", layout);
    return () => { ro.disconnect(); window.removeEventListener("resize", layout); };
  }, []);

  return (
    <div ref={scroll} className={s.scroll}>
      {/* without JavaScript the envelope cannot be opened: the letter is shown as it lies in it, unfolded */}
      <noscript><style>{`.${env.layer}{display:none!important}.${env.content}{opacity:1!important}`}</style></noscript>
      {header}
      <div className={s.body}>
        {/* their size and scale also come from the inline script below */}
        <div ref={fitBox} className={s.fit} data-edition-fit="" suppressHydrationWarning>
          <div ref={fitInBox} className={s.fitIn} suppressHydrationWarning>
            <Envelope fold={FOLD} {...envelope}>
              <LetterStack onClose={() => router.push(home)} prepare labels={stack} pages={[
                { content: <Letter {...letter} /> },
                { content: <TicketPunch className={s.punch} />, bare: true },
              ]} />
            </Envelope>
          </div>
        </div>
      </div>
      <script dangerouslySetInnerHTML={{ __html: placeFirstScript }} />
    </div>
  );
}
