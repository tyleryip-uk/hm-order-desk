/**
 * Logging for the Anthropic client. The SDK retries a failed request up to 2 times
 * (rate limits, server errors, dropped connections): the same request to the same model,
 * never a different model. Each retry is logged so it's visible in the server logs.
 *
 * The SDK's "info" messages include the URL, status and request id, never the API key.
 * "debug" messages (which include headers) are never written.
 */

type LogFn = (message: string, ...rest: unknown[]) => void;

export interface ClientLogger {
  error: LogFn;
  warn: LogFn;
  info: LogFn;
  debug: LogFn;
}

/** True for the SDK's message about retrying a request. */
export function isRetryMessage(message: string): boolean {
  return /\bretrying\b/.test(message);
}

export function retryLogger(write: (line: string) => void = (line) => console.warn(line)): ClientLogger {
  return {
    error: (message) => write(`Claude client error: ${message}`),
    warn: (message) => write(`Claude client warning: ${message}`),
    info: (message) => {
      if (isRetryMessage(message)) write(`Claude request retry (same request, same model): ${message}`);
    },
    debug: () => {},
  };
}
