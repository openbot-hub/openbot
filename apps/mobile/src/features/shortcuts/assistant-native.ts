import { type NativeModule, requireOptionalNativeModule } from "expo";
import { pendingNavigation } from "@/shared/lib/pending-navigation";

export interface AssistantRequest {
  gesture: string;
}

declare class AssistantModule extends NativeModule<{
  onAssistantOpen: (request: AssistantRequest) => void;
}> {
  readonly supported: boolean;
  status(): "active" | "selected" | "other";
  openSettings(): Promise<boolean>;
  takeGesture(id: string): boolean;
}

const native = requireOptionalNativeModule<AssistantModule>("OpenBotAssistant");
export const assistant = native?.supported ? native : null;
export const assistantNavigation = pendingNavigation<AssistantRequest>();

export function installAssistant(): void {
  assistant?.addListener("onAssistantOpen", assistantNavigation.receive);
}
