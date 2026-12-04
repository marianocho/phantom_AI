import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { constants, chmodSync, closeSync, copyFileSync, existsSync, fstatSync, lstatSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { DatabaseSync } from "node:sqlite";

const repo = realpathSync(fileURLToPath(new URL("../", import.meta.url)));
const project = "10-projetos/phantom-ai";
const expenseKeys = ["id", "amount_cents", "description", "raw_text", "source", "funding", "category", "subcategory", "confidence", "occurred_at", "created_at"];

function inside(path, parent) { return path === parent || path.startsWith(parent + sep); }

function external(path, kind) {
  if (!isAbsolute(path) || resolve(path) !== realpathSync(path) || inside(resolve(path), repo)) {
    throw new Error("Local de dados inválido.");
  }
  const info = lstatSync(path);
  if (kind === "directory" ? !info.isDirectory() : !info.isFile()) throw new Error("Tipo de arquivo inválido.");
  if (kind === "file" && info.nlink !== 1) throw new Error("Arquivo vinculado a outro local.");
  return resolve(path);
}

function readPrivate(path) {
  external(path, "file");
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const info = fstatSync(fd);
    if (!info.isFile() || info.nlink !== 1) throw new Error("Arquivo de projeto inválido.");
    return readFileSync(fd);
  } finally { closeSync(fd); }
}

// Uma única consulta SQLite lê uma visão consistente inclusive quando o Vault usa WAL.
// O arquivo publicado só contém despesas e os campos definidos no modelo financeiro.
function snapshotExpenses(sourcePath, outputPath) {
  const source = new DatabaseSync(external(sourcePath, "file"), { readOnly: true });
  const snapshot = new DatabaseSync(":memory:");
  try {
    source.exec("PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=5000; PRAGMA query_only=ON;");
    snapshot.exec(`CREATE TABLE entries (
      id TEXT PRIMARY KEY, kind TEXT NOT NULL, body TEXT NOT NULL,
      occurred_at TEXT GENERATED ALWAYS AS (json_extract(body, '$.occurred_at')) STORED
    ); CREATE INDEX entries_by_date ON entries(kind, occurred_at);`);
    const insert = snapshot.prepare("INSERT INTO entries (id,kind,body) VALUES (?, 'expense', ?)");
    for (const row of source.prepare("SELECT id, body FROM entries WHERE kind = 'expense' ORDER BY id").iterate()) {
      const data = JSON.parse(row.body);
      const expense = Object.fromEntries(expenseKeys.filter(key => Object.hasOwn(data, key)).map(key => [key, data[key]]));
      insert.run(row.id, JSON.stringify(expense));
    }
    snapshot.prepare("VACUUM INTO ?").run(outputPath);
    chmodSync(outputPath, 0o600);
  } finally { source.close(); snapshot.close(); }
}

/** Cria uma cópia restaurável do projeto e das despesas num único arquivo, publicado por rename. */
export function backupPrivate({
  support = join(homedir(), "Library/Application Support/Phantom"),
  cloudRoot = join(homedir(), "Library/Mobile Documents/com~apple~CloudDocs"),
  sparrow = process.env.SPARROW_ROOT,
  vault = process.env.VAULT_DB_PATH,
} = {}) {
  external(support, "directory");
  external(cloudRoot, "directory");
  const root = external(sparrow || readPrivate(join(support, "sparrow-root.txt")).toString("utf8").trim(), "directory");
  const projectRoot = external(join(root, project), "directory");
  const sourceDb = external(vault || join(support, "vault.sqlite"), "file");
  if ([projectRoot, sourceDb, support].some(path => inside(path, cloudRoot))) throw new Error("A origem precisa ser local.");
  const dest = join(cloudRoot, "Phantom Privado");
  mkdirSync(dest, { mode: 0o700, recursive: true });
  external(dest, "directory");

  // O bloqueio SQLite é liberado pelo sistema se o processo terminar inesperadamente.
  const lockPath = join(support, ".backup-lock.sqlite");
  const fd = openSync(lockPath, constants.O_RDWR | constants.O_CREAT | constants.O_NOFOLLOW, 0o600);
  closeSync(fd);
  const lock = new DatabaseSync(external(lockPath, "file"));
  let stage;
  let partial;
  try {
    lock.exec("PRAGMA busy_timeout=3000; BEGIN EXCLUSIVE;");
    stage = mkdtempSync(join(support, ".backup-tmp-"));
    mkdirSync(join(stage, project), { recursive: true, mode: 0o700 });
    const files = ["retomada.md", "consulta.json"];
    const feedbackDir = join(projectRoot, "feedback");
    if (existsSync(feedbackDir)) {
      external(feedbackDir, "directory");
      mkdirSync(join(stage, project, "feedback"), { mode: 0o700 });
      for (const name of readdirSync(feedbackDir)) {
        if (/^[a-zA-Z0-9_-]+\.json$/.test(name)) files.push("feedback/" + name);
      }
    }
    for (const name of files) writeFileSync(join(stage, project, name), readPrivate(join(projectRoot, name)), { mode: 0o600 });
    snapshotExpenses(sourceDb, join(stage, "vault.sqlite"));
    const archive = join(stage, "snapshot.tar.gz");
    execFileSync("/usr/bin/tar", ["-czf", archive, "-C", stage, "10-projetos", "vault.sqlite"], {
      env: { PATH: "/usr/bin:/bin", COPYFILE_DISABLE: "1" }, stdio: "pipe",
    });
    chmodSync(archive, 0o600);
    partial = join(dest, "." + randomUUID() + ".part");
    copyFileSync(archive, partial, constants.COPYFILE_EXCL);
    renameSync(partial, join(dest, "phantom-privado.tar.gz"));
    partial = undefined;
  } finally {
    if (partial) rmSync(partial, { force: true });
    if (stage) rmSync(stage, { recursive: true, force: true });
    lock.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    backupPrivate();
    console.log("Cópia privada gravada na pasta local do iCloud Drive.");
  } catch {
    console.error("Cópia privada não concluída. Confira a pasta do projeto, o Vault local e a disponibilidade do iCloud Drive.");
    process.exitCode = 1;
  }
}
