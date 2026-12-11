import { pickMessages } from "@/i18n/format";

/**
 * The shared blog components' wording, by language: the article page, the
 * post cards, tag pages, search and the small tools around them. The page
 * picks one language on the server and passes it down, so client components
 * receive only that one.
 */
const en = {
  backToBlog: "Back to Blogs",
  home: "Home",
  allPosts: "All posts",
  onThisPage: "On this page",
  articleTags: "Article tags",
  allTags: "All tags",
  minRead: "{n} min read",
  readPost: "Read post",
  /** Under a tag page's title. */
  tagCountOne: "{count} post tagged",
  tagCountMany: "{count} posts tagged",
  /** A tag page's description for search engines. */
  taggedOne: "{count} post tagged {tag}.",
  taggedMany: "{count} posts tagged {tag}.",
  copyright: "© {year} {name}. All rights reserved.",
  linkToSection: "Link to this section",
  copy: "Copy",
  copied: "Copied",
  /** A wide table that scrolls sideways. */
  table: "Table",
  /** A task list's checkbox, by its state. */
  taskDone: "Done",
  taskNotDone: "Not done",
  backToTop: "Back to top",
  search: "Search",
  searchPosts: "Search posts",
  searchFailed: "Search could not load. Click Search to retry.",
  closeSearch: "Close search",
  searchPlaceholder: "Title, summary or tag…",
  clearSearch: "Clear search",
  searchHint: "Find articles by title, summary and tags",
  resultsOne: "{count} result",
  resultsMany: "{count} results",
  recentPosts: "Recent posts",
  noMatches: "No matching posts",
  noMatchesHint: "Try a shorter keyword, or clear your search.",
  showMore: "Show more",
};

export type BlogMessages = typeof en;

const it: BlogMessages = {
  backToBlog: "Torna al blog",
  home: "Home",
  allPosts: "Tutti gli articoli",
  onThisPage: "In questa pagina",
  articleTags: "Tag dell'articolo",
  allTags: "Tutti i tag",
  minRead: "{n} min di lettura",
  readPost: "Leggi l'articolo",
  tagCountOne: "{count} articolo con questo tag",
  tagCountMany: "{count} articoli con questo tag",
  taggedOne: "{count} articolo con il tag {tag}.",
  taggedMany: "{count} articoli con il tag {tag}.",
  copyright: "© {year} {name}. Tutti i diritti riservati.",
  linkToSection: "Link a questa sezione",
  copy: "Copia",
  copied: "Copiato",
  table: "Tabella",
  taskDone: "Fatto",
  taskNotDone: "Da fare",
  backToTop: "Torna su",
  search: "Cerca",
  searchPosts: "Cerca negli articoli",
  searchFailed:
    "Non è stato possibile caricare la ricerca. Fai clic su Cerca per riprovare.",
  closeSearch: "Chiudi la ricerca",
  searchPlaceholder: "Titolo, descrizione o tag…",
  clearSearch: "Cancella la ricerca",
  searchHint: "Trova gli articoli per titolo, descrizione e tag",
  resultsOne: "{count} risultato",
  resultsMany: "{count} risultati",
  recentPosts: "Articoli recenti",
  noMatches: "Nessun articolo trovato",
  noMatchesHint: "Prova con una parola più breve, oppure cancella la ricerca.",
  showMore: "Mostra altri",
};

const zh: BlogMessages = {
  backToBlog: "返回博客",
  home: "首页",
  allPosts: "全部文章",
  onThisPage: "本页目录",
  articleTags: "文章标签",
  allTags: "全部标签",
  minRead: "阅读约 {n} 分钟",
  readPost: "阅读全文",
  tagCountOne: "共 {count} 篇文章",
  tagCountMany: "共 {count} 篇文章",
  taggedOne: "标签为“{tag}”的文章共 {count} 篇。",
  taggedMany: "标签为“{tag}”的文章共 {count} 篇。",
  copyright: "© {year} {name} 版权所有",
  linkToSection: "本节链接",
  copy: "复制",
  copied: "已复制",
  table: "表格",
  taskDone: "已完成",
  taskNotDone: "未完成",
  backToTop: "回到顶部",
  search: "搜索",
  searchPosts: "搜索文章",
  searchFailed: "搜索暂时无法加载，请再次点击搜索重试。",
  closeSearch: "关闭搜索",
  searchPlaceholder: "搜索标题、摘要或标签…",
  clearSearch: "清空搜索",
  searchHint: "按标题、摘要和标签查找文章",
  resultsOne: "找到 {count} 篇文章",
  resultsMany: "找到 {count} 篇文章",
  recentPosts: "最近发布",
  noMatches: "没有找到匹配的文章",
  noMatchesHint: "试试更短的关键词，或清空搜索。",
  showMore: "显示更多",
};

export const blogMessages = (locale: string) =>
  pickMessages<BlogMessages>({ en, it, zh }, locale);

const SEARCH_KEYS = [
  "search",
  "searchPosts",
  "searchFailed",
  "closeSearch",
  "searchPlaceholder",
  "clearSearch",
  "searchHint",
  "resultsOne",
  "resultsMany",
  "recentPosts",
  "noMatches",
  "noMatchesHint",
  "showMore",
] as const satisfies readonly (keyof BlogMessages)[];

/** What the search button and its panel say, the only wording they ship. */
export type BlogSearchMessages = Pick<
  BlogMessages,
  (typeof SEARCH_KEYS)[number]
>;

export const blogSearchMessages = (locale: string): BlogSearchMessages => {
  const messages = blogMessages(locale);
  return Object.fromEntries(
    SEARCH_KEYS.map((key) => [key, messages[key]]),
  ) as BlogSearchMessages;
};
