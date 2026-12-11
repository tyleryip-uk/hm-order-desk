import { describe, expect, it } from "vitest";
import { isRetryMessage, retryLogger } from "./retry-log";

// Messages in the form the Anthropic SDK writes them.
const RETRY_429 =
  '[log_abc123, request-id: "req_1"] POST https://api.anthropic.com/v1/messages failed with status 429 in 120ms - retrying, 2 attempts remaining';
const RETRY_CONNECTION = "[log_abc123] connection failed - retrying, 1 attempts remaining";
const SUCCESS = '[log_abc123, retryOf: log_abc000, request-id: "req_2"] POST https://api.anthropic.com/v1/messages succeeded with status 200 in 900ms';
const GAVE_UP = "[log_abc123] POST https://api.anthropic.com/v1/messages failed with status 529 in 80ms - error; no more retries left";

describe("retryLogger", () => {
  const lines: string[] = [];
  const logger = retryLogger((line) => lines.push(line));

  it("logs each retry, saying it's the same request and model", () => {
    lines.length = 0;
    logger.info(RETRY_429);
    logger.info(RETRY_CONNECTION);
    expect(lines).toEqual([
      `Claude request retry (same request, same model): ${RETRY_429}`,
      `Claude request retry (same request, same model): ${RETRY_CONNECTION}`,
    ]);
  });

  it("stays quiet for ordinary requests and never writes debug details", () => {
    lines.length = 0;
    logger.info(SUCCESS);
    logger.info(GAVE_UP);
    logger.debug("request headers", { "x-api-key": "sk-ant-secret" });
    expect(lines).toEqual([]);
  });

  it("passes on SDK warnings and errors", () => {
    lines.length = 0;
    logger.warn("deprecated option");
    logger.error("something broke");
    expect(lines).toEqual(["Claude client warning: deprecated option", "Claude client error: something broke"]);
  });

  it("recognises retry messages only", () => {
    expect(isRetryMessage(RETRY_429)).toBe(true);
    expect(isRetryMessage(GAVE_UP)).toBe(false);
  });
});
