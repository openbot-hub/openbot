export function createComposerSendGate(holdsClosedField: boolean) {
  let submitted = false;
  let closing = false;
  let closedAfterSend = false;
  return {
    focus() {
      submitted = false;
      closing = false;
      closedAfterSend = false;
    },
    edit() {
      submitted = false;
    },
    allowRetry() {
      submitted = false;
    },
    submit(fieldFocused: boolean): boolean {
      if (submitted) return false;
      submitted = true;
      closing = fieldFocused;
      return true;
    },
    ignoresFieldText(): boolean {
      return closing || closedAfterSend;
    },
    endEditing(): boolean {
      const sentDraft = closing;
      closing = false;
      closedAfterSend = sentDraft && holdsClosedField;
      return sentDraft;
    },
  };
}

const SENT_TEXT_MS = 1_000;

export function createSentTextFilter() {
  let sent = "";
  let shown = "";
  let until = 0;
  return {
    keep(fieldText: string) {
      sent = fieldText;
      shown = fieldText;
      until = Date.now() + SENT_TEXT_MS;
    },
    drop() {
      sent = "";
    },
    strip(fieldText: string): string {
      const left = sent && Date.now() < until && fieldText.length > shown.length && fieldText.startsWith(sent);
      if (!left) {
        sent = "";
        return fieldText;
      }
      shown = fieldText;
      return fieldText.slice(sent.length);
    },
  };
}
