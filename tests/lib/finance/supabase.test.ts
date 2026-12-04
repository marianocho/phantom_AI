import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  MissingSupabaseEnvError,
  readSupabaseServerEnv,
} from "@/lib/finance/supabase";

describe("readSupabaseServerEnv", () => {
  const snapshot = { ...process.env };

  beforeEach(() => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  });

  afterEach(() => {
    process.env = { ...snapshot };
  });

  it("retorna url + key quando ambas presentes", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://xx.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "sk-test";
    expect(readSupabaseServerEnv()).toEqual({
      url: "https://xx.supabase.co",
      key: "sk-test",
    });
  });

  it("lança MissingSupabaseEnvError quando ambas ausentes", () => {
    expect(() => readSupabaseServerEnv()).toThrow(MissingSupabaseEnvError);
  });

  it("lista TODAS as envs ausentes na mensagem (não para na primeira)", () => {
    try {
      readSupabaseServerEnv();
      expect.fail("deveria ter lançado");
    } catch (e) {
      const err = e as Error;
      expect(err.message).toContain("NEXT_PUBLIC_SUPABASE_URL");
      expect(err.message).toContain("SUPABASE_SERVICE_ROLE_KEY");
    }
  });

  it("lança mesmo se só uma estiver ausente", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://xx.supabase.co";
    expect(() => readSupabaseServerEnv()).toThrow(/SUPABASE_SERVICE_ROLE_KEY/);
  });

  it("mensagem aponta o `.env.local` pra orientar o dev", () => {
    try {
      readSupabaseServerEnv();
    } catch (e) {
      expect((e as Error).message).toContain(".env.local");
    }
  });
});
