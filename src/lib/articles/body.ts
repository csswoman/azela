/** A stretch of an article: an optional title, an optional step number and its paragraphs. */
export interface ArticleBlock {
  heading?: string;
  step?: number;
  paragraphs: string[];
}

// Article paragraphs are plain strings that often pack "Title: text" or "1) Title: text 2) Title: text"
// into one block. Splitting them only changes the layout: every word stays.
const LEAD_RE = /^([^:.!?]{3,60}):\s+([\s\S]+)$/;
const TITLE_ONLY_RE = /^[^:.!?]{3,60}:$/;
const LONG_PARAGRAPH = 380;
const PARAGRAPH_TARGET = 300;

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Long paragraphs are cut between sentences. */
function splitParagraph(text: string): string[] {
  if (text.length <= LONG_PARAGRAPH) return [text];
  const out: string[] = [];
  for (const sentence of text.split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÑ¿¡])/)) {
    const last = out.length - 1;
    if (last >= 0 && out[last].length + sentence.length <= PARAGRAPH_TARGET) out[last] += ` ${sentence}`;
    else out.push(sentence);
  }
  return out;
}

function toBlock(text: string, step?: number): ArticleBlock {
  const lead = text.match(LEAD_RE);
  if (lead) return { heading: lead[1], step, paragraphs: splitParagraph(capitalize(lead[2])) };
  if (TITLE_ONLY_RE.test(text)) return { heading: text.slice(0, -1), step, paragraphs: [] };
  return { step, paragraphs: splitParagraph(text) };
}

function splitNumbered(text: string): { intro: string; items: string[] } | null {
  const marks: { at: number; end: number }[] = [];
  for (const m of text.matchAll(/(?:^|\s)(\d{1,2})[).]\s+(?=[A-ZÁÉÍÓÚÑ¿¡])/g)) {
    if (Number(m[1]) !== marks.length + 1) continue;
    marks.push({ at: m.index, end: m.index + m[0].length });
  }
  if (marks.length === 0) return null;
  const items = marks.map((m, i) => text.slice(m.end, marks[i + 1]?.at ?? text.length).trim());
  // A single "1)" is only a step when it has its own title and the list goes on in the next paragraph.
  if (items.length === 1 && !LEAD_RE.test(items[0])) return null;
  return { intro: text.slice(0, marks[0].at).trim(), items };
}

export function parseArticleBody(fullText: string[]): ArticleBlock[] {
  return fullText.flatMap((text) => {
    const continued = text.match(/^(\d{1,2})[).]\s+([\s\S]+)$/);
    if (continued && Number(continued[1]) > 1) return [toBlock(continued[2], Number(continued[1]))];
    const list = splitNumbered(text);
    if (!list) return [toBlock(text)];
    return [...(list.intro ? [toBlock(list.intro)] : []), ...list.items.map((item, i) => toBlock(item, i + 1))];
  });
}
