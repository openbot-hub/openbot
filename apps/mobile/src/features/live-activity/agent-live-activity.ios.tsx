import type { AgentLiveActivityLoader } from "./agent-live-activity.types";

// Live Activities need ActivityKit (iOS 16.1+), so they are unavailable on the iOS 15 target.
export const agentLiveActivity: AgentLiveActivityLoader = () => null;
