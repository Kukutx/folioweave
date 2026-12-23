import { messageLanguage } from "../../i18n/format.ts";
import { discussionLanguage } from "./language.mjs";

const en = {
  heading: "Comments",
  load: "Show comments",
  loading: "Loading comments…",
  retry: "Try again",
  refresh: "Refresh comments",
  unavailable: "Comments are unavailable right now. Please try again.",
  name: "Name",
  email: "Email",
  optional: "optional",
  placeholder: "Write a comment…",
  send: "Post",
  sending: "Posting…",
  login: "Sign in",
  logout: "Sign out",
  reply: "Reply",
  replyTo: "Replying to",
  cancel: "Cancel reply",
  like: "Like",
  unlike: "Unlike",
  latest: "Newest",
  oldest: "Oldest",
  hottest: "Most liked",
  sort: "Sort comments",
  empty: "No comments yet.",
  more: "Show more",
  author: "Author",
  pinned: "Pinned",
  pending: "Awaiting moderation",
  sent: "Posted.",
  review: "Your comment was submitted for moderation.",
  failed: "Could not post your comment. Your text is still here: try again.",
  unknown:
    "The request timed out. Refresh comments before retrying; it may have been received.",
  required: "Enter your name and a comment.",
  invalidEmail: "Enter a valid email or leave it blank.",
  tooLong: "Your comment is too long. Shorten it to {max} characters.",
  loginFailed:
    "Sign-in could not be completed. You can still comment as a guest.",
  loginUnavailable:
    "Sign-in needs session storage. You can still comment as a guest.",
  comments: "comments",
  commentOne: "comment",
  likesFailed: "Could not update the like. Please try again.",
  // GitHub Discussions (Giscus)
  discussion: "Discussion",
  giscusIntro:
    "Comments are hosted on GitHub. Load the discussion to read or reply.",
  giscusFailed:
    "Comments could not load. You can retry or open the discussions on GitHub.",
  loadComments: "Load comments",
  retryComments: "Retry comments",
  loadingDiscussion: "Loading discussion…",
  githubDiscussions: "Discussions on GitHub",
};
const it: typeof en = {
  heading: "Commenti",
  load: "Mostra i commenti",
  loading: "Caricamento dei commenti…",
  retry: "Riprova",
  refresh: "Aggiorna i commenti",
  unavailable: "I commenti non sono disponibili al momento. Riprova.",
  name: "Nome",
  email: "Email",
  optional: "facoltativa",
  placeholder: "Scrivi un commento…",
  send: "Pubblica",
  sending: "Pubblicazione…",
  login: "Accedi",
  logout: "Esci",
  reply: "Rispondi",
  replyTo: "In risposta a",
  cancel: "Annulla la risposta",
  like: "Mi piace",
  unlike: "Non mi piace più",
  latest: "Più recenti",
  oldest: "Meno recenti",
  hottest: "Più apprezzati",
  sort: "Ordina i commenti",
  empty: "Ancora nessun commento.",
  more: "Mostra altri",
  author: "Autore",
  pinned: "In evidenza",
  pending: "In attesa di moderazione",
  sent: "Pubblicato.",
  review: "Il tuo commento è stato inviato e comparirà dopo la moderazione.",
  failed:
    "Non è stato possibile pubblicare il commento. Il testo è ancora qui: riprova.",
  unknown:
    "La richiesta è scaduta. Aggiorna i commenti prima di riprovare: potrebbe essere già arrivata.",
  required: "Inserisci il tuo nome e un commento.",
  invalidEmail: "Inserisci un'email valida o lascia vuoto il campo.",
  tooLong: "Il commento è troppo lungo. Accorcialo a {max} caratteri.",
  loginFailed:
    "Non è stato possibile completare l'accesso. Puoi comunque commentare come ospite.",
  loginUnavailable:
    "L'accesso richiede la memoria di sessione del browser. Puoi comunque commentare come ospite.",
  comments: "commenti",
  commentOne: "commento",
  likesFailed: "Non è stato possibile aggiornare il «Mi piace». Riprova.",
  discussion: "Discussione",
  giscusIntro:
    "I commenti sono ospitati su GitHub. Carica la discussione per leggerla o rispondere.",
  giscusFailed:
    "Non è stato possibile caricare i commenti. Puoi riprovare o aprire le discussioni su GitHub.",
  loadComments: "Carica i commenti",
  retryComments: "Ricarica i commenti",
  loadingDiscussion: "Caricamento della discussione…",
  githubDiscussions: "Discussioni su GitHub",
};
const zh: typeof en = {
  heading: "评论",
  load: "查看评论",
  loading: "正在加载评论…",
  retry: "重试",
  refresh: "刷新评论",
  unavailable: "评论暂时无法加载，请稍后重试。",
  name: "称呼",
  email: "邮箱",
  optional: "选填",
  placeholder: "写评论…",
  send: "发表",
  sending: "正在发表…",
  login: "登录",
  logout: "退出",
  reply: "回复",
  replyTo: "回复",
  cancel: "取消回复",
  like: "赞",
  unlike: "取消赞",
  latest: "最新",
  oldest: "最早",
  hottest: "热门",
  sort: "评论排序",
  empty: "暂无评论",
  more: "查看更多",
  author: "作者",
  pinned: "置顶",
  pending: "等待审核",
  sent: "已发表",
  review: "留言已提交，审核后公开显示。",
  failed: "发表失败，输入的内容还在，请重试。",
  unknown: "请求超时。留言可能已送达，请先刷新评论再决定是否重试。",
  required: "请填写称呼和留言内容。",
  invalidEmail: "请输入有效邮箱，或留空。",
  tooLong: "留言太长了，请缩短到 {max} 个字符以内。",
  loginFailed: "登录未完成，你仍可直接以访客身份留言。",
  loginUnavailable: "登录需要浏览器会话存储，你仍可直接以访客身份留言。",
  comments: "条评论",
  commentOne: "条评论",
  likesFailed: "点赞未成功，请重试。",
  discussion: "讨论",
  giscusIntro: "评论托管在 GitHub 上。加载讨论后即可阅读或回复。",
  giscusFailed: "评论无法加载。可以重试，或到 GitHub 上打开讨论。",
  loadComments: "加载评论",
  retryComments: "重新加载评论",
  loadingDiscussion: "正在加载讨论…",
  githubDiscussions: "GitHub 上的讨论",
};
const copies = { en, it, zh };

/** Which wording serves the comments' language (a site locale or a provider
 * language such as `zh-TW`), chosen like every other dictionary. */
export function commentLanguage(lang: string): keyof typeof copies {
  return messageLanguage(lang, ["en", "it", "zh"] as const);
}

export function commentCopy(lang: string): typeof en {
  return copies[commentLanguage(lang)];
}
export type CommentCopy = typeof en;

/** What the comments say and in which language, picked on the server so the
 * browser receives one language's wording. */
export type CommentWords = {
  /** The discussion's language, which the provider receives (`zh-TW`). */
  lang: string;
  /** The `lang` of `copy`, for the section that shows it. */
  copyLang: string;
  copy: CommentCopy;
};

export function commentWords(locale: string, lang?: string): CommentWords {
  const discussion = lang ?? discussionLanguage(locale);
  const language = commentLanguage(discussion);
  return {
    lang: discussion,
    copyLang: { en: "en", it: "it", zh: "zh-CN" }[language],
    copy: copies[language],
  };
}
