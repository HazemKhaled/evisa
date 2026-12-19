/**
 * Index letters for the destinations catalog.
 *
 * A destination is filed under the first letter of its localized name, but
 * Arabic country names almost always carry the definite article ("اليمن",
 * "اليابان", "الإمارات"), so taking the raw first character files nearly
 * everything under "ا" and leaves letters such as "ي" and "و" empty. The
 * article is dropped before the letter is taken, so اليمن files under "ي" -
 * and the same key drives the sort so the letter shown by the index matches
 * the group the destination sits in.
 */

export const LATIN_INDEX_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

/** Arabic letters in their alphabetical order. */
export const ARABIC_INDEX_LETTERS = [
  "ا",
  "ب",
  "ت",
  "ث",
  "ج",
  "ح",
  "خ",
  "د",
  "ذ",
  "ر",
  "ز",
  "س",
  "ش",
  "ص",
  "ض",
  "ط",
  "ظ",
  "ع",
  "غ",
  "ف",
  "ق",
  "ك",
  "ل",
  "م",
  "ن",
  "ه",
  "و",
  "ي",
];

/** Bucket for names whose first letter is not in the index alphabet. */
export const OTHER_LETTER = "#";

const ARABIC_DEFINITE_ARTICLE = "ال";

/**
 * Arabic letters that are written with a hamza but indexed under their bare
 * letter (أحمد -> ا, إسبانيا -> ا, آسيا -> ا). "ى" (alef maqsura) is indexed
 * under "ي" and "ة" (ta marbuta) under "ه".
 */
const ARABIC_LETTER_ALIASES: Record<string, string> = {
  أ: "ا",
  إ: "ا",
  آ: "ا",
  ٱ: "ا",
  ء: "ا",
  ى: "ي",
  ئ: "ي",
  ؤ: "و",
  ة: "ه",
};

/** Latin letters with diacritics folded onto their base letter. */
const LATIN_LETTER_ALIASES: Record<string, string> = {
  Á: "A",
  À: "A",
  Â: "A",
  Ä: "A",
  Ã: "A",
  Å: "A",
  Ą: "A",
  Ç: "C",
  Č: "C",
  Ć: "C",
  Ď: "D",
  Đ: "D",
  É: "E",
  È: "E",
  Ê: "E",
  Ë: "E",
  Ě: "E",
  Ę: "E",
  Ğ: "G",
  Í: "I",
  Ì: "I",
  Î: "I",
  Ï: "I",
  İ: "I",
  ı: "I",
  Ł: "L",
  Ń: "N",
  Ñ: "N",
  Ň: "N",
  Ó: "O",
  Ò: "O",
  Ô: "O",
  Ö: "O",
  Õ: "O",
  Ø: "O",
  Ő: "O",
  Ř: "R",
  Ś: "S",
  Š: "S",
  Ş: "S",
  Ș: "S",
  Ť: "T",
  Ț: "T",
  Ú: "U",
  Ù: "U",
  Û: "U",
  Ü: "U",
  Ů: "U",
  Ű: "U",
  Ý: "Y",
  Ÿ: "Y",
  Ź: "Z",
  Ż: "Z",
  Ž: "Z",
};

/**
 * The letters a locale's index bar shows, in reading order.
 */
export function getIndexLetterSet(locale: string): string[] {
  return locale.split("-")[0] === "ar"
    ? ARABIC_INDEX_LETTERS
    : LATIN_INDEX_LETTERS;
}

/**
 * Drop the Arabic definite article so the name is indexed by its own first
 * letter. Only strips "ال" when something follows it, so a name that is just
 * the article is left alone.
 */
export function stripArabicDefiniteArticle(name: string): string {
  const trimmed = name.trim();
  if (
    trimmed.length > ARABIC_DEFINITE_ARTICLE.length &&
    trimmed.startsWith(ARABIC_DEFINITE_ARTICLE)
  ) {
    return trimmed.slice(ARABIC_DEFINITE_ARTICLE.length);
  }
  return trimmed;
}

/**
 * The name a destination is sorted by. Matches the letter it is filed under,
 * so pressing "ي" lands on the same block the name sorts into.
 */
export function getIndexSortKey(name: string, locale: string): string {
  return locale.split("-")[0] === "ar"
    ? stripArabicDefiniteArticle(name)
    : name.trim();
}

/**
 * The letter a destination is filed under, or "#" when the first character is
 * not part of the locale's index alphabet.
 */
export function getIndexLetter(name: string, locale: string): string {
  if (!name) return OTHER_LETTER;

  const language = locale.split("-")[0];

  if (language === "ar") {
    const stripped = stripArabicDefiniteArticle(name);
    const firstChar = stripped.charAt(0);
    const letter = ARABIC_LETTER_ALIASES[firstChar] ?? firstChar;
    return ARABIC_INDEX_LETTERS.includes(letter) ? letter : OTHER_LETTER;
  }

  const firstChar = name.trim().charAt(0).toUpperCase();
  const letter = LATIN_LETTER_ALIASES[firstChar] ?? firstChar;
  return LATIN_INDEX_LETTERS.includes(letter) ? letter : OTHER_LETTER;
}

/**
 * Compare two destination names the way the index files them.
 */
export function compareIndexNames(
  a: string,
  b: string,
  locale: string
): number {
  return getIndexSortKey(a, locale).localeCompare(
    getIndexSortKey(b, locale),
    locale
  );
}
