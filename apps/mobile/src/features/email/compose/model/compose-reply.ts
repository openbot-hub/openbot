import {
  canSendFromEmailAddress,
  EMAIL_LIMITS,
  type EmailAccount,
  type EmailMessage,
  type EmailMessageRef,
  type EmailOwner,
  type EmailPerson,
  emailDomainOf,
  isEmailAddress,
  ownsEmailAddress,
} from "@openbot/contracts/ipc";

const REPLY_PREFIX = /^re:\s/iu;

export function replySubject(subject: string): string {
  return REPLY_PREFIX.test(subject) ? subject : `Re: ${subject}`;
}

export function addressesOf(account: { address: string; aliases: readonly string[] }): string[] {
  return [account.address, ...account.aliases];
}

export function sentMessages(messages: readonly EmailMessage[]): EmailMessage[] {
  return messages.filter((message) => message.draft !== true);
}

export function newestDraft(messages: readonly EmailMessage[]): EmailMessage | undefined {
  return messages.findLast((message) => message.draft === true);
}

export function editableDraft(message: EmailMessage | undefined): EmailMessage | undefined {
  return message && message.attachments.length === 0 && !message.truncated ? message : undefined;
}

export function plainRef(ref: EmailMessageRef): EmailMessageRef {
  return { folderPath: ref.folderPath, uid: ref.uid };
}

export interface ReplyTarget {
  to: string;
  subject: string;
  replyTo: EmailMessageRef | null;
}

export function replyTarget(messages: readonly EmailMessage[]): ReplyTarget {
  const incoming = messages.findLast((message) => !message.outgoing);
  const last = messages.at(-1);
  const person: EmailPerson | undefined = incoming?.from ?? last?.to[0] ?? last?.from;
  return {
    to: person?.address ?? "",
    subject: replySubject(last?.subject ?? ""),
    replyTo: last ? plainRef(last.ref) : null,
  };
}

export function replyAllAddresses(
  account: EmailOwner,
  messages: readonly EmailMessage[],
  skip: readonly string[],
): string[] {
  const source = messages.findLast((message) => !message.outgoing) ?? messages.at(-1);
  if (!source) return [];
  const seen = new Set(skip.map((address) => address.trim().toLowerCase()));
  const addresses: string[] = [];
  for (const person of [...source.to, ...source.cc]) {
    const key = person.address.trim().toLowerCase();
    if (seen.has(key) || !isEmailAddress(key) || ownsEmailAddress(account, key)) continue;
    seen.add(key);
    addresses.push(person.address.trim());
  }
  return addresses.slice(0, EMAIL_LIMITS.recipients);
}

function ownAddressIn(
  account: EmailOwner,
  people: readonly EmailPerson[],
  owns: (owner: EmailOwner, address: string) => boolean,
): string | undefined {
  const person = people.find((candidate) => owns(account, candidate.address));
  if (!person) return undefined;
  const key = person.address.toLowerCase();
  return addressesOf(account).find((address) => address.toLowerCase() === key) ?? person.address;
}

function replyFromWith(
  account: EmailOwner,
  messages: readonly EmailMessage[],
  owns: (owner: EmailOwner, address: string) => boolean,
): string | undefined {
  for (const message of [...messages].reverse()) {
    const people = message.outgoing ? [message.from] : [...message.to, ...message.cc];
    const match = ownAddressIn(account, people, owns);
    if (match) return match;
  }
  return undefined;
}

export function replyFrom(account: EmailOwner, messages: readonly EmailMessage[]): string {
  return (
    replyFromWith(account, messages, ownsEmailAddress) ??
    replyFromWith(account, messages, canSendFromEmailAddress) ??
    account.address
  );
}

export function sendableFrom(account: EmailAccount | undefined, address: string): string {
  if (!account) return address;
  return canSendFromEmailAddress(account, address) ? address : account.address;
}

export function senderAccount(accounts: readonly EmailAccount[], address: string): EmailAccount | undefined {
  return (
    accounts.find((account) => ownsEmailAddress(account, address)) ??
    accounts.find((account) => canSendFromEmailAddress(account, address))
  );
}

export function otherAddress(account: EmailAccount, typed: string): string {
  const trimmed = typed.trim();
  if (trimmed === "") return "";
  return trimmed.includes("@") ? trimmed : `${trimmed}@${emailDomainOf(account.address)}`;
}
