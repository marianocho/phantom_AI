import { link, mkdir, readFile, realpath, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { privateProjectDirectory } from "./memory";

/** Relato explícito, com origem e data. Publicação sem sobrescrever um envio anterior. */
export async function savePilotFeedback(id: string, input: string): Promise<void> {
  const text = input.trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id) || !text || text.length > 2000) {
    throw new Error("Confira o relato antes de salvar.");
  }
  const project = await privateProjectDirectory();
  if (!project) throw new Error("Memória indisponível.");
  const folder = join(project, "feedback");
  await mkdir(folder, { recursive: true, mode: 0o700 });
  if (await realpath(folder) !== folder) throw new Error("Memória indisponível.");
  const file = join(folder, id + ".json");
  const temporary = join(folder, "." + randomUUID() + ".tmp");
  const record = { id, createdAt: new Date().toISOString(), kind: "relato", source: "Phantom · revisão do piloto", text };
  await writeFile(temporary, JSON.stringify(record, null, 2) + "\n", { flag: "wx", mode: 0o600 });
  try {
    await link(temporary, file);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST" || await realpath(file) !== file) throw error;
    const previous = JSON.parse(await readFile(file, "utf8"));
    if (previous.id !== id || previous.text !== text) throw new Error("Conflito no registro.");
  } finally {
    await unlink(temporary);
  }
}
