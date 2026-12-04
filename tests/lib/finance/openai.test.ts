import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  MissingOpenAIEnvError,
  readOpenAIEnv,
} from "@/lib/finance/openai";

describe("readOpenAIEnv", () => {
  const snapshot = { ...process.env };

  beforeEach(() => {
    delete process.env.OPENAI_API_KEY;
  });

  afterEach(() => {
    process.env = { ...snapshot };
  });

  it("retorna a key quando presente", () => {
    process.env.OPENAI_API_KEY = "sk-test-abc";
    expect(readOpenAIEnv()).toEqual({ key: "sk-test-abc" });
  });

  it("lança MissingOpenAIEnvError quando ausente", () => {
    expect(() => readOpenAIEnv()).toThrow(MissingOpenAIEnvError);
  });

  it("mensagem aponta o `.env.local`", () => {
    try {
      readOpenAIEnv();
      expect.fail("deveria ter lançado");
    } catch (e) {
      expect((e as Error).message).toContain(".env.local");
    }
  });

  it("mensagem identifica a env exata ausente", () => {
    try {
      readOpenAIEnv();
    } catch (e) {
      expect((e as Error).message).toContain("OPENAI_API_KEY");
    }
  });
});
