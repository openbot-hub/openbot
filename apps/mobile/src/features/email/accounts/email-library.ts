import {
  EMAIL_EMPTY_TEMPLATE_LIBRARY,
  EMAIL_TEMPLATE_LIMITS,
  type EmailSignature,
  type EmailTemplate,
  type EmailTemplateLibrary,
} from "@openbot/contracts/ipc";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "heroui-native";
import { useCallback } from "react";
import { useQueryScope } from "@/features/auth/context/mobile-session-context";
import { queryKeys } from "@/features/workspace/model/query-keys";

type LibraryChange = (library: EmailTemplateLibrary) => EmailTemplateLibrary;

export function useEmailLibraryCache(serverId: string): (change: LibraryChange) => void {
  const queryClient = useQueryClient();
  const queryScope = useQueryScope();
  return useCallback(
    (change: LibraryChange) => {
      queryClient.setQueryData<EmailTemplateLibrary>(queryKeys.emailTemplates(queryScope, serverId), (stored) =>
        change(stored ?? EMAIL_EMPTY_TEMPLATE_LIBRARY),
      );
    },
    [queryClient, queryScope, serverId],
  );
}

export function useEmailToast() {
  const { toast } = useToast();
  return useCallback(
    (label: string, options: { description?: string; variant?: "success" | "default" } = {}) => {
      toast.show({ variant: options.variant ?? "success", label, description: options.description });
    },
    [toast],
  );
}

export function withTemplate(template: EmailTemplate): LibraryChange {
  return (library) => {
    const known = library.templates.some((entry) => entry.id === template.id);
    return {
      ...library,
      templates: known
        ? library.templates.map((entry) => (entry.id === template.id ? template : entry))
        : [...library.templates, template],
    };
  };
}

export function withoutTemplate(id: string): LibraryChange {
  return (library) => ({ ...library, templates: library.templates.filter((entry) => entry.id !== id) });
}

export function withSignature(signature: EmailSignature): LibraryChange {
  return (library) => {
    const known = library.signatures.some((entry) => entry.id === signature.id);
    return {
      ...library,
      signatures: known
        ? library.signatures.map((entry) => (entry.id === signature.id ? signature : entry))
        : [...library.signatures, signature],
    };
  };
}

export function withoutSignature(id: string): LibraryChange {
  return (library) => ({
    ...library,
    signatures: library.signatures.filter((entry) => entry.id !== id),
    defaults: library.defaults.filter((entry) => entry.signatureId !== id),
  });
}

export function withDefaultSignature(accountId: string, signatureId: string | null): LibraryChange {
  return (library) => {
    const others = library.defaults.filter((entry) => entry.accountId !== accountId);
    return { ...library, defaults: signatureId === null ? others : [...others, { accountId, signatureId }] };
  };
}

export function defaultSignatureId(library: EmailTemplateLibrary, accountId: string): string | null {
  const id = library.defaults.find((entry) => entry.accountId === accountId)?.signatureId ?? null;
  return library.signatures.some((signature) => signature.id === id) ? id : null;
}

export function limitName(name: string): string {
  return name.slice(0, EMAIL_TEMPLATE_LIMITS.name);
}
