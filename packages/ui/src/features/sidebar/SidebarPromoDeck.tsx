import { Button } from "@openbot/ui";
import type { JSX } from "@solidjs/web";
import { createMemo, createSignal, For, Show, untrack } from "solid-js";

export interface SidebarPromoCard {
  id: string;
  label: string;
  content: () => JSX.Element;
}

export function SidebarPromoDeck(props: { cards: readonly SidebarPromoCard[] }) {
  const [chosenId, setChosenId] = createSignal<string | null>(null);
  const active = createMemo(() => props.cards.find((card) => card.id === chosenId()) ?? props.cards[0]);
  const activeId = createMemo(() => active()?.id);
  const renderCard = (id: string) => untrack(() => props.cards.find((card) => card.id === id) ?? active())?.content();

  return (
    <Show when={activeId()}>
      <div class="sidebar-promo-deck">
        <Show when={activeId()} keyed>
          {(shownId) => <div class="sidebar-promo-deck-card">{renderCard(shownId)}</div>}
        </Show>
        <Show when={props.cards.length > 1}>
          <div class="sidebar-promo-deck-dots">
            <For each={props.cards} keyed={(entry) => entry.id}>
              {(entry) => {
                const ariaCurrent = () => (entry().id === activeId() ? "true" : undefined);
                return (
                  <Button
                    type="button"
                    variant="ghost"
                    class="sidebar-promo-deck-dot"
                    aria-label={entry().label}
                    aria-current={ariaCurrent()}
                    data-cuelume-tap="navigate"
                    onClick={() => setChosenId(entry().id)}
                  />
                );
              }}
            </For>
          </div>
        </Show>
      </div>
    </Show>
  );
}
