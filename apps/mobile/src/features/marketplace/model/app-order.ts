import * as SecureStore from "expo-secure-store";
import { z } from "zod";
import { create } from "zustand";

const key = "openbot.mobile.marketplace-app-order.v1";
const MAX_FRONT_APPS = 12;
const MAX_SERVERS = 6;

const orderSchema = z.record(z.string(), z.array(z.string().min(1)));

type AppOrder = Readonly<Record<string, readonly string[]>>;

function decode(raw: string | null): AppOrder {
  try {
    const parsed = orderSchema.safeParse(JSON.parse(raw ?? "{}"));
    return parsed.success ? parsed.data : {};
  } catch {
    return {};
  }
}

function withFrontApp(order: AppOrder, serverId: string, appId: string): AppOrder {
  const front = [appId, ...(order[serverId] ?? []).filter((id) => id !== appId)].slice(0, MAX_FRONT_APPS);
  const others = Object.entries(order).filter(([id]) => id !== serverId);
  return Object.fromEntries([...others.slice(1 - MAX_SERVERS), [serverId, front]]);
}

export const useMarketplaceAppOrder = create<{ order: AppOrder }>(() => ({ order: {} }));

let hydrated = false;
const pendingMoves: { serverId: string; appId: string }[] = [];

function save(order: AppOrder): void {
  SecureStore.setItemAsync(key, JSON.stringify(order)).catch(() => undefined);
}

void SecureStore.getItemAsync(key)
  .then((raw) => {
    hydrated = true;
    let order = decode(raw);
    const moves = pendingMoves.splice(0);
    for (const { serverId, appId } of moves) order = withFrontApp(order, serverId, appId);
    useMarketplaceAppOrder.setState({ order });
    if (moves.length > 0) save(order);
  })
  .catch(() => {
    hydrated = true;
    pendingMoves.length = 0;
  });

export function moveAppToFront(serverId: string, appId: string): void {
  const order = withFrontApp(useMarketplaceAppOrder.getState().order, serverId, appId);
  useMarketplaceAppOrder.setState({ order });
  if (hydrated) save(order);
  else pendingMoves.push({ serverId, appId });
}
