// Profile → Ticket Club. Each ticket on the line is one of the author's destinations: names, handles and
// links come from the profile (or the `tickets` option); the design's own wording (labels, hints, the
// tickets' printed lines) comes from the `labels` option and the defaults below: the original's words, in
// the page's language (English, Italian or Chinese).

import type { TemplateContext } from "@/extension";
import { format, pickMessages } from "@/i18n/format";
import { localizeHref } from "@/i18n/site";
import { shortLink } from "./links";
import { qrPath } from "./qr";

export type IconName = "web" | "github" | "chat";

export type ClubLabels = {
  brandTop: string;
  brandBottom: string;
  edition: string;
  tagline: string;
  titleTop: string;
  titleBottom: string;
  subLead: string;
  subTail: string;
  edit: string;
  fresh: string;
  pass: string;
  club: string;
  year: string;
  pull: string;
  taken: string;
  again: string;
  hintIdle: string;
  hintPull: string;
  hintDone: string;
  clipboard: string;
  clipboardFoot: string;
  keys: string;
  copyFailed: string;
  writing: string;
  envelopeTo: string;
  envelopeDate: string;
  envelopeHint: string;
  envelopeOpening: string;
  envelopeTag: string;
  letterTitle: string;
  letterGreeting: string;
  close: string;
  previous: string;
  next: string;
  stampCity: string;
  stampCaption: string;
  stampRainy: string;
  stampPost: string;
  stampWithLove: string;
  allPosts: string;
  readPost: string;
  minutes: string;
  backHome: string;
  notFoundKicker: string;
  notFoundTop: string;
  notFoundBottom: string;
  notFoundText: string;
};

type Role = "web" | "code" | "contact";
type RoleWords = { kind: string; title: string[]; sub: string };

/** The design's wording. `year`, `writing` and `envelopeDate` are filled from the profile. */
type ClubWords = {
  labels: Omit<ClubLabels, "year" | "writing" | "envelopeDate">;
  /** The original's three tickets, by what they point at. */
  roles: Record<Role, RoleWords>;
  /** The second ticket's kicker when it points at a project rather than a repository. */
  project: string;
  website: string;
  email: string;
  takeEmail: string;
  /** `{name}` is the profile's label for the link, in capitals. */
  takeProfile: string;
  takeLink: string;
  emailToast: string;
  /** `{label}` is the ticket's label. */
  linkToast: string;
};

const en: ClubWords = {
  labels: {
    brandTop: "YOUR LITTLE",
    brandBottom: "LINK COLLECTION",
    edition: "PERSONAL EDITION",
    tagline: "GOOD THINGS. PASSED ALONG.",
    titleTop: "TICKET",
    titleBottom: "CLUB",
    subLead: "A little piece of my internet.",
    subTail: "Tear one off. Make it yours.",
    edit: "Edit your links",
    fresh: "Fresh tickets",
    pass: "PERSONAL PASS",
    club: "TICKET CLUB",
    pull: "PULL TO COLLECT",
    taken: "TAKEN. GOOD CHOICE.",
    again: "PRINT ANOTHER ↻",
    hintIdle: "A whole collection. In good hands.",
    hintPull: "One little pull. One good link.",
    hintDone: "A good link, ready to go. ⌘ V",
    clipboard: "Clipboard",
    clipboardFoot: "Copied & ready to paste.",
    keys: "⌘ V",
    copyFailed: "Couldn’t copy. It’s {link}",
    envelopeTo: "To: You",
    envelopeHint: "Drag to tear the envelope, or tap to open",
    envelopeOpening: "Opening your letter...",
    envelopeTag: "drag",
    letterTitle: "A little about me",
    letterGreeting: "Dear friend,",
    close: "Close",
    previous: "Previous",
    next: "Next",
    stampCity: "SINGAPORE",
    stampCaption: "SHOPHOUSES",
    stampRainy: "RAINY DAYS",
    stampPost: "POST",
    stampWithLove: "WITH LOVE",
    allPosts: "ALL",
    readPost: "READ IT",
    minutes: "MIN",
    backHome: "BACK TO THE LINE",
    notFoundKicker: "NOT FOUND",
    notFoundTop: "LOST",
    notFoundBottom: "TICKET.",
    notFoundText: "This page isn’t on the line.",
  },
  roles: {
    web: {
      kind: "THE WEBSITE",
      title: ["A LITTLE", "ABOUT ME."],
      sub: "A home for ideas & things I make.",
    },
    code: {
      kind: "THE REPOSITORY",
      title: ["BUILT TO", "BE OPEN."],
      sub: "Good things are better when shared.",
    },
    contact: {
      kind: "THE CONVERSATION",
      title: ["KEEP IN", "TOUCH."],
      sub: "Every good thing starts with a hello.",
    },
  },
  project: "THE PROJECT",
  website: "Website",
  email: "Email",
  takeEmail: "TAKE MY EMAIL",
  takeProfile: "TAKE MY {name}",
  takeLink: "TAKE MY LINK",
  emailToast: "Email copied. All yours.",
  linkToast: "{label} link copied. All yours.",
};

const it: ClubWords = {
  labels: {
    brandTop: "LA TUA PICCOLA",
    brandBottom: "RACCOLTA DI LINK",
    edition: "EDIZIONE PERSONALE",
    tagline: "COSE BELLE. DI MANO IN MANO.",
    titleTop: "TICKET",
    titleBottom: "CLUB",
    subLead: "Un piccolo pezzo del mio internet.",
    subTail: "Strappane uno. È tuo.",
    edit: "Modifica i tuoi link",
    fresh: "Biglietti nuovi",
    pass: "PASS PERSONALE",
    club: "TICKET CLUB",
    pull: "TIRA PER STACCARE",
    taken: "PRESO. OTTIMA SCELTA.",
    again: "STAMPANE UN ALTRO ↻",
    hintIdle: "Tutta la collezione. In buone mani.",
    hintPull: "Un piccolo strappo. Un buon link.",
    hintDone: "Un buon link, pronto all’uso. ⌘ V",
    clipboard: "Appunti",
    clipboardFoot: "Copiato e pronto da incollare.",
    keys: "⌘ V",
    copyFailed: "Copia non riuscita. Eccolo: {link}",
    envelopeTo: "Per: te",
    envelopeHint: "Trascina per strappare la busta, o tocca per aprirla",
    envelopeOpening: "Apro la tua lettera...",
    envelopeTag: "tira",
    letterTitle: "Due parole su di me",
    letterGreeting: "Ciao,",
    close: "Chiudi",
    previous: "Precedente",
    next: "Successiva",
    stampCity: "SINGAPORE",
    stampCaption: "SHOPHOUSE",
    stampRainy: "GIORNI DI PIOGGIA",
    stampPost: "POSTE",
    stampWithLove: "CON AFFETTO",
    allPosts: "TUTTI",
    readPost: "LEGGILO",
    minutes: "MIN",
    backHome: "TORNA AL FILO",
    notFoundKicker: "NON TROVATO",
    notFoundTop: "BIGLIETTO",
    notFoundBottom: "SMARRITO.",
    notFoundText: "Questa pagina non è appesa al filo.",
  },
  roles: {
    web: {
      kind: "IL SITO",
      title: ["DUE PAROLE", "SU DI ME."],
      sub: "Una casa per le idee e le cose che creo.",
    },
    code: {
      kind: "IL REPOSITORY",
      title: ["CODICE", "APERTO."],
      sub: "Le cose belle vanno condivise.",
    },
    contact: {
      kind: "LA CONVERSAZIONE",
      title: ["RESTIAMO", "IN CONTATTO."],
      sub: "Ogni cosa bella comincia con un ciao.",
    },
  },
  project: "IL PROGETTO",
  website: "Sito",
  email: "Email",
  takeEmail: "PRENDI LA MIA EMAIL",
  takeProfile: "PRENDI IL MIO {name}",
  takeLink: "PRENDI IL MIO LINK",
  emailToast: "Email copiata. È tutta tua.",
  linkToast: "Link di {label} copiato. È tutto tuo.",
};

const zh: ClubWords = {
  labels: {
    brandTop: "你的小小",
    brandBottom: "链接合集",
    edition: "个人特辑",
    tagline: "好东西，传下去。",
    titleTop: "TICKET",
    titleBottom: "CLUB",
    subLead: "我在互联网上的一小块地方。",
    subTail: "撕下一张，就归你了。",
    edit: "编辑你的链接",
    fresh: "换一批票",
    pass: "个人通行证",
    club: "TICKET CLUB",
    pull: "往下拉，领一张",
    taken: "领好了，好眼光。",
    again: "再印一张 ↻",
    hintIdle: "整套收藏，交给你了。",
    hintPull: "轻轻一拉，一个好链接。",
    hintDone: "好链接已备好。⌘ V",
    clipboard: "剪贴板",
    clipboardFoot: "已复制，随时可以粘贴。",
    keys: "⌘ V",
    copyFailed: "没能复制。链接是 {link}",
    envelopeTo: "致：你",
    envelopeHint: "拖动撕开信封，或点一下打开",
    envelopeOpening: "正在打开你的信……",
    envelopeTag: "拖动",
    letterTitle: "关于我的一点事",
    letterGreeting: "亲爱的朋友：",
    close: "关闭",
    previous: "上一页",
    next: "下一页",
    stampCity: "新加坡",
    stampCaption: "店屋",
    stampRainy: "雨天",
    stampPost: "邮政",
    stampWithLove: "满怀爱意",
    allPosts: "全部",
    readPost: "去读",
    minutes: "分钟",
    backHome: "回到绳上",
    notFoundKicker: "未找到",
    notFoundTop: "遗失的",
    notFoundBottom: "车票。",
    notFoundText: "这一页没有挂在绳上。",
  },
  roles: {
    web: {
      kind: "网站",
      title: ["关于我的", "一点小事。"],
      sub: "存放想法和作品的地方。",
    },
    code: {
      kind: "代码仓库",
      title: ["为开放", "而生。"],
      sub: "好东西，分享了才更好。",
    },
    contact: {
      kind: "对话",
      title: ["保持", "联系。"],
      sub: "所有美好，都从一声你好开始。",
    },
  },
  project: "项目",
  website: "网站",
  email: "邮箱",
  takeEmail: "拿走我的邮箱",
  takeProfile: "拿走我的 {name}",
  takeLink: "拿走我的链接",
  emailToast: "邮箱已复制，归你了。",
  linkToast: "{label} 链接已复制，归你了。",
};

const wordsFor = (context: TemplateContext) =>
  pickMessages({ en, it, zh }, context.language.locale);

export type TicketOption = {
  link: string;
  title?: string[];
  kicker?: string;
  subtitle?: string;
  stub?: string;
  label?: string;
  toast?: string;
  icon?: IconName;
  light?: boolean;
};
export type ClubOptions = {
  labels?: Partial<ClubLabels>;
  tickets?: TicketOption[];
  editionPath?: string;
};

/** A ticket as the page draws it. */
export type Ticket = {
  n: string;
  kind: string;
  title: string[];
  sub: string;
  take: string;
  /** what the stub hands out (and the QR code carries) */
  link: string;
  /** clipboard row title */
  label: string;
  icon: IconName;
  toast: string;
  light: boolean;
};

const ICON: Record<Role, IconName> = {
  web: "web",
  code: "github",
  contact: "chat",
};
const CODE_HOSTS =
  /^https?:\/\/(?:www\.)?(?:github\.com|gitlab\.com|codeberg\.org|bitbucket\.org)\//i;
const roleOf = (link: string): Role =>
  /^(?:mailto|tel|sms):/i.test(link)
    ? "contact"
    : CODE_HOSTS.test(link)
      ? "code"
      : "web";

const absolute = (origin: string, href: string) =>
  href.startsWith("/") ? `${origin.replace(/\/$/, "")}${href}` : href;

export function clubLabels(context: TemplateContext): ClubLabels {
  const options = context.options as ClubOptions;
  const { city } = context.site.location;
  return {
    ...wordsFor(context).labels,
    year: `${context.site.copyrightYear} · ∞`,
    writing: context.writing.title.toLocaleUpperCase(
      context.site.identity.locale,
    ),
    envelopeDate: [city, String(context.site.copyrightYear)]
      .filter(Boolean)
      .join(", "),
    ...options.labels,
  };
}

/** The tickets: the option's list, or one per destination the profile has (site, code, contact). */
export function ticketsOf(context: TemplateContext): Ticket[] {
  const options = context.options as ClubOptions;
  const { site, features } = context;
  const words = wordsFor(context);
  const origin = site.origin.replace(/\/$/, "");
  type Draft = {
    role: Role;
    link: string;
    label: string;
    take?: string;
    toast?: string;
    o?: TicketOption;
  };
  let drafts: Draft[];
  if (options.tickets?.length) {
    drafts = options.tickets.slice(0, 3).map((o) => {
      const link = absolute(origin, o.link.trim());
      const role = roleOf(link);
      return {
        role,
        link,
        label:
          o.label ??
          (role === "web"
            ? new URL(link, origin).hostname.replace(/^www\./, "")
            : shortLink(link)),
        o,
      };
    });
  } else {
    drafts = [{ role: "web", link: origin, label: words.website }];
    // built to be open: a code profile, else the first project with a link of its own
    const code = site.socialLinks.find(
      (l) => l.icon === "github" || CODE_HOSTS.test(l.href),
    );
    const project = features.work
      ? context.projects
          .filter((p) => p.enabled)
          .flatMap((p) =>
            (p.actions ?? [])
              .filter((a) => a.href)
              .map((a) => ({ name: p.name, href: absolute(origin, a.href) })),
          )[0]
      : undefined;
    if (code) drafts.push({ role: "code", link: code.href, label: code.label });
    else if (project)
      drafts.push({ role: "code", link: project.href, label: project.name });
    // keep in touch: e-mail, else the first other social profile
    const email = site.contact?.email.trim() ?? "";
    const social = site.socialLinks.find(
      (l) =>
        l !== code &&
        l.icon !== "email" &&
        l.icon !== "website" &&
        l.href !== origin,
    );
    if (email)
      drafts.push({
        role: "contact",
        link: `mailto:${email}`,
        label: words.email,
        take: words.takeEmail,
        toast: words.emailToast,
      });
    else if (social)
      drafts.push({
        role: "contact",
        link: social.href,
        label: social.label,
        take: format(words.takeProfile, {
          name: social.label.toLocaleUpperCase(site.identity.locale),
        }),
      });
  }
  return drafts.map((d, i) => {
    const r = words.roles[d.role];
    const o = d.o;
    // a project link on the second ticket is not a repository
    const kind =
      o?.kicker ??
      (d.role === "code" && !CODE_HOSTS.test(d.link) ? words.project : r.kind);
    return {
      n: String(i + 1).padStart(2, "0"),
      kind,
      title: o?.title?.length ? o.title.slice(0, 2) : r.title,
      sub: o?.subtitle ?? r.sub,
      take: o?.stub ?? d.take ?? words.takeLink,
      link: d.link,
      label: d.label,
      icon:
        o?.icon ??
        (d.role === "code" && !CODE_HOSTS.test(d.link) ? "web" : ICON[d.role]),
      toast: o?.toast ?? d.toast ?? format(words.linkToast, { label: d.label }),
      light: o?.light ?? i === 0,
    };
  });
}

/** The letter in the personal edition: the biography's story (feature switch respected). */
export function letterOf(context: TemplateContext) {
  if (!context.features.about) return null;
  const paragraphs = context.biography.story
    .map((p) => p.filter((s) => s.text.trim()))
    .filter((p) => p.length)
    .map((p) => p.map((s) => ({ text: s.text, mark: s.tone === "highlight" })));
  return paragraphs.length ? paragraphs : null;
}

export const editionPathOf = (context: TemplateContext) =>
  (context.options as ClubOptions).editionPath || "edition";

/** Everything the line's page needs, serialisable for the client island. */
export function buildClub(context: TemplateContext) {
  const labels = clubLabels(context);
  const tickets = ticketsOf(context);
  const letter = letterOf(context);
  return {
    labels,
    // each ticket's QR code is encoded here, on the server: the encoder only reaches the browser if a visitor
    // types a link of their own
    tickets: tickets.map((ticket) => ({ ...ticket, qr: qrPath(ticket.link) })),
    name: context.site.identity.name.toLocaleUpperCase(
      context.site.identity.locale,
    ),
    edition: letter
      ? localizeHref(`/${editionPathOf(context)}`, context.language)
      : null,
    writing: context.capabilities.writing
      ? localizeHref("/blogs", context.language)
      : null,
  };
}
export type ClubData = ReturnType<typeof buildClub>;
