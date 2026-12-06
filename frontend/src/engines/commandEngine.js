const INDIC_DIGIT_RANGES = [
  [2406, 2415],
  // Devanagari (Hindi / Marathi)
  [2534, 2543],
  // Bengali
  [3046, 3055],
  // Tamil
  [3174, 3183],
  // Telugu
  [3302, 3311],
  // Kannada
  [3430, 3439]
  // Malayalam
];
function normalizeDigits(input) {
  let out = "";
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    let mapped = null;
    for (const [start, end] of INDIC_DIGIT_RANGES) {
      if (code >= start && code <= end) {
        mapped = String(code - start);
        break;
      }
    }
    out += mapped ?? input[i];
  }
  return out;
}
function normalizeForMatch(text) {
  return normalizeDigits(text).toLowerCase().replace(/\u200c|\u200d/g, "").replace(/[\u094d\u09cd\u0bcd\u0c4d\u0ccd\u0d4d]/g, "");
}
const DIRECT_PHRASE_VALUES = [
  // Multi-word English & regional high-frequency amounts
  ["ten thousand", 1e4],
  ["five thousand", 5e3],
  ["three thousand", 3e3],
  ["two thousand five hundred", 2500],
  ["two thousand", 2e3],
  ["one thousand five hundred", 1500],
  ["fifteen hundred", 1500],
  ["twelve hundred", 1200],
  ["one thousand", 1e3],
  ["five hundred", 500],
  ["three hundred", 300],
  ["two hundred fifty", 250],
  ["two hundred", 200],
  ["one hundred", 100],
  // Kannada
  ["ಹತ್ತು ಸಾವಿರ", 1e4],
  ["ಐದು ಸಾವಿರ", 5e3],
  ["ನಾಲ್ಕು ಸಾವಿರ", 4e3],
  ["ಮೂರು ಸಾವಿರ", 3e3],
  ["ಎರಡು ಸಾವಿರದ ಐನೂರು", 2500],
  ["ಎರಡು ಸಾವಿರ", 2e3],
  ["ಒಂದು ಸಾವಿರದ ಐನೂರು", 1500],
  ["ಒಂದೂವರೆ ಸಾವಿರ", 1500],
  ["ಒಂದು ಸಾವಿರ", 1e3],
  ["ಸಾವಿರ", 1e3],
  ["ಒಂಬತ್ತು ನೂರು", 900],
  ["ಎಂಟು ನೂರು", 800],
  ["ಏಳು ನೂರು", 700],
  ["ಆರು ನೂರು", 600],
  ["ಐದು ನೂರು", 500],
  ["ಐನೂರು", 500],
  ["ನಾಲ್ಕು ನೂರು", 400],
  ["ನಾನೂರು", 400],
  ["ಮೂರು ನೂರು", 300],
  ["ಮುನ್ನೂರು", 300],
  ["ಇನ್ನೂರ ಐವತ್ತು", 250],
  ["ಇನ್ನೂರು", 200],
  ["ನೂರಾ ಐವತ್ತು", 150],
  ["ನೂರ ಐವತ್ತು", 150],
  ["ನೂರು", 100],
  ["ತೊಂಬತ್ತು", 90],
  ["ಎಂಬತ್ತು", 80],
  ["ಎಪ್ಪತ್ತು", 70],
  ["ಅರವತ್ತು", 60],
  ["ಐವತ್ತು", 50],
  ["ನಲವತ್ತು", 40],
  ["ಮೂವತ್ತು", 30],
  ["ಇಪ್ಪತ್ತು", 20],
  ["ಹತ್ತು", 10],
  ["aidu saavira", 5e3],
  ["aidu savira", 5e3],
  ["eradu saavira", 2e3],
  ["eradu savira", 2e3],
  ["ondu saavira", 1e3],
  ["ondu savira", 1e3],
  ["saavira", 1e3],
  ["savira", 1e3],
  ["savir", 1e3],
  ["saavir", 1e3],
  ["sawira", 1e3],
  ["savera", 1e3],
  ["ombattu nooru", 900],
  ["ombainooru", 900],
  ["ombai nooru", 900],
  ["entu nooru", 800],
  ["yentu nooru", 800],
  ["entnooru", 800],
  ["elu nooru", 700],
  ["yelu nooru", 700],
  ["elnooru", 700],
  ["aaru nooru", 600],
  ["aru nooru", 600],
  ["aarnooru", 600],
  ["arnooru", 600],
  ["aidu nooru", 500],
  ["aidu noor", 500],
  ["ainooru", 500],
  ["ainoor", 500],
  ["ainuru", 500],
  ["aynoru", 500],
  ["aynooru", 500],
  ["ainon", 500],
  ["aino", 500],
  ["ainoo", 500],
  ["i noor", 500],
  ["eye noor", 500],
  ["naanooru", 400],
  ["naanoor", 400],
  ["nanooru", 400],
  ["nanoor", 400],
  ["nanuru", 400],
  ["munnooru", 300],
  ["munnoor", 300],
  ["munooru", 300],
  ["munoor", 300],
  ["munnuru", 300],
  ["innooru", 200],
  ["innoor", 200],
  ["inooru", 200],
  ["inoor", 200],
  ["innuru", 200],
  ["nooru", 100],
  ["noora", 100],
  ["noor", 100],
  ["nuru", 100],
  ["mooru saavira", 3e3],
  ["mooru savira", 3e3],
  ["naalku saavira", 4e3],
  ["naalku savira", 4e3],
  ["aivattu", 50],
  ["aivathu", 50],
  ["ivattu", 50],
  ["ivathu", 50],
  ["ippattu", 20],
  ["ippathu", 20],
  ["hattu", 10],
  ["hatthu", 10],
  // Hindi & Marathi
  ["दस हजार", 1e4],
  ["पांच हजार", 5e3],
  ["पाँच हजार", 5e3],
  ["पाच हजार", 5e3],
  ["दो हजार पांच सौ", 2500],
  ["दो हजार", 2e3],
  ["दोन हजार", 2e3],
  ["एक हजार", 1e3],
  ["पांच सौ", 500],
  ["पाँच सौ", 500],
  ["पाचशे", 500],
  ["दो सौ", 200],
  ["दोनशे", 200],
  ["हजार", 1e3],
  ["हज़ार", 1e3],
  ["सौ", 100],
  ["शंभर", 100],
  ["das hazar", 1e4],
  ["panch hazar", 5e3],
  ["paanch hazar", 5e3],
  ["char hazar", 4e3],
  ["teen hazar", 3e3],
  ["do hazar", 2e3],
  ["ek hazar", 1e3],
  ["hazar", 1e3],
  ["panch sau", 500],
  ["paanch sau", 500],
  ["pachshe", 500],
  ["char sau", 400],
  ["teen sau", 300],
  ["do sau", 200],
  ["donshe", 200],
  ["ek sau", 100],
  ["shambhar", 100],
  ["pachas", 50],
  ["bees", 20],
  ["sau", 100],
  // Tamil
  ["ஐயாயிரம்", 5e3],
  ["இரண்டாயிரம்", 2e3],
  ["ஆயிரம்", 1e3],
  ["ஐந்நூறு", 500],
  ["இருநூறு", 200],
  ["நூறு", 100],
  ["aiyayiram", 5e3],
  ["irandayiram", 2e3],
  ["aayiram", 1e3],
  ["ayiram", 1e3],
  ["irunooru", 200],
  // Telugu
  ["ఐదు వేలు", 5e3],
  ["రెండు వేలు", 2e3],
  ["వెయ్యి", 1e3],
  ["ఐదువందలు", 500],
  ["ఐదు వందలు", 500],
  ["రెండువందలు", 200],
  ["వంద", 100],
  ["నూరు", 100],
  ["aidu velu", 5e3],
  ["rendu velu", 2e3],
  ["veyyi", 1e3],
  ["aidu vandalu", 500],
  ["rendu vandalu", 200],
  ["vanda", 100],
  // Malayalam
  ["അയ്യായിരം", 5e3],
  ["രണ്ടായിരം", 2e3],
  ["ആയിരം", 1e3],
  ["അഞ്ഞൂറ്", 500],
  ["ഇരുന്നൂറ്", 200],
  ["നൂറ്", 100],
  ["irunnooru", 200],
  ["anjooru", 500],
  // Bengali
  ["পাঁচ হাজার", 5e3],
  ["দুই হাজার", 2e3],
  ["হাজার", 1e3],
  ["পাঁচশ", 500],
  ["দুই শত", 200],
  ["একশ", 100],
  ["panch hajar", 5e3],
  ["dui hajar", 2e3],
  ["ek hajar", 1e3],
  ["hajar", 1e3],
  ["panchsho", 500],
  ["duisho", 200],
  ["eksho", 100]
];
const ENGLISH_UNITS = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90
};
function parseCompoundEnglishNumber(text) {
  const tokens = text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
  let total = 0;
  let current = 0;
  let foundAny = false;
  for (const tok of tokens) {
    if (tok === "and") continue;
    if (/^\d+$/.test(tok)) {
      if (foundAny && current > 0) {
        total += current;
        current = 0;
      }
      current += Number(tok);
      foundAny = true;
    } else if (tok in ENGLISH_UNITS) {
      current += ENGLISH_UNITS[tok];
      foundAny = true;
    } else if (tok === "hundred") {
      current = (current === 0 ? 1 : current) * 100;
      foundAny = true;
    } else if (tok === "thousand") {
      total += (current === 0 ? 1 : current) * 1e3;
      current = 0;
      foundAny = true;
    } else if (tok === "lakh" || tok === "lac") {
      total += (current === 0 ? 1 : current) * 1e5;
      current = 0;
      foundAny = true;
    } else if (foundAny) {
      break;
    }
  }
  if (!foundAny) return null;
  const result = total + current;
  return result > 0 && result <= 1e5 ? result : null;
}
function extractAmount(rawText) {
  const normalized = normalizeDigits(rawText).replace(/,/g, "").toLowerCase();
  const canonicalEn = buildCanonicalEnglishText(rawText);
  const kMatch = normalized.match(/\b(\d+(?:\.\d{1,2})?)\s*k\b/);
  if (kMatch) {
    const val = Math.round(Number(kMatch[1]) * 1e3);
    if (Number.isFinite(val) && val > 0 && val <= 1e5) {
      return val;
    }
  }
  const hybridMatch = (canonicalEn || normalized).match(
    /\b(\d{1,2})\s+(?:thousand|hazar|hajar|saavira|savira|ayiram|aayiram|velu)(?:\s+(?:and\s+)?(\d{1,3}))?\b/
  );
  if (hybridMatch) {
    const base = Number(hybridMatch[1]) * 1e3 + (hybridMatch[2] ? Number(hybridMatch[2]) : 0);
    if (Number.isFinite(base) && base > 0 && base <= 1e5) {
      return base;
    }
  }
  const digitMatch = normalized.match(/(?:₹|rs\.?\s*)?(\d{1,6})(?:\.\d{1,2})?\b/);
  if (digitMatch) {
    const num = Number(digitMatch[1]);
    if (Number.isFinite(num) && num > 0 && num <= 1e5) {
      return num;
    }
  }
  const compoundEn = parseCompoundEnglishNumber(normalized);
  if (compoundEn !== null) {
    return compoundEn;
  }
  if (canonicalEn) {
    const compoundCanonical = parseCompoundEnglishNumber(canonicalEn);
    if (compoundCanonical !== null) {
      return compoundCanonical;
    }
  }
  const paddedCanonical = canonicalEn ? ` ${canonicalEn} ` : "";
  for (const [phrase, value] of DIRECT_PHRASE_VALUES) {
    if (normalized.includes(phrase)) {
      return value;
    }
    if (paddedCanonical && /^[a-z0-9\s]+$/.test(phrase) && paddedCanonical.includes(` ${phrase} `)) {
      return value;
    }
  }
  return null;
}
function phoneticSkeleton(word) {
  return word.toLowerCase().replace(/[^a-z]/g, "").replace(/ph/g, "f").replace(/bh/g, "b").replace(/dh/g, "d").replace(/th/g, "t").replace(/kh/g, "k").replace(/gh/g, "g").replace(/sh/g, "s").replace(/ch/g, "c").replace(/ksh/g, "ks").replace(/x/g, "ks").replace(/w/g, "v").replace(/ee|ea|y/g, "i").replace(/oo/g, "u").replace(/(.)\1+/g, "$1");
}
const BRAHMIC_BASES = [2304, 2432, 2944, 3072, 3200, 3328];
const BRAHMIC_INDEPENDENT_VOWELS = {
  5: "a",
  6: "a",
  7: "i",
  8: "i",
  9: "u",
  10: "u",
  11: "ri",
  13: "e",
  14: "e",
  15: "e",
  16: "ai",
  17: "o",
  18: "o",
  19: "o",
  20: "au"
};
const BRAHMIC_CONSONANTS = {
  21: "k",
  22: "kh",
  23: "g",
  24: "gh",
  25: "ng",
  26: "ch",
  27: "ch",
  28: "j",
  29: "jh",
  30: "nj",
  31: "t",
  32: "th",
  33: "d",
  34: "dh",
  35: "n",
  36: "t",
  37: "th",
  38: "d",
  39: "dh",
  40: "n",
  41: "n",
  42: "p",
  43: "ph",
  44: "b",
  45: "bh",
  46: "m",
  47: "y",
  48: "r",
  49: "r",
  50: "l",
  51: "l",
  52: "l",
  53: "v",
  54: "sh",
  55: "sh",
  56: "s",
  57: "h",
  // Precomposed nukta / regional consonants (Hindi फ़/ज़/क़, Bengali ড়/য়)
  88: "k",
  89: "kh",
  90: "g",
  91: "z",
  92: "d",
  93: "dh",
  94: "f",
  95: "y"
};
const BRAHMIC_MATRAS = {
  62: "a",
  63: "i",
  64: "i",
  65: "u",
  66: "u",
  67: "ri",
  69: "e",
  70: "e",
  71: "e",
  72: "ai",
  73: "o",
  74: "o",
  75: "o",
  76: "au"
};
const BRAHMIC_SPECIAL_CODA = {
  1: "n",
  // Chandrabindu
  2: "n",
  // Anusvara
  3: "h",
  // Visarga
  78: "t",
  // Bengali Khanda-Ta
  122: "n",
  // Malayalam chillu nn
  123: "n",
  // Malayalam chillu n
  124: "r",
  // Malayalam chillu r
  125: "l",
  // Malayalam chillu l
  126: "l",
  // Malayalam chillu ll
  127: "k"
  // Malayalam chillu k
};
function transliterateBrahmicToLatin(input) {
  let out = "";
  let i = 0;
  while (i < input.length) {
    const code = input.charCodeAt(i);
    const base = BRAHMIC_BASES.find((b) => code >= b && code < b + 128);
    if (base === void 0) {
      out += input[i];
      i += 1;
      continue;
    }
    const offset = code - base;
    if (base === 2944 && offset === 3 && i + 1 < input.length && input.charCodeAt(i + 1) === base + 42) {
      out += "f";
      const afterCode = i + 2 < input.length ? input.charCodeAt(i + 2) : 0;
      const afterOffset = afterCode >= base && afterCode < base + 128 ? afterCode - base : -1;
      if (afterOffset === 77) {
        i += 3;
      } else if (afterOffset in BRAHMIC_MATRAS) {
        out += BRAHMIC_MATRAS[afterOffset];
        i += 3;
      } else {
        out += "a";
        i += 2;
      }
      continue;
    }
    if (offset in BRAHMIC_INDEPENDENT_VOWELS) {
      out += BRAHMIC_INDEPENDENT_VOWELS[offset];
      i += 1;
    } else if (offset in BRAHMIC_CONSONANTS) {
      let cons = BRAHMIC_CONSONANTS[offset];
      let stepBase = 1;
      const nextCode1 = i + 1 < input.length ? input.charCodeAt(i + 1) : 0;
      const nextOffset1 = nextCode1 >= base && nextCode1 < base + 128 ? nextCode1 - base : -1;
      if (nextOffset1 === 60) {
        if (offset === 43) cons = "f";
        else if (offset === 28) cons = "z";
        stepBase = 2;
      }
      out += cons;
      const matraCode = i + stepBase < input.length ? input.charCodeAt(i + stepBase) : 0;
      const matraOffset = matraCode >= base && matraCode < base + 128 ? matraCode - base : -1;
      if (matraOffset === 77) {
        i += stepBase + 1;
      } else if (matraOffset in BRAHMIC_MATRAS) {
        out += BRAHMIC_MATRAS[matraOffset];
        i += stepBase + 1;
      } else {
        out += "a";
        i += stepBase;
      }
    } else if (offset in BRAHMIC_SPECIAL_CODA) {
      out += BRAHMIC_SPECIAL_CODA[offset];
      i += 1;
    } else if (offset in BRAHMIC_MATRAS) {
      out += BRAHMIC_MATRAS[offset];
      i += 1;
    } else {
      i += 1;
    }
  }
  return out;
}
const PHONETIC_EN_TOKEN_MAP = {
  // Confirmation / Cancellation / Utility
  yes: "yes",
  yas: "yes",
  yess: "yes",
  kanpharm: "confirm",
  kanpherm: "confirm",
  kanfarm: "confirm",
  kanferm: "confirm",
  kanfirm: "confirm",
  kanfrm: "confirm",
  kampharm: "confirm",
  konpharm: "confirm",
  konfirm: "confirm",
  kanfem: "confirm",
  kanphem: "confirm",
  kanphen: "confirm",
  kanfen: "confirm",
  oke: "ok",
  ok: "ok",
  okke: "ok",
  prosid: "proceed",
  proseed: "proceed",
  kyansal: "cancel",
  kyansel: "cancel",
  kansal: "cancel",
  kansel: "cancel",
  kensal: "cancel",
  kainsal: "cancel",
  kaensal: "cancel",
  kyansil: "cancel",
  kenchal: "cancel",
  stap: "stop",
  stop: "stop",
  abart: "abort",
  no: "no",
  ripit: "repeat",
  ripiit: "repeat",
  ripeat: "repeat",
  agen: "again",
  again: "again",
  help: "help",
  halp: "help",
  gaid: "guide",
  // Navigation & Balance & History
  byalens: "balance",
  balens: "balance",
  balans: "balance",
  byalans: "balance",
  bailens: "balance",
  pelans: "balance",
  chek: "check",
  chekk: "check",
  akaunt: "account",
  akount: "account",
  ekount: "account",
  mani: "money",
  sho: "show",
  vyu: "view",
  vyoo: "view",
  viyu: "view",
  demo: "demo",
  pemen: "payment",
  pement: "payment",
  peyment: "payment",
  paimant: "payment",
  risit: "receipt",
  risipt: "receipt",
  resiit: "receipt",
  resipt: "receipt",
  rasid: "receipt",
  hom: "home",
  houm: "home",
  byak: "back",
  bak: "back",
  baik: "back",
  bek: "back",
  go: "go",
  shuvar: "sure",
  shor: "sure",
  dan: "done",
  kantinue: "continue",
  kantinyu: "continue",
  histari: "history",
  histri: "history",
  histori: "history",
  transakshan: "transaction",
  transakshans: "transactions",
  tranzakshan: "transaction",
  tranzakshans: "transactions",
  pasbuk: "passbook",
  paasbuk: "passbook",
  risent: "recent",
  reesent: "recent",
  stetment: "statement",
  kantakt: "contacts",
  kantakts: "contacts",
  kantyakt: "contacts",
  kantyaks: "contacts",
  kantyakts: "contacts",
  kontakt: "contacts",
  kontakts: "contacts",
  kontyakt: "contacts",
  kontyakts: "contacts",
  kontaikt: "contacts",
  kontaikts: "contacts",
  kantaikt: "contacts",
  kantaikts: "contacts",
  opan: "open",
  open: "open",
  seting: "settings",
  setings: "settings",
  setingas: "settings",
  lyangvej: "language",
  langvej: "language",
  praivasi: "privacy",
  // Bills
  bil: "bill",
  bill: "bill",
  pil: "bill",
  elektrisiti: "electricity",
  ilektrisiti: "electricity",
  alektrisiti: "electricity",
  pavar: "power",
  karent: "current",
  vatar: "water",
  vaatar: "water",
  mobail: "mobile",
  phon: "phone",
  richarj: "recharge",
  reecharj: "recharge",
  pharmasi: "pharmacy",
  farmasi: "pharmacy",
  medisin: "medicine",
  mediseen: "medicine",
  // Send & Currency & Fillers
  send: "send",
  sent: "send",
  chent: "send",
  pe: "pay",
  pey: "pay",
  transphar: "transfer",
  transfar: "transfer",
  giv: "give",
  rupis: "rupees",
  rupiis: "rupees",
  rupai: "rupees",
  rupi: "rupee",
  rupayi: "rupees",
  rupay: "rupees",
  plis: "please",
  pliis: "please",
  onli: "only",
  mai: "my",
  nau: "now",
  phram: "from",
  fram: "from",
  khadesi: "kaluhisi",
  kadesi: "kaluhisi",
  kadisi: "kaluhisi",
  kalesi: "kaluhisi",
  kalasi: "kaluhisi",
  kalsi: "kaluhisi",
  kalhisi: "kaluhisi",
  galisi: "kaluhisi",
  ainon: "ainooru",
  aino: "ainooru",
  ainoo: "ainooru",
  ainoor: "ainooru",
  ainuru: "ainooru",
  aynoru: "ainooru",
  aynooru: "ainooru",
  // English numbers in Indic script
  jiro: "zero",
  ziro: "zero",
  van: "one",
  tri: "three",
  thri: "three",
  phaiv: "five",
  faiv: "five",
  paiv: "five",
  siks: "six",
  sevan: "seven",
  et: "eight",
  eit: "eight",
  nain: "nine",
  ten: "ten",
  ilevan: "eleven",
  tvelv: "twelve",
  thartin: "thirteen",
  phortin: "fourteen",
  fortin: "fourteen",
  phiphtin: "fifteen",
  fiftin: "fifteen",
  sikstin: "sixteen",
  sevantin: "seventeen",
  etin: "eighteen",
  eitin: "eighteen",
  naintin: "nineteen",
  tventi: "twenty",
  tharti: "thirty",
  tarti: "thirty",
  phorti: "forty",
  forti: "forty",
  phiphti: "fifty",
  fifti: "fifty",
  siksti: "sixty",
  sevanti: "seventy",
  eti: "eighty",
  eiti: "eighty",
  nainti: "ninety",
  handred: "hundred",
  handrad: "hundred",
  handrat: "hundred",
  hendred: "hundred",
  hantrat: "hundred",
  hantret: "hundred",
  hantred: "hundred",
  thausand: "thousand",
  thauzand: "thousand",
  tausand: "thousand",
  tausant: "thousand",
  thousend: "thousand",
  lak: "lakh",
  lakh: "lakh"
};
const MULTIPLIER_OR_CURRENCY_TOKENS = /* @__PURE__ */ new Set([
  "hundred",
  "thousand",
  "lakh",
  "rupees",
  "rupee",
  "fifty",
  "forty",
  "thirty",
  "twenty"
]);
function mapSinglePhoneticToken(tok) {
  if (tok in PHONETIC_EN_TOKEN_MAP) return PHONETIC_EN_TOKEN_MAP[tok];
  if (tok.length >= 4 && tok.endsWith("a")) {
    const trimmed = tok.slice(0, -1);
    if (trimmed in PHONETIC_EN_TOKEN_MAP) return PHONETIC_EN_TOKEN_MAP[trimmed];
  }
  return tok;
}
function canonicalizeTransliteratedTokens(rawTokens) {
  const firstPass = rawTokens.map((t) => mapSinglePhoneticToken(t));
  return firstPass.map((tok, idx) => {
    const next = idx + 1 < firstPass.length ? firstPass[idx + 1] : "";
    const prev = idx > 0 ? firstPass[idx - 1] : "";
    if (tok === "tu" || tok === "too") {
      if (MULTIPLIER_OR_CURRENCY_TOKENS.has(next) || prev === "send" || prev === "pay" || prev === "transfer") {
        return MULTIPLIER_OR_CURRENCY_TOKENS.has(next) ? "two" : "to";
      }
      return "to";
    }
    if (tok === "on" && (next === "hundred" || next === "thousand" || next === "lakh")) {
      return "one";
    }
    if (tok === "phor" || tok === "for") {
      return MULTIPLIER_OR_CURRENCY_TOKENS.has(next) ? "four" : "for";
    }
    if (tok === "phar" || tok === "far") {
      return "for";
    }
    if (tok === "khade" && next === "si") {
      return "kaluhisi";
    }
    if (tok === "si" && prev === "khade") {
      return "kaluhisi";
    }
    if (tok === "kalu" && (next === "si" || next === "hisi")) {
      return "kaluhisi";
    }
    if ((tok === "si" || tok === "hisi") && prev === "kalu") {
      return "kaluhisi";
    }
    return tok;
  });
}
function buildCanonicalEnglishText(rawText) {
  const digitsFixed = normalizeDigits(rawText).replace(/\u200c|\u200d/g, "");
  const latinized = transliterateBrahmicToLatin(digitsFixed).toLowerCase();
  const tokens = latinized.replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return "";
  return canonicalizeTransliteratedTokens(tokens).join(" ");
}
function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i += 1) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j += 1) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}
const STOP_WORDS = /* @__PURE__ */ new Set([
  // English verbs, prepositions, currency, fillers
  "send",
  "pay",
  "transfer",
  "give",
  "money",
  "rupees",
  "rupee",
  "please",
  "check",
  "balance",
  "bill",
  "history",
  "to",
  "for",
  "the",
  "my",
  "and",
  "rs",
  "only",
  "now",
  "from",
  "with",
  "friend",
  "someone",
  "person",
  "anyone",
  "account",
  "number",
  "today",
  "family",
  "confirm",
  "amount",
  "please",
  // Romanized Indian verbs/currency/pronouns/postpositions
  "rupaye",
  "rupiya",
  "rupai",
  "rupayi",
  "rupayigalannu",
  "rupayiyannu",
  "rupayige",
  "rupayon",
  "rupayalu",
  "rupay",
  "taka",
  "paise",
  "paiso",
  "hanavannu",
  "duddannu",
  "dayavittu",
  "kripya",
  "maatra",
  "ashte",
  "eega",
  "sirf",
  "kaluhisi",
  "kaluhisu",
  "kalisi",
  "kalisu",
  "khadesi",
  "kadesi",
  "kadisi",
  "kalesi",
  "kalasi",
  "kalsi",
  "kalhisi",
  "galisi",
  "pavatisi",
  "kodi",
  "kodu",
  "haaki",
  "haku",
  "maadi",
  "maadu",
  "madu",
  "duddu",
  "hana",
  "bhejo",
  "bejo",
  "bhejen",
  "bejen",
  "bhejiye",
  "bejiye",
  "karo",
  "kariye",
  "karen",
  "dedo",
  "dijiye",
  "chahiye",
  "pathava",
  "pathao",
  "dao",
  "anuppu",
  "anuppungal",
  "pannu",
  "pannunga",
  "pampu",
  "pampandi",
  "pampinchu",
  "chey",
  "cheyyi",
  "ayakkuka",
  "ayaku",
  "avarige",
  "avare",
  "ge",
  "nige",
  "rige",
  "ko",
  "ke",
  "ki",
  "ku",
  "kku",
  "ka",
  "la",
  "gariki",
  "nanna",
  "nimage",
  "namage",
  "mera",
  "meri",
  "mere",
  "humko",
  "aapko",
  "yennoda",
  "naa",
  "ente",
  "majhe",
  "amar",
  "panam",
  "dabbu",
  "paisa",
  "batao",
  "batavo",
  "dikhao",
  "dikhavo",
  "torisu",
  "torisi",
  "eshtu",
  "kitna",
  "kitne",
  "hai",
  // Number words (English + transliterated Indic)
  "hundred",
  "thousand",
  "lakh",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "twenty",
  "thirty",
  "forty",
  "fifty",
  "sixty",
  "seventy",
  "eighty",
  "ninety",
  "ondu",
  "eradu",
  "mooru",
  "nalku",
  "naalku",
  "aidu",
  "hattu",
  "hatthu",
  "ippattu",
  "ippathu",
  "aivattu",
  "aivathu",
  "ivattu",
  "ivathu",
  "nooru",
  "noor",
  "nuru",
  "innooru",
  "innoor",
  "inooru",
  "munnooru",
  "munnoor",
  "munooru",
  "naanooru",
  "naanoor",
  "nanooru",
  "ainooru",
  "ainoor",
  "ainuru",
  "aynoru",
  "aynooru",
  "ainon",
  "aino",
  "ainoo",
  "aarnooru",
  "arnooru",
  "elnooru",
  "entnooru",
  "ombainooru",
  "saavira",
  "savira",
  "savir",
  "sawira",
  "ek",
  "do",
  "teen",
  "char",
  "panch",
  "paanch",
  "pachas",
  "bees",
  "das",
  "hazar",
  "hajar",
  "sau",
  "aayiram",
  "ayiram",
  "vanda",
  "vandalu",
  "veyyi",
  "velu",
  "eksho",
  "duisho",
  "panchsho"
]);
const INDIC_STOP_WORDS = /* @__PURE__ */ new Set([
  "ರೂಪಾಯಿ",
  "ರೂಪಾಯಿಗಳು",
  "ರೂಪಾಯಿಗಳನ್ನು",
  "ರೂಪಾಯಿಗಳಿಗೆ",
  "ರೂಪಾಯಿಯನ್ನು",
  "ರೂಪಾಯಿಗೆ",
  "ರೂಪಾಯಿಯ",
  "ರುಪಾಯಿ",
  "ರುಪಾಯಿಗಳು",
  "ರುಪಾಯಿಗಳನ್ನು",
  "ರುಪಾಯಿಯನ್ನು",
  "ಕಳುಹಿಸಿ",
  "ಕಳುಹಿಸು",
  "ಕಳಿಸಿ",
  "ಕಳಿಸು",
  "ಪಾವತಿಸಿ",
  "ಪಾವತಿಸು",
  "ಕೊಡಿ",
  "ಕೊಡು",
  "ಹಾಕಿ",
  "ಹಾಕು",
  "ಮಾಡಿ",
  "ಮಾಡು",
  "ಅವರಿಗೆ",
  "ಅವರನ್ನು",
  "ನನ್ನ",
  "ನಿಮಗೆ",
  "ನಮಗೆ",
  "ಹಣ",
  "ಹಣವನ್ನು",
  "ಹಣಕ್ಕೆ",
  "ದುಡ್ಡು",
  "ದುಡ್ಡನ್ನು",
  "ದುಡ್ಡಿಗೆ",
  "ಪೈಸೆ",
  "ಪೈಸೆಯನ್ನು",
  "ದಯವಿಟ್ಟು",
  "ಮಾತ್ರ",
  "ಅಷ್ಟೇ",
  "ಈಗ",
  "ಬೇಗ",
  "ಖಾತೆ",
  "ಖಾತೆಗೆ",
  "ಬ್ಯಾಲೆನ್ಸ್",
  "ಒಂದು",
  "ಎರಡು",
  "ಮೂರು",
  "ನಾಲ್ಕು",
  "ಐದು",
  "ಆರು",
  "ಏಳು",
  "ಎಂಟು",
  "ಒಂಬತ್ತು",
  "ಹತ್ತು",
  "ಇಪ್ಪತ್ತು",
  "ಮೂವತ್ತು",
  "ನಲವತ್ತು",
  "ಐವತ್ತು",
  "ನೂರು",
  "ನೂರಾ",
  "ನೂರ",
  "ಇನ್ನೂರು",
  "ಮುನ್ನೂರು",
  "ನಾನೂರು",
  "ಐನೂರು",
  "ಸಾವಿರ",
  "रुपये",
  "रुपया",
  "रुपए",
  "रुपयों",
  "रुपयो",
  "रुपयांना",
  "पैसे",
  "पैसों",
  "पैसा",
  "कृपया",
  "सिर्फ",
  "अभी",
  "भेजें",
  "भेजो",
  "भेजिए",
  "दीजिए",
  "करें",
  "मेरा",
  "को",
  "के",
  "लिए",
  "पाठवा",
  "माझे",
  "ரூபாய்",
  "ரூபாயை",
  "ரூபாய்க்கு",
  "அனுப்பு",
  "அனுப்புங்கள்",
  "பணம்",
  "பணத்தை",
  "தயவுசெய்து",
  "மட்டும்",
  "రూపాయలు",
  "రూపాయలను",
  "రూపాయి",
  "రూపాయిని",
  "పంపు",
  "పంపండి",
  "చెల్లించు",
  "డబ్బు",
  "డబ్బులు",
  "డబ్బును",
  "దయచేసి",
  "మాత్రమే",
  "രൂപ",
  "രൂപയെ",
  "അയക്കുക",
  "അയക്കൂ",
  "പണം",
  "പണത്തെ",
  "ദയവായി",
  "മാത്രം",
  "টাকা",
  "টাকাটা",
  "টাকাগুলো",
  "পাঠান",
  "দাও",
  "দয়া",
  "শুধু"
]);
const INDIC_CASE_SUFFIXES = [
  "ಅವರನ್ನು",
  "ಯವರನ್ನು",
  "ಅವರಿಗೆ",
  "ಯವರಿಗೆ",
  "ಅವರು",
  "ರವರು",
  "ಯವರು",
  "ಅವರ",
  "ಯವರ",
  "ಗಳನ್ನು",
  "ಯನ್ನು",
  "ವನ್ನು",
  "ನನ್ನು",
  "ರನ್ನು",
  "ಗಳಿಗೆ",
  "ನಿಗೆ",
  "ರಿಗೆ",
  "ಕ್ಕೆ",
  "ನ್ನು",
  "ನ್ನ",
  "ಗೆ",
  "गారికి",
  "గారికి",
  "வுக்கு",
  "க்கு",
  "യ്ക്ക്",
  "ിന്",
  "ന്",
  "ला",
  "ना",
  "को",
  "के",
  "की",
  "का",
  "কে",
  "కి",
  "కు"
];
function stripIndicCaseSuffix(word) {
  const clean = word.replace(/\u200c|\u200d/g, "");
  for (const suffix of INDIC_CASE_SUFFIXES) {
    if (clean.length >= suffix.length + 2 && clean.endsWith(suffix)) {
      return clean.slice(0, clean.length - suffix.length);
    }
  }
  return clean;
}
const RELATION_ALIASES = /* @__PURE__ */ new Set([
  "son",
  "daughter",
  "brother",
  "sister",
  "doctor",
  "clinic",
  "grocery",
  "milk",
  "dairy",
  "electricity",
  "water",
  "power",
  "current",
  "ಮಗ",
  "ಮಗಳು",
  "ಅಣ್ಣ",
  "ವೈದ್ಯರು",
  "ಹಾಲು",
  "बेटा",
  "बेटी",
  "डॉक्टर",
  "दूध",
  "மகன்",
  "மகள்",
  "மருத்துவர்",
  "பால்",
  "కొడుకు",
  "కూతురు",
  "డాక్టర్",
  "పాలు",
  "മകൻ",
  "മകൾ",
  "ഡോക്ടർ",
  "പാൽ",
  "मुलगा",
  "मुलगी",
  "ছেলে",
  "মেয়ে",
  "ডাক্তার",
  "দুধ"
]);
function consonantSkeleton(latinWord) {
  const skel = phoneticSkeleton(latinWord);
  if (!skel) return "";
  return skel[0] + skel.slice(1).replace(/[aeiou]/g, "");
}
function tokenizeNormalizedWords(rawText) {
  const normalized = normalizeForMatch(rawText);
  const words = normalized.split(/[\s,.;!?'"()₹/:-]+/).filter(Boolean);
  const stemmed = words.map(stripIndicCaseSuffix);
  return { words, stemmed };
}
const HONORIFIC_WORDS = /* @__PURE__ */ new Set(["mr", "mrs", "ms", "miss", "dr", "shri", "sri", "smt", "prof"]);
const GENERIC_SURNAME_OR_ORG_TOKENS = /* @__PURE__ */ new Set([
  "rao",
  "sharma",
  "kumar",
  "kumari",
  "verma",
  "patel",
  "reddy",
  "nair",
  "iyer",
  "singh",
  "gupta",
  "joshi",
  "bhat",
  "shetty",
  "gowda",
  "clinic",
  "booth",
  "board",
  "electricity",
  "water",
  "milk",
  "dairy",
  "grocery",
  "dr",
  "mr",
  "mrs",
  "ms",
  "shri",
  "sri",
  "smt"
]);
function getContactComparisonTokens(contact) {
  const rawTokens = [
    ...normalizeForMatch(contact.name).split(/[\s,.;!?'"()₹/:-]+/),
    ...(contact.aliases ?? []).flatMap(
      (a) => normalizeForMatch(a).split(/[\s,.;!?'"()₹/:-]+/)
    )
  ].filter(Boolean);
  const latinTokens = rawTokens.map((t) => transliterateBrahmicToLatin(t).toLowerCase().replace(/[^a-z]/g, "")).filter((t) => t.length >= 2);
  return Array.from(/* @__PURE__ */ new Set([...rawTokens, ...latinTokens]));
}
function hasConflictingNamePart(spokenPhrase, contact) {
  if (!spokenPhrase) return false;
  const spokenParts = spokenPhrase.split(/[\s,.;!?'"()₹/:-]+/).map((p) => stripIndicCaseSuffix(normalizeForMatch(p))).filter((p) => {
    if (p.length < 2) return false;
    const latin = transliterateBrahmicToLatin(p).toLowerCase().replace(/[^a-z]/g, "");
    return !HONORIFIC_WORDS.has(latin) && !RELATION_ALIASES.has(p) && !RELATION_ALIASES.has(latin);
  });
  if (spokenParts.length < 2) return false;
  const contactTokens = getContactComparisonTokens(contact);
  return spokenParts.some((sp) => {
    const spLatin = transliterateBrahmicToLatin(sp).toLowerCase().replace(/[^a-z]/g, "");
    const spSkel = spLatin ? phoneticSkeleton(spLatin) : "";
    return !contactTokens.some((ct) => {
      if (ct === sp || spLatin && ct === spLatin) return true;
      if (spSkel && /^[a-z]+$/.test(ct) && phoneticSkeleton(ct) === spSkel) return true;
      return false;
    });
  });
}
function matchContact(rawText, contacts) {
  const text = normalizeForMatch(rawText);
  const { words, stemmed } = tokenizeNormalizedWords(rawText);
  const explicitPhrase = extractSpokenRecipientHint(rawText, false);
  for (const contact of contacts) {
    if (contact.phoneLast4 && contact.phoneLast4 !== "0000" && words.includes(contact.phoneLast4)) {
      return contact;
    }
    if (hasConflictingNamePart(explicitPhrase, contact)) {
      continue;
    }
    const full = normalizeForMatch(contact.name);
    const parts = full.split(/\s+/).filter((p) => p.length >= 3 && !HONORIFIC_WORDS.has(p));
    if (parts.length >= 2 && text.includes(full)) {
      return contact;
    }
    const allowGenericSinglePart = parts.length <= 1;
    const primaryMatched = parts.some(
      (part) => (allowGenericSinglePart || !GENERIC_SURNAME_OR_ORG_TOKENS.has(part)) && (words.includes(part) || stemmed.includes(part))
    );
    if (primaryMatched) {
      return contact;
    }
    const matchedNameAlias = (contact.aliases ?? []).some((alias) => {
      const normAlias = normalizeForMatch(alias);
      if (normAlias.length < 2 || RELATION_ALIASES.has(normAlias) || !allowGenericSinglePart && GENERIC_SURNAME_OR_ORG_TOKENS.has(normAlias)) {
        return false;
      }
      return words.includes(normAlias) || stemmed.includes(normAlias);
    });
    if (matchedNameAlias) {
      return contact;
    }
  }
  const hasNonRelationNameInHint = Boolean(
    explicitPhrase && explicitPhrase.split(/\s+/).map((w) => stripIndicCaseSuffix(normalizeForMatch(w))).some((w) => {
      if (w.length < 2) return false;
      const latin = transliterateBrahmicToLatin(w).toLowerCase().replace(/[^a-z]/g, "");
      return !HONORIFIC_WORDS.has(latin) && !RELATION_ALIASES.has(w) && !RELATION_ALIASES.has(latin);
    })
  );
  if (!hasNonRelationNameInHint) {
    for (const contact of contacts) {
      const matchedRelation = (contact.aliases ?? []).some((alias) => {
        const normAlias = normalizeForMatch(alias);
        if (!RELATION_ALIASES.has(normAlias)) return false;
        return words.includes(normAlias) || stemmed.includes(normAlias);
      });
      if (matchedRelation) {
        return contact;
      }
    }
  }
  const strippedRaw = rawText.split(/[\s,.;!?'"()₹/:-]+/).filter(Boolean).map(stripIndicCaseSuffix).join(" ");
  const latinizedText = transliterateBrahmicToLatin(strippedRaw);
  const spokenWords = latinizedText.toLowerCase().replace(/[^a-z\s]/g, " ").split(/\s+/).filter(
    (w) => w.length >= 3 && !STOP_WORDS.has(w) && !HONORIFIC_WORDS.has(w) && !GENERIC_SURNAME_OR_ORG_TOKENS.has(w)
  );
  if (spokenWords.length === 0) return null;
  for (const contact of contacts) {
    if (hasConflictingNamePart(explicitPhrase, contact)) {
      continue;
    }
    const nameParts = contact.name.toLowerCase().replace(/[^a-z\s]/g, " ").split(/\s+/).filter((t) => t.length >= 3 && !HONORIFIC_WORDS.has(t));
    const allowGenericSinglePart = nameParts.length <= 1;
    const candidateTokens = [
      ...nameParts.filter((t) => allowGenericSinglePart || !GENERIC_SURNAME_OR_ORG_TOKENS.has(t)),
      ...(contact.aliases ?? []).filter(
        (a) => /^[a-z\s]+$/i.test(a) && !RELATION_ALIASES.has(a.toLowerCase()) && (allowGenericSinglePart || !GENERIC_SURNAME_OR_ORG_TOKENS.has(a.toLowerCase()))
      ).flatMap((a) => a.toLowerCase().split(/\s+/))
    ].filter((t) => t.length >= 3 && !STOP_WORDS.has(t) && !HONORIFIC_WORDS.has(t));
    for (const spoken of spokenWords) {
      const spokenSkel = phoneticSkeleton(spoken);
      if (spokenSkel.length < 3) continue;
      for (const target of candidateTokens) {
        const targetSkel = phoneticSkeleton(target);
        if (targetSkel.length < 3) continue;
        if (spokenSkel === targetSkel) {
          return contact;
        }
        if (spoken.length >= 6 && target.length >= 6 && spoken[0] === target[0] && levenshtein(spoken, target) <= 1 && consonantSkeleton(spoken) === consonantSkeleton(target)) {
          return contact;
        }
      }
    }
  }
  return null;
}
function detectBillCategory(rawText, canonicalEn = "") {
  const t = `${rawText.toLowerCase()} ${canonicalEn}`;
  if (/(electric|power|bescom|bestcom|current|karent|light|bijli|bijali|vidyut|minsaram|vaidyuti|veej|ವಿದ್ಯುತ್|ಕರೆಂಟ್|ಲೈಟ್|ಬೆಸ್ಕಾಂ|बिजली|वीज|மின்சாரம்|కరెంట్|విద్యుత్|വൈദ്യുതി|বিদ্যুৎ)/.test(
    t
  ))
    return "electricity";
  if (/(water|bwssb|paani|pani|niru|neeru|tanni|thanni|vellam|jol|ನೀರು|ನೀರಿನ|पानी|पाणी|தண்ணீர்|నీరు|വെള്ളം|জল)/.test(t))
    return "water";
  if (/(mobile|phone|fon|recharge|richarj|prepaid|ಮೊಬೈಲ್|ಫೋನ್|ರೀಚಾರ್ಜ್|ರಿಚಾರ್ಜ್|रीचार्ज|मोबाइल|மொபைல்|రీఛార్జ్|മൊബൈൽ|মোবাইল)/.test(
    t
  ))
    return "mobile";
  if (/(pharmacy|medicine|medical|chemist|apollo|dawai|davai|aushadha|oushadh|marundu|marundhu|mandu|marunnu|oshudh|ಔಷಧ|ಮೆಡಿಕಲ್|दवाई|औषध|மருந்து|మందులు|മരുന്ന്|ওষুধ)/.test(
    t
  ))
    return "pharmacy";
  return null;
}
function extractDirectIdentifier(rawText) {
  const upiMatch = rawText.match(/\b([a-z0-9._-]{2,}@[a-z0-9]{2,})\b/i);
  if (upiMatch) {
    return {
      identifier: upiMatch[1].toLowerCase(),
      strippedText: rawText.replace(upiMatch[0], " ")
    };
  }
  const mobileMatch = rawText.match(/(?:\+91[\s-]?)?([6-9]\d{4}[\s-]?\d{5})\b/);
  if (mobileMatch) {
    const digits = mobileMatch[1].replace(/\D/g, "");
    if (digits.length === 10) {
      return {
        identifier: digits,
        strippedText: rawText.replace(mobileMatch[0], " ")
      };
    }
  }
  return null;
}
function toTitleCase(text) {
  return text.trim().split(/\s+/).filter(Boolean).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}
function buildDirectPayee(rawInput, optionalName) {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;
  const normalizedDigits = normalizeDigits(trimmed);
  const customName = optionalName?.trim();
  if (/^[a-z0-9._-]{2,}@[a-z0-9]{2,}$/i.test(trimmed)) {
    const upiId = trimmed.toLowerCase();
    const handle = upiId.split("@")[0].replace(/[._-]+/g, " ");
    const displayName = customName || toTitleCase(handle) || upiId;
    return {
      id: `direct-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: displayName,
      relation: "Direct UPI Payee",
      upiId,
      phoneLast4: "0000",
      aliases: []
    };
  }
  const digitsOnly = normalizedDigits.replace(/\D/g, "");
  const mobile10 = digitsOnly.length === 12 && digitsOnly.startsWith("91") ? digitsOnly.slice(2) : digitsOnly;
  if (/^[6-9]\d{9}$/.test(mobile10)) {
    return {
      id: `direct-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: customName || `Mobile ${mobile10}`,
      relation: "Mobile Number Payee",
      upiId: `${mobile10}@upi`,
      phoneLast4: mobile10.slice(-4),
      aliases: []
    };
  }
  const cleanedName = trimmed.replace(/\u200c|\u200d/g, "").replace(/[^\p{L}\p{M}\p{N}\s.'-]/gu, " ").replace(/\s+/g, " ").trim();
  if (cleanedName.length < 2) return null;
  const latinSlug = transliterateBrahmicToLatin(cleanedName).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 18);
  const handleSlug = latinSlug || "payee";
  return {
    id: `direct-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: customName || toTitleCase(cleanedName),
    relation: "One-Time Payee",
    upiId: `${handleSlug}@okswara`,
    phoneLast4: "0000",
    aliases: []
  };
}
function isNonRecipientWord(tok, nextTok) {
  const cleanRaw = tok.replace(/\u200c|\u200d/g, "");
  const stripped = stripIndicCaseSuffix(cleanRaw);
  const lowerTok = stripped.toLowerCase();
  if (STOP_WORDS.has(lowerTok) || INDIC_STOP_WORDS.has(cleanRaw) || INDIC_STOP_WORDS.has(stripped)) {
    return true;
  }
  const latinRaw = transliterateBrahmicToLatin(stripped).toLowerCase().replace(/[^a-z]/g, "");
  if (!latinRaw) return true;
  if (STOP_WORDS.has(latinRaw)) return true;
  if (/^(rupi|rupay|rupai|taka$|paise?$|paiso$|hanav|duddu|duddan|dayavit|kripya|kripaya|kaluhis|kalis|pavat|bhej|anuppu|anuppungal|pampu|pampandi|pampinch|ayakk)/.test(
    latinRaw
  )) {
    return true;
  }
  const nextLatin = nextTok ? mapSinglePhoneticToken(transliterateBrahmicToLatin(nextTok).toLowerCase().replace(/[^a-z]/g, "")) : "";
  if (latinRaw === "khade" && nextLatin === "si" || latinRaw === "kalu" && (nextLatin === "si" || nextLatin === "hisi")) {
    return true;
  }
  const canonicalPair = canonicalizeTransliteratedTokens(
    nextLatin ? [latinRaw, nextLatin] : [latinRaw]
  );
  const canonicalTok = canonicalPair[0];
  return STOP_WORDS.has(canonicalTok) || canonicalTok in ENGLISH_UNITS || canonicalTok === "yes" || canonicalTok === "ok";
}
function cleanRecipientCandidateTokens(rawWords) {
  const filtered = [];
  for (let i = 0; i < rawWords.length; i += 1) {
    const rawWord = rawWords[i];
    if (/^\d/.test(rawWord)) {
      if (filtered.length > 0) break;
      continue;
    }
    const stripped = stripIndicCaseSuffix(rawWord);
    const lowerStripped = stripped.toLowerCase();
    if (filtered.length > 0 && (lowerStripped === "for" || isNonRecipientWord(rawWord, rawWords[i + 1]))) {
      break;
    }
    if (isNonRecipientWord(rawWord, rawWords[i + 1])) continue;
    const isInitial = /^[a-z]\.?$/i.test(stripped);
    if (stripped.length >= 2 || isInitial && i + 1 < rawWords.length) {
      filtered.push(stripped);
    }
  }
  while (filtered.length >= 2 && RELATION_ALIASES.has(normalizeForMatch(filtered[0])) && !HONORIFIC_WORDS.has(normalizeForMatch(filtered[0]).replace(/\./g, ""))) {
    const normFirst = normalizeForMatch(filtered[0]);
    if (normFirst === "doctor" || normFirst === "dr") break;
    filtered.shift();
  }
  return filtered.join(" ").trim();
}
function extractSpokenRecipientHint(textForAmount, explicitOnly = false) {
  const toMatch = textForAmount.replace(/\u200c|\u200d/g, "").match(/\b(?:to|for)\s+([a-zA-Z\p{L}\p{M}.\s]{2,45})/iu);
  if (toMatch && toMatch[1]) {
    const candidate = cleanRecipientCandidateTokens(
      toMatch[1].replace(/\s+/g, " ").trim().split(/\s+/)
    );
    if (candidate.length >= 2) {
      return candidate;
    }
  }
  const tokens = textForAmount.replace(/\u200c|\u200d/g, "").split(/[\s,.;!?'"()₹/-]+/).filter(Boolean);
  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    if (/^\d+(?:\.\d+)?$/.test(tok)) continue;
    const latinRaw = transliterateBrahmicToLatin(tok).toLowerCase().replace(/[^a-z]/g, "");
    const nextTok = tokens[i + 1];
    if (nextTok && (latinRaw === "tu" || latinRaw === "to" || latinRaw === "phar" || latinRaw === "for")) {
      const restCandidate = cleanRecipientCandidateTokens(tokens.slice(i + 1));
      if (restCandidate.length >= 2) return restCandidate;
    }
    if (isNonRecipientWord(tok, nextTok)) continue;
    const stripped = stripIndicCaseSuffix(tok);
    if (stripped !== tok && stripped.length >= 2 && !isNonRecipientWord(stripped)) {
      const phraseParts = [stripped];
      for (let k = i - 1; k >= 0; k -= 1) {
        const prev = tokens[k];
        if (/^\d/.test(prev) || isNonRecipientWord(prev, tokens[k + 1])) break;
        const cleanPrev = stripIndicCaseSuffix(prev);
        if (cleanPrev.length < 2) break;
        phraseParts.unshift(cleanPrev);
      }
      return phraseParts.join(" ");
    }
    if (nextTok && (/^(ಅವರಿಗೆ|ಅವರನ್ನು|ಗೆ|को|কে|க்கு|కి|కు|గారికి|യ്ക്ക്|ന്|ला|ना)$/.test(nextTok) || /^(avarige|avare|ge|ko|ke|ki|ku|kku|gariki|la|na)$/i.test(nextTok)) && tok.length >= 2) {
      const phraseParts = [tok];
      for (let k = i - 1; k >= 0; k -= 1) {
        const prev = tokens[k];
        if (/^\d/.test(prev) || isNonRecipientWord(prev, tokens[k + 1])) break;
        const cleanPrev = stripIndicCaseSuffix(prev);
        if (cleanPrev.length < 2 && !/^[a-z]\.?$/i.test(cleanPrev)) break;
        phraseParts.unshift(cleanPrev);
      }
      return phraseParts.join(" ");
    }
    const avarigeMatch = tok.match(/^([a-z]{2,})avarige$/i);
    if (avarigeMatch && !STOP_WORDS.has(avarigeMatch[1].toLowerCase())) {
      return avarigeMatch[1];
    }
    const geMatch = tok.match(/^([a-z]{3,}(?:sh|ch|k|p|t|m|v|y|b|h))ge$/i);
    if (geMatch && !STOP_WORDS.has(geMatch[1].toLowerCase())) {
      return geMatch[1];
    }
  }
  if (explicitOnly) {
    return null;
  }
  const fallbackWords = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    if (/^\d+(?:\.\d+)?[a-z]?$/i.test(tok)) {
      if (fallbackWords.length > 0) break;
      continue;
    }
    const stripped = stripIndicCaseSuffix(tok);
    const isInitial = /^[a-z]\.?$/i.test(stripped);
    if ((stripped.length >= 2 || isInitial && i + 1 < tokens.length) && !isNonRecipientWord(tok, tokens[i + 1]) && !/^(to|for|rs|k)$/i.test(stripped)) {
      fallbackWords.push(stripped);
    } else if (fallbackWords.length > 0) {
      break;
    }
  }
  return fallbackWords.length > 0 ? fallbackWords.join(" ").trim() : null;
}
function parseVoiceCommand(transcript, contacts) {
  const cleaned = normalizeDigits(transcript).trim();
  const lower = cleaned.toLowerCase();
  const canonicalEn = buildCanonicalEnglishText(cleaned);
  if (!cleaned) {
    return {
      intent: "UNCLEAR",
      amount: null,
      matchedContact: null,
      spokenRecipientHint: null,
      billCategory: null,
      confidenceNote: "Empty command",
      needsClarification: true
    };
  }
  if (/^(yes|confirm|ok|okay|proceed|pay now|go ahead|haudu|houdu|howdu|sari|haan|han|haa|theek|thik|pakka|aam|aama|avunu|athe|hoy|ho|ha|nakki|ಹೌದು|ಹಾಂ|ಖಚಿತ|ಸರಿ|ಒಪ್ಪಿಗೆ|ದೃಢೀಕರಿಸಿ|ಕನ್ಫರ್ಮ್|ಠೀಕ್|हाँ|हां|जी|पुष्टि|कन्फर्म|ठीक|पक्का|होय|हो|पुष्टी|नक्की|ஆம்|ஆமா|சரி|உறுதி|உறுதிப்படுத்து|அவுனு|అవును|సరే|నిర్ధారించు|నిర్ధారించండి|അതെ|ശരി|ഉറപ്പാക്കുക|ഉറപ്പാക്കൂ|സ്ഥിരീകരിക്കുക|হ্যাঁ|ঠিক|নিশ্চিত)(?=$|[\s.,!?])/.test(
    lower
  ) || /^(yes|confirm|ok|okay|proceed|pay now|go ahead|haudu|houdu|howdu|sari|haan|han|haa|theek|thik|pakka|aam|aama|avunu|athe|hoy|ho|ha|nakki)(?=$|\s)/.test(
    canonicalEn
  ) || /(yes confirm|confirm payment|confirm demo payment|confirm transfer|confirm and pay|please confirm|i confirm|theek hai|thik hai|confirm karo|ಹೌದು ಕಳುಹಿಸಿ|ಹೌದು ಮಾಡಿ|ಸರಿ ಕಳುಹಿಸಿ|ಕನ್ಫರ್ಮ್ ಮಾಡಿ|ಪಾವತಿ ದೃಢೀಕರಿಸಿ|हाँ भेजें|कन्फर्म करें|पुष्टि करें|पुष्टी करा|ஆம் அனுப்பு|உறுதி செய்|అవును పంపు|నిర్ధారించు|അതെ അയക്കൂ|ഉറപ്പാക്കുക|হ্যাঁ পাঠান|নিশ্চিত করুন|ঠিক আছে)/.test(
    lower
  ) || /(yes confirm|confirm payment|confirm demo payment|confirm transfer|confirm and pay|please confirm|i confirm|theek hai|thik hai|confirm karo|han confirm|haan confirm|haudu kaluhisi|sari kaluhisi)/.test(
    canonicalEn
  )) {
    return {
      intent: "CONFIRM",
      amount: null,
      matchedContact: null,
      spokenRecipientHint: null,
      billCategory: null,
      confidenceNote: "Explicit voice confirmation",
      needsClarification: false
    };
  }
  if (/^(no|stop|cancel|abort|beda|bedaa|nahi|nahin|nako|vendam|vendaam|venda|vaddu|vaddhu|radd|raddu|batil|goback|back|previous|mage|parat|tirigi|thirike|venakki)(?=$|[\s.,!?])/.test(
    lower
  ) || /^(no|stop|cancel|abort|beda|bedaa|nahi|nahin|nako|vendam|vendaam|venda|vaddu|vaddhu|radd|raddu|batil|goback|back|previous|mage|parat|tirigi|thirike|venakki)(?=$|\s)/.test(
    canonicalEn
  ) || /(cancel payment|cancel transfer|stop payment|don't send|do not send|don't pay|do not pay|don't confirm|do not confirm|go back|goback|abort|cancel karo|radd karo|mat bhejo|nillisi|wapas|vapas|hindakke|pichhe|peeche|pin sel|venakki|tirike|madangu|mage ja|pichone)/.test(
    lower
  ) || /(cancel payment|cancel transfer|stop payment|do not send|do not pay|do not confirm|go back|goback|abort|\bcancel\b|cancel karo|radd karo|mat bhejo|mat bejo|nillisi|wapas|vapas)/.test(
    canonicalEn
  ) || /(ರದ್ದು|ಬೇಡ|ಇಲ್ಲ|ನಿಲ್ಲಿಸಿ|ವಾಪಸ್|ಹಿಂದಕ್ಕೆ|ಹಿಂದೆ|ನಹೀಂ|रद्द|नहीं|बंद|वापस|पीछे|नाही|नको|मागे|परत|ரத்து|வேண்டாம்|வேண்டா|இல்லை|பின்|திரும்பு|రద్దు|వద్దు|కాదు|వెనక్కి|వెనుకకు|റദ്ദാക്കുക|റദ്ദ്|വേണ്ട|അല്ല|തിരികെ|പിന്നോട്ട്|বাতিল|পিছনে|ফিরে|না(?=$|[\s.,!?]))/.test(
    lower
  )) {
    return {
      intent: "CANCEL",
      amount: null,
      matchedContact: null,
      spokenRecipientHint: null,
      billCategory: null,
      confidenceNote: "Voice cancellation",
      needsClarification: false
    };
  }
  if (/\b(repeat|again|pardon|say again|read aloud|matte|innomme|dobara|phir se|fir se|punha|meendum|malli|veendum|abar)\b/.test(
    lower
  ) || /\b(repeat|again|pardon|say again|read aloud|matte|innomme|dobara|phir se|fir se|punha|meendum|malli|veendum|abar)\b/.test(
    canonicalEn
  ) || /(ಮತ್ತೆ ಹೇಳಿ|ಇನ್ನೊಮ್ಮೆ|ಪುನಃ|फिर से|दोबारा|पुन्हा|மீண்டும்|మళ్ళీ|വീണ്ടും|আবার)/.test(lower)) {
    return {
      intent: "REPEAT",
      amount: null,
      matchedContact: null,
      spokenRecipientHint: null,
      billCategory: null,
      confidenceNote: "Repeat guidance requested",
      needsClarification: false
    };
  }
  if (/\b(help|guide|how to|sahaya|sahayata|madad|madath|uthavi|sahayam|sahajya|margadarshan)\b/.test(
    lower
  ) || /\b(help|guide|how to|sahaya|sahayata|madad|madath|uthavi|sahayam|sahajya|margadarshan)\b/.test(
    canonicalEn
  ) || /(ಸಹಾಯ|ಮಾರ್ಗದರ್ಶನ|ಹೇಗೆ ಮಾಡ|मदद|सहायता|உதவி|సహాయం|സഹായം|সাহায্য)/.test(lower)) {
    return {
      intent: "HELP",
      amount: null,
      matchedContact: null,
      spokenRecipientHint: null,
      billCategory: null,
      confidenceNote: "Help guidance requested",
      needsClarification: false
    };
  }
  if (/(balance|balence|how much money|check account|khata|khate|byalens|eshtu hana|hana eshtide|duddu eshtide|eshtu duddu|shilku|shillak|kitne paise|paisa kitna|iruppu|evvalavu panam|enta dabbu|ethra panam|koto taka|ಬ್ಯಾಲೆನ್ಸ್|ಖಾತೆ|ಹಣ ಎಷ್ಟಿದೆ|ದುಡ್ಡು ಎಷ್ಟಿದೆ|ಎಷ್ಟು ದುಡ್ಡು|ಎಷ್ಟು ಹಣ|ಶಿಲ್ಕು|बैलेंस|खाते|कितने पैसे|शिल्लक|இருப்பு|பேலன்ஸ்|బ్యాలెన్స్|ఖాతా|ബാലൻസ്|ব্যালেন্স|অ্যাকাউন্ট)/.test(
    lower
  ) || /\b(balance|how much money|check account|check my account|khata|khate|kitne paise|kitna paisa|paisa kitna|kitna hai|eshtu hana|hana eshtide|duddu eshtide|eshtu duddu|shilku|iruppu)\b/.test(
    canonicalEn
  )) {
    return {
      intent: "CHECK_BALANCE",
      amount: null,
      matchedContact: null,
      spokenRecipientHint: null,
      billCategory: null,
      confidenceNote: "Balance inquiry detected",
      needsClarification: false
    };
  }
  if (/(history|transactions|transaction|passbook|past payment|recent|statement|itihasa|lenden|len den|vyavahar|wahivatu|vahivatu|raseed|raseedi|hindina|pichla|ಇತಿಹಾಸ|ವಹಿವಾಟು|ಹಿಂದಿನ ಪಾವತಿ|ಹಳೆಯ ಪಾವತಿ|ರಸೀದಿ|इतिहास|लेनदेन|व्यवहार|வரலாறு|பரிவர்த்தனை|చరిత్ర|లావాదేవీ|ചരിത്രം|ഇടപാട്|ইতিহাস|লেনদেন)/.test(
    lower
  ) || /\b(history|transactions|transaction|passbook|past payment|recent|statement|itihasa|lenden|len den|vyavahar|vahivatu|raseed|hindina|pichla)\b/.test(
    canonicalEn
  )) {
    return {
      intent: "VIEW_HISTORY",
      amount: null,
      matchedContact: null,
      spokenRecipientHint: null,
      billCategory: null,
      confidenceNote: "Transaction history inquiry detected",
      needsClarification: false
    };
  }
  if (/(contacts|family members|recipients|trusted list|sampark|samparka|todarpu|bandhangal|parichiti|ಸಂಪರ್ಕ|संपर्क|தொடர்பு|సంప్రదింపు|ബന്ധങ്ങൾ|পরিচিতি)/.test(
    lower
  ) || /\b(contacts|family members|recipients|trusted list)\b/.test(canonicalEn)) {
    return {
      intent: "OPEN_CONTACTS",
      amount: null,
      matchedContact: null,
      spokenRecipientHint: null,
      billCategory: null,
      confidenceNote: "Trusted contacts requested",
      needsClarification: false
    };
  }
  if (/(settings|language|privacy|font|text size|bhasha|bhashe|mozhi|ಸೆಟ್ಟಿಂಗ್|ಭಾಷೆ|सेटिंग|भाषा|அமைப்பு|மொழி|సెట్టింగ్|భాష|ക്രമീകരണം|সেটিংস|ভাষা)/.test(
    lower
  ) || /\b(settings|language|privacy|font|text size)\b/.test(canonicalEn)) {
    return {
      intent: "OPEN_SETTINGS",
      amount: null,
      matchedContact: null,
      spokenRecipientHint: null,
      billCategory: null,
      confidenceNote: "Settings requested",
      needsClarification: false
    };
  }
  const directId = extractDirectIdentifier(cleaned);
  const textForAmount = directId ? directId.strippedText : cleaned;
  const billCategory = detectBillCategory(lower, canonicalEn);
  const amount = extractAmount(textForAmount);
  const matchedByUpi = directId ? contacts.find((c) => c.upiId.toLowerCase() === directId.identifier) ?? null : null;
  const matchedContact = matchedByUpi ?? matchContact(cleaned, contacts);
  if (/(bill|recharge|richarj|ಬಿಲ್|ರೀಚಾರ್ಜ್|ರಿಚಾರ್ಜ್|बिल|रीचार्ज|பில்|బిల్లు|ബിൽ|বিল)/.test(
    lower
  ) || /\b(bill|recharge|bijli|bijali|paani|pani|niru|neeru|vidyut)\b/.test(canonicalEn) || billCategory) {
    return {
      intent: "PAY_BILL",
      amount,
      matchedContact,
      spokenRecipientHint: null,
      billCategory,
      confidenceNote: "Bill payment intent detected",
      needsClarification: false
    };
  }
  const hasSendVerb = /(send|pay|transfer|give|kaluhisi|kalisi|kalisu|haku|haaki|kodu|kodi|bhejo|bejo|bhejiye|pathava|anuppu|pampu|ayakkuka|pathao|ಕಳುಹಿಸಿ|ಕಳುಹಿಸು|ಕಳಿಸಿ|ಕಳಿಸು|ಪಾವತಿಸಿ|ಪಾವತಿಸು|ಹಾಕಿ|ಹಾಕು|ಕೊಡಿ|ಕೊಡು|भेजें|भेजो|पाठवा|அனுப்பு|பணம்|పంపు|చెల్లించు|അയക്കുക|পাঠান)/.test(
    lower
  ) || /\b(send|pay|transfer|give|kaluhisi|kalisi|kaluhisu|kalisu|pavatisi|haku|haaki|kodu|kodi|bhejo|bejo|bhejen|bhejiye|pathava|anuppu|pampu|ayakkuka|pathao)\b/.test(
    canonicalEn
  );
  const explicitRecipientHint = !matchedContact && !directId ? extractSpokenRecipientHint(textForAmount, true) : null;
  if (hasSendVerb || matchedContact || directId || amount !== null || explicitRecipientHint) {
    let spokenHint = directId && !matchedContact ? directId.identifier : explicitRecipientHint;
    if (!matchedContact && !spokenHint) {
      spokenHint = extractSpokenRecipientHint(textForAmount, false);
    }
    const intent = "SEND_MONEY";
    return {
      intent,
      amount,
      matchedContact,
      spokenRecipientHint: spokenHint,
      billCategory: null,
      confidenceNote: "Payment transfer intent detected",
      needsClarification: false
    };
  }
  return {
    intent: "UNCLEAR",
    amount: null,
    matchedContact: null,
    spokenRecipientHint: null,
    billCategory: null,
    confidenceNote: "Command did not match known UPI guidance intents",
    needsClarification: true
  };
}
export {
  buildCanonicalEnglishText,
  buildDirectPayee,
  extractAmount,
  parseVoiceCommand
};
