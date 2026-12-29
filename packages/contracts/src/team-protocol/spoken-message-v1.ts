import { isDynamicRecord } from "../runtime-values";
import {
  type AdminDecoder,
  adminRoute,
  boolean,
  fields,
  identifier,
  list,
  nullable,
  type OptionalRouteCodec,
  oneOf,
  string,
} from "./admin-wire";

export const SPOKEN_MESSAGE_CAPABILITY = "spoken-message-v1";
export const INTERRUPTED_REPLY_HEARD_LIMIT = 4_000;

export const SPOKEN_MESSAGE_ROUTES = {
  send: "/v1/spoken-messages/send",
} as const;

const SEND_FIELDS = [
  "agentId",
  "text",
  "voiceRecordingDraftId",
  "clientMessageId",
  "timezone",
  "interruptedReplyHeard",
];

const send: AdminDecoder = (input) => {
  if (!isDynamicRecord(input) || Object.keys(input).some((key) => !SEND_FIELDS.includes(key)))
    throw new Error("Invalid spoken message request.");
  return fields(
    { agentId: identifier, text: string(100_000) },
    {
      voiceRecordingDraftId: identifier,
      clientMessageId: identifier,
      timezone: string(128),
      interruptedReplyHeard: string(INTERRUPTED_REPLY_HEARD_LIMIT),
    },
  )(input);
};
const queuePosition: AdminDecoder = (input) => {
  if (typeof input !== "number" || !Number.isSafeInteger(input) || input < 1)
    throw new Error("Invalid spoken message queue position.");
  return input;
};
const receipt = fields(
  {
    messageId: identifier,
    deliveries: list(
      fields({
        id: identifier,
        recipientAgentId: identifier,
        status: oneOf("queued", "starting", "running", "completed", "failed", "interrupted", "cancelled"),
        position: nullable(queuePosition),
      }),
      100,
    ),
  },
  { takesInterruptedReply: boolean },
);

export function takesInterruptedReply(value: unknown): boolean {
  return isDynamicRecord(value) && value.takesInterruptedReply === true;
}

export const SPOKEN_MESSAGE_CODECS: ReadonlyMap<string, OptionalRouteCodec> = new Map([
  [SPOKEN_MESSAGE_ROUTES.send, adminRoute(send, receipt)],
]);
