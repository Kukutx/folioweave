// Generated from manifest.json by scripts/plugin-contracts.mjs. Do not edit.

export type CommentsOptions = {
  provider: "giscus" | "waline";
  serverURL?: string;
  /**
   * Waline only: how the comment box looks.
   */
  appearance?: "minimal" | "panel";
  /**
   * Waline only: the colour of links and buttons.
   */
  accent?: string;
  /**
   * Waline only: the heading above the comments.
   */
  heading?: string;
  /**
   * Waline only: the hint in the empty comment box.
   */
  placeholder?: string;
  /**
   * Waline only: load the comments on request or when they come into view.
   */
  loading?: "manual" | "viewport";
  /**
   * Waline only: whether readers may sign in to comment.
   */
  login?: "optional" | "disabled";
  /**
   * Waline only: comments per page.
   */
  pageSize?: number;
  /**
   * Waline only: characters a comment may have.
   */
  maxLength?: number;
  repo?: string;
  repoId?: string;
  category?: string;
  categoryId?: string;
  theme?: "light" | "dark" | "preferred_color_scheme";
  lang?:
    | "en"
    | "zh-CN"
    | "zh-TW"
    | "it"
    | "fr"
    | "de"
    | "es"
    | "ja"
    | "ko"
    | "pt"
    | "ru";
};

export const optionDefaults = {
  appearance: "minimal",
  login: "disabled",
  pageSize: 6,
  maxLength: 2000,
} satisfies Partial<CommentsOptions>;
