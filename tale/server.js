const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const markets = require('./markets');
const openStore = require('./store');
const { count, propose, htmlToText, speechBlock, trimSpeech } = require('./settle');
const { refine } = require('./llm');

const PORT = process.env.PORT || 3000;
const ADMIN_KEY = process.env.ADMIN_KEY || '';
const DEADLINE = Date.parse(process.env.DEADLINE || '2026-12-31T18:00:00+01:00');
// Loft over hvor meget ét væddemål kan uddele, så en 250-odds ikke bliver til hundredvis af tåre.
const MAX_WIN = Number(process.env.MAX_WIN || 30);
// Automatisk hentning: ét opslag i minuttet fra AUTO_FROM og tre timer frem, indtil talen er fundet.
const SPEECH_URL = process.env.SPEECH_URL || 'https://www.kongehuset.dk/nyheder/laes-h-m-kongens-nytaarstale-2026';
const TEST_URL = 'https://www.kongehuset.dk/nyheder/laes-h-m-kongens-nytaarstale-2025';
const AUTO_FROM = Date.parse(process.env.AUTO_FROM || '2026-12-31T18:18:00+01:00');
const AUTO_UNTIL = AUTO_FROM + 3 * 60 * 60 * 1000;

class Fail extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

// locked: null = følg uret, true/false = sat af admin.
const isLocked = (db) => db.locked ?? Date.now() >= DEADLINE;
const cleanName = (v) => String(v ?? '').normalize('NFC').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 30);

function publicState(db) {
  const names = new Map(db.players.map((p) => [p.id, p.name]));
  return {
    markets: markets.map(({ id, title, category, options, danger, say, note }) => ({ id, title, category, options, danger, say, note, result: db.results[id] || null })),
    players: db.players.map(({ id, name }) => ({ id, name })),
    bets: db.bets.map((b) => ({ ...b, name: names.get(b.playerId) })),
    locked: isLocked(db),
    deadline: DEADLINE,
    maxWin: MAX_WIN,
  };
}

const routes = {
  // Et navn kan kun have én spiller. Man kommer kun ind på et taget navn ved at bekræfte, at det er en selv.
  'POST /api/join': (db, body) => {
    const name = cleanName(body.name);
    if (!name) throw new Fail('Skriv dit navn');
    let p = db.players.find((x) => x.name.toLocaleLowerCase('da') === name.toLocaleLowerCase('da'));
    if (p && !body.existing) throw new Fail(`Navnet "${p.name}" er taget`, 409);
    if (!p) {
      if (db.players.length >= 100) throw new Fail('Der er ikke plads til flere');
      p = { id: crypto.randomUUID(), name, secret: crypto.randomUUID() };
      db.players.push(p);
    }
    return { id: p.id, name: p.name, secret: p.secret };
  },

  'POST /api/bet': (db, body) => {
    const p = db.players.find((x) => x.secret === body.secret);
    if (!p) throw new Fail('Log ind igen', 401);
    if (isLocked(db)) throw new Fail('Der er lukket for væddemål');
    const market = markets.find((m) => m.id === body.marketId);
    const option = market?.options.find((o) => o.id === body.optionId);
    if (!option) throw new Fail('Ukendt væddemål');
    const sips = Number(body.sips);
    if (!Number.isSafeInteger(sips) || sips < 1) throw new Fail('Vælg mindst 1 tår');
    if (sips % option.unit || (market.danger && sips !== option.unit))
      throw new Fail(market.danger ? `Fællesshot koster præcis ${option.unit} tåre` : `Odds ${option.odds} spilles i spring af ${option.unit} tåre`);
    // Odds gemmes på væddemålet, så senere ændringer ikke påvirker det.
    db.bets.push({ id: crypto.randomUUID(), playerId: p.id, marketId: market.id, optionId: option.id, sips, odds: option.odds, at: Date.now() });
    return { ok: true };
  },
};

const adminRoutes = {
  'POST /api/admin/result': (db, body) => {
    const market = markets.find((m) => m.id === body.marketId);
    if (!market) throw new Fail('Ukendt væddemål');
    if (!body.winner) delete db.results[market.id];
    else if (body.winner === 'void' || market.options.some((o) => o.id === body.winner)
      // Ord uden Nej-knap skal stadig kunne afgøres som ikke sagt.
      || (body.winner === 'nej' && market.options.length === 1)) db.results[market.id] = body.winner;
    else throw new Fail('Ukendt udfald');
    return { ok: true };
  },
  'POST /api/admin/results': (db, body) => {
    for (const r of Array.isArray(body.results) ? body.results : []) adminRoutes['POST /api/admin/result'](db, r);
    return { ok: true };
  },
  'POST /api/admin/lock': (db, body) => {
    db.locked = [true, false].includes(body.locked) ? body.locked : null;
    return { ok: true };
  },
  'POST /api/admin/delete-bet': (db, body) => {
    db.bets = db.bets.filter((b) => b.id !== body.id);
    return { ok: true };
  },
  'POST /api/admin/rename': (db, body) => {
    const p = db.players.find((x) => x.id === body.id);
    const name = cleanName(body.name);
    if (!p || !name) throw new Fail('Ukendt spiller eller tomt navn');
    if (db.players.some((x) => x !== p && x.name.toLocaleLowerCase('da') === name.toLocaleLowerCase('da'))) throw new Fail('Navnet er taget');
    p.name = name;
    return { ok: true };
  },
};

// Henter talen (kun fra kongehuset.dk/dr.dk) eller bruger indsat tekst. Gemmer intet.
async function analyze({ url, text }, tries = 3) {
  if (url) {
    const allowed = (u) => u.protocol === 'https:' && /(^|\.)(kongehuset\.dk|dr\.dk)$/.test(u.hostname);
    let target;
    try { target = new URL(url); } catch { throw new Fail('Ugyldigt link'); }
    if (!allowed(target)) throw new Fail('Kun links til kongehuset.dk eller dr.dk');
    // Siden kan være presset nytårsaften, så der prøves tre gange.
    let res = null;
    for (let i = 0; i < tries && !res?.ok; i++) res = await fetch(target, { signal: AbortSignal.timeout(15000) }).catch(() => null);
    if (!res?.ok || !allowed(new URL(res.url))) throw new Fail('Kunne ikke hente siden – indsæt teksten i stedet');
    const html = await res.text();
    text = speechBlock(html) ?? trimSpeech(htmlToText(html));
  } else {
    text = trimSpeech(String(text ?? ''));
  }
  const words = text.split(/\s+/).filter(Boolean).length;
  if (words < 300) throw new Fail(`Kun ${words} ord – det ligner ikke hele talen. Indsæt teksten i stedet.`);
  const simple = propose(markets, text);
  if (!process.env.OPENROUTER_API_KEY) return { text, words, proposals: simple, llm: 'LLM-tjek er ikke sat op' };
  try {
    const { proposals, rejected, model } = await refine(markets, text, simple, process.env.OPENROUTER_API_KEY);
    return { text, words, proposals, llm: `Tjekket med ${model} (${rejected} citater afvist)` };
  } catch (e) {
    console.error(e.message);
    return { text, words, proposals: simple, llm: 'LLM-tjekket fejlede – kun simpelt opslag' };
  }
}

// Prøvehentning ved opstart, så man kan se, om kongehuset.dk svarer denne server.
const status = { from: AUTO_FROM, lastCheck: null, lastResult: null, found: false, test: null };
async function testFetch() {
  try {
    const res = await fetch(TEST_URL, { signal: AbortSignal.timeout(15000) });
    const words = (speechBlock(await res.text()) ?? '').split(/\s+/).filter(Boolean).length;
    status.test = { http: res.status, words, ok: res.ok && words >= 300 };
  } catch (e) {
    status.test = { ok: false, error: e.message };
  }
  console.log('prøvehentning:', JSON.stringify(status.test));
}

// Afgør spillene automatisk, når talen er fundet. Resultater, der er sat i hånden, overskrives ikke.
// Jokeren tjekkes mod fornavnene på dem, der har spillet med.
function settle(db, result) {
  for (const p of result.proposals) db.results[p.marketId] ??= p.winner;
  const names = db.players.map((p) => p.name.split(' ')[0]).filter((n) => n.length > 1);
  db.results['joker-gaest'] ??= names.some((n) => count(result.text, [n, `${n}s`])) ? 'ja' : 'nej';
}

let checking = false, llmFailures = 0;
async function checkSpeech(store) {
  const now = Date.now();
  if (checking || now < AUTO_FROM || now > AUTO_UNTIL) return;
  checking = true;
  try {
    if ((await store.read()).auto?.url === SPEECH_URL) { status.found = true; return; }
    status.lastCheck = now;
    const result = await analyze({ url: SPEECH_URL }, 1);
    // Fejler LLM-tjekket, prøves der igen næste minut; tredje gang afgøres der på det simple opslag.
    if (result.llm.startsWith('LLM-tjekket fejlede') && ++llmFailures < 3) { status.lastResult = result.llm; return; }
    await store.update((db) => { settle(db, result); db.auto = { ...result, url: SPEECH_URL, at: Date.now() }; });
    status.found = true;
    status.lastResult = `fundet og afgjort (${result.words} ord). ${result.llm}`;
  } catch (e) {
    status.lastResult = e.message;
  } finally {
    checking = false;
    if (status.lastCheck === now) console.log('tale-tjek:', status.lastResult);
  }
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.setEncoding('utf8');
    req.on('data', (c) => {
      raw += c;
      if (raw.length > 200_000) { reject(new Fail('For stort', 413)); req.destroy(); }
    });
    req.on('end', () => {
      try { resolve(JSON.parse(raw || '{}') ?? {}); } catch { reject(new Fail('Ugyldig forespørgsel')); }
    });
    req.on('error', reject);
  });
}

const pages = {
  '/': ['index.html', 'text/html'],
  '/admin': ['admin.html', 'text/html'],
  '/style.css': ['style.css', 'text/css'],
};

(async () => {
  const store = await openStore();
  testFetch();
  checkSpeech(store);
  setInterval(() => checkSpeech(store).catch((e) => console.error(e.message)), 60_000);
  http.createServer(async (req, res) => {
    const send = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      res.end(JSON.stringify(body));
    };
    try {
      let { pathname } = new URL(req.url, 'http://x');
      pathname = pathname.replace(/^\/tale(?=\/|$)/, '') || '/';
      if (req.method === 'GET' && pages[pathname]) {
        const [file, type] = pages[pathname];
        res.writeHead(200, { 'content-type': `${type}; charset=utf-8` });
        return res.end(fs.readFileSync(path.join(__dirname, 'public', file)));
      }
      const route = `${req.method} ${pathname}`;
      if (route === 'GET /api/speech') return send(200, { ...status, llm: Boolean(process.env.OPENROUTER_API_KEY) });
      if (route === 'GET /api/state') return send(200, publicState(await store.read()));

      const isAdmin = pathname.startsWith('/api/admin/');
      if (isAdmin && (!ADMIN_KEY || req.headers['x-admin-key'] !== ADMIN_KEY)) throw new Fail('Forkert adminkode', 403);
      if (route === 'POST /api/admin/auto') return send(200, { auto: (await store.read()).auto ?? null });
      if (route === 'POST /api/admin/analyze') return send(200, await analyze(await readBody(req)));

      const handler = isAdmin ? adminRoutes[route] : routes[route];
      if (!handler) throw new Fail('Findes ikke', 404);
      const body = await readBody(req);
      send(200, await store.update((db) => handler(db, body)));
    } catch (e) {
      if (!(e instanceof Fail)) console.error(e);
      send(e.status || 500, { error: e instanceof Fail ? e.message : 'Noget gik galt' });
    }
  }).listen(PORT, () => console.log(`http://localhost:${PORT} (lager: ${store.kind})`));
})();
