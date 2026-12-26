import { runBrowserFixture } from "./browser-fixture";

await runBrowserFixture({
  name: "ambiguous-targets",
  title: "ambiguous target",
  cases: { minimum: 17 },
  quickJs: true,
});
