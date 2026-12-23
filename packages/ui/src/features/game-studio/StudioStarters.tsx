import type { StudioStarterApp } from "@openbot/contracts/game-studio";
import { Button, Play } from "@openbot/ui";
import { createSignal, For, Show } from "solid-js";
import { useText } from "../../text";
import farm from "./starter-farm.webp";
import farmMotion from "./starter-farm-motion.webp";
import fox from "./starter-fox.webp";
import foxMotion from "./starter-fox-motion.webp";
import racer from "./starter-racer.webp";
import racerMotion from "./starter-racer-motion.webp";
import rocket from "./starter-rocket.webp";
import rocketMotion from "./starter-rocket-motion.webp";
import { STARTER_APPS, STARTERS } from "./starters";

const PICTURES: Readonly<Record<StudioStarterApp, { still: string; motion: string }>> = {
  fox: { still: fox, motion: foxMotion },
  racer: { still: racer, motion: racerMotion },
  rocket: { still: rocket, motion: rocketMotion },
  farm: { still: farm, motion: farmMotion },
};

interface StudioStartersProps {
  disabled: boolean;
  onOpen: (app: StudioStarterApp) => void;
}

function StarterCard(props: StudioStartersProps & { app: StudioStarterApp }) {
  const { t } = useText();
  const [moving, setMoving] = createSignal(false);
  return (
    <Button
      type="button"
      variant="ghost"
      class="studio-starter"
      disabled={props.disabled}
      onClick={() => props.onOpen(props.app)}
      onPointerEnter={() => setMoving(true)}
      onPointerLeave={() => setMoving(false)}
      onFocus={() => setMoving(true)}
      onBlur={() => setMoving(false)}
    >
      <span class="studio-scene">
        <img src={PICTURES[props.app].still} alt="" draggable={false} />
        <Show when={moving()}>
          <img class="studio-scene-motion" src={PICTURES[props.app].motion} alt="" draggable={false} />
        </Show>
        <span class="studio-scene-play">
          <Play aria-hidden="true" />
        </span>
      </span>
      <span class="studio-starter-name">{t(STARTERS[props.app].name)}</span>
    </Button>
  );
}

export function StudioStarters(props: StudioStartersProps) {
  return (
    <div class="studio-starters">
      <For each={STARTER_APPS}>
        {(app) => <StarterCard app={app} disabled={props.disabled} onOpen={props.onOpen} />}
      </For>
    </div>
  );
}
