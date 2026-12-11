import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { describeApiError } from "./api-errors";
import { NEEDS_REVIEW } from "./read-response";

describe("describeApiError", () => {
  const headers = new Headers({ "x-api-key": "sk-ant-secret" });

  it("explains each kind of failure in plain English and keeps the order in review", () => {
    const cases: [unknown, string][] = [
      [new Anthropic.AuthenticationError(401, { message: "bad key sk-ant-secret" }, "bad key sk-ant-secret", headers), "couldn't sign in"],
      [new Anthropic.RateLimitError(429, undefined, "slow down", headers), "too many requests"],
      [new Anthropic.InternalServerError(529, undefined, "overloaded", headers), "error 529"],
      [new Anthropic.APIConnectionError({ message: "ECONNRESET" }), "couldn't reach Claude"],
      [new Anthropic.APIConnectionTimeoutError(), "too long"],
      [new Anthropic.BadRequestError(400, undefined, "bad", headers), "error 400"],
      [new Anthropic.CredentialsError("no key"), "API key is missing"],
      [new Error("boom"), "Something went wrong"],
    ];
    for (const [error, expected] of cases) {
      const message = describeApiError(error);
      expect(message).toContain(expected);
      expect(message.endsWith(NEEDS_REVIEW)).toBe(true);
      expect(message).not.toContain("sk-ant");
    }
  });
});
