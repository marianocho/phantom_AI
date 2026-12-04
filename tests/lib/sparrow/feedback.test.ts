// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { mkdir, mkdtemp, readdir, readFile, rm, symlink } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { savePilotFeedback } from "@/lib/sparrow/feedback";

let root: string;
let project: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "sparrow-test-"));
  project = join(root, "10-projetos", "phantom-ai");
  await mkdir(project, { recursive: true });
  vi.stubEnv("SPARROW_ROOT", root);
});
afterEach(async () => { vi.unstubAllEnvs(); await rm(root, { recursive: true, force: true }); });
it("preserva fonte, data e um único relato ao repetir um envio", async () => {
  const id = randomUUID();
  await Promise.all([savePilotFeedback(id, "Relato sintético"), savePilotFeedback(id, "Relato sintético")]);
  const folder = join(project, "feedback");
  expect(await readdir(folder)).toEqual([id + ".json"]);
  expect(JSON.parse(await readFile(join(folder, id + ".json"), "utf8"))).toMatchObject({kind:"relato", text:"Relato sintético", createdAt:expect.any(String),source:expect.any(String)});
  await expect(savePilotFeedback(id, "Outra versão")).rejects.toThrow();
});
it("recusa caminho como ID e redirecionamento da pasta de escrita", async () => {
  await expect(savePilotFeedback("../x", "Teste")).rejects.toThrow();
  await symlink(root, join(project, "feedback"));
  await expect(savePilotFeedback(randomUUID(), "Teste")).rejects.toThrow();
});
