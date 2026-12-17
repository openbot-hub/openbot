import { useMobileWorkspaceSelector } from "@/features/workspace/context/mobile-workspace-context";
import { serverRowState } from "@/features/workspace/model/server-row-state";
import { showsOnline } from "@/features/workspace/model/server-status";

export interface EmailAccess {
  available: boolean;
  online: boolean;
  canManage: boolean;
  suggest: boolean;
  files: boolean;
  templates: boolean;
  drafts: boolean;
  order: boolean;
  sync: boolean;
  bcc: boolean;
  cards: boolean;
}

export function useEmailEntry(serverId: string) {
  return useMobileWorkspaceSelector((workspace) =>
    serverRowState(workspace, serverId, (checks) => checks.canUseEmail(serverId)),
  );
}

export function useEmailAccess(serverId: string): EmailAccess {
  const online = useMobileWorkspaceSelector((workspace) =>
    showsOnline(workspace.servers.find((server) => server.id === serverId)),
  );
  const available = useMobileWorkspaceSelector((workspace) => workspace.canUseEmail(serverId));
  const canManage = useMobileWorkspaceSelector((workspace) => workspace.canManageEmail(serverId));
  const suggest = useMobileWorkspaceSelector((workspace) => workspace.canSuggestEmailReplies(serverId));
  const files = useMobileWorkspaceSelector((workspace) => workspace.canAttachEmailFiles(serverId));
  const templates = useMobileWorkspaceSelector((workspace) => workspace.canUseEmailTemplates(serverId));
  const drafts = useMobileWorkspaceSelector((workspace) => workspace.canUseEmailDrafts(serverId));
  const order = useMobileWorkspaceSelector((workspace) => workspace.canOrderEmail(serverId));
  const sync = useMobileWorkspaceSelector((workspace) => workspace.canFollowEmailSync(serverId));
  const bcc = useMobileWorkspaceSelector((workspace) => workspace.canSendEmailBcc(serverId));
  const cards = useMobileWorkspaceSelector((workspace) => workspace.canUseEmailSignatureCards(serverId));
  return {
    available: online && available,
    online,
    canManage,
    suggest,
    files,
    templates,
    drafts,
    order,
    sync,
    bcc,
    cards,
  };
}
