import { createSignal, flush } from "solid-js";
import { sweepTheme } from "../../theme-sweep";

const SERVER_SWEEP_TYPE = "server-sweep";
const SERVER_SWEEP_MS = 900;
const SERVER_READY_LIMIT_MS = 700;

const [waveRunning, setWaveRunning] = createSignal(false);

export function serverWaveRunning(): boolean {
  return waveRunning();
}

export function sweepToServer<Result>(open: () => Promise<Result>, ready: () => boolean): Promise<Result> {
  return new Promise((resolve, reject) => {
    sweepTheme(
      () => {
        open().then(resolve, reject);
        flush();
      },
      SERVER_SWEEP_MS,
      { type: SERVER_SWEEP_TYPE, ready, limitMs: SERVER_READY_LIMIT_MS, onWave: setWaveRunning },
    );
  });
}
