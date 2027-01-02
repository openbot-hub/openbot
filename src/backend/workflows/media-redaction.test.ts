import { randomBytes } from "node:crypto";
import type { CreditMediaModel } from "@openbot/contracts/credit-media";
import type { WorkflowMediaSpecs } from "@openbot/contracts/ipc";
import { registerSecretValue } from "@openbot/logging";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";
import { CreditMediaGatewayFailed, CreditMediaWorkflows, creditWorkflowModelId } from "./credit-media";
import { higgsfieldFailure, higgsfieldRequestParams } from "./higgsfield-media";
import { sunraFailure, sunraRequestArguments } from "./sunra-media";

const SPECS: WorkflowMediaSpecs = {
  aspect: "1:1",
  resolution: "1k",
  duration: 5,
  transparent: false,
  size: null,
  options: [],
};

const MODEL: CreditMediaModel = {
  id: "image-1",
  name: "Image 1",
  maker: "Test",
  variant: null,
  kind: "image",
  aspects: ["1:1"],
  defaultAspect: "1:1",
  resolutions: ["1k"],
  defaultResolution: "1k",
  durations: [],
  defaultDuration: null,
  references: 0,
  frames: 0,
  audio: false,
  maxCount: 1,
  promptRequired: true,
  prices: [{ resolution: "1k", unit: "item", credits: 1, silentCredits: null }],
};

describe("external media workflow redaction", () => {
  it("redacts secrets in outbound credit media prompts", async () => {
    const token = `ghp_${randomBytes(18).toString("hex")}`;
    const registered = `media-secret-${randomBytes(12).toString("hex")}`;
    registerSecretValue(registered);
    const submitted: string[] = [];
    const workflows = new CreditMediaWorkflows({
      gateway: {
        available: () => true,
        catalog: () => Effect.succeed({ models: [MODEL], unavailable: [] }),
        balance: () => Effect.succeed({ wallet: "personal", available: 100 }),
        submit: (request) => {
          submitted.push(request.prompt);
          return Effect.succeed({
            jobId: request.jobId,
            model: request.model,
            status: "failed",
            outputs: [],
            credits: 0,
            failure: "refused",
            reason: null,
            pollAfterSeconds: 2,
          });
        },
        job: () => Effect.fail(new CreditMediaGatewayFailed({ message: "not found", status: 404, code: "not_found" })),
        output: () => Effect.succeed(new Uint8Array()),
      },
      warn: () => {},
    });

    await Effect.runPromise(
      Effect.result(
        workflows.generate(
          {
            resolveAttachment: () => Effect.succeed(null),
            store: () => Effect.succeed({ id: "asset-1" }),
          },
          {
            jobId: "job-1",
            earlierJobIds: [],
            kind: "image",
            model: creditWorkflowModelId("image-1"),
            prompt: `Render ${token} and ${registered}`,
            specs: SPECS,
            images: [],
          },
        ),
      ),
    );

    expect(submitted).toEqual(["Render [redacted] and [redacted]"]);
  });

  it("redacts outbound prompts and remote error details for Sunra and Higgsfield", () => {
    const token = `ghp_${randomBytes(18).toString("hex")}`;
    const registered = `vendor-secret-${randomBytes(12).toString("hex")}`;
    registerSecretValue(registered);

    const sunraArgs = sunraRequestArguments(
      "proj-1",
      {
        kind: "image",
        model: "sunra-model",
        prompt: `Poster ${token} ${registered}`,
        specs: SPECS,
        plan: { start: false, end: false, references: 0, transparent: false },
      },
      "req-1",
    );
    expect(sunraArgs.prompt).toBe("Poster [redacted] [redacted]");
    expect(sunraFailure(`Upstream refused ${token} ${registered}`).message).not.toContain(token);
    expect(sunraFailure(`Upstream refused ${token} ${registered}`).message).not.toContain(registered);

    const higgsfieldParams = higgsfieldRequestParams(
      {
        kind: "image",
        model: "hf-model",
        prompt: `Poster ${token} ${registered}`,
        specs: SPECS,
        plan: {
          start: false,
          end: false,
          endNeedsStart: false,
          references: 0,
          referenceRole: null,
          exclusive: false,
          framesOnly: false,
        },
      },
      null,
      [],
    );
    expect(higgsfieldParams.prompt).toBe("Poster [redacted] [redacted]");
    expect(higgsfieldFailure(`Upstream refused ${token} ${registered}`).message).not.toContain(token);
    expect(higgsfieldFailure(`Upstream refused ${token} ${registered}`).message).not.toContain(registered);
  });
});
