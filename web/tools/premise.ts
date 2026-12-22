export type WikiText = { text: string; page: string };
const HEADING = /^==+\s*(premise|synopsis|plot|plot summary|story|plot overview|overview)\s*==+\s*$/im;

/** The first two sentences of an article's plot section: enough for the set-up, short enough to miss the twists. */
export function premise(extract: string, max = 340): string | null {
  const at = HEADING.exec(extract);
  if (!at) return null;
  const body = extract.slice(at.index + at[0].length).split(/^==/m)[0]!.replace(/\([^()]*\)/g, "").replace(/\s+([,.])/g, "$1").replace(/\s+/g, " ").trim();
  const sentences = [...new Intl.Segmenter("en", { granularity: "sentence" }).segment(body)].map((s) => s.segment.trim()).filter(Boolean);
  let text = "";
  for (const s of sentences.slice(0, 2)) { if ((text + s).length > max) break; text = `${text} ${s}`.trim(); }
  return text.length >= 40 ? text : null;
}
/** Guards against a page about something else with the same name. */
export const isAnime = (extract: string) => /\b(anime|manga|light novel)\b/i.test(extract.slice(0, 1500));
