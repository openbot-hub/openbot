import type { TranslatedLocale } from "@openbot/i18n/mobile";

export interface SkyPlace {
  x: number;
  y: number;
  phase: number;
  scale: number;
}

export type SkyMotion = "cross" | "float" | "rise" | "hover" | "fall";

export interface SkyGroup {
  motion: SkyMotion;
  frames: readonly number[];
  widthShare: number;
  flapsPerSecond: number;
  places: readonly SkyPlace[];
}

interface LanguageSceneArt {
  landmark: number;
  ground: number;
  vehicle: number;
  vehicleShare: number;
  sky: readonly SkyGroup[];
}

const FLOCK: readonly SkyPlace[] = [
  { x: 0, y: 0.14, phase: 0.0, scale: 1 },
  { x: 0.13, y: 0.26, phase: 0.5, scale: 0.84 },
  { x: 0.2, y: 0.07, phase: 0.2, scale: 0.76 },
];
const PAIR: readonly SkyPlace[] = [
  { x: 0, y: 0.12, phase: 0, scale: 1 },
  { x: 0.18, y: 0.24, phase: 0.45, scale: 0.8 },
];
const VEE: readonly SkyPlace[] = [
  { x: 0, y: 0.2, phase: 0, scale: 1 },
  { x: 0.075, y: 0.14, phase: 0.3, scale: 0.94 },
  { x: 0.08, y: 0.27, phase: 0.55, scale: 0.94 },
  { x: 0.15, y: 0.08, phase: 0.1, scale: 0.88 },
  { x: 0.16, y: 0.34, phase: 0.8, scale: 0.88 },
  { x: 0.225, y: 0.03, phase: 0.6, scale: 0.82 },
];
const CLOUD: readonly SkyPlace[] = [
  { x: 0.0, y: 0.05, phase: 0.0, scale: 0.8 },
  { x: 0.37, y: 0.34, phase: 0.3, scale: 0.95 },
  { x: 0.24, y: 0.32, phase: 0.6, scale: 1.1 },
  { x: 0.11, y: 0.3, phase: 0.9, scale: 0.8 },
  { x: 0.48, y: 0.28, phase: 0.2, scale: 0.95 },
  { x: 0.35, y: 0.26, phase: 0.5, scale: 1.1 },
  { x: 0.22, y: 0.24, phase: 0.8, scale: 0.8 },
  { x: 0.09, y: 0.22, phase: 0.1, scale: 0.95 },
  { x: 0.46, y: 0.2, phase: 0.4, scale: 1.1 },
  { x: 0.33, y: 0.18, phase: 0.7, scale: 0.8 },
  { x: 0.2, y: 0.16, phase: 0.0, scale: 0.95 },
  { x: 0.07, y: 0.14, phase: 0.3, scale: 1.1 },
];
const HIGH: readonly SkyPlace[] = [{ x: -0.24, y: 0.06, phase: 0, scale: 1 }];
const FALL: readonly SkyPlace[] = [
  { x: 0.02, y: 0, phase: 0.46, scale: 0.75 },
  { x: 0.1, y: 0, phase: 0.14, scale: 1.25 },
  { x: 0.18, y: 0, phase: 0.32, scale: 1.25 },
  { x: 0.22, y: 0, phase: 0.02, scale: 1.25 },
  { x: 0.29, y: 0, phase: 0.43, scale: 1.25 },
  { x: 0.38, y: 0, phase: 0.34, scale: 1.25 },
  { x: 0.44, y: 0, phase: 0.16, scale: 0.75 },
  { x: 0.54, y: 0, phase: 0.21, scale: 0.75 },
  { x: 0.61, y: 0, phase: 0.09, scale: 0.9 },
  { x: 0.67, y: 0, phase: 0.49, scale: 1.1 },
  { x: 0.74, y: 0, phase: 0.38, scale: 1.1 },
  { x: 0.82, y: 0, phase: 0.08, scale: 1.1 },
  { x: 0.86, y: 0, phase: 0.28, scale: 1.25 },
  { x: 0.95, y: 0, phase: 0.24, scale: 1.1 },
];
const BALLOONS: readonly SkyPlace[] = [
  { x: 0.1, y: 0.12, phase: 0, scale: 1 },
  { x: 0.36, y: 0.3, phase: 0.12, scale: 0.72 },
];
const BALLOONS_WIDE: readonly SkyPlace[] = [
  { x: 0.03, y: 0.24, phase: 0.04, scale: 0.8 },
  { x: 0.44, y: 0.26, phase: 0.14, scale: 0.66 },
];
const BALLOON: readonly SkyPlace[] = [{ x: 0.23, y: 0.04, phase: 0, scale: 1 }];
const LANTERNS_A: readonly SkyPlace[] = [
  { x: 0.06, y: 0, phase: 0, scale: 1 },
  { x: 0.46, y: 0, phase: 0.28, scale: 0.86 },
  { x: 0.27, y: 0, phase: 0.52, scale: 0.74 },
  { x: 0.6, y: 0, phase: 0.78, scale: 0.6 },
];
const LANTERNS_B: readonly SkyPlace[] = [
  { x: 0.36, y: 0, phase: 0.12, scale: 0.94 },
  { x: 0.16, y: 0, phase: 0.4, scale: 0.82 },
  { x: 0.02, y: 0, phase: 0.66, scale: 0.62 },
  { x: 0.5, y: 0, phase: 0.88, scale: 0.72 },
];
const KITES: readonly SkyPlace[] = [
  { x: 0.08, y: 0.1, phase: 0.05, scale: 1 },
  { x: 0.32, y: 0.02, phase: 0.16, scale: 0.72 },
];
const DRAGON: readonly SkyPlace[] = [{ x: 0.06, y: 0.08, phase: 0.05, scale: 1 }];

export const LANGUAGE_SCENE_ART: Readonly<Record<TranslatedLocale, LanguageSceneArt>> = {
  en: {
    landmark: require("../../../../assets/language-scenes/en-landmark.webp"),
    ground: require("../../../../assets/language-scenes/en-ground.webp"),
    vehicle: require("../../../../assets/language-scenes/en-vehicle.webp"),
    vehicleShare: 0.2,
    sky: [
      {
        motion: "cross",
        frames: [require("../../../../assets/language-scenes/sky-plane.webp")],
        widthShare: 0.24,
        flapsPerSecond: 0,
        places: HIGH,
      },
      {
        motion: "cross",
        frames: [
          require("../../../../assets/language-scenes/sky-pigeon-up.webp"),
          require("../../../../assets/language-scenes/sky-pigeon-down.webp"),
        ],
        widthShare: 0.085,
        flapsPerSecond: 3.4,
        places: VEE,
      },
    ],
  },
  ar: {
    landmark: require("../../../../assets/language-scenes/ar-landmark.webp"),
    ground: require("../../../../assets/language-scenes/ar-ground.webp"),
    vehicle: require("../../../../assets/language-scenes/ar-vehicle.webp"),
    vehicleShare: 0.2,
    sky: [
      {
        motion: "float",
        frames: [require("../../../../assets/language-scenes/sky-balloon-sun.webp")],
        widthShare: 0.14,
        flapsPerSecond: 0,
        places: BALLOONS,
      },
      {
        motion: "cross",
        frames: [
          require("../../../../assets/language-scenes/sky-falcon-up.webp"),
          require("../../../../assets/language-scenes/sky-falcon-down.webp"),
        ],
        widthShare: 0.14,
        flapsPerSecond: 1.5,
        places: PAIR,
      },
    ],
  },
  de: {
    landmark: require("../../../../assets/language-scenes/de-landmark.webp"),
    ground: require("../../../../assets/language-scenes/de-ground.webp"),
    vehicle: require("../../../../assets/language-scenes/de-vehicle.webp"),
    vehicleShare: 0.38,
    sky: [
      {
        motion: "cross",
        frames: [require("../../../../assets/language-scenes/sky-airship.webp")],
        widthShare: 0.34,
        flapsPerSecond: 0,
        places: HIGH,
      },
      {
        motion: "fall",
        frames: [require("../../../../assets/language-scenes/sky-oak.webp")],
        widthShare: 0.032,
        flapsPerSecond: 0,
        places: FALL,
      },
    ],
  },
  es: {
    landmark: require("../../../../assets/language-scenes/es-landmark.webp"),
    ground: require("../../../../assets/language-scenes/es-ground.webp"),
    vehicle: require("../../../../assets/language-scenes/es-vehicle.webp"),
    vehicleShare: 0.2,
    sky: [
      {
        motion: "cross",
        frames: [
          require("../../../../assets/language-scenes/sky-parakeet-up.webp"),
          require("../../../../assets/language-scenes/sky-parakeet-down.webp"),
        ],
        widthShare: 0.12,
        flapsPerSecond: 3.6,
        places: FLOCK,
      },
      {
        motion: "fall",
        frames: [require("../../../../assets/language-scenes/sky-carnation.webp")],
        widthShare: 0.028,
        flapsPerSecond: 0,
        places: FALL,
      },
    ],
  },
  fr: {
    landmark: require("../../../../assets/language-scenes/fr-landmark.webp"),
    ground: require("../../../../assets/language-scenes/fr-ground.webp"),
    vehicle: require("../../../../assets/language-scenes/fr-vehicle.webp"),
    vehicleShare: 0.2,
    sky: [
      {
        motion: "float",
        frames: [require("../../../../assets/language-scenes/sky-balloon-blue.webp")],
        widthShare: 0.16,
        flapsPerSecond: 0,
        places: BALLOONS,
      },
      {
        motion: "cross",
        frames: [
          require("../../../../assets/language-scenes/sky-dove-up.webp"),
          require("../../../../assets/language-scenes/sky-dove-down.webp"),
        ],
        widthShare: 0.1,
        flapsPerSecond: 3,
        places: FLOCK,
      },
    ],
  },
  he: {
    landmark: require("../../../../assets/language-scenes/he-landmark.webp"),
    ground: require("../../../../assets/language-scenes/he-ground.webp"),
    vehicle: require("../../../../assets/language-scenes/he-vehicle.webp"),
    vehicleShare: 0.24,
    sky: [
      {
        motion: "cross",
        frames: [
          require("../../../../assets/language-scenes/sky-olivedove-up.webp"),
          require("../../../../assets/language-scenes/sky-olivedove-down.webp"),
        ],
        widthShare: 0.13,
        flapsPerSecond: 2.8,
        places: FLOCK,
      },
      {
        motion: "fall",
        frames: [require("../../../../assets/language-scenes/sky-olive.webp")],
        widthShare: 0.026,
        flapsPerSecond: 0,
        places: FALL,
      },
    ],
  },
  id: {
    landmark: require("../../../../assets/language-scenes/id-landmark.webp"),
    ground: require("../../../../assets/language-scenes/id-ground.webp"),
    vehicle: require("../../../../assets/language-scenes/id-vehicle.webp"),
    vehicleShare: 0.17,
    sky: [
      {
        motion: "hover",
        frames: [require("../../../../assets/language-scenes/sky-kite-bali.webp")],
        widthShare: 0.19,
        flapsPerSecond: 0,
        places: KITES,
      },
      {
        motion: "fall",
        frames: [require("../../../../assets/language-scenes/sky-frangipani.webp")],
        widthShare: 0.032,
        flapsPerSecond: 0,
        places: FALL,
      },
    ],
  },
  it: {
    landmark: require("../../../../assets/language-scenes/it-landmark.webp"),
    ground: require("../../../../assets/language-scenes/it-ground.webp"),
    vehicle: require("../../../../assets/language-scenes/it-vehicle.webp"),
    vehicleShare: 0.2,
    sky: [
      {
        motion: "cross",
        frames: [
          require("../../../../assets/language-scenes/sky-starling-up.webp"),
          require("../../../../assets/language-scenes/sky-starling-down.webp"),
        ],
        widthShare: 0.06,
        flapsPerSecond: 4.2,
        places: CLOUD,
      },
    ],
  },
  ja: {
    landmark: require("../../../../assets/language-scenes/ja-landmark.webp"),
    ground: require("../../../../assets/language-scenes/ja-ground.webp"),
    vehicle: require("../../../../assets/language-scenes/ja-vehicle.webp"),
    vehicleShare: 0.38,
    sky: [
      {
        motion: "cross",
        frames: [
          require("../../../../assets/language-scenes/sky-crane-up.webp"),
          require("../../../../assets/language-scenes/sky-crane-down.webp"),
        ],
        widthShare: 0.17,
        flapsPerSecond: 1.6,
        places: PAIR,
      },
      {
        motion: "fall",
        frames: [require("../../../../assets/language-scenes/sky-sakura.webp")],
        widthShare: 0.028,
        flapsPerSecond: 0,
        places: FALL,
      },
    ],
  },
  ko: {
    landmark: require("../../../../assets/language-scenes/ko-landmark.webp"),
    ground: require("../../../../assets/language-scenes/ko-ground.webp"),
    vehicle: require("../../../../assets/language-scenes/ko-vehicle.webp"),
    vehicleShare: 0.24,
    sky: [
      {
        motion: "cross",
        frames: [
          require("../../../../assets/language-scenes/sky-magpie-up.webp"),
          require("../../../../assets/language-scenes/sky-magpie-down.webp"),
        ],
        widthShare: 0.13,
        flapsPerSecond: 3,
        places: PAIR,
      },
      {
        motion: "fall",
        frames: [require("../../../../assets/language-scenes/sky-ginkgo.webp")],
        widthShare: 0.03,
        flapsPerSecond: 0,
        places: FALL,
      },
    ],
  },
  nl: {
    landmark: require("../../../../assets/language-scenes/nl-landmark.webp"),
    ground: require("../../../../assets/language-scenes/nl-ground.webp"),
    vehicle: require("../../../../assets/language-scenes/nl-vehicle.webp"),
    vehicleShare: 0.27,
    sky: [
      {
        motion: "cross",
        frames: [
          require("../../../../assets/language-scenes/sky-goose-up.webp"),
          require("../../../../assets/language-scenes/sky-goose-down.webp"),
        ],
        widthShare: 0.12,
        flapsPerSecond: 2.4,
        places: VEE,
      },
    ],
  },
  pl: {
    landmark: require("../../../../assets/language-scenes/pl-landmark.webp"),
    ground: require("../../../../assets/language-scenes/pl-ground.webp"),
    vehicle: require("../../../../assets/language-scenes/pl-vehicle.webp"),
    vehicleShare: 0.2,
    sky: [
      {
        motion: "cross",
        frames: [
          require("../../../../assets/language-scenes/sky-stork-up.webp"),
          require("../../../../assets/language-scenes/sky-stork-down.webp"),
        ],
        widthShare: 0.18,
        flapsPerSecond: 1.5,
        places: PAIR,
      },
      {
        motion: "fall",
        frames: [require("../../../../assets/language-scenes/sky-maple.webp")],
        widthShare: 0.03,
        flapsPerSecond: 0,
        places: FALL,
      },
    ],
  },
  pt: {
    landmark: require("../../../../assets/language-scenes/pt-landmark.webp"),
    ground: require("../../../../assets/language-scenes/pt-ground.webp"),
    vehicle: require("../../../../assets/language-scenes/pt-vehicle.webp"),
    vehicleShare: 0.27,
    sky: [
      {
        motion: "cross",
        frames: [require("../../../../assets/language-scenes/sky-glider.webp")],
        widthShare: 0.2,
        flapsPerSecond: 0,
        places: HIGH,
      },
      {
        motion: "cross",
        frames: [
          require("../../../../assets/language-scenes/sky-macaw-up.webp"),
          require("../../../../assets/language-scenes/sky-macaw-down.webp"),
        ],
        widthShare: 0.14,
        flapsPerSecond: 2.6,
        places: FLOCK,
      },
    ],
  },
  ru: {
    landmark: require("../../../../assets/language-scenes/ru-landmark.webp"),
    ground: require("../../../../assets/language-scenes/ru-ground.webp"),
    vehicle: require("../../../../assets/language-scenes/ru-vehicle.webp"),
    vehicleShare: 0.27,
    sky: [
      {
        motion: "cross",
        frames: [
          require("../../../../assets/language-scenes/sky-bullfinch-up.webp"),
          require("../../../../assets/language-scenes/sky-bullfinch-down.webp"),
        ],
        widthShare: 0.1,
        flapsPerSecond: 3.6,
        places: FLOCK,
      },
      {
        motion: "fall",
        frames: [require("../../../../assets/language-scenes/sky-snow.webp")],
        widthShare: 0.032,
        flapsPerSecond: 0,
        places: FALL,
      },
    ],
  },
  th: {
    landmark: require("../../../../assets/language-scenes/th-landmark.webp"),
    ground: require("../../../../assets/language-scenes/th-ground.webp"),
    vehicle: require("../../../../assets/language-scenes/th-vehicle.webp"),
    vehicleShare: 0.17,
    sky: [
      {
        motion: "rise",
        frames: [require("../../../../assets/language-scenes/sky-lantern-white.webp")],
        widthShare: 0.09,
        flapsPerSecond: 0,
        places: LANTERNS_A,
      },
      {
        motion: "rise",
        frames: [require("../../../../assets/language-scenes/sky-lantern-yellow.webp")],
        widthShare: 0.08,
        flapsPerSecond: 0,
        places: LANTERNS_B,
      },
    ],
  },
  tr: {
    landmark: require("../../../../assets/language-scenes/tr-landmark.webp"),
    ground: require("../../../../assets/language-scenes/tr-ground.webp"),
    vehicle: require("../../../../assets/language-scenes/tr-vehicle.webp"),
    vehicleShare: 0.27,
    sky: [
      {
        motion: "float",
        frames: [require("../../../../assets/language-scenes/sky-balloon-red.webp")],
        widthShare: 0.14,
        flapsPerSecond: 0,
        places: BALLOONS_WIDE,
      },
      {
        motion: "float",
        frames: [require("../../../../assets/language-scenes/sky-balloon-teal.webp")],
        widthShare: 0.14,
        flapsPerSecond: 0,
        places: BALLOON,
      },
      {
        motion: "cross",
        frames: [
          require("../../../../assets/language-scenes/sky-gull-up.webp"),
          require("../../../../assets/language-scenes/sky-gull-down.webp"),
        ],
        widthShare: 0.13,
        flapsPerSecond: 1.8,
        places: PAIR,
      },
    ],
  },
  zh: {
    landmark: require("../../../../assets/language-scenes/zh-landmark.webp"),
    ground: require("../../../../assets/language-scenes/zh-ground.webp"),
    vehicle: require("../../../../assets/language-scenes/zh-vehicle.webp"),
    vehicleShare: 0.38,
    sky: [
      {
        motion: "hover",
        frames: [require("../../../../assets/language-scenes/sky-kite-dragon.webp")],
        widthShare: 0.42,
        flapsPerSecond: 0,
        places: DRAGON,
      },
      {
        motion: "fall",
        frames: [require("../../../../assets/language-scenes/sky-plum.webp")],
        widthShare: 0.028,
        flapsPerSecond: 0,
        places: FALL,
      },
    ],
  },
  "zh-Hant": {
    landmark: require("../../../../assets/language-scenes/zh-hant-landmark.webp"),
    ground: require("../../../../assets/language-scenes/zh-hant-ground.webp"),
    vehicle: require("../../../../assets/language-scenes/zh-hant-vehicle.webp"),
    vehicleShare: 0.38,
    sky: [
      {
        motion: "rise",
        frames: [require("../../../../assets/language-scenes/sky-lantern-red.webp")],
        widthShare: 0.09,
        flapsPerSecond: 0,
        places: LANTERNS_B,
      },
      {
        motion: "cross",
        frames: [
          require("../../../../assets/language-scenes/sky-bluemagpie-up.webp"),
          require("../../../../assets/language-scenes/sky-bluemagpie-down.webp"),
        ],
        widthShare: 0.14,
        flapsPerSecond: 2.6,
        places: PAIR,
      },
    ],
  },
};
