import { isReferralCode } from "@openbot/contracts/referral";
import { isDynamicRecord, isString } from "@openbot/contracts/runtime-values";
import { createServerFn } from "@tanstack/solid-start";
import { readPricingOffer } from "./pricing-offer";
import type { PricingOffer } from "./pricing-page";

export interface ReferralSearch {
  ref?: string;
}

export interface ReferralInvite {
  code: string;
  inviterName: string | null;
}

export interface ReferralLanding {
  invite: ReferralInvite;
  offer: PricingOffer;
}

export function referralSearch(value: unknown): ReferralSearch {
  const code = isDynamicRecord(value) && isString(value.ref) ? value.ref.toLowerCase() : "";
  return isReferralCode(code) ? { ref: code } : {};
}

const readReferralInviter = createServerFn({ method: "GET" })
  .validator((code: unknown) => (isString(code) ? code : ""))
  .handler(async ({ data }): Promise<{ found: boolean; inviterName: string | null }> => {
    if (!isReferralCode(data)) return { found: false, inviterName: null };
    try {
      return await (await import("../server/site-data")).siteData.referral(data);
    } catch {
      console.warn("referral landing: the inviter did not load");
      return { found: false, inviterName: null };
    }
  });

const REFERRAL_SESSION_STORAGE_KEY = "openbot.referral-landing.v1";
let clientCachedReferral: ReferralLanding | null = null;

export function readSessionReferralCode(): string | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const code = window.sessionStorage.getItem(REFERRAL_SESSION_STORAGE_KEY)?.toLowerCase();
    return isReferralCode(code) ? code : undefined;
  } catch {
    return undefined;
  }
}

export function rememberSessionReferralLanding(landing: ReferralLanding): void {
  if (typeof window === "undefined") return;
  clientCachedReferral = landing;
  try {
    window.sessionStorage.setItem(REFERRAL_SESSION_STORAGE_KEY, landing.invite.code);
  } catch {}
}

export function clearSessionReferralCode(): void {
  if (typeof window === "undefined") return;
  clientCachedReferral = null;
  try {
    window.sessionStorage.removeItem(REFERRAL_SESSION_STORAGE_KEY);
  } catch {}
}

export async function loadReferralLanding(code: string | undefined): Promise<ReferralLanding | null> {
  if (!code) return null;
  if (typeof window !== "undefined" && clientCachedReferral?.invite.code === code) {
    return clientCachedReferral;
  }
  const [inviter, offer] = await Promise.all([readReferralInviter({ data: code }), readPricingOffer()]);
  if (!inviter.found) return null;
  const landing: ReferralLanding = { invite: { code, inviterName: inviter.inviterName }, offer };
  rememberSessionReferralLanding(landing);
  return landing;
}
