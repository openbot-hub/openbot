import {
  type AgentModelChoice,
  type AgentSummary,
  MODEL_SWITCH_ITEM_TYPE_PREFIX,
  MODEL_SWITCH_ITEM_TYPES,
} from "@openbot/contracts/ipc";
import { sourceText } from "@openbot/i18n/source";
import { databaseRow } from "../database/database-rows";
import { cachedStatement } from "../database/statement-cache";
import type { OpenBotDatabase } from "../openbot-database";
import { AgentSettingsRefused } from "./agent-settings-refused";
import { LaneModels, type LaneModelsOptions } from "./lane-models";

export type ThreadSwitchCause = "usage-limit" | "provider-error";

export interface ThreadModelMove {
  wanted: AgentModelChoice;
  returnsAfter: ThreadSwitchCause | null;
}

export class ThreadModels extends LaneModels {
  readonly #threadDatabase: OpenBotDatabase;

  constructor(options: LaneModelsOptions) {
    super(options, {
      models: "agent_thread_models",
      lanes: "projection_agent_threads",
      key: "thread_id",
      openLanes: "lane.archived_at IS NULL",
      gone: () => sourceText("error.backend.threadNotFound"),
      error: AgentSettingsRefused,
    });
    this.#threadDatabase = options.database;
  }

  leavesAgent(agent: AgentSummary, threadId: string): boolean {
    return this.lastRanOwnModel(agent, threadId) || this.choice(threadId) !== null;
  }

  override lastRunAgent(agent: AgentSummary, threadId: string, sessionThreadId: string | null): AgentSummary {
    return this.leavesAgent(agent, threadId) ? super.lastRunAgent(agent, threadId, sessionThreadId) : agent;
  }

  move(
    agent: AgentSummary,
    threadId: string,
    previous: AgentModelChoice | null,
    run: AgentModelChoice,
  ): ThreadModelMove | null {
    const wanted = this.wantedModel(agent, threadId);
    if (!wanted) return null;
    const switched = this.#notedSwitch(threadId);
    if (sameModel(wanted, run)) return switched && { wanted, returnsAfter: switched };
    return switched && previous && sameModel(previous, run) ? null : { wanted, returnsAfter: null };
  }

  #notedSwitch(threadId: string): ThreadSwitchCause | null {
    const row = databaseRow(
      cachedStatement(
        this.#threadDatabase.connection,
        `SELECT message.item_type FROM agent_thread_models AS model
         JOIN projection_thread_messages AS message
           ON message.thread_id = model.thread_id AND message.created_at >= model.updated_at
         WHERE model.thread_id = ? AND substr(message.item_type, 1, ?) = ?
         ORDER BY message.created_at DESC, message.ordinal DESC LIMIT 1`,
      ).get(threadId, MODEL_SWITCH_ITEM_TYPE_PREFIX.length, MODEL_SWITCH_ITEM_TYPE_PREFIX),
    );
    if (row?.item_type === MODEL_SWITCH_ITEM_TYPES["usage-limit"]) return "usage-limit";
    return row?.item_type === MODEL_SWITCH_ITEM_TYPES["provider-error"] ? "provider-error" : null;
  }
}

function sameModel(left: AgentModelChoice, right: AgentModelChoice): boolean {
  return left.provider === right.provider && left.model === right.model;
}
