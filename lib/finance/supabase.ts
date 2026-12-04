import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let cached: SupabaseClient | null = null;

/**
 * Lança quando alguma env var obrigatória do Supabase não está definida.
 * Mensagem lista TODAS as ausentes — falha cedo e útil pro dev.
 */
export class MissingSupabaseEnvError extends Error {
  constructor(missing: readonly string[]) {
    super(
      `Supabase server env vars ausentes: ${missing.join(", ")}. ` +
        `Configure no .env.local — ver supabase/schema.sql e README.`,
    );
    this.name = "MissingSupabaseEnvError";
  }
}

/**
 * Valida e retorna as envs necessárias pro client server-side. Exposto pra
 * testes e diagnóstico — uso normal é via {@link getServerClient}.
 *
 * @throws {MissingSupabaseEnvError} se alguma env estiver ausente.
 */
export function readSupabaseServerEnv(): { url: string; key: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const missing: string[] = [];
  if (!url) missing.push("NEXT_PUBLIC_SUPABASE_URL");
  if (!key) missing.push("SUPABASE_SERVICE_ROLE_KEY");
  if (missing.length > 0) throw new MissingSupabaseEnvError(missing);
  return { url: url!, key: key! };
}

/**
 * Retorna o client Supabase **server-only** com a service_role key.
 *
 * ⚠ SERVICE_ROLE BYPASSA RLS — só usar em código que roda no server (API
 * Routes, server actions, Telegram webhook handler). NUNCA em client
 * components ou no bundle do browser. Por isso a env não tem prefixo
 * `NEXT_PUBLIC_`.
 *
 * Lazy + memoizado por processo: instancia uma vez, reusa nas próximas
 * chamadas. Em hot reload do Next o módulo é re-importado e o cache reseta.
 *
 * @throws {MissingSupabaseEnvError} se as envs não estiverem configuradas.
 */
export function getServerClient(): SupabaseClient {
  if (cached) return cached;
  const { url, key } = readSupabaseServerEnv();
  cached = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return cached;
}

/**
 * Reseta o client memoizado. Útil em testes que mexem em env vars.
 * Não usar em código de produção.
 */
export function resetServerClientForTests(): void {
  cached = null;
}
