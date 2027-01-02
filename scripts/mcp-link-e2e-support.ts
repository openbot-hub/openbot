import type { OpenBotMcpOptions } from "../src/main/openbot-mcp-tools";

function refused(): never {
  throw new Error("This check must not call this operation.");
}

export const refusingMcpHost = {
  agents: {
    listAgents: () => [],
    listQueue: refused,
    isDeletingAgent: refused,
    startTask: refused,
    sendMessage: refused,
    providerUnavailable: refused,
    failureReasons: refused,
    stopTask: refused,
    closeTask: refused,
    reopenTask: refused,
    archiveAfterFailedSend: refused,
    taskWaitsForPerson: refused,
    listMessageThreads: refused,
    messageThread: refused,
    on: refused,
    off: refused,
  },
  mailbox: {
    getDelivery: refused,
    deliveryForKey: refused,
    taskIdForDelivery: refused,
    taskSender: refused,
    senderMember: refused,
    deliveriesForMember: refused,
    prepareImportedAttachments: refused,
    discardDraft: refused,
    resolveAttachment: refused,
  },
  turnAnswer: refused,
} satisfies Partial<OpenBotMcpOptions>;
