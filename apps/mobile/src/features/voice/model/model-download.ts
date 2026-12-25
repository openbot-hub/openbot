import type { SpeechModelFile } from "@openbot/contracts/speech-models";
import { Directory, type DownloadProgress, File } from "expo-file-system";
import { addNetworkStateListener, getNetworkStateAsync, type NetworkState, NetworkStateType } from "expo-network";
import { Platform } from "react-native";
import { create } from "zustand";
import { speechNative } from "./speech-native";

async function transferFile(
  url: string,
  destination: File,
  signal: AbortSignal,
  onBytesWritten: (bytesWritten: number) => void,
): Promise<void> {
  const onProgress = ({ bytesWritten }: DownloadProgress) => onBytesWritten(Number(bytesWritten));
  if (Platform.OS === "ios")
    await File.createDownloadTask(url, destination, { sessionType: "background", signal, onProgress }).downloadAsync();
  else await File.downloadFileAsync(url, destination, { idempotent: true, signal, onProgress });
}

async function isCurrent(file: File, item: SpeechModelFile): Promise<boolean> {
  return file.exists && file.size === item.bytes && (await file.digest("SHA-256")) === item.sha256;
}

const onWifi = (network: NetworkState) => network.type === NetworkStateType.WIFI;

type ModelPhase = "unknown" | "missing" | "downloading" | "ready" | "error";

export interface ModelState {
  phase: ModelPhase;
  progress: number;
  failure: "download" | "verify" | null;
}

export function createModelDownload(options: {
  directory: string;
  files: readonly SpeechModelFile[];
  unload: () => Promise<void>;
}) {
  const bytes = options.files.reduce((total, file) => total + file.bytes, 0);
  const useModel = create<ModelState>(() => ({ phase: "unknown", progress: 0, failure: null }));
  let download: AbortController | null = null;
  let triedToReplace = false;

  function modelDirectory(): Directory | null {
    return speechNative ? new Directory(speechNative.modelRoot(), options.directory) : null;
  }

  const markerOf = (directory: Directory) => new File(directory, ".verified");
  const partialOf = (directory: Directory, item: SpeechModelFile) => new File(directory, `${item.name}.download`);

  function discardPartials(directory: Directory): void {
    for (const item of options.files) {
      const partial = partialOf(directory, item);
      if (partial.exists) partial.delete();
    }
  }

  function cancel(): void {
    download?.abort();
  }

  function check(): void {
    const directory = modelDirectory();
    const ready =
      directory !== null &&
      markerOf(directory).exists &&
      options.files.every((file) => new File(directory, file.name).exists);
    if (useModel.getState().phase !== "downloading")
      useModel.setState({ phase: ready ? "ready" : "missing", progress: ready ? 1 : 0 });
  }

  return {
    bytes,
    useModel,

    uri(): string | null {
      return useModel.getState().phase === "ready" ? (modelDirectory()?.uri ?? null) : null;
    },

    check,

    async replaceOldFiles(): Promise<void> {
      const directory = modelDirectory();
      if (triedToReplace || download || !directory || useModel.getState().phase !== "ready") return;
      if (options.files.every((item) => new File(directory, item.name).size === item.bytes)) return;
      const controller = new AbortController();
      download = controller;
      const replacements: SpeechModelFile[] = [];
      const networkChanges = addNetworkStateListener((network) => {
        if (!onWifi(network)) controller.abort();
      });
      try {
        if (!onWifi(await getNetworkStateAsync())) return;
        triedToReplace = true;
        discardPartials(directory);
        for (const item of options.files) {
          if (await isCurrent(new File(directory, item.name), item)) continue;
          if (controller.signal.aborted) return;
          const partial = partialOf(directory, item);
          replacements.push(item);
          await transferFile(item.url, partial, controller.signal, () => {});
          if (!(await isCurrent(partial, item))) return;
        }
        if (controller.signal.aborted) return;
        markerOf(directory).delete();
        for (const item of replacements) {
          const file = new File(directory, item.name);
          if (file.exists) file.delete();
          await partialOf(directory, item).move(file);
        }
        markerOf(directory).create();
      } catch {
      } finally {
        networkChanges.remove();
        controller.abort();
        download = null;
        if (directory.exists) discardPartials(directory);
        check();
      }
    },

    async download(): Promise<void> {
      const directory = modelDirectory();
      if (download || !directory) return;
      const controller = new AbortController();
      download = controller;
      useModel.setState({ phase: "downloading", progress: 0, failure: null });
      const written = options.files.map(() => 0);
      const showProgress = () =>
        useModel.setState({ progress: written.reduce((sum, value) => sum + value, 0) / bytes });
      try {
        directory.create({ intermediates: true, idempotent: true });
        if (markerOf(directory).exists) markerOf(directory).delete();
        const missing: { item: SpeechModelFile; index: number; file: File }[] = [];
        for (const [index, item] of options.files.entries()) {
          const file = new File(directory, item.name);
          if (await isCurrent(file, item)) written[index] = item.bytes;
          else missing.push({ item, index, file });
        }
        showProgress();
        const transfers = missing.map(({ item, index, file }) => {
          const partial = partialOf(directory, item);
          if (partial.exists) partial.delete();
          const done = transferFile(item.url, partial, controller.signal, (bytesWritten) => {
            written[index] = bytesWritten;
            showProgress();
          });
          done.catch(() => {});
          return { item, index, file, partial, done };
        });
        for (const { item, index, file, partial, done } of transfers) {
          await done;
          if ((await partial.digest("SHA-256")) !== item.sha256) {
            partial.delete();
            useModel.setState({ phase: "error", failure: "verify" });
            return;
          }
          if (file.exists) file.delete();
          await partial.move(file);
          written[index] = item.bytes;
          showProgress();
        }
        markerOf(directory).create();
        useModel.setState({ phase: "ready", progress: 1 });
      } catch {
        useModel.setState(
          controller.signal.aborted ? { phase: "missing", progress: 0 } : { phase: "error", failure: "download" },
        );
      } finally {
        controller.abort();
        download = null;
      }
    },

    cancel,

    async remove(): Promise<void> {
      cancel();
      await options.unload();
      const directory = modelDirectory();
      if (directory?.exists) directory.delete();
      useModel.setState({ phase: "missing", progress: 0, failure: null });
    },
  };
}

export type ModelDownload = ReturnType<typeof createModelDownload>;
