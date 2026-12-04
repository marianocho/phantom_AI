# Phantom

Assistente pessoal local com uma interface de consulta, memória de projeto no Sparrow e registro de despesas no Vault.

## Executar no Mac

Use Node.js 22.13 ou superior. Instale as dependências com `npm ci` e inicie com `npm run dev`. O servidor escuta em 127.0.0.1. Abra [Consulta pessoal](http://127.0.0.1:3000/consulta) ou [Vault](http://127.0.0.1:3000/setor/financeiro). Para verificar uma alteração, execute `npm run test:run`, `npm run build` e `npm run typecheck`.

## Gastos

Digite a descrição e o valor, revise a categoria e salve. O painel agrupa as despesas do mês em São Paulo por categoria e meio de pagamento. Para ditar pelo iPhone, crie uma pasta iCloud Notes chamada **Entrada - gastos**. Configure um atalho com **Ditar Texto** e **Criar Nota** nessa pasta. Ao abrir o Vault no Mac ou clicar em **Sincronizar Notas**, o Vault importa uma vez cada nota interpretável e preserva o original. Ajuste no Notas qualquer captura ambígua e sincronize novamente.

O banco local padrão é `~/Library/Application Support/Phantom/vault.sqlite`. A sugestão de categoria funciona no Mac. O modo conectado é opcional: com `VAULT_MODE=connected`, o Vault usa o Supabase configurado pelas variáveis `NEXT_PUBLIC_SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` (ou um SQLite explícito em `VAULT_DB_PATH`) e pode usar a OpenAI para classificação quando houver `OPENAI_API_KEY`. A consulta integrada aos gastos requer o modo local.

## Memória selecionada e relatos

Aponte `SPARROW_ROOT` para uma raiz pessoal externa ao checkout ou salve seu caminho absoluto, em uma única linha, em `~/Library/Application Support/Phantom/sparrow-root.txt`. O leitor usa exclusivamente `10-projetos/phantom-ai/consulta.json` dentro da base. O formato mínimo é `{"version":1,"records":[]}`. Cada registro tem ID estável, data ISO de calendário, natureza (`decisao`, `plano` ou `relato`), assunto (`widget` ou `projeto`), texto, fonte e uma data opcional para o piloto (`pilotDate`). Correções substituem o registro com o mesmo ID. Remoções e atualizações aparecem na próxima consulta.

A tela combina essas evidências e os agregados do Vault por data de captura. O formulário de feedback salva cada envio explícito em `10-projetos/phantom-ai/feedback/` na base privada. A instalação pessoal, os dados de uso, as credenciais e os arquivos de backup pertencem a diretórios fora do Git. Os testes usam dados sintéticos. A captura móvel utiliza a sincronização iCloud do app Notas.

## Cópia opcional no iCloud Drive

Com o iCloud Drive ativo no Mac e a memória local configurada, execute `node scripts/backup-private.mjs`. O comando substitui de forma atômica o arquivo **Phantom Privado/phantom-privado.tar.gz**. O pacote contém o histórico, as decisões selecionadas e os relatos deste projeto, além de uma cópia SQLite das despesas. O banco em uso fica no Mac. A Apple gerencia a sincronização do arquivo. O comando `node --test tests/scripts/backup-private.test.mjs` verifica o conteúdo do pacote e sua restauração com dados fictícios.

Para manter a cópia atualizada enquanto usa o Phantom no Mac, execute o build e inicie o servidor com `npm run start:private`. Essa sessão observa alterações nos arquivos do projeto e no banco e atualiza o pacote do iCloud. Uma nova sessão também faz uma cópia ao iniciar. Use `npm start` para iniciar apenas o servidor.
