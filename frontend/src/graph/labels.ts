/**
 * A source is named by its page title when it has one. Without one, the graph and the side panel
 * name it from its URL: the site, and a readable form of the last part of the path.
 */
export interface SourceLabel {
  site: string;
  page: string;
}

export function labelOf(url: string): SourceLabel {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { site: url || "Unnamed source", page: "" };
  }
  const site = parsed.hostname.replace(/^www\./, "");
  const parts = parsed.pathname.split("/").filter((part) => part !== "");
  const last = parts.at(-1) ?? "";
  // A search page is named by what was searched for.
  const query = parsed.searchParams.get("q") ?? parsed.searchParams.get("query") ?? parsed.searchParams.get("search_query");
  if (query) return { site, page: `Search: ${query}` };
  let page = last;
  try {
    page = decodeURIComponent(last);
  } catch {
    // Keep the undecoded text when the path isn't valid percent-encoding.
  }
  page = page
    .replace(/\.(html?|php|aspx?|pdf)$/i, "")
    .replace(/[_-]+/g, " ")
    .trim();
  return { site, page };
}

/** A source as the graph holds it. `title` is the page's own title, empty when it has none. */
export interface NamedSource {
  url: string;
  title?: string | null;
}

const cut = (text: string, limit: number) => (text.length > limit ? `${text.slice(0, limit - 1).trimEnd()}…` : text);
const lettersOf = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * A page title without the site's own name on the end, as in "Caffeine and sleep - PubMed" or
 * "Coffee | Mayo Clinic". The ending is dropped only when it names the site the page is on, so the
 * part that tells one page from another gets the room. A title that is nothing else is kept whole.
 */
export function cleanTitle(title: string, url: string): string {
  const trimmed = title.replace(/\s+/g, " ").trim();
  const { site } = labelOf(url);
  const host = lettersOf(site);
  let kept = trimmed;
  // More than one ending can name the site: "Title - PMC - NIH".
  for (;;) {
    const found = /^(.*\S)\s+[-|–—·:]\s+([^-|–—·:]+)$/.exec(kept);
    if (!found) break;
    const ending = lettersOf(found[2]!);
    if (ending.length < 3 || !host.includes(ending)) break;
    kept = found[1]!;
  }
  return kept;
}

/** The URL's own name for a page: see `shortName`. */
function nameFromUrl(url: string, limit: number): string {
  const { site, page } = labelOf(url);
  let name = page;
  if (name.startsWith("Search: ")) name = `“${name.slice(8)}”`;
  else {
    // Drop a trailing number left over from the address, such as a date stamp.
    name = name.replace(/\s+\d+$/, "");
    const looksLikeAnId = !name.includes(" ") && /\d{3,}/.test(name);
    if (name === "" || looksLikeAnId) name = site;
    else name = name.charAt(0).toUpperCase() + name.slice(1);
  }
  return cut(name, limit);
}

/**
 * A short name for a source, to fit inside a pill on the graph: its page title when it has one.
 * Otherwise the name comes from its URL. A search is named by its words in quotes, whether or not it
 * has a title, since the words are what was searched. A page whose address ends in an id rather than
 * words (a DOI, an article number) is named by its site, since the id says nothing to a reader.
 * Given only a URL, the name comes from the URL.
 */
export function shortName(source: NamedSource | string, limit = 28): string {
  const url = typeof source === "string" ? source : source.url;
  const title = typeof source === "string" ? "" : (source.title ?? "");
  if (labelOf(url).page.startsWith("Search: ")) return nameFromUrl(url, limit);
  const cleaned = cleanTitle(title, url);
  return cleaned === "" ? nameFromUrl(url, limit) : cut(cleaned, limit);
}

/** One line naming a source, for lists and headings: its name, then its site when the name is not the site already. */
export function titleOf(source: NamedSource | string): string {
  const { site } = labelOf(typeof source === "string" ? source : source.url);
  const name = shortName(source, 60);
  return name === site ? site : `${name} · ${site}`;
}

/** The name to show for a source where there is room for most of a title. */
export function sourceName(source: NamedSource, limit = 60): string {
  return shortName(source, limit);
}
