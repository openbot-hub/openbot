import { TextProvider } from "@openbot/ui/text";
import { render } from "@solidjs/web";
import { ChannelScreen } from "../ChannelScreen";
import { ChatScreen } from "../ChatScreen";
import type { ChatScrollView } from "./chat-scroll-e2e-scene";
import { LoadWorkspace } from "./story-frame";
import { channelMessage, MEMBER_ID, message, STORY_CHANNEL } from "./story-server";

const WINDOW_SIZE = 50;
const view: ChatScrollView = location.hash === "#channel" ? "channel" : "chat";
let sequence = 0;
let revision = 1;

function chatRow(own: boolean, text: string) {
  sequence += 1;
  return message(`message-${sequence}`, own ? "user" : "assistant", text);
}

function channelRow(own: boolean, text: string) {
  sequence += 1;
  return channelMessage(
    sequence,
    own ? { kind: "member", id: MEMBER_ID, name: "You" } : { kind: "agent", id: "chief", name: "Chief" },
    text,
  );
}

function fullWindow<Row>(row: (own: boolean, text: string) => Row): Row[] {
  return Array.from({ length: WINDOW_SIZE }, (_, index) =>
    index % 2 === 0
      ? row(true, `Question ${index}`)
      : row(false, "This is a line of a message that has some words in it. ".repeat(1 + (index % 7))),
  );
}

const chats = { chief: fullWindow(chatRow), launch: fullWindow(chatRow) };
const channelMessages = fullWindow(channelRow);
const root = document.createElement("div");
document.body.append(root);

render(
  () => (
    <TextProvider locale="en" formatLocale="en">
      <main class="ext-app" style={{ height: "100vh" }}>
        <LoadWorkspace
          options={{ chats, channels: [STORY_CHANNEL], channelMessages }}
          setup={(workspace) => {
            if (view === "channel") workspace.openChannel(STORY_CHANNEL.id);
            else workspace.openChat("chief", null);
            window.chatScroll = {
              addMessage: async (own, text) => {
                if (view === "channel") {
                  channelMessages.push(channelRow(own, text));
                  channelMessages.shift();
                  await workspace.reloadChannel();
                  return;
                }
                chats.chief.push(chatRow(own, text));
                chats.chief.shift();
                await workspace.reloadChat();
              },
              streamText: (messageId, delta) => {
                revision += 1;
                workspace.handleEvent({
                  type: "conversation-delta",
                  agentId: "chief",
                  threadId: "thread-chief",
                  turnId: "turn-story",
                  messageId,
                  delta,
                  createdAt: new Date().toISOString(),
                  revision,
                });
              },
              openChat: (agentId) => workspace.openChat(agentId, null),
            };
          }}
        >
          {(workspace) =>
            view === "channel" ? (
              <ChannelScreen workspace={workspace} onBack={() => undefined} onOpenAgent={() => undefined} />
            ) : (
              <ChatScreen
                workspace={workspace}
                onBack={() => undefined}
                onOpen={() => undefined}
                onOpenSettings={() => undefined}
              />
            )
          }
        </LoadWorkspace>
      </main>
    </TextProvider>
  ),
  root,
);
