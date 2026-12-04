import OpenAI from "openai";

let cached: OpenAI | null = null;

/**
 * Lança quando `OPENAI_API_KEY` não está definida.
 * Mensagem aponta o `.env.local` pra orientar o dev.
 */
export class MissingOpenAIEnvError extends Error {
  constructor() {
    super(
      "Env var OPENAI_API_KEY ausente. " +
        "Configure no .env.local — ver README e platform.openai.com pra obter.",
    );
    this.name = "MissingOpenAIEnvError";
  }
}

/**
 * Valida e retorna a env necessária pro client. Exposto pra testes e
 * diagnóstico — uso normal é via {@link getOpenAIClient}.
 *
 * @throws {MissingOpenAIEnvError} se ausente.
 */
export function readOpenAIEnv(): { key: string } {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new MissingOpenAIEnvError();
  return { key };
}

/**
 * Retorna o client OpenAI. **Server-only** — a key dá acesso ao billing,
 * NUNCA expor no bundle do browser. Por isso a env não tem prefixo
 * `NEXT_PUBLIC_`.
 *
 * Lazy + memoizado por processo (instancia uma vez, reusa nas próximas
 * chamadas; resseta em hot reload).
 *
 * @throws {MissingOpenAIEnvError} se a env não estiver configurada.
 */
export function getOpenAIClient(): OpenAI {
  if (cached) return cached;
  const { key } = readOpenAIEnv();
  cached = new OpenAI({ apiKey: key, timeout: 8000, maxRetries: 0 });
  return cached;
}

/**
 * Reseta o client memoizado. Útil em testes que mexem em env vars.
 * Não usar em código de produção.
 */
export function resetOpenAIClientForTests(): void {
  cached = null;
}
