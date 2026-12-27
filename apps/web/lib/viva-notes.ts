export interface VivaNotes {
  weak: string[]
  solid: string[]
  covered: string[]
}

const SECTIONS: Record<string, keyof VivaNotes> = {
  'weak answers': 'weak',
  'now solid': 'solid',
  covered: 'covered',
}

const plain = (text: string) => text.replace(/\*\*|__/g, '').trim()

/**
 * Splits the note-taker's markdown (sections named in lib/mode.ts) into lists.
 * Returns null when the weak-answers section is missing, so the page can show
 * the raw text: a model that drifts from the format must not look like a
 * student with nothing left to work on.
 */
export function parseVivaNotes(markdown: string): VivaNotes | null {
  const notes: VivaNotes = { weak: [], solid: [], covered: [] }
  const seen = new Set<keyof VivaNotes>()
  let section: keyof VivaNotes | null = null

  for (const line of markdown.split('\n')) {
    let text = line.trim()
    if (!text) continue

    // Matches "**Weak answers**", "## Weak answers:" and "**Covered:** sampling"
    const heading = /^[#*_\s]*(weak answers|now solid|covered)\b\s*[*_:]*\s*(.*)$/i.exec(text)
    const isHeading = heading && (/^[#*_]/.test(text) || !heading[2]) && !/^[*]\s/.test(text)
    if (isHeading) {
      section = SECTIONS[heading[1].toLowerCase()]
      seen.add(section)
      text = heading[2]
    }
    if (!section || !text) continue

    const bullet = /^(?:[-*•]|\d+[.)])\s+(.*)$/.exec(text)
    const item = plain(bullet ? bullet[1] : text)
    if (!item || /^\(?none\b[^a-z]*$/i.test(item)) continue

    const items = notes[section]
    // Indented bullets and plain lines continue the item above them
    const continues = items.length > 0 && !isHeading && (!bullet || /^\s{2,}/.test(line))
    if (continues) items[items.length - 1] += ` ${item}`
    else items.push(item)
  }

  return seen.has('weak') ? notes : null
}
