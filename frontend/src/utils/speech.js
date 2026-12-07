import {
  buildCanonicalEnglishText,
  buildDirectPayee,
  parseVoiceCommand,
} from '../engines/commandEngine.js';
import { speakGuidance, stopSpeaking } from '../engines/speechEngine.js';

export const LANGUAGE_OPTIONS = [
  { label: 'English', code: 'en', locale: 'en-IN' },
  { label: 'ಕನ್ನಡ', code: 'kn', locale: 'kn-IN' },
  { label: 'हिंदी', code: 'hi', locale: 'hi-IN' },
  { label: 'தமிழ்', code: 'ta', locale: 'ta-IN' },
  { label: 'తెలుగు', code: 'te', locale: 'te-IN' },
  { label: 'മലയാളം', code: 'ml', locale: 'ml-IN' },
  { label: 'मराठी', code: 'mr', locale: 'mr-IN' },
  { label: 'বাংলা', code: 'bn', locale: 'bn-IN' },
];

const LANGUAGE_ALIASES = {
  english: 'en',
  kannada: 'kn',
  hindi: 'hi',
  हिन्दी: 'hi',
  हिंदी: 'hi',
  tamil: 'ta',
  telugu: 'te',
  malayalam: 'ml',
  marathi: 'mr',
  bengali: 'bn',
};

export function resolveLanguageOption(languageLabel) {
  const normalized = String(languageLabel || '').trim().toLowerCase();
  const aliasCode = LANGUAGE_ALIASES[normalized];
  if (aliasCode) {
    return LANGUAGE_OPTIONS.find((opt) => opt.code === aliasCode) || LANGUAGE_OPTIONS[0];
  }
  return (
    LANGUAGE_OPTIONS.find(
      (opt) =>
        opt.label.toLowerCase() === normalized ||
        opt.code === normalized ||
        opt.locale.toLowerCase() === normalized
    ) || LANGUAGE_OPTIONS[0]
  );
}

export function getLocaleForLanguage(languageLabel) {
  return resolveLanguageOption(languageLabel).locale;
}

export const money = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');

export { stopSpeaking };

export function speakText(text, settings, force = false) {
  if ((!force && !settings?.voice) || !text.trim()) {
    return;
  }
  const langCode = resolveLanguageOption(settings?.language || 'English').code;
  speakGuidance(text, langCode, 'normal');
}

export function speakTextWithCallback(text, settings, onDone) {
  let finished = false;
  let stallCheckTimer = null;
  let idlePollTimer = null;
  let observedSpeaking = false;
  let idleStrikes = 0;

  const cleanupTimers = () => {
    clearTimeout(safetyTimer);
    if (stallCheckTimer) {
      clearTimeout(stallCheckTimer);
      stallCheckTimer = null;
    }
    if (idlePollTimer) {
      clearInterval(idlePollTimer);
      idlePollTimer = null;
    }
  };

  const finish = () => {
    if (finished) return;
    finished = true;
    cleanupTimers();
    onDone();
  };

  if (!settings?.voice || !text.trim()) {
    onDone();
    return () => {
      finished = true;
    };
  }

  // Generous upper bound so full sentences ("Say confirm or go back") are never cut off mid-word
  const maxTtsMs = Math.min(14000, Math.max(3000, text.trim().length * 170));
  const safetyTimer = setTimeout(finish, maxTtsMs);

  // Check if browser speechSynthesis was blocked or dropped onend after finishing
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    stallCheckTimer = setTimeout(() => {
      if (finished) return;
      if (!window.speechSynthesis.speaking && !window.speechSynthesis.pending) {
        finish();
        return;
      }
      observedSpeaking = true;
      idlePollTimer = setInterval(() => {
        if (finished) return;
        if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
          observedSpeaking = true;
          idleStrikes = 0;
        } else if (observedSpeaking) {
          idleStrikes += 1;
          if (idleStrikes >= 2) {
            finish();
          }
        }
      }, 150);
    }, 550);
  }
  const langCode = resolveLanguageOption(settings.language || 'English').code;
  speakGuidance(text, langCode, 'normal', finish);

  return () => {
    finished = true;
    cleanupTimers();
  };
}

export function interpretConfirmationAlternatives(alternatives, contacts = []) {
  for (const raw of alternatives) {
    const clean = raw.trim();
    if (!clean) continue;
    const parsed = parseVoiceCommand(clean, contacts);
    if (parsed.intent === 'CANCEL') return 'CANCEL';
    if (parsed.intent === 'CONFIRM') return 'CONFIRM';

    const lower = clean.toLowerCase();
    const canonical = buildCanonicalEnglishText(clean);
    const combined = canonical ? `${lower} ${canonical}` : lower;

    if (
      /\b(no|nope|nah|cancel|stop|back|goback|previous|return|reject|nahi|nahin|dont|don't|do not|beda|illa|nako|mage|parat|vendam|venda|vaddu|venakki|tirigi|thirike|batil|pichone)\b/.test(
        combined
      ) ||
      /(go\s*back|go\s*bag|never\s*mind|don't\s*(?:pay|send|confirm)|do\s+not\s+(?:pay|send|confirm)|hindakke|pichhe|peeche|pin\s*sel)/.test(
        combined
      ) ||
      /(ಇಲ್ಲ|ಬೇಡ|ರದ್ದು|ವಾಪಸ್|ಹಿಂದಕ್ಕೆ|ಹಿಂದೆ|ನಹೀಂ|ನಹಿ|ಕ್ಯಾನ್ಸಲ್|नहीं|मत|रद्द|वापस|पीछे|बंद|नाही|नको|मागे|परत|இல்லை|வேண்டாம்|வேண்டா|ரத்து|பின்|திரும்பு|వద్దు|కాదు|రద్దు|వెనక్కి|వెనుకకు|വേണ്ട|അല്ല|റദ്ദാക്കുക|റദ്ദ്|തിരികെ|പിന്നോട്ട്|না(?=$|[\s.,!?])|বাতিল|পিছনে|ফিরে)/.test(
        lower
      )
    ) {
      return 'CANCEL';
    }
    if (
      /\b(yes|yeah|yep|yup|sure|right|correct|confirm|confirmed|conform|conferm|okay|ok|proceed|continue|pay|send|done|haan|han|haa|ha|theek|thik|pakka|houdhu|houdu|haudu|sari|hoy|nakki|pushti|aam|aama|uruthi|avunu|athe|urappakkuka|nishchit)\b/.test(
        combined
      ) ||
      /\b(demo\s+payment|go\s+ahead|do\s+it|theek\s+hai|thik\s+hai|thik\s+ache|pudhe\s+chala)\b/.test(
        combined
      ) ||
      /(ಹೌದು|ಸರಿ|ಖಚಿತ|ದೃಢೀಕರಿಸಿ|ಕನ್ಫರ್ಮ್|ಮುಂದುವರಿಸಿ|ಪಾವತಿ ಮಾಡಿ|ಹಾಂ|ಠೀಕ್|ಯೆಸ್|ಓಕೆ|ಓಕೇ|हाँ|हां|जी|कन्फर्म|कंफर्म|पुष्टि|ठीक|पक्का|होय|हो|पुष्टी|नक्की|पुढे|ஆம்|ஆமா|சரி|உறுதி|தொடர்|అవును|నిర్ధారించు|నిర్ధారించండి|సరే|కొనసాగించు|അതെ|ശരി|ഉറപ്പാക്കുക|ഉറപ്പാക്കൂ|സ്ഥിരീകരിക്കുക|തുടരുക|হ্যাঁ|ঠিক|নিশ্চিত|এগিয়ে)/.test(
        lower
      )
    ) {
      return 'CONFIRM';
    }
  }
  return null;
}

export function interpretSuccessAlternatives(alternatives) {
  for (const raw of alternatives) {
    const clean = raw.trim();
    if (!clean) continue;
    const lower = clean.toLowerCase();
    const canonical = buildCanonicalEnglishText(clean);
    const combined = canonical ? `${lower} ${canonical}` : lower;

    if (
      /\b(receipt|reciept|resipt|resit|raseed|raseedi|raseedu|raseeth|rasid|rasidi|rasedi|pavati|paavati|pavti|vivara|view receipt|show receipt|open receipt|see receipt|read receipt|print receipt|save receipt|view received|view recent|you receipt|view)\b/.test(
        combined
      ) ||
      /(ರಸೀದಿ|ರಸೀತಿ|ವಿವರ|रसीद|पावती|ரசீது|ரசீதை|రసీదు|രസീത്|രസീദ്|রসিদ)/.test(lower)
    ) {
      return 'RECEIPT';
    }

    if (
      /\b(back to home|go to home|go home|back home|home|back|goback|go back|go bag|done|finish|close|exit|return|main|mane|manege|mukhaputa|ghar|ghari|wapas|vapas|mukappu|mugappu|veedu|intiki|venakki|tirigi|madanguka|thirike|mage|parat|badi|fire|pichone)\b/.test(
        combined
      ) ||
      /(ಹೋಮ್|ಮನೆಗೆ|ಮನೆ|ವಾಪಸ್|ಹಿಂದಕ್ಕೆ|ಮುಖಪುಟ|होम|घर|वापस|पीछे|முகப்பு|ஹோம்|வீடு|திரும்பு|பின்|హోమ్|ఇంటికి|వెనక్కి|తిరిగి|ഹോം|ഹോമിലേക്ക്|മടങ്ങുക|തിരികെ|मुख्य पान|मागे|घरी|परत|হোম|হোমে|ফিরে|বাড়ি|পিছনে)/.test(
        lower
      )
    ) {
      return 'HOME';
    }
  }
  return null;
}

const SPOKEN_DIGIT_WORDS = {
  // English
  zero: '0',
  oh: '0',
  o: '0',
  one: '1',
  won: '1',
  two: '2',
  to: '2',
  too: '2',
  three: '3',
  tree: '3',
  four: '4',
  for: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  ate: '8',
  nine: '9',
  // Hindi & Marathi
  shunya: '0',
  ek: '1',
  do: '2',
  don: '2',
  teen: '3',
  char: '4',
  panch: '5',
  paanch: '5',
  paach: '5',
  chhe: '6',
  chhah: '6',
  saha: '6',
  saat: '7',
  sat: '7',
  aath: '8',
  aat: '8',
  nau: '9',
  noo: '9',
  // Kannada
  sonne: '0',
  ondu: '1',
  eradu: '2',
  mooru: '3',
  nalku: '4',
  naalku: '4',
  aidu: '5',
  aaru: '6',
  elu: '7',
  yelu: '7',
  entu: '8',
  yentu: '8',
  ombattu: '9',
  // Tamil
  poojyam: '0',
  suzhi: '0',
  onnu: '1',
  onru: '1',
  rendu: '2',
  irandu: '2',
  moonu: '3',
  moonru: '3',
  naalu: '4',
  naanku: '4',
  anju: '5',
  ainthu: '5',
  ezhu: '7',
  ettu: '8',
  onpathu: '9',
  // Telugu
  sunna: '0',
  okati: '1',
  moodu: '3',
  naalugu: '4',
  edu: '7',
  enimidi: '8',
  tommidi: '9',
  // Malayalam
  poojyam_ml: '0',
  randu: '2',
  moonnu: '3',
  anchu: '5',
  ombathu: '9',
  // Bengali
  shunno: '0',
  dui: '2',
  tin: '3',
  choy: '6',
  noy: '9',
};

const NATIVE_DIGIT_WORDS = {
  // Kannada
  ಸೊನ್ನೆ: '0',
  ಒಂದು: '1',
  ಎರಡು: '2',
  ಮೂರು: '3',
  ನಾಲ್ಕು: '4',
  ಐದು: '5',
  ಆರು: '6',
  ಏಳು: '7',
  ಎಂಟು: '8',
  ಒಂಬತ್ತು: '9',
  // Hindi & Marathi
  शून्य: '0',
  जीरो: '0',
  एक: '1',
  दो: '2',
  दोन: '2',
  तीन: '3',
  चार: '4',
  पांच: '5',
  पाँच: '5',
  पाच: '5',
  छह: '6',
  छे: '6',
  सहा: '6',
  सात: '7',
  आठ: '8',
  नौ: '9',
  नऊ: '9',
  // Tamil
  பூஜ்ஜியம்: '0',
  சுழி: '0',
  ஒன்று: '1',
  ஒன்னு: '1',
  இரண்டு: '2',
  ரெண்டு: '2',
  மூன்று: '3',
  மூணு: '3',
  நான்கு: '4',
  நாலு: '4',
  ஐந்து: '5',
  அஞ்சு: '5',
  ஆறு: '6',
  ஏழு: '7',
  எட்டு: '8',
  ஒன்பது: '9',
  // Telugu
  సున్నా: '0',
  ఒకటి: '1',
  రెండు: '2',
  మూడు: '3',
  నాలుగు: '4',
  ఐదు: '5',
  ఆరు: '6',
  ఏడు: '7',
  ఎనిమిది: '8',
  తొమ్మిది: '9',
  // Malayalam
  പൂജ്യം: '0',
  ഒന്ന്: '1',
  രണ്ട്: '2',
  മൂന്ന്: '3',
  നാല്: '4',
  അഞ്ച്: '5',
  ആറ്: '6',
  ഏഴ്: '7',
  എട്ട്: '8',
  ഒൻപത്: '9',
  ഒമ്പത്: '9',
  // Bengali
  শূন্য: '0',
  এক: '1',
  দুই: '2',
  তিন: '3',
  চার: '4',
  পাঁচ: '5',
  ছয়: '6',
  সাত: '7',
  আট: '8',
  নয়: '9',
};

function normalizeIndicDigitsOnly(str) {
  const ranges = [
    [0x0966, 0x096f],
    [0x09e6, 0x09ef],
    [0x0be6, 0x0bef],
    [0x0c66, 0x0c6f],
    [0x0ce6, 0x0cef],
    [0x0d66, 0x0d6f],
  ];
  let out = '';
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    let mapped = null;
    for (const [start, end] of ranges) {
      if (code >= start && code <= end) {
        mapped = String(code - start);
        break;
      }
    }
    out += mapped ?? str[i];
  }
  return out;
}

export function interpretPinAlternatives(alternatives) {
  for (const raw of alternatives) {
    const clean = normalizeIndicDigitsOnly(raw.trim());
    if (!clean) continue;
    const lower = clean.toLowerCase();
    const canonical = buildCanonicalEnglishText(clean);
    const combined = canonical ? `${lower} ${canonical}` : lower;

    if (
      /\b(cancel|stop|back|goback|go back|go bag|abort|no|nope|nahi|beda|illa|nako|mage|parat|vendam|vaddu|venakki|thirike|batil|pichone)\b/.test(
        combined
      ) ||
      /(ರದ್ದು|ಬೇಡ|ಇಲ್ಲ|ವಾಪಸ್|ಹಿಂದಕ್ಕೆ|ಹಿಂದೆ|ನಹೀಂ|रद्द|नहीं|वापस|पीछे|नाही|नको|मागे|परत|ரத்து|வேண்டாம்|பின்|திரும்பு|వద్దు|రద్దు|వెనక్కి|വേണ്ട|റദ്ദാക്കുക|തിരികെ|বাতিল|পিছনে|না(?=$|[\s.,!?]))/.test(
        lower
      )
    ) {
      return { type: 'CANCEL' };
    }

    if (
      /\b(clear|reset|erase|delete|remove|saaf|mitao|alisi|pusa|azhi|thudai|tholaginchu|maaykkuka|muchun)\b/.test(
        combined
      ) ||
      /(ಅಳಿಸಿ|ತೆಗೆದುಹಾಕಿ|ಕ್ಲಿಯರ್|साफ़|साफ|मिटाएं|क्लियर|पुसा|अभ्यास|அழி|துடை|கிளியர்|తొలగించు|క్లియర్|മായ്ക്കുക|ക്ലിയർ|মুছুন|ক্লিয়ার)/.test(
        lower
      )
    ) {
      return { type: 'CLEAR' };
    }

    // Check native-script digit tokens first, then Romanized/ASCII tokens
    const nativeTokens = lower
      .replace(/[.,!?;:'"()/-]+/g, ' ')
      .split(/\s+/)
      .filter(Boolean);
    let nativeDigits = '';
    for (const tok of nativeTokens) {
      if (/^\d+$/.test(tok)) {
        nativeDigits += tok;
      } else if (tok in NATIVE_DIGIT_WORDS) {
        nativeDigits += NATIVE_DIGIT_WORDS[tok];
      }
    }
    if (nativeDigits.length > 0) {
      return { type: 'DIGITS', digits: nativeDigits.slice(0, 4) };
    }

    const fallbackDigits = extractSpokenLoginDigits(combined);
    if (fallbackDigits.length > 0) {
      return { type: 'DIGITS', digits: fallbackDigits.slice(0, 4) };
    }

    if (
      /\b(confirm|submit|pay|done|ok|okay|yes|proceed|enter|sari|houdhu|houdu|haan|theek|hoy|pushti|aam|avunu|athe|nishchit)\b/.test(
        combined
      ) ||
      /(ಹೌದು|ಸರಿ|ಖಚಿತ|ಸಲ್ಲಿಸಿ|ಕನ್ಫರ್ಮ್|हाँ|ठीक|कन्फर्म|सबमिट|पुष्टि|होय|पुष्टी|ஆம்|உறுதி|சமர்ப்பி|అవును|నిర్ధారించు|సరే|అതെ|ഉറപ്പാക്കുക|സബ്മിറ്റ്|হ্যাঁ|নিশ্চিত|সাবমিট)/.test(
        lower
      )
    ) {
      return { type: 'SUBMIT' };
    }
  }
  return null;
}

const EXTRA_LOGIN_DIGIT_NUMBERS = {
  hero: '0',
  ziro: '0',
  jiro: '0',
  wan: '1',
  tu: '2',
  free: '3',
  tri: '3',
  sri: '3',
  fore: '4',
  phor: '4',
  fife: '5',
  faiv: '5',
  sex: '6',
  sics: '6',
  sicks: '6',
  siks: '6',
  sevan: '7',
  ait: '8',
  hate: '8',
  et: '8',
  line: '9',
  nain: '9',
  ten: '10',
  eleven: '11',
  twelve: '12',
  thirteen: '13',
  fourteen: '14',
  fifteen: '15',
  sixteen: '16',
  seventeen: '17',
  eighteen: '18',
  nineteen: '19',
  twenty: '20',
  thirty: '30',
  forty: '40',
  fifty: '50',
  sixty: '60',
  seventy: '70',
  eighty: '80',
  ninety: '90',
};

const TENS_WORD_BASE = {
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};

function singleDigitFromToken(tok) {
  if (/^\d$/.test(tok)) return tok;
  if (tok in SPOKEN_DIGIT_WORDS) return SPOKEN_DIGIT_WORDS[tok];
  if (tok in NATIVE_DIGIT_WORDS) return NATIVE_DIGIT_WORDS[tok];
  if (tok in EXTRA_LOGIN_DIGIT_NUMBERS && EXTRA_LOGIN_DIGIT_NUMBERS[tok].length === 1) {
    return EXTRA_LOGIN_DIGIT_NUMBERS[tok];
  }
  return null;
}

function extractSpokenLoginDigits(rawText) {
  const cleaned = normalizeIndicDigitsOnly(String(rawText || '').trim())
    .replace(/^(?:my\s+)?(?:password|pin)\s*(?:is)?\s+/i, '')
    .replace(/[.,!?;:'"()/-]+/g, ' ')
    .trim();
  if (!cleaned) return '';

  const tokens = cleaned.toLowerCase().split(/\s+/).filter(Boolean);
  let digits = '';
  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    if ((tok === 'double' || tok === 'triple') && i + 1 < tokens.length) {
      const nextDigit = singleDigitFromToken(tokens[i + 1]);
      if (nextDigit !== null) {
        digits += nextDigit.repeat(tok === 'triple' ? 3 : 2);
        i += 1;
        continue;
      }
    }
    if (tok in TENS_WORD_BASE && i + 1 < tokens.length) {
      const ones = singleDigitFromToken(tokens[i + 1]);
      if (ones !== null && ones !== '0') {
        digits += String(TENS_WORD_BASE[tok] + Number(ones));
        i += 1;
        continue;
      }
    }
    if (/^\d+$/.test(tok)) {
      digits += tok;
    } else if (tok in SPOKEN_DIGIT_WORDS) {
      digits += SPOKEN_DIGIT_WORDS[tok];
    } else if (tok in EXTRA_LOGIN_DIGIT_NUMBERS) {
      digits += EXTRA_LOGIN_DIGIT_NUMBERS[tok];
    } else if (tok in NATIVE_DIGIT_WORDS) {
      digits += NATIVE_DIGIT_WORDS[tok];
    } else {
      const embedded = tok.replace(/\D/g, '');
      if (embedded) digits += embedded;
    }
  }
  return digits.slice(0, 4);
}

const EMAIL_DIGIT_WORDS = {
  zero: '0',
  one: '1',
  two: '2',
  three: '3',
  four: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  nine: '9',
};

function normalizeSpokenEmail(rawText) {
  let s = normalizeIndicDigitsOnly(String(rawText || '').trim().toLowerCase());
  if (!s) return '';

  s = s
    .replace(/^(?:my\s+)?(?:e-?mail|gmail)(?:\s+id)?(?:\s+is)?\s+(?=\S)/i, '')
    .replace(/\s*@\s*/g, ' @ ')
    .replace(/\bat\s+the\s+rate(?:\s+of)?\b/g, ' @ ')
    .replace(/\bat\s+rate\b/g, ' @ ')
    .replace(/\bg\s*mail\b/g, 'gmail')
    .replace(/\bgee\s*mail\b/g, 'gmail')
    .replace(/\byou\s*p\s*i\b/g, 'upi')
    .replace(/\bdot\s+co\s+dot\s+in\b/g, '.co.in')
    .replace(/\bdot\s+com\b/g, '.com')
    .replace(/\bdot\s+in\b/g, '.in')
    .replace(/\bdot\s+org\b/g, '.org')
    .replace(/\bdot\s+net\b/g, '.net')
    .replace(/\bdot\b/g, '.')
    .replace(/\bunderscore\b/g, '_')
    .replace(/\b(?:dash|hyphen)\b/g, '-')
    .replace(/[,;!?]+/g, ' ')
    .replace(/\.+$/g, '')
    .trim();

  // Convert spoken single digit words inside the email utterance (e.g. "one zero five" -> "105")
  const tokens = s.split(/\s+/).filter(Boolean);
  s = tokens
    .map((tok) => (tok in EMAIL_DIGIT_WORDS ? EMAIL_DIGIT_WORDS[tok] : tok))
    .join(' ');

  if (!s.includes('@')) {
    const lastAtMatch = s.match(/^(.*)\bat\b(?:\s*[,.\s]\s*)?(.*)$/i);
    if (lastAtMatch && lastAtMatch[1].trim()) {
      s = `${lastAtMatch[1].trim()}@${lastAtMatch[2].trim()}`;
    } else {
      s = s.replace(/\bat\s*(?=(?:gmail|yahoo|outlook|hotmail|icloud|protonmail|upi))/i, '@');
    }
  }

  if (!s.includes('@')) {
    const providerMatch = s.match(
      /^(.+?)\s+(gmail|yahoo|outlook|hotmail|icloud|protonmail|upi)(?:\s*\.?\s*(com|in|co\.in))?$/i
    );
    if (providerMatch) {
      const domain = providerMatch[2].toLowerCase();
      if (domain === 'upi') {
        s = `${providerMatch[1]}@upi`;
      } else {
        const tld = providerMatch[3] ? providerMatch[3].replace(/\s+/g, '').toLowerCase() : 'com';
        s = `${providerMatch[1]}@${domain}.${tld}`;
      }
    }
  }

  s = s
    .replace(/\s+/g, '')
    .replace(/(gmail|yahoo|outlook|hotmail)(com|in)$/i, '$1.$2')
    .replace(/@gmail$/i, '@gmail.com')
    .replace(/@yahoo$/i, '@yahoo.com')
    .replace(/@outlook$/i, '@outlook.com')
    .replace(/\.+$/g, '');

  if (
    !s.includes('@') &&
    /^[a-z0-9][a-z0-9._-]{1,}$/i.test(s) &&
    !/^(?:gmail|yahoo|outlook|hotmail|upi|at|dot|um|uh|uhh|hmm|hm|mm|mmm|ah|er|erm|hi|hey|hello|test|wait|stop|cancel|no|back|next|done|ok|okay|yes)$/i.test(
      s
    )
  ) {
    s = `${s}@gmail.com`;
  }

  return s;
}

const LOGIN_SUBMIT_REGEX =
  /^(?:(?:please|now|ok|okay|yes|and|hey|to)\s+)*(?:(?:verify|verified|verifying|very\s*fine|very\s*fast|very\s*high|very|clarify|modify|terrify)(?:\s*(?:&|and|in|on|to|for)?\s*continu(?:e|ing)?)?|continu(?:e|ing)|submit|sign\s*in|log\s*in|login|proceed|confirm|go\s*ahead|carry\s*on|finish|next|done|ok|okay|yes|parishilisi|munduvariyiri|munduvarisi|satyapit|aage\s*badhein|tapasa|pudhe\s*ja|sariparthu|thodaravum|dhruvikarinchi|konasagandi|parishodhichu|thudaruka|jachai|egiye\s*jaan)(?:\s+(?:please|now))?[.!?]*$/i;

const LOGIN_NATIVE_SUBMIT_REGEX =
  /(ಪರಿಶೀಲಿಸಿ|ಮುಂದುವರಿಯಿರಿ|ಮುಂದುವರಿಸಿ|ವೆರಿಫೈ|ಕಂಟಿನ್ಯೂ|ಸೈನ್ ಇನ್|ಲಾಗಿನ್|सत्यापित|आगे बढ़ें|जारी रखें|वेरीफाई|कंटिन्यू|लॉगिन|तपासा|पुढे जा|சரிபார்த்து|தொடரவும்|வெரிஃபை|கன்டினியூ|ధృవీకరించి|కొనసాగండి|వెరిఫై|కంటిన్యూ|പരിശോധിച്ച്|തുടരുക|വെരിഫൈ|കണ്ടിന്യൂ|যাচাই|এগিয়ে যান|ভেরিফাই|কন্টিনিউ)/;

const LOGIN_TRAILING_SUBMIT_REGEX =
  /^(.*?)\s+(?:and\s+)?(?:(?:verify|verified|verifying|very\s*fine|very\s*fast|very\s*high)(?:\s*(?:&|and|in|on|to|for)?\s*continu(?:e|ing)?)?|submit|sign\s*in|log\s*in|login|continu(?:e|ing))(?:\s+(?:please|now))?[.!?\s]*$/i;

function isLoginTtsPromptEcho(lower) {
  return /^(?:enter\s+your\s+e-?mail|your\s+e-?mail|enter\s+e-?mail|enter\s+your\s+4[\s-]*digit\s+password|4[\s-]*digit\s+password|digit\s+password|say\s+verify\s+and\s+continue)$/i.test(
    lower
  );
}

export function interpretLoginEmailAlternatives(alternatives) {
  const usable = alternatives.filter((raw) => {
    const clean = normalizeIndicDigitsOnly(String(raw || '').trim());
    if (!clean) return false;
    const lower = clean.toLowerCase().replace(/[.!?,;]+$/g, '').trim();
    return !isLoginTtsPromptEcho(lower);
  });
  if (usable.length === 0) return null;

  for (const raw of usable) {
    const clean = normalizeIndicDigitsOnly(String(raw || '').trim());
    const lower = clean.toLowerCase().replace(/[.!?,;]+$/g, '').trim();

    if (
      /^(?:clear|reset|erase|delete|remove)(?:\s+(?:e-?mail|gmail))?$/i.test(lower) ||
      /(ಅಳಿಸಿ|ಕ್ಲಿಯರ್|साफ़|साफ|मिटाएं|क्लियर|पुसा|அழி|துடை|తొలగించు|క్లియర్|മായ്ക്കുക|ക്ലിയർ|মুছুন|ক্লিয়ার)/.test(
        lower
      )
    ) {
      return { type: 'CLEAR_EMAIL' };
    }

    if (/^(?:next|password|enter password|done)$/i.test(lower)) {
      return { type: 'NEXT' };
    }

    if (LOGIN_SUBMIT_REGEX.test(lower) || LOGIN_NATIVE_SUBMIT_REGEX.test(lower)) {
      return { type: 'SUBMIT' };
    }
  }

  for (const raw of usable) {
    const email = normalizeSpokenEmail(raw);
    if (email) {
      const isValid = /^[^\s@]+@(?:[a-z0-9.-]+\.[a-z]{2,}|upi)$/i.test(email);
      return { type: 'EMAIL', email, isValid };
    }
  }

  return null;
}

export function interpretLoginVoiceAlternatives(alternatives) {
  const usable = alternatives.filter((raw) => {
    const clean = normalizeIndicDigitsOnly(String(raw || '').trim());
    if (!clean) return false;
    const lower = clean.toLowerCase().replace(/[.!?,;]+$/g, '').trim();
    return !isLoginTtsPromptEcho(lower);
  });
  if (usable.length === 0) return null;

  for (const raw of usable) {
    const clean = normalizeIndicDigitsOnly(String(raw || '').trim());
    const lower = clean.toLowerCase().replace(/[.!?,;]+$/g, '').trim();
    const canonical = buildCanonicalEnglishText(clean);

    if (
      /^(?:clear|reset|erase|delete|remove)(?:\s+password)?$/i.test(lower) ||
      /(ಅಳಿಸಿ|ಕ್ಲಿಯರ್|साफ़|साफ|मिटाएं|क्लियर|पुसा|அழி|துடை|తొలగించు|క్లియర్|മായ്ക്കുക|ക്ലിയർ|মুছুন|ক্লিয়ার)/.test(
        lower
      )
    ) {
      return { type: 'CLEAR' };
    }

    if (/^show\s+password$/i.test(lower)) {
      return { type: 'SHOW_PASSWORD' };
    }
    if (/^hide\s+password$/i.test(lower)) {
      return { type: 'HIDE_PASSWORD' };
    }

    if (
      LOGIN_SUBMIT_REGEX.test(lower) ||
      (canonical && LOGIN_SUBMIT_REGEX.test(canonical.trim()))
    ) {
      return { type: 'SUBMIT' };
    }

    const trailingMatch = clean.match(LOGIN_TRAILING_SUBMIT_REGEX);
    if (trailingMatch && trailingMatch[1].trim()) {
      const digits = extractSpokenLoginDigits(trailingMatch[1]);
      if (digits) {
        return { type: 'PASSWORD_AND_SUBMIT', digits };
      }
      return { type: 'SUBMIT' };
    }

    if (LOGIN_NATIVE_SUBMIT_REGEX.test(lower)) {
      return { type: 'SUBMIT' };
    }
  }

  for (const raw of usable) {
    const clean = String(raw || '').trim();
    if (!clean) continue;
    const digits = extractSpokenLoginDigits(clean);
    if (digits) {
      return { type: 'PASSWORD', digits };
    }
  }

  return null;
}

export function getSpeechRecognition() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export function pickBestVoiceTranscript(alternatives, contacts = []) {
  const cleanAlts = alternatives.map((a) => a.trim()).filter(Boolean);
  if (cleanAlts.length === 0) return '';
  if (cleanAlts.length === 1) return cleanAlts[0];

  let best = cleanAlts[0];
  let bestScore = -1;

  for (let idx = 0; idx < cleanAlts.length; idx += 1) {
    const alt = cleanAlts[idx];
    const parsed = parseVoiceCommand(alt, contacts);
    let score = 0;
    if (parsed.intent !== 'UNCLEAR') score += 3;
    if (parsed.amount && parsed.amount > 0) score += 2;
    if (parsed.matchedContact || parsed.spokenRecipientHint) score += 3;
    if (idx === 0) score += 1;
    if (score > bestScore) {
      bestScore = score;
      best = alt;
    }
  }
  return best;
}

export function parsePaymentCommand(raw, contacts = []) {
  const text = String(raw || '').trim();
  if (!text) {
    return { errorCode: 'EMPTY', error: 'Say or type a recipient and amount first.' };
  }

  const parsed = parseVoiceCommand(text, contacts);

  if (parsed.intent === 'CHECK_BALANCE') {
    return { intent: 'CHECK_BALANCE' };
  }
  if (parsed.intent === 'VIEW_HISTORY') {
    return { intent: 'VIEW_HISTORY' };
  }

  if (parsed.intent === 'SEND_MONEY' || parsed.intent === 'PAY_BILL') {
    const amount = parsed.amount ?? 0;
    if (!amount || amount < 1 || amount > 100000) {
      return { errorCode: 'AMOUNT', error: 'Please include a valid amount up to ₹1,00,000.' };
    }

    if (parsed.matchedContact) {
      return {
        intent: 'PAY',
        name: parsed.matchedContact.name,
        upi: parsed.matchedContact.upiId,
        amount,
      };
    }

    if (parsed.spokenRecipientHint) {
      const direct = buildDirectPayee(parsed.spokenRecipientHint);
      if (direct) {
        return {
          intent: 'PAY',
          name: direct.name,
          upi: direct.upiId,
          amount,
        };
      }
    }

    if (parsed.intent === 'PAY_BILL' && parsed.billCategory) {
      return {
        intent: 'PAY',
        name: parsed.billCategory.charAt(0).toUpperCase() + parsed.billCategory.slice(1) + ' bill',
        upi: `${parsed.billCategory}@biller`,
        amount,
      };
    }

    return {
      errorCode: 'RECIPIENT',
      error: 'Please say or type who you want to pay (e.g., "Send 500 to Ramesh").',
    };
  }

  // Fallback simple pattern for short commands like "500 Ramesh"
  const amountMatch =
    text.match(/(?:₹\s*|rs\.?\s*|rupees?\s*)(\d[\d,]*(?:\.\d{1,2})?)/i) ||
    text.match(/\b(\d[\d,]*(?:\.\d{1,2})?)\b/);
  const amount = amountMatch ? Number(amountMatch[1].replace(/,/g, '')) : 0;
  const cleanedName = text
    .replace(/send|pay|transfer|money|to|rupees?|rs\.?|₹|[\d,]+(?:\.\d+)?/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!amount || amount < 1 || amount > 100000) {
    return { errorCode: 'AMOUNT', error: 'Please include a valid amount up to ₹1,00,000.' };
  }
  if (cleanedName.length < 2) {
    return {
      errorCode: 'RECIPIENT',
      error: 'Please include a recipient name (e.g., "Send 500 to Ramesh").',
    };
  }

  const direct = buildDirectPayee(cleanedName);
  return {
    intent: 'PAY',
    name: direct?.name || cleanedName[0].toUpperCase() + cleanedName.slice(1),
    upi: direct?.upiId || 'demo@upi',
    amount,
  };
}
