import { messages as common } from "./common";
import { messages as followUps } from "./followUps";
import { messages as format } from "./format";
import { messages as language } from "./language";
import { messages as usageReadout } from "./usageReadout";

export const shared = {
  ...common,
  ...followUps,
  ...format,
  ...language,
  ...usageReadout,
} as const;
