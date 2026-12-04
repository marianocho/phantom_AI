#!/usr/bin/env bash
# Phantom — Stop hook
#
# Quando o Claude tenta encerrar um turno, verifica se houve edição em
# código-fonte (app/, components/, lib/). Se sim, injeta um lembrete pra
# revisar README.md, TODO.md, testes correspondentes em tests/, JSDoc nas
# exports adicionadas/modificadas, e memória do projeto.
#
# Não dispara quando:
#   - O turno só leu/checou coisas (sem mudanças em git status)
#   - Já é uma re-execução acionada pelo próprio hook (stop_hook_active=true)
#   - O repo ainda não tem nenhum commit (sem baseline pra comparar)

set -e

input=$(cat 2>/dev/null || true)

# Evita loop: se este Stop foi acionado por um hook anterior, sair limpo.
case "$input" in
  *'"stop_hook_active":true'*) exit 0 ;;
esac

cd "${CLAUDE_PROJECT_DIR:-.}" 2>/dev/null || exit 0

# Sem HEAD significa "ainda não houve commit" — não temos baseline.
# Pré-primeiro-commit, o agent sabe que tudo é novo; reminder seria barulho.
if ! git rev-parse HEAD >/dev/null 2>&1; then
  exit 0
fi

# Só dispara se houver mudança em diretórios de código-fonte.
changed=$(git status --porcelain -- app components lib 2>/dev/null || true)
if [ -z "$changed" ]; then
  exit 0
fi

cat <<'JSON'
{"decision":"block","reason":"Você editou código em app/, components/ ou lib/ neste turno. Antes de fechar, revise e atualize quando aplicável: README.md (estrutura/convenções), TODO.md (roadmap/concluído), testes correspondentes em tests/, JSDoc nas exports adicionadas ou modificadas, e a memória do projeto em ~/.claude/projects/.../memory/. Se já estão alinhados ao que você mudou, responda confirmando e o turno encerra."}
JSON
