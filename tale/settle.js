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

module.exports = { count, propose, htmlToText };
