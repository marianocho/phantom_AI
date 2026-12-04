import { homedir } from "node:os";
import { constants } from "node:fs";
import { lstat, open, readFile, realpath } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";

export type MemoryTopic = "widget" | "projeto";
export type MemoryRecord = {
  id: string;
  date: string;
  kind: "decisao" | "plano" | "relato";
  topic: MemoryTopic;
  text: string;
  source: string;
  pilotDate?: string;
};

export type MemoryResult = {
  status: "ok" | "unconfigured" | "unavailable";
  records: MemoryRecord[];
};

const maxBytes = 512 * 1024;
const resultLimit = 12;

function within(root: string, path: string) {
  const rel = relative(root, path);
  return !isAbsolute(rel) && rel !== ".." && !rel.startsWith(".." + sep);
}

function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

function publicRecord(value: unknown): MemoryRecord {
  if (!value || typeof value !== "object") throw new Error("Registro inválido");
  const { id, date, kind, topic, text, source, pilotDate } = value as Record<string, unknown>;
  if (
    typeof id !== "string" || !/^[a-z0-9_-]{1,100}$/i.test(id) ||
    !isDate(date) || (pilotDate !== undefined && !isDate(pilotDate)) ||
    (kind !== "decisao" && kind !== "plano" && kind !== "relato") ||
    (topic !== "widget" && topic !== "projeto") ||
    typeof text !== "string" || !text.trim() || text.length > 2000 ||
    typeof source !== "string" || !source.trim() || source.length > 120
  ) throw new Error("Registro inválido");

  return { id, date, kind, topic, text, source, ...(pilotDate ? { pilotDate } : {}) };
}

/** Localiza exclusivamente o diretório do projeto na instalação pessoal. */
export async function privateProjectDirectory(): Promise<string | undefined> {
  let configured = process.env.SPARROW_ROOT;
  if (configured === undefined) {
    try {
      configured = (await readFile(join(homedir(), "Library", "Application Support", "Phantom", "sparrow-root.txt"), "utf8")).trim();
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
      throw error;
    }
  }
  if (!configured) return undefined;
  if (!isAbsolute(configured)) throw new Error("Configuração inválida.");
  const repo = await realpath(process.cwd());
  const root = await realpath(configured);
  const directory = join(root, "10-projetos", "phantom-ai");
  if (within(repo, resolve(configured)) || within(repo, root) || within(repo, directory) ||
      (await lstat(configured)).isSymbolicLink() || await realpath(directory) !== directory) {
    throw new Error("Diretório indisponível.");
  }
  return directory;
}

/** Lê uma projeção selecionada pelo Sparrow fora do repositório. A substituição ou remoção de um ID vale na consulta seguinte. */
export async function readProjectMemory(topic: MemoryTopic): Promise<MemoryResult> {
  const unavailable: MemoryResult = { status: "unavailable", records: [] };
  if (topic !== "widget" && topic !== "projeto") return unavailable;
  try {
    const directory = await privateProjectDirectory();
    if (!directory) return { status: "unconfigured", records: [] };
    const file = join(directory, "consulta.json");
    if (await realpath(file) !== file) return unavailable;

    const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      const stat = await handle.stat();
      if (!stat.isFile() || stat.nlink !== 1 || stat.size > maxBytes) return unavailable;
      const current = await lstat(file);
      if (await realpath(file) !== file || current.dev !== stat.dev || current.ino !== stat.ino) return unavailable;
      const data: unknown = JSON.parse(await handle.readFile("utf8"));
      if (!data || typeof data !== "object" || !("version" in data) || data.version !== 1 ||
        !("records" in data) || !Array.isArray(data.records)) return unavailable;
      const records = data.records.map(publicRecord);
      if (new Set(records.map(r => r.id)).size !== records.length) return unavailable;
      return {
        status: "ok",
        records: records.filter(r => r.topic === topic)
          .sort((a, b) => b.date.localeCompare(a.date)).slice(0, resultLimit),
      };
    } finally {
      await handle.close();
    }
  } catch {
    // A interface recebe somente o estado. Caminhos e conteúdo inválido ficam no servidor.
    return unavailable;
  }
}
