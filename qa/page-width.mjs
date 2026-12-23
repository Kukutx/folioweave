/**
 * How far the page reaches past the window, and the outermost elements that
 * do; null when it fits. Several templates hide sideways overflow on the
 * document, so there nothing scrolls and what sticks out is cut off instead:
 * the page is measured as if they did not.
 */
export function pageOverflow(page) {
  return page.evaluate(() => {
    const roots = [document.documentElement, document.body];
    const styles = roots.map((root) => root.style.overflowX);
    for (const root of roots)
      root.style.setProperty("overflow-x", "visible", "important");
    const width = document.documentElement.clientWidth;
    const excess = document.documentElement.scrollWidth - width;
    const describe = (element) =>
      element.tagName.toLowerCase() +
      (element.id ? `#${element.id}` : "") +
      [...element.classList]
        .slice(0, 2)
        .map((name) => `.${name}`)
        .join("");
    const offenders =
      excess <= 0
        ? []
        : [...document.body.querySelectorAll("*")]
            .filter((element) => {
              const box = element.getBoundingClientRect();
              return box.width > 0 && box.right > width + 1;
            })
            .filter(
              (element, _index, all) =>
                !all.some(
                  (other) => other !== element && other.contains(element),
                ),
            )
            .slice(0, 3)
            .map(describe);
    roots.forEach((root, index) => {
      root.style.overflowX = styles[index];
    });
    return excess > 0 ? { excess, offenders } : null;
  });
}
