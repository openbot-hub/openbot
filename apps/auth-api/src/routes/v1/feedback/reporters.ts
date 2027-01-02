import { createFileRoute } from "@tanstack/solid-router";
import { Effect } from "effect";
import { runApiResponse } from "../../../server/effect-runtime";
import { countsReporters, parseReporterMarks } from "../../../server/feedback-reporters";
import { readJsonObject } from "../../../server/json-body";
import {
  apiError,
  githubInstallationTokensErrorResponse,
  json,
  requestFeedbackReporters,
} from "../../../server/request-auth";

const REPORTERS_BODY_LIMIT = 80 * 1024;

export const Route = createFileRoute("/v1/feedback/reporters")({
  server: {
    handlers: {
      POST: ({ request }) =>
        runApiResponse(
          Effect.gen(function* () {
            if (!(yield* countsReporters(request)))
              return apiError(401, "unauthorized", "This address is only for the issue triage.");
            const marks = parseReporterMarks((yield* readJsonObject(request, REPORTERS_BODY_LIMIT)).marks);
            if (!marks) return apiError(400, "invalid_feedback", "The marks are invalid.");
            const reporters = yield* requestFeedbackReporters();
            return json({ people: yield* reporters.count(marks) });
          }),
          githubInstallationTokensErrorResponse,
        ),
    },
  },
});
