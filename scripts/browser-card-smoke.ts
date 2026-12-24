import { runBrowserFixture } from "./browser-fixture";

await runBrowserFixture({ name: "card", title: "card", cases: { minimum: 21 }, smoke: true, scratch: "card-smoke" });
