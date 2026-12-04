import { spawn } from "node:child_process";
import { readFileSync, watchFile, unwatchFile } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

// Sessão opcional do usuário no Mac. O espelhamento acompanha o ciclo de vida do servidor.
const support = join(homedir(), "Library/Application Support/Phantom");
const root = process.env.SPARROW_ROOT || readFileSync(join(support, "sparrow-root.txt"), "utf8").trim();
const project = join(root, "10-projetos", "phantom-ai");
const vault = process.env.VAULT_DB_PATH || join(support, "vault.sqlite");
const sources = [vault, vault + "-wal", ...["retomada.md", "consulta.json", "feedback"].map(name => join(project, name))];
const backupScript = fileURLToPath(new URL("./backup-private.mjs", import.meta.url));
let child;
let timer;
let pending = false;
let stopping = false;
function schedule(delay = 1000) {
  pending = true;
  if (child || stopping) return;
  clearTimeout(timer);
  timer = setTimeout(() => {
    pending = false;
    child = spawn(process.execPath, [backupScript], { stdio: "inherit" });
    child.on("exit", code => {
      child = undefined;
      if (!stopping && (pending || code !== 0)) schedule(code === 0 ? 1000 : 60000);
    });
  }, delay);
}
for (const file of sources) watchFile(file, { interval: 3000 }, () => schedule());
schedule();
const require = createRequire(import.meta.url);
const server = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "start", "--hostname", "127.0.0.1", ...process.argv.slice(2)], { stdio: "inherit" });
function stop() {
  stopping = true;
  clearTimeout(timer);
  for (const path of sources) unwatchFile(path);
}
for (const signal of ["SIGTERM", "SIGINT"]) process.on(signal, () => { stop(); server.kill(signal); });
server.on("exit", (code) => { stop(); process.exitCode = code ?? 0; });
