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

/**
 * What the text in the editor started from: the part's value and the version
 * of the site's files it was read at. Text that is not saved keeps its start
 * while the page loads newer files, unless the part is still the same in them:
 * then saving it cannot undo what someone else changed. Otherwise the save is
 * sent with the old version, and Studio refuses it; so is that of a block
 * someone else removed, which would put it back.
 */
export function startingPoint(start, part, version) {
  const id = partId(part);
  const value = JSON.stringify(part.value);
  const removed = part.gone && part.kind === "block" && !part.missing;
  return start?.id === id && (removed || start.value !== value)
    ? start
    : { id, value, version };
}
