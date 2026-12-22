import { runBrowserFixture } from "./browser-fixture";

await runBrowserFixture({ name: "dialogs", title: "dialog", cases: { minimum: 37 }, quickJs: true, pagePreload: true });
