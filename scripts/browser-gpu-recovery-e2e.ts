import { runBrowserFixture } from "./browser-fixture";

await runBrowserFixture({ name: "gpu-recovery", title: "GPU recovery", cases: { exact: 10 }, quickJs: true });
