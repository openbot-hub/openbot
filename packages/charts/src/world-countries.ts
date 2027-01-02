import { APP_LANGUAGES } from "@openbot/contracts/app-language";
import type { ChatChartRow } from "@openbot/contracts/chat-chart";

const COUNTRIES =
  "ADAND020 AEARE784 AFAFG004 AGATG028 AIAIA660 ALALB008 AMARM051 AOAGO024 ARARG032 ASASM016 ATAUT040 AUAUS036 " +
  "AWABW533 AXALA248 AZAZE031 BABIH070 BBBRB052 BDBGD050 BEBEL056 BFBFA854 BGBGR100 BHBHR048 BIBDI108 BJBEN204 " +
  "BLBLM652 BMBMU060 BNBRN096 BOBOL068 BQBES535 BRBRA076 BSBHS044 BTBTN064 BWBWA072 BYBLR112 BZBLZ084 CACAN124 " +
  "CDCOD180 CFCAF140 CGCOG178 CHCHE756 CICIV384 CKCOK184 CLCHL152 CMCMR120 CNCHN156 COCOL170 CRCRI188 CUCUB192 " +
  "CVCPV132 CWCUW532 CYCYP196 CZCZE203 DEDEU276 DJDJI262 DKDNK208 DMDMA212 DODOM214 DZDZA012 ECECU218 EEEST233 " +
  "EGEGY818 EHESH732 ERERI232 ESESP724 ETETH231 FIFIN246 FJFJI242 FKFLK238 FMFSM583 FOFRO234 FRFRA250 GAGAB266 " +
  "GBGBR826 GDGRD308 GEGEO268 GFGUF254 GGGGY831 GHGHA288 GIGIB292 GLGRL304 GMGMB270 GNGIN324 GPGLP312 GQGNQ226 " +
  "GRGRC300 GSSGS239 GTGTM320 GUGUM316 GWGNB624 GYGUY328 HKHKG344 HMHMD334 HNHND340 HRHRV191 HTHTI332 HUHUN348 " +
  "IDIDN360 IEIRL372 ILISR376 IMIMN833 ININD356 IOIOT086 IQIRQ368 IRIRN364 ISISL352 ITITA380 JEJEY832 JMJAM388 " +
  "JOJOR400 JPJPN392 KEKEN404 KGKGZ417 KHKHM116 KIKIR296 KMCOM174 KNKNA659 KPPRK408 KRKOR410 KWKWT414 KYCYM136 " +
  "KZKAZ398 LALAO418 LBLBN422 LCLCA662 LILIE438 LKLKA144 LRLBR430 LSLSO426 LTLTU440 LULUX442 LVLVA428 LYLBY434 " +
  "MAMAR504 MCMCO492 MDMDA498 MEMNE499 MFMAF663 MGMDG450 MHMHL584 MKMKD807 MLMLI466 MMMMR104 MNMNG496 MOMAC446 " +
  "MPMNP580 MQMTQ474 MRMRT478 MSMSR500 MTMLT470 MUMUS480 MVMDV462 MWMWI454 MXMEX484 MYMYS458 MZMOZ508 NANAM516 " +
  "NCNCL540 NENER562 NFNFK574 NGNGA566 NINIC558 NLNLD528 NONOR578 NPNPL524 NRNRU520 NUNIU570 NZNZL554 OMOMN512 " +
  "PAPAN591 PEPER604 PFPYF258 PGPNG598 PHPHL608 PKPAK586 PLPOL616 PMSPM666 PNPCN612 PRPRI630 PSPSE275 PTPRT620 " +
  "PWPLW585 PYPRY600 QAQAT634 REREU638 ROROU642 RSSRB688 RURUS643 RWRWA646 SASAU682 SBSLB090 SCSYC690 SDSDN729 " +
  "SESWE752 SGSGP702 SHSHN654 SISVN705 SKSVK703 SLSLE694 SMSMR674 SNSEN686 SOSOM706 SRSUR740 SSSSD728 STSTP678 " +
  "SVSLV222 SXSXM534 SYSYR760 SZSWZ748 TCTCA796 TDTCD148 TFATF260 TGTGO768 THTHA764 TJTJK762 TLTLS626 TMTKM795 " +
  "TNTUN788 TOTON776 TRTUR792 TTTTO780 TVTUV798 TWTWN158 TZTZA834 UAUKR804 UGUGA800 UMUMI581 USUSA840 UYURY858 " +
  "UZUZB860 VAVAT336 VCVCT670 VEVEN862 VGVGB092 VIVIR850 VNVNM704 VUVUT548 WFWLF876 WSWSM882 XKXKX000 YEYEM887 " +
  "YTMYT175 ZAZAF710 ZMZMB894 ZWZWE716";

const ALIASES: Readonly<Record<string, string>> = {
  america: "US",
  "bolivia plurinational state of": "BO",
  britain: "GB",
  "brunei darussalam": "BN",
  burma: "MM",
  "cabo verde": "CV",
  congo: "CG",
  "congo brazzaville": "CG",
  "congo democratic republic of the": "CD",
  "congo kinshasa": "CD",
  "congo republic": "CG",
  "cote d ivoire": "CI",
  "czech republic": "CZ",
  "democratic republic of congo": "CD",
  "democratic republic of the congo": "CD",
  dprk: "KP",
  "dr congo": "CD",
  drc: "CD",
  "east timor": "TL",
  emirates: "AE",
  "great britain": "GB",
  "holy see": "VA",
  holland: "NL",
  "hong kong": "HK",
  "iran islamic republic of": "IR",
  "ivory coast": "CI",
  korea: "KR",
  "korea republic of": "KR",
  "lao pdr": "LA",
  macao: "MO",
  macau: "MO",
  macedonia: "MK",
  micronesia: "FM",
  "moldova republic of": "MD",
  myanmar: "MM",
  palestine: "PS",
  "palestine state of": "PS",
  "republic of korea": "KR",
  "republic of moldova": "MD",
  "republic of the congo": "CG",
  "russian federation": "RU",
  "state of palestine": "PS",
  swaziland: "SZ",
  "syrian arab republic": "SY",
  "taiwan province of china": "TW",
  "tanzania united republic of": "TZ",
  turkey: "TR",
  turkiye: "TR",
  uae: "AE",
  uk: "GB",
  "united states of america": "US",
  usa: "US",
  vatican: "VA",
  "venezuela bolivarian republic of": "VE",
  "viet nam": "VN",
  中国: "CN",
};

export const SMALL_COUNTRY_POINTS: Readonly<Record<string, readonly [number, number]>> = {
  AD: [1.6, 42.5],
  AG: [-61.8, 17.1],
  AI: [-63.1, 18.2],
  AS: [-170.7, -14.3],
  AW: [-70, 12.5],
  AX: [19.9, 60.2],
  BB: [-59.6, 13.2],
  BH: [50.5, 26.1],
  BL: [-62.8, 17.9],
  BM: [-64.8, 32.3],
  BQ: [-68.3, 12.2],
  CK: [-159.8, -21.2],
  CV: [-23.6, 15.1],
  CW: [-69, 12.2],
  DM: [-61.4, 15.4],
  FM: [158.2, 6.9],
  FO: [-7, 62.1],
  GD: [-61.7, 12.1],
  GF: [-53.1, 3.9],
  GG: [-2.6, 49.5],
  GI: [-5.3, 36.1],
  GP: [-61.5, 16.2],
  GS: [-36.7, -54.4],
  GU: [144.8, 13.4],
  HK: [114.2, 22.4],
  IM: [-4.5, 54.2],
  IO: [72.4, -7.4],
  JE: [-2.1, 49.2],
  KI: [-157.4, 1.8],
  KM: [43.3, -11.7],
  KN: [-62.8, 17.3],
  KY: [-81.3, 19.3],
  LC: [-61, 13.9],
  LI: [9.5, 47.1],
  MC: [7.4, 43.7],
  MF: [-63.1, 18.1],
  MH: [171.2, 7.1],
  MO: [113.6, 22.1],
  MP: [145.7, 15.2],
  MQ: [-61, 14.6],
  MS: [-62.2, 16.7],
  MT: [14.4, 35.9],
  MU: [57.6, -20.3],
  MV: [73.5, 4.2],
  NF: [168, -29],
  NR: [166.9, -0.5],
  NU: [-169.9, -19],
  PF: [-149.4, -17.7],
  PM: [-56.3, 47],
  PN: [-128.3, -24.4],
  PW: [134.6, 7.5],
  RE: [55.5, -21.1],
  SC: [55.5, -4.7],
  SG: [103.8, 1.4],
  SH: [-5.7, -16],
  SM: [12.4, 43.9],
  ST: [6.6, 0.2],
  SX: [-63.1, 18],
  TC: [-71.7, 21.8],
  TO: [-175.2, -21.2],
  TV: [179.2, -8.5],
  VA: [12.5, 41.9],
  VC: [-61.2, 13.3],
  VG: [-64.6, 18.4],
  VI: [-64.8, 17.7],
  WF: [-176.2, -13.3],
  WS: [-172.4, -13.6],
  YT: [45.2, -12.8],
};

const LEADING_WORD = /^the /u;
const SAINT = /^saint /u;
const KEPT_CHARACTERS = /[^\p{L}\p{N}]+/gu;
const ACCENTS = /\p{M}+/gu;
const MIN_KNOWN_SHARE = 0.5;

export type CountryValue = Readonly<{ code: string; label: string; value: number }>;

export type CountryValues = Readonly<{ known: readonly CountryValue[]; unknown: readonly string[] }>;

function plainName(name: string): string {
  return name
    .normalize("NFD")
    .replace(ACCENTS, "")
    .toLowerCase()
    .replaceAll("&", " and ")
    .replace(KEPT_CHARACTERS, " ")
    .trim()
    .replace(LEADING_WORD, "")
    .replace(SAINT, "st ");
}

let codeIndex: ReadonlyMap<string, string> | undefined;
let numberIndex: ReadonlyMap<string, string> | undefined;
let englishIndex: ReadonlyMap<string, string> | undefined;
let worldIndex: ReadonlyMap<string, string> | undefined;

function countryCodes(): string[] {
  return COUNTRIES.split(" ").map((entry) => entry.slice(0, 2));
}

function shortCodes(): ReadonlyMap<string, string> {
  codeIndex ??= new Map(
    COUNTRIES.split(" ").flatMap((entry) => {
      const code = entry.slice(0, 2);
      return [
        [code, code],
        [entry.slice(2, 5), code],
      ] as const;
    }),
  );
  return codeIndex;
}

export function countryByNumber(number: string): string | undefined {
  numberIndex ??= new Map(COUNTRIES.split(" ").map((entry) => [entry.slice(5), entry.slice(0, 2)]));
  return numberIndex.get(number);
}

function countryNames(languages: readonly string[]): Map<string, string> {
  const names = new Map<string, string>();
  for (const language of languages) {
    const display = new Intl.DisplayNames(language, { type: "region", fallback: "none" });
    for (const code of countryCodes()) {
      const name = display.of(code);
      if (!name) continue;
      const key = plainName(name);
      if (!names.has(key)) names.set(key, code);
    }
  }
  return names;
}

export function countryCode(label: string): string | undefined {
  const text = label.trim();
  if (text.length === 2 || text.length === 3) {
    const code = shortCodes().get(text.toUpperCase());
    if (code) return code;
  }
  const key = plainName(text);
  if (key === "") return undefined;
  const alias = Object.hasOwn(ALIASES, key) ? ALIASES[key] : undefined;
  if (alias) return alias;
  englishIndex ??= countryNames(["en"]);
  const english = englishIndex.get(key);
  if (english) return english;
  worldIndex ??= countryNames(APP_LANGUAGES.filter((language) => language !== "system" && language !== "en"));
  return worldIndex.get(key);
}

export function countryValues(rows: readonly ChatChartRow[]): CountryValues | undefined {
  const known = new Map<string, CountryValue>();
  const unknown: string[] = [];
  let matched = 0;
  for (const [name, value] of rows) {
    if (typeof value !== "number") continue;
    const label = String(name ?? "").trim();
    const code = countryCode(label);
    if (!code) {
      unknown.push(label);
      continue;
    }
    matched += 1;
    known.set(code, { code, label, value: (known.get(code)?.value ?? 0) + value });
  }
  if (matched === 0 || matched / (matched + unknown.length) < MIN_KNOWN_SHARE) return undefined;
  return { known: [...known.values()].toSorted((a, b) => b.value - a.value), unknown };
}
