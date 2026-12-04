import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { backupPrivate } from "../../scripts/backup-private.mjs";

function fixture(t) {
  const temp = mkdtempSync(join(realpathSync(tmpdir()), "phantom-backup-test-"));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const support = join(temp, "support");
  const cloudRoot = join(temp, "cloud");
  const sparrow = join(temp, "harness");
  const project = join(sparrow, "10-projetos/phantom-ai");
  for (const dir of [support, cloudRoot, join(project, "feedback")]) mkdirSync(dir, { recursive: true });
  writeFileSync(join(project, "retomada.md"), "Projeto fictício");
  writeFileSync(join(project, "consulta.json"), '{"version":1,"records":[]}');
  writeFileSync(join(project, "feedback/piloto.json"), '{"text":"Exemplo"}');
  writeFileSync(join(sparrow, "contexto_reservado.json"), "reservado");
  writeFileSync(join(project, ".env.local"), "placeholder");
  writeFileSync(join(support, "sparrow-root.txt"), sparrow + "\n");
  const vault = join(support, "vault.sqlite");
  const db = new DatabaseSync(vault);
  db.exec("PRAGMA journal_mode=WAL; CREATE TABLE entries(id TEXT, kind TEXT, body TEXT); CREATE TABLE unrelated(value TEXT); INSERT INTO unrelated VALUES ('simulado');");
  const insert = db.prepare("INSERT INTO entries VALUES (?,?,?)");
  insert.run("a", "expense", '{"id":"a","amount_cents":1234,"description":"Teste","future_private_field":"exemplo"}');
  insert.run("b", "income", '{"id":"b","amount_cents":5000}');
  t.after(() => db.close());
  return { args: { support, cloudRoot, sparrow, vault }, project, temp, archive: join(cloudRoot, "Phantom Privado/phantom-privado.tar.gz") };
}

test("restaura só arquivos listados, feedbacks e despesas, inclusive dados do WAL", (t) => {
  const { args, temp, archive } = fixture(t);
  backupPrivate(args);
  const names = execFileSync("/usr/bin/tar", ["-tzf", archive], { encoding: "utf8" }).trim().split("\n").filter(n => !n.endsWith("/")).sort();
  assert.deepEqual(names, ["10-projetos/phantom-ai/consulta.json","10-projetos/phantom-ai/feedback/piloto.json","10-projetos/phantom-ai/retomada.md","vault.sqlite"]);
  const extraction = join(temp, "restore");
  mkdirSync(extraction);
  execFileSync("/usr/bin/tar", ["-xzf", archive, "-C", extraction]);
  assert.equal(readFileSync(join(extraction, "10-projetos/phantom-ai/retomada.md"), "utf8"), "Projeto fictício");
  const restored = new DatabaseSync(join(extraction, "vault.sqlite"), { readOnly:true });
  try {
    const rows = restored.prepare("SELECT kind,body FROM entries").all();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].kind, "expense");
    assert.deepEqual(JSON.parse(rows[0].body), { id:"a", amount_cents:1234, description:"Teste" });
    assert.equal(restored.prepare("SELECT name FROM sqlite_master WHERE name = 'unrelated'").get(), undefined);
  } finally { restored.close(); }
});

test("rejeita arquivo de projeto redirecionado e preserva a cópia existente", (t) => {
  const { args, archive, project } = fixture(t);
  backupPrivate(args);
  const previous = readFileSync(archive);
  rmSync(join(project, "retomada.md"));
  symlinkSync(join(args.sparrow, "contexto_reservado.json"), join(project, "retomada.md"));
  assert.throws(() => backupPrivate(args));
  assert.deepEqual(readFileSync(archive), previous);
});
