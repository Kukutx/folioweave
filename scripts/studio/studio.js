import { listedParts, partId, startingPoint } from "./parts.mjs";

const token = document.querySelector('meta[name="studio-token"]').content;
const zh = navigator.language.toLowerCase().startsWith("zh");
const text = zh
  ? {
      title: "FolioWeave 工作台",
      intro:
        "选一个你喜欢的样子。预览用的是你自己的内容，点“使用”之前什么都不会改。",
      personal: "个人网站",
      store: "商店",
      plugins: "插件",
      content: "内容",
      contentIntro:
        "一次改网站的一部分：site.json 里的一块、模板设置、插件选项或某种语言的译文。保存时会用和构建一样的规则检查并发布；检查不过就什么都不写。",
      discard: "放弃修改",
      save: "保存并发布",
      saveAndEnable: "保存并开启",
      editing: (label, where) => `${label}（${where}），JSON 格式`,
      invalidJson: (m) => `JSON 写法有误，没有保存：${m}。改好后再保存。`,
      contentSaved: (label) =>
        `${label} 已保存并发布。正在运行的 npm run dev 会自动更新。`,
      settingsOf: (n) => `${n} 模板设置`,
      optionsOf: (n) => `${n} 插件选项`,
      translationOf: (n) => `译文：${n}`,
      draft: "草稿",
      missingBlock: (n) =>
        `你的资料里还没有${n}，下面是起始内容；保存后加入 site.json。`,
      coverage: (total, missing, list, unchanged, locale) =>
        `共 ${total} 段文字：还缺 ${missing} 段${list && `（${list}）`}，${unchanged} 段仍和 ${locale} 原文一样。`,
      addLanguage: "添加语言",
      add: "添加",
      publishLanguage: "发布这种语言",
      languageAdded: (k) =>
        `已添加 ${k}（草稿），译文从现在的文字开始。翻译完后点“发布这种语言”。`,
      languagePublished: (k) => `${k} 已发布。`,
      unsaved: "当前部分有没保存的修改，确定放弃吗？",
      gone:
        "网站不再用这一部分。换回它的模板或重新打开它的插件才能保存这段文字，也可以放弃修改。",
      needsOptions: (n) =>
        `“${n}”要先填好选项才能打开。在下面的“内容”里填写，再点“保存并开启”。`,
      pluginHasNoPlace: (plugin, template, others) =>
        `“${plugin}”没有打开：${template} 模板没有放它的位置。想用它，请先换成 ${others}。`,
      templateHasNoPlace: (plugin, template, others) =>
        `模板没有换：${template} 没有放“${plugin}”的位置，而它现在开着。请先关掉它，或者改选 ${others}。`,
      current: "当前",
      preview: "用我的内容预览",
      use: "使用这个模板",
      useSample: "使用（先填入示例店铺资料）",
      needs: (blocks) =>
        `需要 ${blocks.map(name).join("、")}；你的资料里还没有。`,
      starting: (n) => `正在启动 ${n} 的预览…第一次打开大约要 15 秒。`,
      ready: (n) => `${n} 的预览好了：`,
      openPreview: "打开预览 ↗",
      stopPreview: "停止预览",
      dismiss: "关闭",
      saved: "已保存。重启 npm run dev 后，你的网站就会用上它。",
      switched: (n) =>
        `网站已换成 ${n}，内容和其他模板的设置都还在。重启 npm run dev 后生效。`,
      failed: "没有成功：",
      offline: "工作台没有回应。请重新运行 npm run studio，再刷新这个页面。",
      confirmSample: (n) =>
        `${n} 需要店铺资料。先把示例资料填进你的 site.json，之后再改成你自己的？`,
    }
  : {
      title: "FolioWeave Studio",
      intro:
        "Choose how your site looks. Previews use your own content and change nothing until you apply a template.",
      personal: "Personal sites",
      store: "Stores",
      plugins: "Plugins",
      content: "Content",
      contentIntro:
        "Edit one part of the site at a time: a block of site.json, the template's settings, a plugin's options or a translation. Saving checks it with the same validation as a build and publishes it; nothing is written if it fails.",
      discard: "Discard changes",
      save: "Save and publish",
      saveAndEnable: "Save and switch on",
      editing: (label, where) => `${label} (${where}), as JSON`,
      invalidJson: (m) =>
        `Not saved, because this is not valid JSON: ${m}. Correct it and save again.`,
      contentSaved: (label) =>
        `${label} is saved and published. A running npm run dev picks it up on its own.`,
      settingsOf: (n) => `${n} settings`,
      optionsOf: (n) => `${n} options`,
      translationOf: (n) => `Translation: ${n}`,
      draft: "draft",
      missingBlock: (n) =>
        `Your profile has no ${n} yet. This is a starting point; saving adds it to site.json.`,
      coverage: (total, missing, list, unchanged, locale) =>
        `${total} texts: ${missing} missing${list && ` (${list})`}, ${unchanged} still worded as in ${locale}.`,
      addLanguage: "Add a language",
      add: "Add",
      publishLanguage: "Publish this language",
      languageAdded: (k) =>
        `${k} is added as a draft; its translation starts from the current wording. Publish it once it is translated.`,
      languagePublished: (k) => `${k} is published.`,
      unsaved: "This part has unsaved changes. Discard them?",
      gone:
        "The site no longer uses this part. Bring its template or plugin back to save this text, or discard it.",
      needsOptions: (n) =>
        `${n} needs its options before it can be switched on. Fill them in under Content below, then press “Save and switch on”.`,
      pluginHasNoPlace: (plugin, template, others) =>
        `${plugin} stays off: the ${template} template has no place for it. To use it, first switch to ${others}.`,
      templateHasNoPlace: (plugin, template, others) =>
        `The template was not changed: ${template} has no place for ${plugin}, which is on. Turn ${plugin} off first, or choose ${others}.`,
      current: "Current",
      preview: "Preview with my content",
      use: "Use this template",
      useSample: "Use, starting from sample shop details",
      needs: (blocks) =>
        `Needs ${blocks.map(name).join(", ")}, which your profile does not have yet.`,
      starting: (n) =>
        `Starting a preview of ${n}… the first load takes about 15 seconds.`,
      ready: (n) => `The preview of ${n} is ready: `,
      openPreview: "Open preview ↗",
      stopPreview: "Stop preview",
      dismiss: "Dismiss",
      saved: "Saved. Restart npm run dev to see it on your site.",
      switched: (n) =>
        `The site now uses ${n}; your content and other templates' settings are kept. Restart npm run dev to see it.`,
      failed: "That did not work: ",
      offline:
        "Studio does not answer. Start it again with npm run studio, then reload this page.",
      confirmSample: (n) =>
        `${n} needs shop details. Add the sample details to your site.json now, to replace with your own later?`,
    };
function name(block) {
  const names = zh
    ? {
        store: "店铺资料",
        photography: "摄影",
        footerBook: "页脚书摘",
        interlude: "插曲",
      }
    : {
        store: "shop details",
        photography: "photography",
        footerBook: "a footer book",
        interlude: "an interlude",
      };
  return names[block] ?? block;
}

function blockName(key) {
  const names = zh
    ? {
        site: "网站与身份",
        features: "功能开关",
        hero: "首屏",
        about: "关于",
        projects: "项目",
        photography: "摄影",
        blog: "博客",
        footerBook: "页脚书摘",
        seo: "搜索与分享",
        interlude: "插曲",
        store: "店铺资料",
        deployment: "部署",
      }
    : {
        site: "Site and identity",
        features: "Features",
        hero: "Opening",
        about: "About",
        projects: "Projects",
        photography: "Photography",
        blog: "Blog",
        footerBook: "Footer book",
        seo: "Search and sharing",
        interlude: "Interlude",
        store: "Shop details",
        deployment: "Deployment",
      };
  return names[key] ?? key;
}

for (const element of document.querySelectorAll("[data-text]")) {
  const value = text[element.dataset.text];
  if (typeof value === "string") element.textContent = value;
}
document.documentElement.lang = zh ? "zh-CN" : "en";
document.title = text.title;

let state;
/** Gallery text in the browser's language when a manifest offers it. */
const language = navigator.language;
function localize(next) {
  const pick = (item) => {
    const t =
      item.translations?.[language] ??
      item.translations?.[language.split("-")[0]];
    return {
      ...item,
      name: t?.name ?? item.name,
      description: t?.description ?? item.description,
    };
  };
  return {
    ...next,
    templates: next.templates.map(pick),
    plugins: next.plugins.map(pick),
  };
}
let category = "personal";
let busy = false;
let watching = null;
const status = document.getElementById("status");

/** One message at a time in the status bar; the reader can always close it. */
function say(message, { kind = "info", link } = {}) {
  status.hidden = false;
  status.dataset.kind = kind;
  const words = document.createElement("span");
  words.className = "status-text";
  words.textContent = message;
  const parts = [words];
  if (link) {
    const anchor = document.createElement("a");
    anchor.href = link;
    anchor.target = "_blank";
    anchor.rel = "noreferrer";
    anchor.textContent = text.openPreview;
    const stop = document.createElement("button");
    stop.type = "button";
    stop.className = "stop";
    stop.textContent = text.stopPreview;
    stop.addEventListener("click", async () => {
      if (await run(() => post("/api/preview/stop"))) status.hidden = true;
    });
    parts.push(anchor, stop);
  } else {
    const close = document.createElement("button");
    close.type = "button";
    close.className = "stop";
    close.textContent = text.dismiss;
    close.addEventListener("click", () => {
      status.hidden = true;
    });
    parts.push(close);
  }
  status.replaceChildren(...parts);
}

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !status.hidden && !state?.preview)
    status.hidden = true;
});

async function request(path, options) {
  const response = await fetch(path, options).catch(() => {
    throw new Error(text.offline);
  });
  const result = await response.json();
  if (!response.ok)
    throw Object.assign(new Error(text.failed + result.error), {
      problem: result.problem,
    });
  return result;
}

const post = (path, body = {}) =>
  request(path, {
    method: "POST",
    headers: { "X-Studio-Token": token, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

async function load() {
  state = localize(await request("/api/state"));
  render();
  followPreview();
}

function render() {
  for (const tab of document.querySelectorAll(".tabs [role=tab]")) {
    const count = state.templates.filter(
      (template) => template.category === tab.dataset.category,
    ).length;
    tab.querySelector(".count").textContent = String(count);
    tab.hidden = count === 0;
    const selected = tab.dataset.category === category;
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
  }
  document
    .getElementById("gallery")
    .setAttribute("aria-labelledby", `tab-${category}`);
  document.querySelector(".main").setAttribute("aria-busy", String(busy));
  const grid = document.getElementById("grid");
  const card = document.getElementById("card");
  grid.replaceChildren(
    ...state.templates
      .filter((template) => template.category === category)
      .map((template, index) => {
        const item = card.content.firstElementChild.cloneNode(true);
        item.dataset.current = String(template.current);
        const thumb = item.querySelector(".thumb");
        if (template.preview) {
          thumb.dataset.image = "";
          thumb.style.backgroundImage = `url("${template.preview}")`;
          thumb.setAttribute("role", "img");
          thumb.setAttribute("aria-label", template.name);
        } else item.querySelector(".placeholder").textContent = template.name;
        item.querySelector(".idx").textContent = String(index + 1).padStart(
          2,
          "0",
        );
        const title = item.querySelector(".name");
        title.textContent = template.name;
        // Every card has the same two buttons: their descriptions say whose.
        title.id = `name-${template.id}`;
        item.querySelector(".current").textContent = text.current;
        item.querySelector(".tag").textContent = template.description;
        item.querySelector(".needs").textContent = template.missing.length
          ? text.needs(template.missing)
          : "";
        const preview = item.querySelector(".preview");
        preview.textContent = text.preview;
        preview.disabled = busy;
        preview.setAttribute("aria-describedby", title.id);
        preview.addEventListener("click", () => openPreview(template));
        const use = item.querySelector(".use");
        const needsSample = template.missing.length > 0;
        use.textContent =
          needsSample && template.sample ? text.useSample : text.use;
        use.disabled =
          busy || template.current || (needsSample && !template.sample);
        use.setAttribute("aria-describedby", title.id);
        use.addEventListener("click", () => useTemplate(template));
        return item;
      }),
  );
  const list = document.getElementById("plugins");
  const row = document.getElementById("plugin");
  list.replaceChildren(
    ...state.plugins.map((plugin) => {
      const item = row.content.firstElementChild.cloneNode(true);
      item.querySelector(".plugin-name").textContent = plugin.name;
      item.querySelector(".plugin-description").textContent =
        plugin.description;
      const toggle = item.querySelector(".switch");
      toggle.setAttribute("aria-checked", String(plugin.enabled));
      toggle.setAttribute("aria-label", plugin.name);
      toggle.disabled = busy;
      toggle.addEventListener("click", () => setPlugin(plugin));
      return item;
    }),
  );
}

/** `explain` may put a problem Studio names into the page's own words. */
async function run(action, explain) {
  busy = true;
  render();
  try {
    state = localize(await action());
    return true;
  } catch (error) {
    const words = error.problem && explain?.(error.problem);
    say(words || error.message, { kind: "error" });
    return false;
  } finally {
    busy = false;
    render();
  }
}

/** A plugin the template has no place for, said with the names on the page. */
function noPlace(words, problem) {
  const named = (items, id) => items.find((item) => item.id === id)?.name ?? id;
  const others = problem.templates.map((id) => named(state.templates, id));
  return (
    others.length > 0 &&
    words(
      named(state.plugins, problem.plugin),
      named(state.templates, problem.template),
      new Intl.ListFormat(zh ? "zh" : "en", { type: "disjunction" }).format(
        others,
      ),
    )
  );
}

/** Switching back is one press, so only the sample shop's details, which stay
 * in site.json, are asked about first. */
async function useTemplate(template) {
  const withSample = template.missing.length > 0;
  if (withSample && !confirm(text.confirmSample(template.name))) return;
  const done = await run(
    () => post(`/api/template/${template.id}/use`, { withSample }),
    (problem) =>
      problem.kind === "slot" && noPlace(text.templateHasNoPlace, problem),
  );
  if (done) {
    say(text.switched(template.name));
    await loadContent();
  }
}

async function setPlugin(plugin) {
  const verb = plugin.enabled ? "disable" : "enable";
  let needsOptions = null;
  const done = await run(
    () => post(`/api/plugin/${plugin.id}/${verb}`),
    (problem) => {
      if (problem.kind === "options" && problem.extension === plugin.id) {
        needsOptions = problem.details;
        return text.needsOptions(plugin.name);
      }
      return (
        problem.kind === "slot" &&
        problem.plugin === plugin.id &&
        noPlace(text.pluginHasNoPlace, problem)
      );
    },
  );
  if (done) {
    say(text.saved);
    await loadContent();
  } else if (needsOptions) await openOptions(plugin, needsOptions);
}

/** Opens the options a plugin needs; saving them switches it on. What is wrong
 * (`details`) is said at once when they were filled in before. */
async function openOptions(plugin, details) {
  const id = partId({ kind: "options", key: plugin.id });
  let next;
  try {
    next = await request("/api/content");
  } catch (error) {
    say(error.message, { kind: "error" });
    return;
  }
  if (id !== selected && dirty() && !confirm(text.unsaved)) return;
  if (id !== selected) showError(null);
  asked = id;
  show(next, id, id === selected ? unsaved() : null);
  if (currentPart()?.filled) showError(details.join("\n"));
  editor.focus();
}

async function openPreview(template) {
  say(text.starting(template.name));
  if (await run(() => post(`/api/template/${template.id}/preview`)))
    followPreview();
}

/** Poll the one running preview until it answers, then offer its link. */
function followPreview() {
  clearTimeout(watching);
  const current = state.preview;
  const label = (id) =>
    state.templates.find((item) => item.id === id)?.name ?? id;
  if (state.previewError) {
    say(text.failed + state.previewError, { kind: "error" });
    return;
  }
  if (!current) return;
  if (current.ready) {
    say(text.ready(label(current.template)), { link: current.url });
    return;
  }
  say(text.starting(label(current.template)));
  watching = setTimeout(async () => {
    try {
      state = localize(await request("/api/state"));
      followPreview();
    } catch (error) {
      say(error.message, { kind: "error" });
    }
  }, 1500);
}

/* Content: one part of the site at a time, as JSON. */
let content = null;
let selected = null;
/** The options opened for a plugin that is off (a part id). */
let asked = null;
/** What the text in the editor started from (parts.mjs). */
let start = null;
const editor = document.getElementById("editor");
const editorError = document.getElementById("editor-error");
const editorHint = document.getElementById("editor-hint");
const publishButton = document.getElementById("publish-language");
const saveButton = document.getElementById("save");
const pretty = (value) => JSON.stringify(value, null, 2);
const currentPart = () => content?.parts.find((part) => partId(part) === selected);
const original = () => pretty(currentPart()?.value);
const dirty = () => content && selected && editor.value !== original();
const unsaved = () => (dirty() ? editor.value : null);

function partLabel(part) {
  if (part.kind === "settings") return text.settingsOf(part.name);
  if (part.kind === "options")
    return `${part.off ? "+ " : ""}${text.optionsOf(part.name)}`;
  if (part.kind === "translation")
    return `${text.translationOf(part.name)}${part.draft ? ` · ${text.draft}` : ""}`;
  return `${part.missing ? "+ " : ""}${blockName(part.key)}`;
}

/** Where the part lives, as the author would find it in the files. */
function partPlace(part) {
  return {
    block: `site.json › ${part.key}`,
    settings: `site.json › template › settings › ${part.key}`,
    options: `site.json › plugins › ${part.key} › options`,
    translation: `content/translations/${part.key}.json`,
  }[part.kind];
}

function partHint(part) {
  // A block can be saved with any template.
  if (part.gone && part.kind !== "block") return text.gone;
  if (part.kind === "translation")
    return text.coverage(
      part.total,
      part.missing.length,
      part.missing.slice(0, 3).join(", ") +
        (part.missing.length > 3 ? " …" : ""),
      part.unchanged.length,
      content.defaultLocale,
    );
  if (part.missing) return text.missingBlock(name(part.key));
  return part.description;
}

function showError(message) {
  editorError.hidden = !message;
  editorError.textContent = message ?? "";
}

function renderContent() {
  const list = document.getElementById("blocks");
  let previousKind = null;
  list.replaceChildren(
    ...content.parts.map((part) => {
      const id = partId(part);
      const tab = document.createElement("button");
      tab.type = "button";
      tab.className = `block${part.kind !== previousKind ? " group-start" : ""}`;
      previousKind = part.kind;
      tab.dataset.missing = String(part.missing === true || part.off === true);
      tab.setAttribute("role", "tab");
      tab.id = `part-${id.replace(/[^A-Za-z0-9-]/g, "-")}`;
      tab.setAttribute("aria-controls", "editor-panel");
      tab.setAttribute("aria-selected", String(id === selected));
      tab.tabIndex = id === selected ? 0 : -1;
      tab.textContent = partLabel(part);
      tab.addEventListener("click", () => select(id));
      return tab;
    }),
  );
  const part = currentPart();
  if (!part) return;
  document
    .getElementById("editor-panel")
    .setAttribute(
      "aria-labelledby",
      `part-${selected.replace(/[^A-Za-z0-9-]/g, "-")}`,
    );
  document.getElementById("editor-label").textContent = text.editing(
    partLabel(part).replace(/^\+ /, ""),
    partPlace(part),
  );
  const hint = partHint(part);
  editorHint.hidden = !hint;
  editorHint.textContent = hint ?? "";
  publishButton.hidden = !(part.kind === "translation" && part.draft);
  saveButton.textContent = part.off ? text.saveAndEnable : text.save;
}

function select(id) {
  if (id === selected || (dirty() && !confirm(text.unsaved))) return;
  showError(null);
  show(content, id);
}

/** Shows the part `keep`, or the first when the site does not have it. With
 * `pending`, the editor's unsaved text, `keep` is the part it belongs to. */
function show(next, keep = selected, pending = null) {
  const parts = listedParts(next.parts, {
    asked,
    unsaved: pending === null ? null : currentPart(),
  });
  content = { ...next, parts };
  selected = parts.some((part) => partId(part) === keep)
    ? keep
    : parts[0] && partId(parts[0]);
  editor.value = pending ?? original();
  start = currentPart()
    ? startingPoint(pending === null ? null : start, currentPart(), next.version)
    : null;
  renderContent();
}

/** The template and plugins decide which settings and blocks the editor
 * offers; an edit in progress stays with its part. */
async function loadContent() {
  const next = await request("/api/content");
  show(next, selected, unsaved());
}

/** Waits for a change of the languages; returns what was typed meanwhile. */
async function typedDuring(change) {
  const before = editor.value;
  const next = await change;
  return { next, typed: editor.value === before ? null : editor.value };
}

document.getElementById("blocks").addEventListener("keydown", (event) => {
  const ids = content.parts.map(partId);
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[
    event.key
  ];
  if (!step) return;
  event.preventDefault();
  const next = ids[(ids.indexOf(selected) + step + ids.length) % ids.length];
  select(next);
  document
    .getElementById(`part-${next.replace(/[^A-Za-z0-9-]/g, "-")}`)
    ?.focus();
});

document.getElementById("add-language").addEventListener("submit", async (event) => {
  event.preventDefault();
  const input = document.getElementById("new-language");
  const locale = input.value.trim();
  if (!locale || (dirty() && !confirm(text.unsaved))) return;
  try {
    const { next, typed } = await typedDuring(
      post("/api/language/add", { locale }),
    );
    const added = next.parts.find(
      (part) =>
        part.kind === "translation" &&
        part.key.toLowerCase() === locale.toLowerCase().replace("_", "-"),
    );
    show(next, added && typed === null ? partId(added) : selected, typed);
    input.value = "";
    say(text.languageAdded(added?.key ?? locale));
  } catch (error) {
    say(error.message, { kind: "error" });
  }
});

publishButton.addEventListener("click", async () => {
  const part = currentPart();
  if (!part || (dirty() && !confirm(text.unsaved))) return;
  try {
    const { next, typed } = await typedDuring(
      post(`/api/language/${part.key}/publish`),
    );
    show(next, selected, typed);
    showError(null);
    say(text.languagePublished(part.key));
  } catch (error) {
    showError(error.message);
  }
});

document.getElementById("discard").addEventListener("click", async () => {
  showError(null);
  show(content);
  // A refused save says to discard: what follows starts from the newer files.
  try {
    await loadContent();
  } catch (error) {
    say(error.message, { kind: "error" });
  }
});

saveButton.addEventListener("click", async () => {
  let value;
  try {
    value = JSON.parse(editor.value);
  } catch (error) {
    showError(text.invalidJson(error.message));
    return;
  }
  const part = currentPart();
  const sent = editor.value;
  saveButton.disabled = true;
  try {
    const next = await post(`/api/content/${part.kind}/${part.key}`, {
      value,
      version: start.version,
      enable: part.off === true,
    });
    // What was typed while it saved is a new unsaved edit, on top of it.
    if (selected === partId(part)) {
      const typed = editor.value === sent ? null : editor.value;
      start = null;
      show(next, selected, typed);
    } else show(next, selected, unsaved());
    showError(null);
    if (part.off) {
      state = localize(await request("/api/state"));
      render();
      say(text.saved);
    } else say(text.contentSaved(partLabel(part).replace(/^\+ /, "")));
  } catch (error) {
    showError(error.message);
  } finally {
    saveButton.disabled = false;
  }
});

editor.addEventListener("keydown", (event) => {
  // Tab indents inside the editor; Escape then Tab leaves it, as usual.
  if (event.key !== "Tab" || event.shiftKey || event.altKey) return;
  if (editor.dataset.escaped === "true") return;
  event.preventDefault();
  editor.setRangeText("  ", editor.selectionStart, editor.selectionEnd, "end");
});
editor.addEventListener("keyup", (event) => {
  if (event.key === "Escape") editor.dataset.escaped = "true";
});
editor.addEventListener("blur", () => delete editor.dataset.escaped);

addEventListener("beforeunload", (event) => {
  if (dirty()) event.preventDefault();
});

function selectTab(tab) {
  category = tab.dataset.category;
  render();
  tab.focus();
}
for (const tab of document.querySelectorAll(".tabs [role=tab]")) {
  tab.addEventListener("click", () => selectTab(tab));
  // The tab pattern: arrows, Home and End move between the visible tabs.
  tab.addEventListener("keydown", (event) => {
    const tabs = [...document.querySelectorAll(".tabs [role=tab]")].filter(
      (item) => !item.hidden,
    );
    const at = tabs.indexOf(tab);
    const next = {
      ArrowRight: tabs[(at + 1) % tabs.length],
      ArrowLeft: tabs[(at - 1 + tabs.length) % tabs.length],
      Home: tabs[0],
      End: tabs[tabs.length - 1],
    }[event.key];
    if (!next) return;
    event.preventDefault();
    selectTab(next);
  });
}

// A site.json that cannot be read leaves nothing to show but the reason.
try {
  await Promise.all([load(), loadContent()]);
} catch (error) {
  say(error.message, { kind: "error" });
}
