"use client";

import { useMemo } from "react";
import { createGemini } from "./ai/gemini";
import type { Copy } from "./copy";
import { EmojiCut } from "./emojicut";
import { optionDefaults, type EmojiCutOptions } from "./options.generated";

/** The printer with the site's AI settings; `copy` is the page's one language. */
export function EmojiCutPage({
  options,
  copy,
}: {
  options: EmojiCutOptions;
  copy: Copy;
}) {
  const { ai, imageModel, namingModel } = { ...optionDefaults, ...options };
  // Gemini is the one provider today; another vendor is another StickerAI.
  const provider = useMemo(
    () => (ai === false ? null : createGemini({ imageModel, namingModel })),
    [ai, imageModel, namingModel],
  );
  return <EmojiCut copy={copy} ai={provider} />;
}
