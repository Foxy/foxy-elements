/** One part of a description: a top-level heading's text and what follows it. */
export interface Section {
  label: string;
  nodes: Node[];
}

/**
 * Splits a rendered description at its top-level headings, the highest
 * level it uses. `intro` is what comes before the first of them.
 */
export function splitSections(fragment: DocumentFragment): { intro: Node[]; sections: Section[] } {
  const nodes = Array.from(fragment.childNodes);
  const levels = nodes
    .map(node => (node instanceof HTMLElement ? /^H([2-6])$/.exec(node.tagName)?.[1] : undefined))
    .filter((level): level is string => level !== undefined);
  if (!levels.length) return { intro: nodes, sections: [] };

  const top = `H${Math.min(...levels.map(Number))}`;
  const intro: Node[] = [];
  const sections: Section[] = [];
  for (const node of nodes) {
    if (node instanceof HTMLElement && node.tagName === top) {
      sections.push({ label: node.textContent?.trim() ?? '', nodes: [] });
    } else {
      (sections.length ? sections[sections.length - 1].nodes : intro).push(node);
    }
  }
  return { intro, sections };
}
