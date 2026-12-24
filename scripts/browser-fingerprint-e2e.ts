import { runBrowserFixture } from "./browser-fixture";

await runBrowserFixture({
  name: "fingerprint",
  title: "fingerprint",
  cases: { minimum: 31 },
  quickJs: true,
  fingerprint: true,
});
