import { createFileRoute, Outlet, useLocation, useMatch } from "@tanstack/solid-router";
import { createEffect, createSignal, onSettled, Show } from "solid-js";
import { LandingPage } from "../components/landing/LandingPage";
import { ReferralPage } from "../components/landing/ReferralPage";
import { clearHistoryReferralCode, readHistoryReferralCode } from "../lib/marketing-tags";
import {
  loadReferralLanding,
  type ReferralLanding,
  referralSearch,
  rememberClientReferralLanding,
} from "../lib/referral-landing";

const PAGE_ROUTES = [
  "/_home/",
  "/_home/ar",
  "/_home/de",
  "/_home/es",
  "/_home/fr",
  "/_home/he",
  "/_home/id",
  "/_home/it",
  "/_home/ja",
  "/_home/ko",
  "/_home/nl",
  "/_home/pl",
  "/_home/pt",
  "/_home/ru",
  "/_home/th",
  "/_home/tr",
  "/_home/zh",
] as const;

export const Route = createFileRoute("/_home")({
  validateSearch: referralSearch,
  loaderDeps: ({ search }) => ({ ref: search.ref ?? readHistoryReferralCode() }),
  loader: ({ deps }) => loadReferralLanding(deps.ref),
  component: HomeLayout,
});

function HomeLayout() {
  const location = useLocation();
  const pages = PAGE_ROUTES.map((from) => useMatch({ from, shouldThrow: false, select: (match) => match.loaderData }));
  const page = () => pages.map((match) => match()).find((data) => data !== undefined);
  const referral = Route.useLoaderData();
  const initial = referral();
  if (initial) rememberClientReferralLanding(initial);
  const [reloaded, setReloaded] = createSignal<ReferralLanding | null>(null);

  createEffect(
    () => referral(),
    (loaded) => {
      if (loaded) rememberClientReferralLanding(loaded);
    },
  );

  onSettled(() => {
    if (referral()) return;
    const code = readHistoryReferralCode();
    if (!code) return;
    void loadReferralLanding(code).then(
      (loaded) => {
        if (loaded) setReloaded(loaded);
        else clearHistoryReferralCode(window);
      },
      () => undefined,
    );
  });

  const historyReferralCode = () => {
    location();
    return readHistoryReferralCode();
  };

  const activeReferral = () => {
    const loaded = referral();
    if (loaded) return loaded;
    const restored = reloaded();
    return restored && restored.invite.code === historyReferralCode() ? restored : null;
  };

  return (
    <>
      <Show when={page()}>
        {(data) => (
          <Show when={activeReferral()} keyed fallback={<LandingPage text={data().text} />}>
            {(landing) => (
              <ReferralPage
                text={data().text.referral}
                invite={landing.invite}
                offer={landing.offer}
                lang={data().lang}
                locale={data().locale}
              />
            )}
          </Show>
        )}
      </Show>
      <Outlet />
    </>
  );
}
