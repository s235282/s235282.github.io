// Prøvekørsel af afregningen på en rigtig tale:  node --env-file=.env eval.js [link]
const markets = require('./markets');
const { propose, htmlToText, speechBlock, trimSpeech } = require('./settle');
const { refine } = require('./llm');

(async () => {
  const url = process.argv[2] || 'https://www.kongehuset.dk/nyheder/laes-h-m-kongens-nytaarstale-2025';
  const t0 = Date.now();
  const html = await (await fetch(url, { signal: AbortSignal.timeout(15000) })).text();
  const text = speechBlock(html) ?? trimSpeech(htmlToText(html));
  console.log(`Hentet ${text.split(/\s+/).length} ord på ${Date.now() - t0} ms`);
  let proposals = propose(markets, text);
  const show = (title) => console.log(`\n${title}: ${proposals.filter((p) => p.winner === 'ja' || p.winner === 'over').map((p) => markets.find((m) => m.id === p.marketId).title).join(' · ')}`);
  show('Vundet efter simpelt opslag');
  if (!process.env.OPENROUTER_API_KEY) return console.log('\nLLM sprunget over: OPENROUTER_API_KEY mangler (læg den i .env).');
  const t1 = Date.now();
  const r = await refine(markets, text, proposals, process.env.OPENROUTER_API_KEY);
  proposals = r.proposals;
  show(`Vundet efter ${r.model} (${Date.now() - t1} ms, ${r.rejected} opdigtede citater afvist)`);
  for (const p of proposals) for (const n of p.notes || []) console.log(' -', markets.find((m) => m.id === p.marketId).title, '|', n);
})().catch((e) => { console.error(e.message); process.exit(1); });
