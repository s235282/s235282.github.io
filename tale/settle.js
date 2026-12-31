// Tæller ord i talen og foreslår resultater.
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function match(text, words, flags) {
  if (!words.length) return 0;
  const alts = words.map((w) => {
    const prefix = w.endsWith('*');
    const body = escape(prefix ? w.slice(0, -1) : w).replace(/ /g, '\\s+');
    return body + (prefix ? '\\p{L}*' : '');
  });
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${alts.join('|')})(?![\\p{L}\\p{N}])`, flags);
  return (text.match(re) || []).length;
}

// "=ORD" matcher kun med præcis de store/små bogstaver.
const count = (text, words) =>
  match(text, words.filter((w) => !w.startsWith('=')), 'giu') +
  match(text, words.filter((w) => w.startsWith('=')).map((w) => w.slice(1)), 'gu');

function propose(markets, text) {
  return markets.filter((m) => m.rule).map((m) => {
    if (m.rule.type === 'all') {
      const hits = m.rule.groups.filter((words) => count(text, words) > 0).length;
      return { marketId: m.id, winner: hits === m.rule.groups.length ? 'ja' : 'nej', count: hits, total: m.rule.groups.length };
    }
    const n = count(text, m.rule.words);
    const winner = m.rule.type === 'count' ? (n > m.rule.line ? 'over' : 'under') : (n > 0 ? 'ja' : 'nej');
    return { marketId: m.id, winner, count: n };
  });
}

function htmlToText(html) {
  // Brug <article>/<main> hvis den findes, så menuer og sidefod ikke tælles med.
  const main = html.match(/<article[\s\S]*<\/article>/i) || html.match(/<main[\s\S]*<\/main>/i);
  const named = { amp: '&', nbsp: ' ', quot: '"', aelig: 'æ', oslash: 'ø', aring: 'å', AElig: 'Æ', Oslash: 'Ø', Aring: 'Å' };
  return (main ? main[0] : html)
    .replace(/<(script|style|nav|header|footer)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/?(p|div|br|h\d|li)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&#(x?)([0-9a-f]+);/gi, (_, x, n) => String.fromCodePoint(parseInt(n, x ? 16 : 10)))
    .replace(/&(\w+);/g, (m, n) => named[n] ?? m)
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

// kongehuset.dk lægger talen i sin egen tekstboks i artiklen. Tages kun den, kommer menu,
// billedtekst og nyhedsoverskrifter ikke med. Giver null, hvis siden er bygget anderledes.
function speechBlock(html) {
  const article = html.match(/<article[^>]*article-page__main__article[\s\S]*?<\/article>/i)?.[0];
  if (!article) return null;
  const blocks = [];
  for (const start of article.matchAll(/<div[^>]*class="rich-text__container__content[^"]*"[^>]*>/gi)) {
    // Find den </div>, der hører til netop denne boks.
    const tags = /<div\b|<\/div>/gi;
    tags.lastIndex = start.index + start[0].length;
    let depth = 1, m;
    while (depth && (m = tags.exec(article))) depth += m[0] === '</div>' ? -1 : 1;
    blocks.push(htmlToText(article.slice(start.index + start[0].length, m ? m.index : article.length)));
  }
  return blocks.sort((a, b) => b.length - a.length)[0] ?? null;
}

// Klipper sidens nyhedsoverskrifter fra, som ellers ville tælle med efter talen.
function trimSpeech(text) {
  const end = text.toLowerCase().lastIndexOf('gud bevare danmark');
  return end < 0 ? text : text.slice(0, end + 'gud bevare danmark'.length);
}

module.exports = { count, propose, htmlToText, speechBlock, trimSpeech };
