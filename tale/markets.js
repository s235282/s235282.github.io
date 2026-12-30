// Ord og odds. LIST er bookmakerens odds; siden runder dem til nærmeste trin på LADDER,
// så der kun spilles til pæne odds, og gevinsten altid går op i hele tåre.
// Format: Navn|odds|søgeord (komma-adskilt, "ord*" = alle ord der starter sådan)
// Skift ikke et navn efter der er spillet på det.
const LADDER = [1.33, 1.5, 2, 3, 4, 5, 6, 7, 8, 9, 10];
// Der spilles kun på, at noget bliver sagt – aldrig imod.
// Mindste indsats (og spring), så gevinsten bliver et helt antal tåre.
const UNIT = { 1.33: 3, 1.5: 2 };
const option = (id, label, odds) => ({ id, label, odds, unit: UNIT[odds] || 1 });
const snap = (v) => LADDER.reduce((best, x) => (Math.abs(x - v) <= Math.abs(best - v) ? x : best));

const LIST = {
  'Kongehuset': `
Royal Run|2|royal run*
Dronning Mary|1.03|dronning mary*
Dronning Margrethe|1.75|dronning margrethe*
Kronprinsen|1.1|kronprins,kronprinsen,kronprinsens
Isabella|1.25|isabella*
Josephine|2.5|josephine*
Vincent|2.5|vincent*
Prins Joachim|2.5|prins joachim*
Prinsesse Marie|2.5|prinsesse marie*
Kong Harald|3|kong harald*
Kongeskibet|4|kongeskib*
Amalienborg|6|amalienborg*
Tronen|12|tronen,trone,tronens
Det plejede mor at gøre|25|plejede mor*
Mors dreng|50|mors dreng`,
  'Verden': `
Grønland|1.03|grønland*
Færøerne|1.03|færø*
Ukraine|1.25|ukrain*
Australien|1.5|australi*
Sydslesvig|1.5|sydslesvig*
Zelenskyj|1.75|zelensk*
NATO|1.75|nato*
Arktis|1.85|arkti*
Mellemøsten|2.5|mellemøst*
EU|2.75|eu,eus
USA|5|usa,usas
Vietnam|4|vietnam*
Kina|22|kina,kinas,kinesisk*
Gaza|12|gaza*
Island|20|island,islands
Washington|8|washington*
Paris|8|paris
Tyskland|10|tyskland*,tysk,tyske
Sverige|8|sverige*,svensk*
Kyiv|10|kyiv*,kiev*
Donald Trump|20|trump*,donald
Det hvide hus|25|det hvide hus
Toldkrig|25|toldkrig*`,
  'Alvor': `
Krig|1.05|krig,krigen,krige,krigens
Fred|1.25|fred,freden,fredens
Beredskabet|1.25|beredskab*
Soldater|1.4|soldat*
Hybridkrig|2.5|hybridkrig*
Drone|3|drone*
Værnepligt|2.5|værnepligt*
Cyberangreb|4|cyberangreb*
Hjemmeberedskab|4|hjemmeberedskab*
Siriuspatruljen|4|sirius*
Beskyttelsesrum|15|beskyttelsesrum*
Preppe|10|preppe*,prepper*
Skyggeflåde|50|skyggeflåde*
Terror|5|terror*
Mette Frederiksen|12|mette frederiksen*
Folketingsvalg|12|folketingsvalg*
Inflation|10|inflation*`,
  'Hygge og højtid': `
Folkefest|12|folkefest*
Nærvær|7.5|nærvær*
Kærlighed|2.5|kærlighed*
Håndværk|2.5|håndværk*
Dannebrog|3|dannebrog*
Gud bevare Danmark|1.03|gud bevare danmark
Juleaften|6|juleaften*
Rådhusklokkerne|6|rådhusklok*
Fyrværkeri|12|fyrværkeri*
Juletræ|15|juletræ*
Kaffemik|12|kaffemik*
Hygge|8|hygge*
Kram|15|kram,krammet,krammer
Tømmermænd|25|tømmermænd*
Julekalender|25|julekalender*
Store Bededag|25|store bededag*
Uanset hvad|10|uanset hvad
Helt sikker|15|helt sikker*`,
  'Skærm og tech': `
Kunstig intelligens|1.75|kunstig intelligens,kunstige intelligens
AI|4|ai
Skærm|4|skærm*
Sociale Medier|4|sociale medier*
ChatGPT|8|chatgpt*
Likes|12|likes
Instagram|15|instagram*
Scrolle|15|scroll*
Swipe|20|swipe*
Smartphone|20|smartphone*
AI-agenter|20|ai-agent*
TikTok|25|tiktok*
Chatbot|25|chatbot*
Influencer|25|influencer*
Youtuber|25|youtuber*
Fake News|25|fake news
Datacentre|20|datacent*
Deepfake|75|deepfake*`,
  'Ungdomsslang': `
Six Seven|75|six seven,6-7,67
GTA 6|75|gta*
Woke|75|woke
GOAT / ged|100|goat,ged,geden,geder
Rizz|100|rizz
Skibidi|100|skibidi
AI-slop|100|ai-slop,slop
Aura-farming|100|aura*
Cooked|100|cooked
Crash out|100|crash out,crashout
Locked in|100|locked in,lock in
Maxxing|100|maxx*,looksmaxx*
Mogging|100|mogg*
Unc|100|unc`,
  'Sport': `
Atleter|5|atlet*
Håndbold|10|håndbold*
Herrelandsholdet|10|herrelandshold*
Fodbold|12|fodbold*
Kvindelandsholdet|20|kvindelandshold*
VM i fodbold|25|vm i fodbold
Cykling|15|cykl*,cykel*
Jonas Vingegaard|75|vingegaard*
Christian Eriksen|50|christian eriksen*
AGF|15|agf
Hydration break|100|hydration break*,drikkepause*
Sepp Piontek|100|piontek*
Miraklet i Portugal|250|miraklet i portugal
Brian Riemer|250|riemer*`,
  'Helt ude i skoven': `
Skive|6|skive
Grenaa|6|grenaa*,grenå*
Holbæk|6|holbæk*
Slagelse|8|slagelse*
Herning|20|herning*
H.C. Andersens hus|15|h.c. andersens hus
Novo Nordisk|50|novo*
Pokémon kort|20|pokémon*,pokemon*
Onkel|20|onkel,onklen
Ulve|20|ulv,ulve,ulven,ulvene
Problemulv|50|problemulv*
DNA|20|dna
Udkantsdanmark|50|udkantsdanmark*
Det er typisk dansk|50|typisk dansk
Jernmarker|25|jernmark*
Alle elsker god stil|100|alle elsker god stil
Larven fra helvede|100|larven fra helvede
Sønderthon|150|sønderthon*
Alle elsker Rasmus|150|alle elsker rasmus
Clint Eastwood|150|eastwood*
Lars Løkke|250|løkke*
Jørn Hjorting|250|hjorting*
Dolly Parton|250|dolly*,parton*
Johnny Reimar|250|reimar*
Hr. Stig|250|hr. stig`,
};

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9æøåé]+/g, '-');

const words = Object.entries(LIST).flatMap(([category, block]) =>
  block.trim().split('\n')
  // Ord med liste-odds under laveste trin er for sikre til at stå alene; de indgår i stedet i kombier.
  .filter((line) => Number(line.split('|')[1]) >= LADDER[0])
  .map((line) => {
    const [name, listed, terms] = line.split('|');
    const options = [option('ja', 'Ja', snap(Number(listed)))];
    return { id: slug(name), category, title: name, options, rule: { type: 'mentions', words: terms.split(',') } };
  }),
);

// Kombier: alle dele skal nævnes. Hver del har sine egne søgeord.
const combo = (id, title, odds, parts, note) => ({
  id, title, note, category: 'Kombinationer', say: Object.keys(parts),
  options: [option('ja', 'Ja', odds)],
  rule: { type: 'all', groups: Object.values(parts) },
});
const combos = [
  combo('kombi-sikre', 'Safe bets', 1.33, {
    'Gud bevare Danmark': ['gud bevare danmark'],
    'Udsendte': ['udsendt*'],
    'Krig': ['krig', 'krigen', 'krige', 'krigens'],
    'Fred': ['fred', 'freden', 'fredens'],
  }),
  combo('kombi-geopolitik', 'Geopolitik', 1.5, {
    'Grønland': ['grønland*'],
    'Færøerne': ['færø*'],
    'Europa': ['europa*'],
    'Ukraine': ['ukrain*'],
  }),
  combo('kombi-familie', 'Familien', 2, {
    'Dronning Margrethe': ['dronning margrethe*', 'mor'],
    'Dronning Mary': ['mary', 'marys', 'min hustru', 'min kone', 'min dronning'],
    'Kronprins Christian': ['kronprins', 'kronprinsen', 'kronprinsens', 'christian', 'christians'],
    'Isabella': ['isabella*'],
  }, 'Hver skal nævnes for sig – fx "min mor" og "min hustru" tæller, "hele familien" gør ikke.'),
];

// Fællesshot: fast indsats på 10 tåre. Bliver bare ét af ordene sagt, tager alle et shot.
const shot = (id, title, say, terms) => ({
  id, title, say, category: 'Fællesshot', danger: true,
  options: [{ id: 'ja', label: 'Ja', odds: 0, unit: 10 }],
  rule: { type: 'mentions', words: terms },
});
const shots = [
  shot('shot-zoomer', 'Zoomer', ['Sønderthon', 'Mogging', 'Looksmaxxing', 'Unc', 'Cooked', 'Six-seven', 'Rizz'],
    ['sønderthon*', 'mogg*', 'looksmaxx*', 'unc', 'cooked', 'six seven', 'six-seven', '6-7', '67', 'rizz']),
  shot('shot-nostalgi', 'Nostalgi', ['Jørn Hjorting', 'Johnny Reimar', 'Hr. Stig', 'Dolly Parton', 'Clint Eastwood', 'Sepp Piontek'],
    ['hjorting*', 'reimar*', 'hr. stig', 'dolly*', 'parton*', 'eastwood*', 'piontek*']),
  shot('shot-sport', 'Sportsnørden', ['Brian Riemer', 'Vingegaard', 'Christian Eriksen', 'Miraklet i Portugal', 'Hydration break'],
    ['riemer*', 'vingegaard*', 'christian eriksen*', 'miraklet i portugal', 'hydration break*', 'drikkepause*']),
];

module.exports = [...combos, ...words, ...shots];
