// Which parts the content editor lists, apart from the page so a test can
// run it (qa/studio.test.mjs).

export const partId = (part) => `${part.kind}:${part.key}`;

/**
 * The parts to list out of those Studio offers. The options of a plugin that
 * is off are listed once the owner has tried to switch it on (`asked`, a part
 * id). `unsaved` is the part being edited when it has text that is not saved:
 * when the site no longer has that part (its plugin was turned off, another
 * template is used) it stays in the list, marked `gone`, so its text is
 * neither lost nor shown as another part's.
 */
export function listedParts(offered, { asked = null, unsaved = null } = {}) {
  const parts = offered.filter(
    (part) => !part.gone && (!part.off || partId(part) === asked),
  );
  if (unsaved && !parts.some((part) => partId(part) === partId(unsaved)))
    parts.push({ ...unsaved, gone: true });
  return parts;
}
