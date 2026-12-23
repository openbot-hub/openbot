import { runBrowserFixture } from "./browser-fixture";

await runBrowserFixture({
  name: "fingerprint",
  title: "fingerprint",
  cases: { minimum: 22 },
  quickJs: true,
  fingerprint: true,
});
