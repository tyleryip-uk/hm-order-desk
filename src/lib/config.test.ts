import { describe, expect, it } from "vitest";
import { DEFAULT_MODEL, getModel } from "./config";

describe("getModel", () => {
  it("defaults to claude-opus-5-5", () => {
    expect(DEFAULT_MODEL).toBe("claude-opus-5-5");
    expect(getModel({})).toBe("claude-opus-5-5");
  });

  it("uses ANTHROPIC_MODEL when set", () => {
    expect(getModel({ ANTHROPIC_MODEL: "claude-sonnet-5-5" })).toBe("claude-sonnet-5-5");
  });

  it("ignores a blank ANTHROPIC_MODEL", () => {
    expect(getModel({ ANTHROPIC_MODEL: "   " })).toBe("claude-opus-5-5");
  });
});
