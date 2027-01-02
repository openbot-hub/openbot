import type { UiAction, UiConfirmBlock, UiConfirmField } from "@openbot/contracts/ui-blocks";
import type { TranslatedLocale } from "./locale";
import { createTranslate, createTranslatorCache, type Translate } from "./message";
import { source as en } from "./messages/en/source";
import { sourceTranslation } from "./source-catalogs";
import { createSourceLocalizer } from "./source-matcher";
import { isPoolSignInText, type SourceMessages, sourceText, sourceTextValues } from "./source-text";

export type { TranslatedLocale } from "./locale";

const localize = createSourceLocalizer(sourceTranslation);

export function localizeSourceText(text: string, locale: TranslatedLocale): string {
  return withLocalResetTime(localize(text, locale), text, locale);
}

const UTC_MINUTE = /\b(\d{4}-\d\d-\d\d) (\d\d:\d\d) UTC\b/gu;
const RESET_TIME: Intl.DateTimeFormatOptions = {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZoneName: "short",
};

function withLocalResetTime(localized: string, text: string, locale: TranslatedLocale): string {
  if (!localized.includes(" UTC") || !isPoolSignInText(text)) return localized;
  return localized.replace(UTC_MINUTE, (_match, day: string, minute: string) =>
    new Date(`${day}T${minute}:00Z`).toLocaleString(locale, RESET_TIME),
  );
}

export function* fixedErrorTexts(locale: TranslatedLocale) {
  const messages = sourceTranslation(locale);
  if (!messages) return;
  for (const [key, text] of Object.entries(messages)) {
    if (key.startsWith("error.") && typeof text === "string" && !text.includes("{")) yield text;
  }
}

export const sourceTranslateFor: (locale: TranslatedLocale) => Translate<SourceMessages> = createTranslatorCache(
  en,
  sourceTranslation,
);

export function sourceTranslateOnce(locale: TranslatedLocale): Translate<SourceMessages> {
  return createTranslate({ source: en, translation: sourceTranslation(locale), locale });
}

const GMAIL_SEND_TITLE_KEYS = [
  "status.agent.gmailSend.title",
  "status.agent.gmailSend.automaticTitle",
] as const satisfies readonly (keyof SourceMessages)[];

const GMAIL_SEND_FIELD_KEYS = [
  "status.agent.gmailSend.from",
  "status.agent.gmailSend.to",
  "status.agent.gmailSend.cc",
  "status.agent.gmailSend.bcc",
  "status.agent.gmailSend.subject",
  "status.agent.gmailSend.attachments",
  "status.agent.emailSend.signature",
  "status.agent.emailSend.original",
] as const satisfies readonly (keyof SourceMessages)[];

type GmailSendTitleKey = (typeof GMAIL_SEND_TITLE_KEYS)[number];
type GmailSendFieldKey = (typeof GMAIL_SEND_FIELD_KEYS)[number];
type GmailSendValueKey =
  | "status.agent.gmailSend.noSubject"
  | "status.agent.emailSend.noSignature"
  | "status.agent.emailSend.signatureUnread"
  | "status.agent.emailSend.originalNewPeople"
  | "status.agent.emailSend.originalTooLong";
type GmailSendActionKey =
  | "status.agent.gmailSend.send"
  | "status.agent.gmailSend.sendAlways"
  | "status.agent.gmailSend.cancel";

const GMAIL_SEND_FIELD_VALUE_KEYS: Partial<Record<GmailSendFieldKey, readonly GmailSendValueKey[]>> = {
  "status.agent.gmailSend.subject": ["status.agent.gmailSend.noSubject"],
  "status.agent.emailSend.signature": ["status.agent.emailSend.noSignature", "status.agent.emailSend.signatureUnread"],
  "status.agent.emailSend.original": [
    "status.agent.emailSend.originalNewPeople",
    "status.agent.emailSend.originalTooLong",
  ],
};

const GMAIL_SEND_ACTION_KEYS: ReadonlyMap<string, GmailSendActionKey> = new Map([
  ["send", "status.agent.gmailSend.send"],
  ["send-always", "status.agent.gmailSend.sendAlways"],
  ["cancel", "status.agent.gmailSend.cancel"],
]);

function gmailSendTitleKey(title: string): GmailSendTitleKey | undefined {
  return GMAIL_SEND_TITLE_KEYS.find((key) => sourceText(key) === title);
}

function gmailSendFieldKey(field: UiConfirmField): GmailSendFieldKey | undefined {
  if ("select" in field) return undefined;
  return GMAIL_SEND_FIELD_KEYS.find((key) => sourceText(key) === field.label);
}

function gmailSendValueKey(fieldKey: GmailSendFieldKey | undefined, value: string): GmailSendValueKey | undefined {
  if (!fieldKey) return undefined;
  return GMAIL_SEND_FIELD_VALUE_KEYS[fieldKey]?.find((key) => sourceText(key) === value);
}

function gmailSendActionKey(action: UiAction): GmailSendActionKey | undefined {
  const key = GMAIL_SEND_ACTION_KEYS.get(action.id);
  return key && sourceText(key) === action.label ? key : undefined;
}

function isGmailSendCard(spec: UiConfirmBlock): boolean {
  const actionIds = new Set(spec.actions.map((action) => action.id));
  return (
    gmailSendTitleKey(spec.title) !== undefined &&
    spec.actions.length >= 2 &&
    actionIds.size === spec.actions.length &&
    actionIds.has("send") &&
    actionIds.has("cancel") &&
    spec.actions.every((action) => gmailSendActionKey(action) !== undefined) &&
    (spec.fields ?? []).every((field) => gmailSendFieldKey(field) !== undefined)
  );
}

const ARCHIVE_THREADS_TITLE_KEY = "status.agent.archiveThreads.title";

const ARCHIVE_THREADS_ACTION_KEYS = {
  archive: "status.agent.archiveThreads.archive",
  cancel: "status.provider.confirmCancel",
} as const satisfies Record<string, keyof SourceMessages>;

export function localizeHostCard(spec: UiConfirmBlock, locale: TranslatedLocale): UiConfirmBlock {
  if (locale === "en" || !sourceTextValues(spec.title, ARCHIVE_THREADS_TITLE_KEY))
    return localizeGmailSendCard(spec, locale);
  const translate = sourceTranslateFor(locale);
  return {
    ...spec,
    title: localizeSourceText(spec.title, locale),
    actions: spec.actions.map((action) => {
      const key =
        action.id === "archive" || action.id === "cancel" ? ARCHIVE_THREADS_ACTION_KEYS[action.id] : undefined;
      return key && sourceText(key) === action.label ? { ...action, label: translate(key) } : action;
    }),
  };
}

function localizeGmailSendCard(spec: UiConfirmBlock, locale: TranslatedLocale): UiConfirmBlock {
  if (locale === "en" || !isGmailSendCard(spec)) return spec;
  const translate = sourceTranslateFor(locale);
  const titleKey = gmailSendTitleKey(spec.title);
  const localizeValue = (field: UiConfirmField) => {
    if ("select" in field) return field;
    const labelKey = gmailSendFieldKey(field);
    const valueKey = gmailSendValueKey(labelKey, field.value);
    return {
      ...field,
      label: labelKey ? translate(labelKey) : field.label,
      value: valueKey ? translate(valueKey) : field.value,
    };
  };
  return {
    ...spec,
    title: titleKey ? translate(titleKey) : spec.title,
    ...(spec.fields ? { fields: spec.fields.map(localizeValue) } : {}),
    actions: spec.actions.map((action) => {
      const key = gmailSendActionKey(action);
      return { ...action, label: key ? translate(key) : action.label };
    }),
  };
}
