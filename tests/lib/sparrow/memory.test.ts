// @vitest-environment node
import { link, mkdir, mkdtemp, realpath, rename, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readProjectMemory } from "@/lib/sparrow/memory";

let root: string;
let project: string;
let file: string;
const record = { id: "test-plan", date: "2020-05-10", topic: "widget", kind: "plano", text: "Texto de teste", source: "F1", pilotDate: "2020-05-11" };
const unavailable = { status: "unavailable", records: [] };
const write = (records: unknown[]) => writeFile(file, JSON.stringify({ version: 1, records }));

beforeEach(async () => {
  root = await mkdtemp(join(await realpath(tmpdir()), "phantom-memory-test-"));
  project = join(root, "10-projetos", "phantom-ai");
  await mkdir(project, { recursive: true });
  file = join(project, "consulta.json");
  vi.stubEnv("SPARROW_ROOT", root);
});
afterEach(async () => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  await rm(root, { recursive: true, force: true });
});

describe("projeção pessoal do Sparrow", () => {
  it("retorna somente os campos permitidos do tema e reflete correção e exclusão", async () => {
    await write([{ ...record, internal: "omitido" }, { ...record, id: "other", topic: "projeto" }]);
    expect(await readProjectMemory("widget")).toEqual({ status: "ok", records: [record] });
    await write([{ ...record, text: "Corrigido" }]);
    expect((await readProjectMemory("widget")).records[0].text).toBe("Corrigido");
    await write([]);
    expect(await readProjectMemory("widget")).toEqual({ status: "ok", records: [] });
  });

  it("lê apenas os registros mais recentes do tema", async () => {
    await write(Array.from({ length: 16 }, (_, i) => ({
      ...record, id: "r" + i, date: "2020-05-" + String(i + 1).padStart(2, "0"),
    })));
    const { records } = await readProjectMemory("widget");
    expect(records).toHaveLength(12);
    expect(records[0].id).toBe("r15");
    expect(records.at(-1)?.id).toBe("r4");
  });

  it("trata falta de configuração, arquivo ausente e arquivo corrompido sem divulgar caminhos", async () => {
    vi.stubEnv("SPARROW_ROOT", "");
    expect(await readProjectMemory("projeto")).toEqual({ status: "unconfigured", records: [] });
    vi.stubEnv("SPARROW_ROOT", root);
    expect(await readProjectMemory("projeto")).toEqual(unavailable);
    await writeFile(file, "{");
    expect(await readProjectMemory("projeto")).toEqual(unavailable);
  });

  it("rejeita uma projeção inválida ou com duas versões para o mesmo ID", async () => {
    await write([{ ...record, date: "2020-02-31" }]);
    expect(await readProjectMemory("widget")).toEqual(unavailable);
    await write([record, record]);
    expect(await readProjectMemory("widget")).toEqual(unavailable);
  });

  it("recusa raízes dentro do repositório e arquivos ligados a outras memórias", async () => {
    await write([record]);
    const cwd = vi.spyOn(process, "cwd").mockReturnValue(root);
    expect(await readProjectMemory("widget")).toEqual(unavailable);
    cwd.mockRestore();
    const elsewhere = join(root, "outra.json");
    await rename(file, elsewhere);
    await symlink(elsewhere, file);
    expect(await readProjectMemory("widget")).toEqual(unavailable);
    await rm(file);
    await link(elsewhere, file);
    expect(await readProjectMemory("widget")).toEqual(unavailable);
  });

  it("recusa redirecionamento do diretório do projeto", async () => {
    await write([record]);
    const moved = join(root, "outra-pasta");
    await rename(project, moved);
    await symlink(moved, project);
    expect(await readProjectMemory("widget")).toEqual(unavailable);
  });
});
