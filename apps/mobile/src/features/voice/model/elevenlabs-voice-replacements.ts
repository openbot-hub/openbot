import type { ElevenLabsVoice } from "./voice-settings";

const REPLACEMENTS: Readonly<Record<string, ElevenLabsVoice>> = {
  CwhRBWXzGAHq8TQ4Fs17: { id: "gOupLcAkjEnguROwi4oS", name: "Darian" },
  EXAVITQu4vr4xnSDxMaL: { id: "OZ0L6eISlOejga3XjDFt", name: "Talia" },
  FGY2WhTYpPnrIDTdsKH5: { id: "WQP7cQUF5aAS6Axh5yaa", name: "Elara" },
  IKne3meq5aSn9XLyUdCD: { id: "jSuBIjxMKhqIfb0wCK1F", name: "Baxter" },
  JBFqnCBsd6RMkjVDRZzb: { id: "6WwXjDDEMyNmFG95zycZ", name: "Eldrin" },
  N2lVS1w4EtoT3dr4eOWO: { id: "fs2OqxduwXgp9foh2xjK", name: "Callum" },
  SAz9YHcvj6GT2YYXdXww: { id: "dvbL7qkNGZY1IqPGZAjM", name: "Elowen" },
  SOYHLrjzK2X1ezoPC6cr: { id: "10NkTYmU7tSz3Kkl3Lex", name: "Kaelen" },
  TX3LPaxmHKxFdv7VOQHJ: { id: "ktkP7Nsj67dw2zcplQYt", name: "Lawrence" },
  Xb7hH8MSUJpSbSDYk0k2: { id: "BFd5oBc2DDna33pSi4Gf", name: "Alicia" },
  XrExE9yKIg1WjnnlVkGX: { id: "QtY3JBOUKEB5xzrRfOKc", name: "Maisie" },
  bIHbv24MWmeRgasZH58o: { id: "7QN34D2r3hCNwbOYIeK0", name: "Warren" },
  cgSgspJ2msm6clMCkdW9: { id: "g7LVvkPWALzPxOQbF6OE", name: "Jade" },
  cjVigY5qzO86Huf0OWal: { id: "l7kNoIfnJKPg7779LI2t", name: "Eddie" },
  iP95p4xoKVk53GoZ742B: { id: "AaOhDHYJ1XLZk74lXhdE", name: "Caleb" },
  nPczCjzI2devNBz1zQrb: { id: "8dEUmyPMdDdK91vboYih", name: "Sawyer" },
  onwK4e9ZLuTAKqWW03F9: { id: "fnYMz3F5gMEDGMWcH1ex", name: "Finley" },
  pFZP5JQG7iQjIQuC4Bku: { id: "22N9cF8z0o7y23njdyaY", name: "Florence" },
  pqHfZKP75CvOlQylNhV4: { id: "FrS6cKLB1wg4WYgPa9GW", name: "Wyatt" },
};

export function currentElevenLabsVoice(voice: ElevenLabsVoice): ElevenLabsVoice {
  return Object.hasOwn(REPLACEMENTS, voice.id) ? (REPLACEMENTS[voice.id] ?? voice) : voice;
}

export function isReplacementElevenLabsVoice(id: string): boolean {
  return Object.values(REPLACEMENTS).some((voice) => voice.id === id);
}
