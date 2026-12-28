export interface DownloadLimit {
  <T>(task: () => Promise<T>, key?: string): Promise<T>;
  startNow(key: string): void;
}

interface WaitingDownload {
  key: string | undefined;
  start: () => void;
}

export function createDownloadLimit(limit: number, newestFirst = false): DownloadLimit {
  let active = 0;
  let waiting: WaitingDownload[] = [];
  async function run<T>(task: () => Promise<T>, key?: string): Promise<T> {
    if (active < limit) active += 1;
    else await new Promise<void>((start) => waiting.push({ key, start }));
    try {
      return await task();
    } finally {
      active -= 1;
      const next = active < limit ? (newestFirst ? waiting.pop() : waiting.shift()) : undefined;
      if (next) begin(next);
    }
  }
  function begin(download: WaitingDownload) {
    active += 1;
    download.start();
  }
  function startNow(key: string) {
    const wanted = waiting.filter((download) => download.key === key);
    waiting = waiting.filter((download) => download.key !== key);
    for (const download of wanted) begin(download);
  }
  return Object.assign(run, { startNow });
}
