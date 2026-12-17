import { adminHtml } from './admin-html.mjs';
import { webAnalyticsHtml } from './web-analytics.js';
// Fáze 1. Formuláře odesílají přes submit.js. Padající nápis v hero je stejný lockup a stejné fluid.js jako pre-landing.

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const FIELDS = [
  ["jmeno", "text", "Jméno a příjmení", "", "name", "text", "false"],
  ["osloveni", "text", "Anonymní oslovení (nepovinné)", "Samo o sobě záznam s e-mailem neanonymizuje.", "off", "text", "false"],
  ["email", "email", "E-mail", "", "email", "email", "false"],
  ["telefon", "tel", "Telefon (nepovinný)", "", "tel", "tel", "false"],
  ["text", "textarea", "Příběh, nabídka služby nebo výrobku", "", "off", "text", "true"],
  ["ig", "url", "Odkaz na Instagram (nepovinný)", "", "url", "url", "false"],
  ["fb", "url", "Odkaz na Facebook (nepovinný)", "", "url", "url", "false"],
  ["eshop", "url", "Odkaz na e-shop (nepovinný)", "", "url", "url", "false"],
  ["web", "url", "Odkaz na web (nepovinný)", "", "url", "url", "false"],
];

function field(prefix, [key, type, label, hint, auto, mode, spell], live) {
  const id = `${prefix}-${key}`;
  const hintId = hint ? ` id="${id}-hint"` : "";
  const described = hint ? ` aria-describedby="${id}-hint"` : "";
  const common = `id="${id}"${described} autocomplete="${auto}" spellcheck="${spell}"${live ? "" : " disabled"}`;
  const control = type === "textarea"
    ? `<textarea ${common} rows="6"></textarea>`
    : `<input ${common} type="${type}" inputmode="${mode}" maxlength="500">`;
  return `<div class="field"><label class="lbl" for="${id}">${esc(label)}</label>${control}${hint ? `<p class="hint"${hintId}>${esc(hint)}</p>` : ""}</div>`;
}

function contactFields(prefix, textLabel, live) {
  return FIELDS.map((f) => field(prefix, f[0] === "text" ? ["text", "textarea", textLabel, "", "off", "text", "true"] : f, live)).join("\n");
}

function tail(prefix, live) {
  const off = live ? "" : " disabled";
  const help = prefix === "pomoc";
  const label = help
    ? "Souhlasím se zpracováním nabídky pomoci. Povinné."
    : "Souhlasím se zpracováním údajů, aby se mi nadbytečná ozvala.";
  const hiddenPublish = help
    ? `<div id="pomoc-consent-publish" hidden>
<label class="opt" for="pomoc-zverejneni"><input id="pomoc-zverejneni" type="checkbox" disabled><span>Chci svou nabídku zveřejnit</span></label>
</div>`
    : "";
  return `<div class="hp" aria-hidden="true"><label>Web<input id="${prefix}-hp" type="text" tabindex="-1" autocomplete="off"></label></div>
<div class="consent">
<input id="${prefix}-gdpr" type="checkbox"${off} aria-describedby="${prefix}-gdpr-hint">
<label for="${prefix}-gdpr">${label}</label>
</div>
<div class="consent"><input id="${prefix}-age" type="checkbox"${off}><label for="${prefix}-age">Je mi 18 a více let.</label></div>
${hiddenPublish}
<p class="hint" id="${prefix}-gdpr-hint">Správce osobních údajů je ${OPERATOR.name} Formulář je pro lidi od 18 let.</p>
</fieldset>
<p class="form-msg" id="${prefix}-msg" role="alert"></p>
<button type="button" class="send" id="${prefix}-send"${off}>Odeslat</button>
<div class="thanks" id="${prefix}-thanks" hidden>
<h2>Děkujeme.</h2>
<p id="${prefix}-thanks-text"></p>
</div>`;
}

let INDEXABLE = false;

// Veřejné adresy mají doménu nadbytecna.cz a koncové lomítko (vercel.json trailingSlash).
function pageUrl(pathname = "/") {
  let path = String(pathname || "/");
  if (!path.startsWith("/")) path = `/${path}`;
  if (path !== "/" && !path.endsWith("/")) path += "/";
  return `https://nadbytecna.cz${path}`;
}

// Klíč v mapě `pages` je veřejná cesta. /zasady/ se už nevykresluje, 301 vede na /ochrana-osobnich-udaju/. /kontakt/ je v mapě stejné HTML jako /o-nas/ a na hraně se 302 přesměruje.
function withPageUrl(html, pathname) {
  const url = esc(pageUrl(pathname));
  return html
    .replace(/<link rel="canonical" href="[^"]*">/g, `<link rel="canonical" href="${url}">`)
    .replace(/<meta property="og:url" content="[^"]*">/g, `<meta property="og:url" content="${url}">`);
}

function ldScript(data) {
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return `\n<script type="application/ld+json">${json}</script>`;
}

const ORG_ID = "https://nadbytecna.cz/#organization";
// Údaje z ARES a veřejného rejstříku (or.justice.cz), sp. zn. U 1485/MSPH, stav k 25. 11. 2026.
const OPERATOR = {
  name: "Nadbytečná z. ú.",
  ico: "30254442",
  street: "Lázeňská 289/9, Malá Strana",
  postal: "118 00",
  city: "Praha 1",
};
const OPERATOR_SEAT = `${OPERATOR.street}, ${OPERATOR.postal} ${OPERATOR.city}`;
const OPERATOR_FOOTER = `Správce osobních údajů: ${OPERATOR.name} Adresa: ${OPERATOR_SEAT}. IČO: ${OPERATOR.ico}.`;
const OPERATOR_LINE = `Správce osobních údajů: ${OPERATOR.name}, IČO ${OPERATOR.ico}, se sídlem ${OPERATOR_SEAT}.`;
const OPERATOR_LEGAL = `Správce osobních údajů je ${OPERATOR.name}, IČO ${OPERATOR.ico}, se sídlem ${OPERATOR_SEAT}, zapsaný ve veřejném rejstříku vedeném Městským soudem v Praze, oddíl U, vložka 1485. Statutárním orgánem je ředitelka Kateřina Haring.`;
const ORG = {
  "@type": "Organization",
  "@id": ORG_ID,
  name: OPERATOR.name,
  legalName: OPERATOR.name,
  url: "https://nadbytecna.cz",
  logo: "https://nadbytecna.cz/img/nadbytecna-script-v2.svg",
  email: "veryvera@nadbytecna.cz",
  identifier: { "@type": "PropertyValue", propertyID: "IČO", value: OPERATOR.ico },
  address: {
    "@type": "PostalAddress",
    streetAddress: OPERATOR.street,
    postalCode: OPERATOR.postal,
    addressLocality: OPERATOR.city,
    addressCountry: "CZ",
  },
};

function head({ css, preload, title, desc, extraHead = "", path = "/", ogType = "website", linkedData = "" }) {
  const url = esc(pageUrl(path));
  return `<!doctype html>
<html lang="cs">
<head>
<meta charset="utf-8">
<meta name="google-site-verification" content="Y93n64fx2YNcZRXz9UoHIC6ZFyDdItwVM2NFtgyqFDY" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="theme-color" content="#F4CCD8">
<meta name="referrer" content="no-referrer">
${INDEXABLE ? '<meta name="robots" content="index, follow, max-image-preview:large">' : '<meta name="robots" content="noindex, nofollow, noarchive">\n<meta name="googlebot" content="noindex, nofollow, noarchive">'}
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:type" content="${esc(ogType)}">
<meta property="og:locale" content="cs_CZ">
<link rel="canonical" href="${url}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="https://nadbytecna.cz/og-v4.jpg">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="nadbytečná. Pro všechny ženy, které poznaly zradu. Společně najdeme sílu znovu vzlétnout.">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="https://nadbytecna.cz/og-v4.jpg">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
${preload}
<style>${css}</style>${extraHead}${linkedData}
${webAnalyticsHtml}
</head>`;
}

let DRAFT_MARK = false;
let LOGO = "";
// Až budou skutečné kontakty, přepni na true: vrátí položku menu, stránku i odkaz v sitemapě.
const SHOW_CONTACTS = false;

function footerAdmin() {
  return `<footer class="foot">
<img class="dom" src="/img/nadbytecna-script-v2.svg" width="1802" height="517" alt="nadbytečná">
<p><a class="mail" href="mailto:veryvera@nadbytecna.cz">veryvera@nadbytecna.cz</a></p>
<p>${OPERATOR_FOOTER}</p>
<p class="foot-shop"><a id="eshop-link" href="/#parfem">Předprodej parfému</a></p>
<ul class="foot-links">
<li><a href="/ochrana-osobnich-udaju/">Ochrana osobních údajů</a></li>
<li><a href="/cookies/">Cookies</a></li>
<li><a href="/pravidla-zverejnovani/">Pravidla zveřejňování příběhů</a></li>
<li><a href="/tiskova-zprava/">Tisková zpráva</a></li>
<li><a href="/kontakt/">Kontakt</a></li>
<li><button type="button" class="textlink" id="cookie-settings" hidden>Nastavení cookies</button></li>
</ul>
</footer>`;
}

function header(home = false) {
  return `<header class="site-head">
<a class="site-mark" href="/" aria-label="nadbytečná"><img class="wordmark" src="/img/nadbytecna-script-v2.svg" width="1802" height="517" alt="" decoding="async"></a>
<input class="nav-toggle" id="nav-toggle" type="checkbox">
<label class="nav-burger" for="nav-toggle">Menu</label>
<nav class="site-nav" aria-label="Hlavní">
<a href="${home ? "#pribeh" : "/#pribeh"}">Příběh Věry</a>
${SHOW_CONTACTS ? `<a href="/proverene-kontakty/">Prověřené kontakty</a>\n` : ""}<a href="/o-nas/">O nás</a>
<a href="/tiskova-zprava/">Tisková zpráva</a>
<a class="nav-shop" href="${home ? "#parfem" : "/#parfem"}">Předprodej parfému</a>
</nav>
<a class="top-cta" href="/sdilet-pribeh/">Chci sdílet svůj příběh</a>
</header>`;
}

function footer() {
  return `<footer class="foot">
<img class="dom" src="/img/nadbytecna-script-v2.svg" width="1802" height="517" alt="nadbytečná">
<p><a class="mail" href="mailto:veryvera@nadbytecna.cz">veryvera@nadbytecna.cz</a></p>
<p>${OPERATOR_FOOTER}</p>
<p>V případě akutního nebezpečí volejte linku 112.</p>
<ul class="foot-links">
<li><a href="/ochrana-osobnich-udaju/">Ochrana osobních údajů</a></li>
<li><a href="/cookies/">Cookies</a></li>
<li><a href="/pravidla-zverejnovani/">Pravidla zveřejňování příběhů</a></li>
<li><a href="/o-nas/">O nás</a></li>
<li><a href="/tiskova-zprava/">Tisková zpráva</a></li>
<li><button type="button" class="textlink" id="cookie-settings" hidden>Nastavení cookies</button></li>
</ul>
</footer>`;
}

function sos() {
  return `<details class="sos">
<summary>Okamžitá pomoc</summary>
<p>V případě akutního nebezpečí volejte linku <a href="tel:112">112</a>.</p>
</details>`;
}

// Formulářové podstránky: stejný jazyk jako úvod (scéna na pozadí, hlavička, karta s formulářem).
// Obsah formuláře se nemění; jen se obalí (nadpis vlevo, formulář na kartě vpravo).
function formLayout(main) {
  const art = main.match(/^<article[^>]*>\s*/);
  const h1 = main.indexOf("</h1>");
  if (!art || h1 < 0) return main;
  const introEnd = main.indexOf("</p>", h1) + 4;
  let rest = main.slice(introEnd);
  const close = rest.lastIndexOf("</article>");
  const tailEnd = close >= 0 ? rest.slice(close) : "";
  if (close >= 0) rest = rest.slice(0, close);
  return `${art[0]}<div class="fp-head">${main.slice(art[0].length, introEnd)}</div>\n<div class="fp-card">${rest}</div>\n${tailEnd || "</article>"}`;
}

function shell({ css, preload, title, desc, main, script = "", track = true, chrome = true, form = false, path = "/", ogType = "website", linkedData = "" }) {
  const base = `<script src="/config.js" defer></script>\n${track ? `<script src="/cookies.js" defer></script>\n` : ""}`;
  if (form) {
    return `${head({ css, preload, title, desc, path, ogType, linkedData, extraHead: `\n<link rel="stylesheet" href="/scroll.css">` })}
<body data-page="scroll" data-form data-scene="3">
<a class="skip" href="#obsah">Přeskočit na obsah</a>
<div class="sc-scenes" aria-hidden="true"><i class="sc-scene sc-scene--3"></i></div>
<div class="page">
${header()}
<main id="obsah" class="main main-top">
${formLayout(main)}
</main>
${footer()}
</div>
${base}${script}<script src="/scroll.js" defer></script>
</body>
</html>
`;
  }
  const top = chrome ? header() : "";
  const foot = chrome ? footer() : footerAdmin();
  const help = "";
  return `${head({ css, preload, title, desc, path, ogType, linkedData })}
<body data-page="phase1">
<a class="skip" href="#obsah">Přeskočit na obsah</a>
<div class="page">
${top}
<main id="obsah" class="main main-top">
${main}
</main>
${foot}
</div>
${help}
${base}${script}
</body>
</html>
`;
}

const HOME_TITLE = "nadbytečná — Pro všechny ženy, které poznaly zradu.";
const HOME_DESC = "Pro všechny ženy, které poznaly zradu. Společně najdeme sílu znovu vzlétnout.";
const PRESS_H1 = "Věra Komárová zakládá neziskovou organizaci Nadbytečná a uvádí také stejnojmenný parfém v rámci nové značky Very Vera";
const STORY_PARAS = [
  "Pouze 11 minut stačilo mému manželovi, aby mě označil za nadbytečnou ve firmě, kterou jsme spolu 24 let budovali. Vypnutý email, zákaz vstupu do kanceláře. Svět se zastavil, srdce naštěstí ne. Pro Dermacol jsem dýchala drtivou část mého profesního života. Je to mé první dítě. Vymýšlela jsem nové výrobky, tlačila marketing a nebrala za to ani vzdáleně mzdu, kterou měli ostatní členové vedení.",
  "Po několika dnech jsem v podcastu Všechno začíná dnes Petra Šimůnka dostala otázku na Dermacol: „Milý Petře, prý jsem tam nadbytečná.“ Bývalý šéfredaktor časopisu Forbes mi nevěřil: „Jak to myslíš, nadbytečná? Vždyť Ty jsi Dermacol!“ Jeho podcast vyšel v den úplňku a do 24 hodin mělo hlavní sdělení 600 tisíc shlédnutí. Články o mé nadbytečnosti následně vyšly snad ve všech médiích. Kauza byla veřejná.",
  "Co nebylo vidět, byla obrovská vlna podpory: tisíce zpráv, skoro všechny výhradně od žen. Dostávají se ke mně stovky podobných příběhů, kdy manželé či partneři nekompromisně vyhodili své partnerky ze společného podnikání. Všechno jim vzali. Jako mně.",
  "Já ale nedokážu netvořit, zastavit se a dívat se do zdi. Vždyť je to můj život: celých 24 let vymýšlím, inspiruji se, hledám, co budou ženy milovat.",
  "Proto uvádím na trh novou vůni VERY VERA nadbytečná. Vzdor? Možná. Ale proč my ženy, matky, manželky, partnerky, podnikatelky nejsme v našem státě ochráněny a můžeme být kdykoliv označeny za nadbytečné. Proč jsme v takové situaci prakticky bez pomoci? Proč se v Itálii, Francii, Anglii, Německu či USA muži k ženám takto chovat nemohou? Pojďme to změnit, pomoct ženám, které jsou v takové situaci a zlepšit prostředí, kde je ve společné firmě možné označit ženu za pár minut za nadbytečnou.",
];

const VIDEO_MP4 = "/video/nadbytecna-nove-video-2026-12-17.mp4";
const VIDEO_POSTER = "/video/nadbytecna-nove-video-2026-12-17-poster.jpg";
const VIDEO_LABEL = "Záznam z charitativní akce Nadbytečná, video, 41 sekund";
const VIDEO_ALT = "Žena v červených flitrových šatech stříká parfém, vedle ní žena s mikrofonem";
const VIDEO_NAME = "Záznam z charitativní akce Nadbytečná";
const VIDEO_DESC = "Svislý záznam z charitativní akce Nadbytečná. Žena v červených flitrových šatech s mikrofonem předvádí stříkání parfému. Ženy před růžovou stěnou s nápisem NADBYTEČNÁ ukazují lahvičku. Následuje detail lahvičky s růžovým květem a růžovými tubami s nápisem VERY VERA nadbytečná. Závěrečná karta: „NADBYTEČNÁ – Pro Vás nová vůně, pro jinou ženu šance na restart. www.nadbytecna.cz“. Se zvukem a českými titulky, 41 sekund.";

function veraVideo() {
  return `<div class="vid-frame">
<video class="vid-el" data-vera-video controls autoplay playsinline preload="auto" width="540" height="960" poster="${VIDEO_POSTER}" aria-label="${VIDEO_LABEL}">
<source src="${VIDEO_MP4}" type="video/mp4">
<img src="${VIDEO_POSTER}" width="540" height="960" alt="${VIDEO_ALT}">
<p>Video se v tomto prohlížeči nepřehraje. <a href="${VIDEO_MP4}">Otevřít soubor s videem</a>.</p>
</video>
<button type="button" class="vid-pp" hidden aria-label="Pozastavit" aria-pressed="false">
<span class="vid-pp-icon vid-pp-icon--pause" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="M7 5h3.2v14H7zM13.8 5H17v14h-3.2z"/></svg></span>
<span class="vid-pp-icon vid-pp-icon--play" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="M8 5.5v13l11-6.5z"/></svg></span>
</button>
</div>`;
}

const HOME_LD = ldScript({
  "@context": "https://schema.org",
  "@graph": [
    ORG,
    {
      "@type": "WebSite",
      "@id": "https://nadbytecna.cz/#website",
      name: "nadbytečná",
      url: "https://nadbytecna.cz",
      inLanguage: "cs",
      publisher: { "@id": ORG_ID },
    },
  ],
});

function claim(lead) {
  return `<li class="claim"><span class="claim-lead">${lead}</span><img class="claim-word" src="/img/nadbytecna-word-v2.svg" width="2024" height="536" alt="nadbytečná"></li>`;
}

function home({ css, preload, heart, logoAttrs }) {
  const main = `<div class="hero">
<div class="hero-copy">
<div class="brand">
<img class="logo" src="/img/nadbytecna-script-v2.svg" ${logoAttrs} fetchpriority="high" decoding="async">
</div>
<div class="content">
<h1>Žádná žena není nadbytečná.</h1>
<p class="lead">Místo pro ženy, které si prošly něčím podobným, a pro ty, kdo jim chtějí pomoci.</p>
</div>
</div>
<aside class="claims" aria-label="Hesla">
<ol class="claim-list">
${claim("Nejsi")}
${claim("Žádná žena není")}
${claim("Krása není")}
${claim("Žádná práce není")}
${claim("Žádná láska není")}
${claim("Never")}
</ol>
<div class="rule claim-rule" aria-hidden="true">${heart}</div>
</aside>
</div>
<div class="split">
<section class="block" id="pribeh" aria-labelledby="pribeh-h">
<h2 id="pribeh-h">Příběh Věry</h2>
${veraVideo()}
</section>
<div class="choices">
<a class="choice" href="/sdilet-pribeh/"><span class="choice-title">Sdílej svůj příběh</span><span class="choice-note">Napiš ho, nebo nahraj hlas.</span></a>
<a class="choice" href="/mohu-pomoci/"><span class="choice-title">Mohu pomoci</span><span class="choice-note">Nabídni práci, péči, nebo se přidej.</span></a>
</div>
</div>
<section class="block goal" id="cil" aria-labelledby="cil-h">
<h2 id="cil-h">Změnit systém</h2>
<p>Více ochrany našimi zákony pro ženy, manželky, partnerky, matky a podnikatelky.</p>
</section>
<aside class="vera-strip">
<picture>
<source srcset="/img/parfem-nadbytecna.webp" type="image/webp">
<img src="/img/parfem-nadbytecna.jpg" width="1152" height="864" alt="Lahvička parfému nadbytečná" loading="lazy" decoding="async">
</picture>
<div>
<h2>Podpořte platformu nadbytečná předobjednáním parfému!</h2>
<p>Dodání do Vánoc!</p>
<p class="vera-note">Expedujeme v týdnu od 14. 12.</p>
<a class="vera-cta" href="https://veryvera22.cz" rel="noopener noreferrer">Předobjednat parfém</a>
</div>
</aside>`;
  return shell({
    css, preload,
    title: HOME_TITLE,
    desc: HOME_DESC,
    main,
    linkedData: HOME_LD,
    script: `<script src="/fluid.js" defer></script>\n<script src="/video.js" defer></script>`,
  });
}

// Pozvánka na charitativní párty. Vodorovný pruh pod úvodem, textem (ne obrázkem pozvánky).
// Barvy a skladba podle Věřiny pozvánky; vstupné je 2 211 Kč.
function partyInvite() {
  const clock = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="8.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 7.2V12.1l3.2 1.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;
  const pin = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" fill-rule="evenodd" d="M12 2.1a6.7 6.7 0 0 0-6.7 6.7c0 4.6 6.7 12.9 6.7 12.9s6.7-8.3 6.7-12.9A6.7 6.7 0 0 0 12 2.1zm0 9.05a2.25 2.25 0 1 1 0-4.5 2.25 2.25 0 0 1 0 4.5z"/></svg>`;
  const ticket = `<svg viewBox="0 0 40 26" aria-hidden="true" focusable="false"><path fill="currentColor" d="M2 4h36v6.1a3.3 3.3 0 0 0 0 5.8V22H2v-6.1a3.3 3.3 0 0 0 0-5.8V4z"/><path fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" d="M14 8.2h16M14 13h11"/></svg>`;
  const spark = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 0l1.6 8.2L22 12l-8.4 1.8L12 24l-1.6-10.2L2 12l8.4-1.8z"/></svg>`;
  const miniHeart = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>`;
  const num = `<svg class="party-num" viewBox="0 0 210 132" aria-hidden="true" focusable="false"><defs><linearGradient id="party-metal" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".16" stop-color="#d9dee4"/><stop offset=".34" stop-color="#747b83"/><stop offset=".46" stop-color="#fbfcfd"/><stop offset=".56" stop-color="#8d949c"/><stop offset=".72" stop-color="#ffffff"/><stop offset=".86" stop-color="#5e656c"/><stop offset="1" stop-color="#e7eaee"/></linearGradient></defs><text x="105" y="116" text-anchor="middle" font-family="Jost,sans-serif" font-weight="800" font-size="132" fill="url(#party-metal)" stroke="#3a4148" stroke-width="2.4" paint-order="stroke">15</text></svg>`;
  return `<aside class="party" aria-labelledby="party-h">
<div class="party-inner">
<div class="party-lead">
<div class="party-titles">
<p class="party-kicker">Charitativní</p>
<h2 class="party-title" id="party-h">Párty</h2>
</div>
<p class="party-band"><span>Nadbytečná</span></p>
</div>
<p class="party-date"><time datetime="2026-12-15"><span class="party-sr">15. </span>${num}<span class="party-spark party-spark--a" aria-hidden="true">${spark}</span><span class="party-spark party-spark--b" aria-hidden="true">${spark}</span><span class="party-pill">Prosinec</span><span class="party-year">2026</span></time></p>
<div class="party-aside">
<ul class="party-facts">
<li><span class="party-ico" aria-hidden="true">${clock}</span><span>18:30</span></li>
<li><span class="party-ico" aria-hidden="true">${pin}</span><span class="party-where">Hotel Aria</span></li>
<li><span class="party-ico party-ico--ticket" aria-hidden="true">${ticket}</span><span>2&nbsp;211&nbsp;Kč</span></li>
</ul>
<p class="party-place">Hotel Aria, Tržiště&nbsp;9, Praha&nbsp;1 – Malá Strana</p>
<p class="party-rule" aria-hidden="true"><span></span>${miniHeart}<span></span></p>
<p class="party-note"><em>Výtěžek z výdělku poputuje na neziskový projekt</em> <strong>nadbytecna.cz</strong></p>
<a class="party-cta" href="https://veryvera22.cz/products/vstupenka-nadbytecna-party" target="_blank" rel="noopener noreferrer">Chci přijít<span class="party-sr">, otevře se v novém okně</span></a>
</div>
</div>
</aside>`;
}

// Úvodní strana jako scroll-cesta: pět kapitol (úvod, hesla, příběh, cesty, e-shop a pomoc).
// Obsah, video a odkazy jsou stejné jako v home(); mění se jen rozvržení a pohyb (scroll.css, scroll.js).
// Bez JavaScriptu nebo při „omezit pohyb“ je to obyčejná stránka pod sebou.
function homeScroll({ css, preload, heart, logoAttrs }) {
  const line = (lead) => `<li class="claim sc-line"><span class="claim-lead">${lead}</span><img class="claim-word" src="/img/nadbytecna-word-lc-v2.svg" width="1802" height="517" alt="nadbytečná"></li>`;
  const dots = [["uvod", "Úvod"], ["pribeh", "Příběh Věry"], ["manifest", "Hesla"], ["cesty", "Zapoj se"], ["parfem", "Parfém"]]
    .map(([id, label]) => `<a href="#${id}"><span>${label}</span></a>`).join("\n");
  const main = `<div class="sc-hero" id="uvod" data-chapter="0" role="region" aria-label="Úvod">
<div class="hero-copy">
<div class="brand">
<img class="logo" src="/img/nadbytecna-script-v2.svg" ${logoAttrs} fetchpriority="high" decoding="async">
</div>
<div class="content">
<h1><span>Pro všechny ženy, které poznaly zradu.</span> <span>Společně najdeme sílu znovu vzlétnout.</span></h1>
</div>
</div>
</div>
${partyInvite()}
<div class="sc-chapter" data-chapter="1">
<section class="block sc-rise" id="pribeh" aria-labelledby="pribeh-h">
<h2 id="pribeh-h">Příběh Věry</h2>
${veraVideo()}
<div class="pribeh-text">
${STORY_PARAS.map((p) => `<p>${p}</p>`).join("\n")}
</div>
</section>
</div>
<div class="sc-manifest" id="manifest" data-chapter="2" role="region" aria-label="Hesla">
<div class="sc-stage">
<aside class="claims" aria-label="Hesla">
<ol class="claim-list">
${line("Nejsi")}
${line("Žádná žena není")}
${line("Krása není")}
${line("Žádná práce není")}
${line("Žádná láska není")}
${line("Never")}
</ol>
<div class="rule claim-rule" aria-hidden="true">${heart}</div>
</aside>
<p class="sc-count" aria-hidden="true">01 / 06</p>
</div>
</div>
<div class="sc-chapter" id="cesty" data-chapter="3">
<div class="sc-paths sc-rise">
<div class="choices">
<a class="choice" href="/sdilet-pribeh/"><span class="choice-title">Sdílej svůj příběh</span><span class="choice-note">Napiš ho, nebo nahraj hlas.</span></a>
<a class="choice" href="/mohu-pomoci/"><span class="choice-title">Mohu pomoci</span><span class="choice-note">Nabídni práci, péči, nebo se přidej.</span></a>
<a class="choice choice-shop" id="cil" href="#parfem"><span class="choice-title">Předprodej parfému</span><span class="choice-note">Podpoř platformu a předobjednej parfém nadbytečná.</span></a>
</div>
</div>
</div>
<div class="sc-chapter sc-chapter--end" data-chapter="4">
<div class="sc-rise" id="parfem">
<aside class="vera-strip">
<picture>
<source srcset="/img/parfem-nadbytecna.webp" type="image/webp">
<img src="/img/parfem-nadbytecna.jpg" width="1152" height="864" alt="Lahvička parfému nadbytečná" loading="lazy" decoding="async">
</picture>
<div>
<h2>Podpořte platformu nadbytečná předobjednáním parfému!</h2>
<p>Dodání do Vánoc!</p>
<p class="vera-note">Expedujeme v týdnu od 14. 12.</p>
<a class="vera-cta" href="https://veryvera22.cz" rel="noopener noreferrer">Předobjednat parfém</a>
</div>
</aside>
</div>
</div>`;
  return `${head({
    css, preload,
    title: HOME_TITLE,
    desc: HOME_DESC,
    extraHead: `\n<link rel="stylesheet" href="/scroll.css">`,
    linkedData: HOME_LD,
    path: "/",
  })}
<body data-page="scroll" data-scene="0">
<a class="skip" href="#obsah">Přeskočit na obsah</a>
<div class="sc-scenes" aria-hidden="true"><i class="sc-scene sc-scene--0"></i><i class="sc-scene sc-scene--1"></i><i class="sc-scene sc-scene--2"></i><i class="sc-scene sc-scene--3"></i><i class="sc-scene sc-scene--4"></i></div>
<div class="page">
${header(true)}
<nav class="sc-dots" aria-label="Kapitoly">
${dots}
</nav>
<main id="obsah" class="main main-top">
${main}
</main>
${footer(true)}
</div>
<a class="sc-bar" href="#parfem"><span>Parfém nadbytečná</span><i aria-hidden="true">↓</i></a>
<script src="/config.js" defer></script>
<script src="/cookies.js" defer></script>
<script src="/fluid.js" defer></script>
<script src="/video.js" defer></script>
<script src="/scroll.js" defer></script>
</body>
</html>
`;
}

function docPage({ css, preload, title, desc, body, banner = false, cls = "", path = "/", script = "", ogType = "website", linkedData = "" }) {
  const mark = banner && DRAFT_MARK ? `<p class="draft">Návrh</p>` : "";
  const main = `<article class="doc${cls ? " " + cls : ""}">
${mark}
${body}
</article>`;
  return shell({ css, preload, title, desc, main, path, script, ogType, linkedData });
}

function plainPage({ css, preload, title, desc, main, script = "", form = false, path = "/" }) {
  return shell({ css, preload, title, desc, main, script, form, path });
}

export function renderPhase1({ css, preload, heart, logoAttrs, draft = true, index = false }) {
  INDEXABLE = index === true;
  DRAFT_MARK = draft !== false;
  LOGO = logoAttrs;
  const sdilet = plainPage({
    form: true,
    path: "/sdilet-pribeh/",
    css, preload,
    title: "Sdílej svůj příběh — nadbytečná",
    desc: "Napiš ho, nahraj hlasovou zprávu, nebo přilož audio.",
    main: `<article class="doc" id="story-form">
<p><a class="backlink" href="/">Zpět na úvod</a></p>
<h1>Sdílej svůj příběh</h1>
<p>Napiš ho, nahraj hlasovou zprávu, nebo přilož audio. Hlasovou zprávu uložíme k příběhu, abychom si ji mohli poslechnout. Automatický přepis nyní neprobíhá.</p>
<div id="sdilet-fields">
<div class="field"><label class="lbl" for="sdilet-jmeno">Jméno a příjmení</label><input id="sdilet-jmeno" type="text" autocomplete="name" maxlength="200"></div>
<div class="field"><label class="lbl" for="sdilet-email">E-mail</label><input id="sdilet-email" type="email" autocomplete="email" inputmode="email" maxlength="254"></div>
<fieldset class="opts">
<legend>Jak příběh sdílet</legend>
<label class="opt"><input type="radio" name="share" value="anonymous"><span>Chci sdílet anonymně</span></label>
<label class="opt"><input type="radio" name="share" value="named"><span>Chci sdílet se jménem</span></label>
</fieldset>
<p class="hint">Když zvolíš anonymní sdílení, u příběhu neuvedeme jméno. E-mail slouží ke kontaktu s tebou.</p>
<label class="opt" for="sdilet-help"><input id="sdilet-help" type="checkbox"><span>Už jsem si tím prošla a chci i pomáhat</span></label>
<h2 id="sdilet-h">Příběh</h2>
<div class="modes" id="story-modes" role="tablist" aria-label="Jak zadat příběh">
<button type="button" role="tab" id="tab-text" data-input="text" aria-selected="true" aria-controls="mode-text">Napsat text</button>
<button type="button" role="tab" id="tab-mic" data-input="recording" aria-selected="false" aria-controls="mode-mic" tabindex="-1">Hlasová zpráva</button>
<button type="button" role="tab" id="tab-file" data-input="file" aria-selected="false" aria-controls="mode-file" tabindex="-1">Nahrát audio</button>
</div>
<div role="tabpanel" id="mode-text" aria-labelledby="tab-text">
<label class="lbl" for="sdilet-text">Text příběhu</label>
<textarea id="sdilet-text" rows="8"></textarea>
</div>
<div role="tabpanel" id="mode-mic" aria-labelledby="tab-mic" hidden>
<p class="hint">Hlasovou zprávu uložíme k příběhu, abychom si ji mohli poslechnout. Automatický přepis nyní neprobíhá.</p>
<div class="rec-row">
<button type="button" class="rec-btn" id="mic-start"><span class="rec-dot" aria-hidden="true"></span><span class="rec-label">Spustit nahrávání</span></button>
<button type="button" class="rec-btn is-live" id="mic-stop" hidden><span class="rec-dot" aria-hidden="true"></span><span class="rec-label">Zastavit nahrávání</span><span class="rec-time" id="mic-time">0:00</span></button>
</div>
<p id="mic-status" class="hint" role="status"></p>
<audio id="mic-player" controls hidden playsinline></audio>
<div class="rec-row" id="mic-actions" hidden>
<button type="button" id="mic-again">Nahrát znovu</button>
<button type="button" id="mic-delete">Smazat</button>
</div>
</div>
<div role="tabpanel" id="mode-file" aria-labelledby="tab-file" hidden>
<p class="hint">Audio soubor, třeba .m4a z iPhonu. Nejvýš 50 MB. Hlasovou zprávu uložíme k příběhu, abychom si ji mohli poslechnout. Automatický přepis nyní neprobíhá.</p>
<button type="button" class="drop" id="file-drop">
<svg class="drop-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 16V5M12 5l-4 4M12 5l4 4M5 19h14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
<span>Přetáhněte soubor sem nebo vyberte v počítači</span>
</button>
<input id="audio-file" class="drop-input" type="file" accept="audio/*,.m4a,.mp3,.aac,.wav,.caf,.ogg,.webm,audio/mp4,audio/mpeg,audio/aac,audio/wav,audio/x-m4a">
<div class="file-picked" id="file-picked" hidden>
<span id="file-name"></span>
<button type="button" id="file-clear">Odebrat</button>
</div>
<p id="file-status" class="hint" role="status"></p>
<audio id="file-player" controls hidden playsinline></audio>
</div>
<div class="hp" aria-hidden="true"><label>Web<input id="sdilet-hp" type="text" tabindex="-1" autocomplete="off"></label></div>
<p class="hint">Formulář je pro lidi od 18 let. Žádný souhlas není předzaškrtnutý.</p>
<div class="consent">
<input id="sdilet-gdpr" type="checkbox" aria-describedby="sdilet-gdpr-hint">
<label for="sdilet-gdpr">Souhlasím se zpracováním příběhu včetně citlivých údajů o zdraví nebo násilí, pokud je v příběhu uvedu. Povinné.</label>
</div>
<div class="consent"><input id="sdilet-age" type="checkbox"><label for="sdilet-age">Je mi 18 a více let.</label></div>
<div id="sdilet-consent-transcript" hidden>
<div class="consent">
<input id="sdilet-prepis" type="checkbox">
<label for="sdilet-prepis">Souhlasím s případným budoucím přepisem hlasové zprávy na text. Přepis nyní neprobíhá. U audia povinné.</label>
</div>
</div>
<div class="consent">
<input id="sdilet-zverejneni" type="checkbox">
<label for="sdilet-zverejneni">Chci svůj příběh zveřejnit</label>
</div>
<p class="hint" id="sdilet-gdpr-hint">Správce osobních údajů je ${OPERATOR.name} Souhlas se zpracováním není souhlas se zveřejněním.</p>
<p class="form-msg" id="sdilet-msg" role="alert"></p>
<button type="button" class="send" id="sdilet-send">Odeslat</button>
</div>
<div class="thanks" id="sdilet-thanks" hidden>
<h2>Děkujeme.</h2>
<p id="sdilet-thanks-text"></p>
</div>
</article>`,
    script: `<script src="/submit.js" defer></script>\n<script src="/story-form.js" defer></script>`,
  });
  const pomoc = plainPage({
    form: true,
    path: "/mohu-pomoci/",
    css, preload,
    title: "Mohu pomoci — nadbytečná",
    desc: "Vyber jednu možnost. Podle ní tě dokážeme zařadit.",
    main: `<article class="doc">
<p><a class="backlink" href="/">Zpět na úvod</a></p>
<h1>Mohu pomoci</h1>
<p>Vyber jednu možnost. Podle ní tě dokážeme zařadit.</p>
<h2 id="pomoc-h">Formulář: Mohu pomoci</h2>
<div id="help-form">
<fieldset aria-labelledby="pomoc-h">
<fieldset class="opts">
<legend>Jak chceš pomoci</legend>
<label class="opt"><input type="radio" name="druh" value="potencial"><span>Nabídni svůj potenciál (hledám práci)</span></label>
<label class="opt"><input type="radio" name="druh" value="prace"><span>Nabídni práci</span></label>
<label class="opt"><input type="radio" name="druh" value="terapie"><span>Nabídni terapii</span></label>
<label class="opt"><input type="radio" name="druh" value="pravni"><span>Nabídni právní pomoc</span></label>
<label class="opt"><input type="radio" name="druh" value="pridej"><span>Nabídni pomoc – přidej se k nám</span></label>
<label class="opt"><input type="radio" name="druh" value="vyrobky"><span>Nabídni své výrobky a služby</span></label>
</fieldset>
${contactFields("pomoc", "Příběh, nabídka služby nebo výrobku", true)}
${tail("pomoc", true)}
</div>`,
    script: `<script src="/submit.js" defer></script>\n<script src="/help-form.js" defer></script>`,
  });
  const potrebuji = plainPage({
    form: true,
    path: "/potrebuji-pomoc/",
    css, preload,
    title: "Potřebuji pomoc — nadbytečná",
    desc: "Napiš, s čím potřebuješ pomoct. Ozveme se na e-mail, který uvedeš. Není to krizová linka.",
    main: `<article class="doc">
<p><a class="backlink" href="/">Zpět na úvod</a></p>
<h1>Potřebuji pomoc</h1>
<p>Napiš, s čím potřebuješ pomoct. Ozveme se na e-mail, který uvedeš. Není to krizová linka. V případě akutního nebezpečí volejte linku 112.</p>
<h2 id="potrebuji-h">Formulář: Potřebuji pomoc</h2>
<fieldset disabled aria-labelledby="potrebuji-h">
${["jmeno", "osloveni", "email", "telefon", "text"].map((key) => field("potrebuji", key === "text" ? ["text", "textarea", "S čím potřebuješ pomoct", "", "off", "text", "true"] : FIELDS.find((f) => f[0] === key), false)).join("\n")}
${tail("potrebuji")}`,
  });
  const ochrana = docPage({
    path: "/ochrana-osobnich-udaju/",
    css, preload,
    title: "Ochrana osobních údajů — nadbytečná",
    desc: "Aby se nadbytečná ozvala a věděla, s čím se člověk přidává. Zveřejnění je samostatný souhlas.",
    banner: true,
    body: `<h1>Ochrana osobních údajů</h1>
<p><a class="backlink" href="/">Zpět na úvod</a></p>
<ol class="principles">
<li><h2>Správce</h2><p>${OPERATOR_LEGAL}</p></li>
<li><h2>Kontakt</h2><p>Kontaktní e-mail: <a href="mailto:veryvera@nadbytecna.cz">veryvera@nadbytecna.cz</a>. Adresa: ${OPERATOR_SEAT}.</p></li>
<li><h2>Věk</h2><p>Web a formuláře jsou pro lidi od 18 let.</p></li>
<li><h2>Jaké údaje</h2><p>Jméno, e-mail, volitelně telefon, text příběhu, hlas, přepis, nabídka pomoci a odkazy, které člověk sám uvede. Údaje o zdraví a o násilí jsou zvláštní kategorie a zpracovávají se jen se souhlasem se zpracováním příběhu.</p></li>
<li><h2>Účel a právní základ</h2><p>Aby se nadbytečná ozvala a věděla, s čím se člověk přidává. Zveřejnění je samostatný souhlas. U příběhů, nabídek pomoci a zveřejnění je právním základem souhlas (čl. 6 odst. 1 písm. a) GDPR). U provozu a bezpečnosti webu je právním základem oprávněný zájem (čl. 6 odst. 1 písm. f) GDPR).</p></li>
<li><h2>Kdo údaje čte</h2><p>Příběhy čtou Věra Komárová a Michal Baturko.</p></li>
<li><h2>Zpracovatelé</h2><p>Vercel Inc. (hosting), Supabase (EU, Frankfurt), Resend (e-maily).</p></li>
<li><h2>Jak dlouho</h2><p>Navržená lhůta pro audio je 30 dní po případném přepisu; přepis a automatické mazání nyní neprobíhají. Nezveřejněný příběh držíme 12 měsíců. Nabídku pomoci držíme 24 měsíců. Zveřejněný příběh držíme, dokud souhlas neodvoláš, nebo ho na žádost nestáhneme.</p></li>
<li><h2>Práva</h2><p>Přístup, oprava, výmaz, omezení, odvolání souhlasu a stížnost u Úřadu pro ochranu osobních údajů. Postup: napiš na veryvera@nadbytecna.cz, odpovíme do jednoho měsíce.</p></li>
<li><h2>Kdy je souhlas nutný</h2><p>Bez souhlasu se zpracováním příběhu, a u audia bez souhlasu s přepisem, se příběh neuloží. Bez souhlasu se zpracováním nabídky se nabídka neuloží. Souhlas se zveřejněním příběhu povinný není.</p></li>
<li><h2>Automatizované rozhodování</h2><p>Automatizované rozhodování ani profilování s právními účinky neprovádíme.</p></li>
<li><h2>Cookies</h2><p>Web po souhlasu používá analytické a marketingové cookies (GA4, Google Ads, Meta Pixel, TikTok Pixel), bez souhlasu ne.</p></li>
<li><h2>Změny tohoto textu</h2><p>Změny zveřejníme na této stránce. Platí znění z 25. 11. 2026.</p></li>
</ol>`,
  });
  const pravidla = docPage({
    path: "/pravidla-zverejnovani/",
    css, preload,
    title: "Pravidla zveřejňování příběhů — nadbytečná",
    desc: "Příběh zveřejníme jen tehdy, když k tomu dáš souhlas zvlášť.",
    banner: true,
    body: `<h1>Pravidla zveřejňování příběhů</h1>
<p><a class="backlink" href="/">Zpět na úvod</a></p>
<ol class="principles">
<li><p>Příběh zveřejníme jen tehdy, když k tomu dáš souhlas zvlášť. Souhlas se zpracováním údajů a souhlas se zveřejněním příběhu jsou dvě různé věci.</p></li>
<li><p>Souhlas se zpracováním na zveřejnění nestačí.</p></li>
<li><p>Když zvolíš anonymní sdílení, jméno u příběhu neuvedeme. E-mail u záznamu zůstane, abychom se ti ozvali.</p></li>
<li><p>Před zveřejněním můžeme upravit nebo odstranit citlivé pasáže (třeba jména třetích osob), které by mohly někoho ohrozit, a dáme ti o tom vědět.</p></li>
<li><p>Zveřejněný příběh na žádost stáhneme. Napiš na veryvera@nadbytecna.cz.</p></li>
<li><p>Nabídku pomoci zatím nezveřejňujeme, proto souhlas se zveřejněním nabídky nevyžadujeme a ve formuláři ho nezobrazujeme.</p></li>
<li><p>Zveřejnění schvaluje Věra Komárová.</p></li>
<li><p>Příběh se může objevit jen na webu nadbytecna.cz.</p></li>
<li><p>Před zveřejněním můžeme udělat drobné jazykové úpravy, význam neměníme. Větší zásahy jen s tvým souhlasem.</p></li>
<li><p>Zveřejnění je jen pro lidi od 18 let.</p></li>
</ol>`,
  });

  const aboutBody = `<h1>O nás</h1>
<p><a class="backlink" href="/">Zpět na úvod</a></p>
<p>nadbytečná je místo Věry Komárové pro ženy v nerovném postavení a pro ty, kdo jim chtějí pomoci.</p>
<h2>Proč jsme vznikli?</h2>
<blockquote class="why"><p>Protože reakce na šílenou Věřinu story o nadbytečnosti byla neuvěřitelná: „Spousta žen si prošly, prochází u nás podobným dramatem. Ponížení, nedůstojnost, strach, zoufalství, bezmoc, frustrace nás spojuje. Vím, jak dlouho jsem sama bála, jestli to můžu vůbec udělat. Mám vůbec šanci? Co se stane, když? A pak jsem to udělala a dostala stovky zpráv o podobných příbězích. Nejsem sama a vy nejste samy. Pojďme si pomoct.“</p><footer>Věra Komárová</footer></blockquote>
<p>Není to krizová linka. V případě akutního nebezpečí volejte linku 112.</p>
<p><a class="mail" href="mailto:veryvera@nadbytecna.cz">veryvera@nadbytecna.cz</a></p>
`;
  const oNas = docPage({
    path: "/o-nas/",
    css, preload,
    title: "O nás — nadbytečná",
    desc: "nadbytečná je místo Věry Komárové pro ženy v nerovném postavení a pro ty, kdo jim chtějí pomoci.",
    body: aboutBody,
  });
  const pressBody = `<p class="press-logo"><a href="/" aria-label="nadbytečná, úvod"><img src="/img/nadbytecna-script-v2.svg" width="1802" height="517" alt="nadbytečná"></a></p>
<p class="press-kicker">Tisková zpráva</p>
<h1 class="press-title">${PRESS_H1}</h1>
<p class="press-lead"><span class="press-dateline">Praha 11. 11.</span> – Věra Komárová, podnikatelka a dlouholetá ředitelka a hybatelka společnosti Dermacol, založila neziskovou organizaci Nadbytečná. Zapsaný ústav Nadbytečná založila společně s dalšími 3 podnikatelkami, aby radily a pomáhaly ženám, které se ocitly v podobné situaci jako ona. Slovo nadbytečná použil její manžel, když ji dával výpověď po 24 letech společného podnikání. Věra K. zároveň založila značku Very Vera, pod kterou uvádí na trh parfém Nadbytečná. Část jeho výnosů bude financovat neziskovou organizaci.</p>
<p>Nadbytečná chce ženám nabízet pomoc v orientaci v pracovněprávních otázkách, zejména při výpovědi z organizačních důvodů, informace o tom, jak řešit majetkové vypořádání a na koho se obrátit s odbornou právní pomocí, a dále kariérní poradenství a podporu při návratu na pracovní trh. Tedy vše, čím si prochází její zakladatelka. <a href="https://nadbytecna.cz/">www.nadbytecna.cz</a> byl právě spuštěn.</p>
<blockquote class="press-quote"><p>„Když jsem musela veřejně reagovat na svou výpověď po 24 letech společného podnikání, netušila jsem, kolik reakcí to vyvolá. Dostala jsem stovky zpráv a příběhů podobných mému. Uvědomila jsem si, že v tom nejsem sama a že v Česku existuje problém, který řeší možná až nečekaně moc žen. Manipulace, ponižování, nedůstojnost, nerespekt, strach, frustrace, podvody, bezmoc, zoufalství a zrada jsou témata, která nás spojují. Proto na to reaguji založením Nadbytečné,“ vysvětluje Věra Komárová.</p></blockquote>
<p>Strategickým cílem Nadbytečné je změnit zvyklosti v této oblasti. „Ve Velké Británii, Itálii, Francii či Německu tak slabé postavení žen neexistuje. Česká legislativa se musí změnit, aby byly ženy, matky, manželky, partnerky a podnikatelky podstatně více chráněny,“ dodává Věra K.</p>
<p>K založení Nadbytečné se podnikatelky přidaly „pro bono“, financovat aktivity se budou z darů. První část financí by měl zajistit i nový parfém Nadbytečná. Ten už se vyrábí, ode dneška je v předprodeji na <a href="https://veryvera22.cz">www.veryvera22.cz</a> – 22 je datum narození Věry a prodej parfému se spouští 22 dní po její výpovědi. Na trh by měl vstoupit 14. prosince letošního roku. „Jsem šťastná, že k mému novému projektu se připojila značka Triola a parfém se bude prodávat i prostřednictvím 35 kamenných obchodů.“ „Parfém Very Vera nadbytečná podporuje fakt, že žádná žena není nadbytečná. Nová vůně pro jednu ženu může být šancí pro další ženu a silou pro naši novou společnost.“ dodává Věra Komárová.</p>
<aside class="press-contact" aria-label="Kontakt pro média">
<p class="press-contact-h">Pro více informací prosím kontaktujte:</p>
<p>Michal Uryč, mediální zástupce<br>Tel.: <a href="tel:+420603939285">603 939 285</a><br>Mail: <a href="mailto:michal.uryc@taktiq.com">michal.uryc@taktiq.com</a></p>
</aside>
<p><a class="backlink" href="/">Zpět na úvod</a></p>`;
  const tz = docPage({
    path: "/tiskova-zprava/",
    css, preload,
    title: "Tisková zpráva — nadbytečná",
    cls: "press",
    ogType: "article",
    desc: PRESS_H1,
    linkedData: ldScript({
      "@context": "https://schema.org",
      "@type": "Article",
      headline: PRESS_H1,
      datePublished: "2026-11-11",
      inLanguage: "cs",
      mainEntityOfPage: "https://nadbytecna.cz/tiskova-zprava/",
      url: "https://nadbytecna.cz/tiskova-zprava/",
      image: "https://nadbytecna.cz/og-v4.jpg",
      publisher: { "@type": "Organization", "@id": ORG_ID, name: OPERATOR.name, url: "https://nadbytecna.cz" },
      about: { "@type": "Person", name: "Věra Komárová" },
    }),
    body: pressBody,
  });
  const verin = docPage({
    path: "/verin-pribeh/",
    css, preload,
    title: "Příběh Věry — nadbytečná",
    desc: `${VIDEO_LABEL}.`,
    script: `<script src="/video.js" defer></script>`,
    linkedData: ldScript({
      "@context": "https://schema.org",
      "@type": "VideoObject",
      name: VIDEO_NAME,
      description: VIDEO_DESC,
      thumbnailUrl: `https://nadbytecna.cz${VIDEO_POSTER}`,
      contentUrl: `https://nadbytecna.cz${VIDEO_MP4}`,
      embedUrl: "https://nadbytecna.cz/verin-pribeh/",
      duration: "PT41S",
      inLanguage: "cs",
      publisher: { "@type": "Organization", name: OPERATOR.name, url: "https://nadbytecna.cz" },
    }),
    body: `<h1>Příběh Věry</h1>
<p><a class="backlink" href="/">Zpět na úvod</a></p>
<div class="vid-page">
${veraVideo()}
</div>
<div class="choices">
<a class="choice" href="/sdilet-pribeh/"><span class="choice-title">Sdílej svůj příběh</span><span class="choice-note">Napiš ho, nebo nahraj hlas.</span></a>
<a class="choice" href="/mohu-pomoci/"><span class="choice-title">Mohu pomoci</span><span class="choice-note">Nabídni práci, péči, nebo se přidej.</span></a>
</div>`,
  });
  const kontakty = docPage({
    path: "/proverene-kontakty/",
    css, preload,
    title: "Prověřené kontakty — nadbytečná",
    desc: "Právní a wellbeing připravujeme.",
    body: `<h1>Prověřené kontakty</h1>
<p><a class="backlink" href="/">Zpět na úvod</a></p>
<div class="contact-cols">
<article class="slot"><h2>Právní</h2><p>připravujeme</p></article>
<article class="slot"><h2>Wellbeing</h2><p>připravujeme</p></article>
</div>`,
  });
  const cookies = docPage({
    path: "/cookies/",
    css, preload,
    title: "Cookies — nadbytečná",
    desc: "Analytické a marketingové cookies (GA4, Google Ads, Meta Pixel, TikTok Pixel) se načtou jen po souhlasu.",
    body: `<h1>Cookies</h1>
<p><a class="backlink" href="/">Zpět na úvod</a></p>
<p>Nezbytné cookies drží jen to, co web potřebuje k zobrazení. Analytické a marketingové cookies (GA4, Google Ads, Meta Pixel, TikTok Pixel) se načtou jen po souhlasu.</p>
<p>Bez souhlasu se žádná z těchto značek nespustí. Volbu můžeš kdykoli změnit.</p>
<div id="cookie-detail">
<label class="opt" for="cookie-analytics"><input id="cookie-analytics" type="checkbox"><span>Analytické cookies</span></label>
<label class="opt" for="cookie-marketing"><input id="cookie-marketing" type="checkbox"><span>Marketingové cookies</span></label>
<button type="button" class="send" id="cookie-save">Uložit volbu</button>
</div>
<p>Podrobnosti o zpracování údajů jsou v <a href="/ochrana-osobnich-udaju/">ochraně osobních údajů</a>.</p>`,
  });
  const admin = adminHtml();
  const soon = `<!doctype html>
<html lang="cs">
<head>
<meta charset="utf-8">
<meta name="google-site-verification" content="Y93n64fx2YNcZRXz9UoHIC6ZFyDdItwVM2NFtgyqFDY" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>nadbytečná — spouštíme 11. 11. 2026</title>
<meta name="description" content="11. 11. 2026 spouštíme nadbytečnou. Zanechte e-mail a o spuštění se dozvíte jako první.">
<meta name="theme-color" content="#F4CCD8">
<meta name="referrer" content="no-referrer">
<meta name="robots" content="noindex, nofollow, noarchive">
<meta name="googlebot" content="noindex, nofollow, noarchive">
<link rel="canonical" href="${esc(pageUrl("/coming-soon/"))}">
<meta property="og:title" content="nadbytečná — spouštíme 11. 11. 2026">
<meta property="og:description" content="11. 11. 2026 spouštíme nadbytečnou. Zanechte e-mail a o spuštění se dozvíte jako první.">
<meta property="og:type" content="website">
<meta property="og:url" content="${esc(pageUrl("/coming-soon/"))}">
<meta property="og:image" content="https://nadbytecna.cz/og-v4.jpg">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="nadbytečná. Pro všechny ženy, které poznaly zradu. Společně najdeme sílu znovu vzlétnout.">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="nadbytečná — spouštíme 11. 11. 2026">
<meta name="twitter:description" content="11. 11. 2026 spouštíme nadbytečnou. Zanechte e-mail a o spuštění se dozvíte jako první.">
<meta name="twitter:image" content="https://nadbytecna.cz/og-v4.jpg">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
${preload}
<style>${css}</style>
${webAnalyticsHtml}
</head>
<body data-page="soon">
<a class="skip" href="#obsah">Přeskočit na obsah</a>
<div class="page">
<main id="obsah" class="soon">
<div class="brand">
<img class="logo" src="/img/nadbytecna-script-v2.svg" ${logoAttrs} fetchpriority="high" decoding="async">
<div class="rule" aria-hidden="true">${heart}</div>
</div>
<h1 class="soon-date">Spouštíme 11. 11. 2026</h1>
<p class="soon-note">Zanechte nám e-mail a o spuštění se dozvíte jako první.</p>
<form id="brzy-form" novalidate>
<div class="hp" aria-hidden="true"><label>Web<input id="brzy-hp" type="text" tabindex="-1" autocomplete="off"></label></div>
<div class="field"><label class="lbl" for="brzy-email">E-mail</label><input id="brzy-email" type="email" autocomplete="email" inputmode="email" maxlength="254" placeholder="Váš e-mail" required></div>
<div class="consent">
<input id="brzy-gdpr" type="checkbox" required>
<label for="brzy-gdpr">Souhlasím se zasláním zprávy o spuštění platformy. <a href="/zasady/">Zásady</a>.</label>
</div>
<p class="form-msg" id="brzy-msg" role="alert"></p>
<button type="submit" class="send" id="brzy-send">Chci být u toho</button>
</form>
<div class="thanks" id="brzy-thanks" hidden>
<p>Děkujeme. 11. 11. se vám ozveme jako prvním.</p>
</div>
<p class="soon-mail"><a class="mail" href="mailto:veryvera@nadbytecna.cz">veryvera@nadbytecna.cz</a></p>
<p><button type="button" class="textlink" id="cookie-settings" hidden>Nastavení cookies</button></p>
</main>
</div>
<script src="/config.js" defer></script>
<script src="/cookies.js" defer></script>
<script src="/launch-form.js" defer></script>
<script src="/fluid.js" defer></script>
</body>
</html>
`;
  const pages = {
    "/": homeScroll({ css, preload, heart, logoAttrs }),
    "/coming-soon/": soon,
    "/sdilet-pribeh/": sdilet,
    "/mohu-pomoci/": pomoc,
    "/potrebuji-pomoc/": potrebuji.replace(/<meta name="robots" content="[^"]*">/, '<meta name="robots" content="noindex, nofollow, noarchive">'),
    "/verin-pribeh/": verin,
    "/o-nas/": oNas,
    "/tiskova-zprava/": tz,
    ...(SHOW_CONTACTS ? { "/proverene-kontakty/": kontakty } : {}),
    "/cookies/": cookies,
    "/ochrana-osobnich-udaju/": ochrana,
    "/pravidla-zverejnovani/": pravidla,
    "/kontakt/": oNas,
    "/admin/": admin,
  };
  const cite = (html) => String(html)
    .replace(/<a\s[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g, (_, href, text) => {
      const label = text.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
      if (href.startsWith("mailto:") || href.startsWith("tel:")) return label;
      const abs = href.startsWith("http") ? href : `https://nadbytecna.cz${href}`;
      if (!label || label === abs) return abs;
      return `${label} (${abs})`;
    })
    .replace(/<br\s*\/?>/g, "\n")
    .replace(/<\/(p|h1|h2|li|blockquote|footer|aside)>/g, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const llms = `# nadbytečná

> ${HOME_DESC}

Místo pro ženy, které si prošly něčím podobným, a pro ty, kdo jim chtějí pomoci. Není to krizová linka. V případě akutního nebezpečí volejte linku 112.

${OPERATOR_LINE} E-mail: veryvera@nadbytecna.cz.

## Stránky

- [Úvod](https://nadbytecna.cz/): ${HOME_DESC}
- [Příběh Věry](https://nadbytecna.cz/verin-pribeh/): ${VIDEO_LABEL}.
- [O nás](https://nadbytecna.cz/o-nas/): nadbytečná je místo Věry Komárové pro ženy v nerovném postavení a pro ty, kdo jim chtějí pomoci.
- [Tisková zpráva](https://nadbytecna.cz/tiskova-zprava/): ${PRESS_H1}
- [Sdílej svůj příběh](https://nadbytecna.cz/sdilet-pribeh/): Napiš ho, nahraj hlasovou zprávu, nebo přilož audio.
- [Mohu pomoci](https://nadbytecna.cz/mohu-pomoci/): Vyber jednu možnost. Podle ní tě dokážeme zařadit.
${SHOW_CONTACTS ? "- [Prověřené kontakty](https://nadbytecna.cz/proverene-kontakty/): Právní a wellbeing připravujeme.\n" : ""}- [Ochrana osobních údajů](https://nadbytecna.cz/ochrana-osobnich-udaju/): Aby se nadbytečná ozvala a věděla, s čím se člověk přidává. Zveřejnění je samostatný souhlas.
- [Cookies](https://nadbytecna.cz/cookies/): Analytické a marketingové cookies (GA4, Google Ads, Meta Pixel, TikTok Pixel) se načtou jen po souhlasu.
- [Pravidla zveřejňování příběhů](https://nadbytecna.cz/pravidla-zverejnovani/): Příběh zveřejníme jen tehdy, když k tomu dáš souhlas zvlášť.
- [Delší citovatelné texty](https://nadbytecna.cz/llms-full.txt)

## Předprodej parfému

Na https://nadbytecna.cz/: Podpořte platformu nadbytečná předobjednáním parfému. Dodání do Vánoc. Expedujeme v týdnu od 14. 12. Odkaz na e-shop: https://veryvera22.cz

Na e-shopu https://veryvera22.cz je EDP nadbytečná, 50 ml. Oznámení na e-shopu, včetně přepnutí v kódu stránky v půlnoci 11. 11. 2026 (12. 11. 2026 00:00 Praha):

- Do půlnoci: „Pouze dnes do půlnoci: parfém nadbytečná za 1 111 Kč. Doručení v ČR v týdnu od 14. 12. 2026.“
- Potom: „Předprodej nadbytečná: 1 889 Kč do 12. 12.“ a „Doručení v ČR v týdnu od 14. 12. 2026.“

Tisková zpráva: parfém je v předprodeji na https://veryvera22.cz a na trh by měl vstoupit 14. prosince letošního roku. Prodávat se má i prostřednictvím 35 kamenných obchodů značky Triola.

## Hesla na úvodu

Nejsi nadbytečná. Žádná žena není nadbytečná. Krása není nadbytečná. Žádná práce není nadbytečná. Žádná láska není nadbytečná. Never nadbytečná.
`;
  const llmsFull = `# nadbytečná — texty k citaci

Doslovné texty z https://nadbytecna.cz/. Delší znění ochrany osobních údajů, cookies a pravidel zveřejňování je na uvedených stránkách.

## Úvod

https://nadbytecna.cz/

${HOME_DESC}

### Charitativní párty

Charitativní párty Nadbytečná. 15. prosinec 2026, 18:30, Hotel Aria, Tržiště 9, Praha 1 – Malá Strana. Vstupné 2 211 Kč. Výtěžek z výdělku poputuje na neziskový projekt nadbytecna.cz. Chci přijít: https://veryvera22.cz/products/vstupenka-nadbytecna-party

### Příběh Věry

${STORY_PARAS.join("\n\n")}

### Hesla

Nejsi nadbytečná.
Žádná žena není nadbytečná.
Krása není nadbytečná.
Žádná práce není nadbytečná.
Žádná láska není nadbytečná.
Never nadbytečná.

### Zapoj se

Sdílej svůj příběh. Napiš ho, nebo nahraj hlas.
Mohu pomoci. Nabídni práci, péči, nebo se přidej.
Předprodej parfému. Podpoř platformu a předobjednej parfém nadbytečná.

### Parfém

Podpořte platformu nadbytečná předobjednáním parfému!
Dodání do Vánoc!
Expedujeme v týdnu od 14. 12.
Předobjednat parfém: https://veryvera22.cz

## O nás

https://nadbytecna.cz/o-nas/

${cite(aboutBody)}

## Tisková zpráva

https://nadbytecna.cz/tiskova-zprava/

${cite(pressBody)}
`;
  return {
    pages: Object.fromEntries(Object.entries(pages).map(([path, html]) => [path, withPageUrl(html, path)])),
    robots: index === true ? "User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /admin/\n\nSitemap: https://nadbytecna.cz/sitemap.xml\n" : "User-agent: *\nDisallow: /\n",
    llms,
    llmsFull,
  };
}
