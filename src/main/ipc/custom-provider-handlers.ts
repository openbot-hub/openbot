import { Effect } from "effect";
import { runCauseEffect } from "../../backend/effect-boundary";
import type { CustomProviderChanges } from "../custom-provider-changes";
import {
  parseCustomProviderUsageTarget,
  parseDeleteCustomProvider,
  parseRemoveUnreadableCustomProvider,
  parseSaveCustomProvider,
  parseSaveCustomProviderUsage,
  parseTestCustomProviderUsage,
  parseUpdateCustomProvider,
} from "./custom-provider-inputs";
import { handler, type IpcGroupHandlers, payloadHandler } from "./define-ipc-group";

export function customProviderIpcHandlers(changes: CustomProviderChanges): Pick<IpcGroupHandlers, "customProviders"> {
  return {
    customProviders: {
      list: handler(() => changes.list()),
      save: payloadHandler(parseSaveCustomProvider, (input) => runCauseEffect(changes.save(input))),
      delete: payloadHandler(parseDeleteCustomProvider, ({ id }) => runCauseEffect(changes.remove(id))),
      update: payloadHandler(parseUpdateCustomProvider, (input) => runCauseEffect(changes.update(input))),
      listUnreadable: handler(() => changes.listUnreadable()),
      removeUnreadable: payloadHandler(parseRemoveUnreadableCustomProvider, ({ key }) =>
        runCauseEffect(changes.removeUnreadable(key)),
      ),
      saveUsage: payloadHandler(parseSaveCustomProviderUsage, (input) => runCauseEffect(changes.saveUsage(input))),
      removeUsage: payloadHandler(parseCustomProviderUsageTarget, ({ id }) => runCauseEffect(changes.removeUsage(id))),
      testUsage: payloadHandler(parseTestCustomProviderUsage, (input) => runCauseEffect(changes.testUsage(input))),
      refreshUsage: payloadHandler(parseCustomProviderUsageTarget, ({ id }) =>
        Effect.runPromise(changes.refreshUsage(id)),
      ),
    },
  };
}
