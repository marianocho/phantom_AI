-- ============================================================================
-- Schema do setor Financeiro (Vault) do Phantom
-- ============================================================================
-- Rodar UMA VEZ no SQL Editor do Supabase:
--   https://supabase.com/dashboard/project/<seu-id>/sql
--
-- Convenções:
--   - amount_cents: integer (centavos) pra evitar erro de float em finança.
--     Display formata na borda — ver `formatBRL` em lib/finance/types.ts
--   - occurred_at != created_at: occurred é quando o gasto/entrada aconteceu
--     (suporta backdate); created é quando o registro entrou no sistema
--   - user_id nullable no MVP single-user; já preparado pra multi-tenant
--   - Source enums (telegram | app | csv | api) validados via CHECK pra
--     defesa em profundidade
--   - RLS DESLIGADO no MVP — bloco no fim, comentado, com instruções pra
--     ligar quando entrar Supabase Auth
-- ============================================================================

create table if not exists public.expense (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid,
  amount_cents  integer not null check (amount_cents >= 0),
  description   text not null,
  raw_text      text,
  source        text not null check (source in ('telegram', 'app', 'csv', 'api')),
  funding       text not null default 'self' check (funding in ('self', 'sponsored')),
  category      text not null,
  subcategory   text,
  confidence    numeric(3, 2) not null check (confidence >= 0 and confidence <= 1),
  occurred_at   timestamptz not null,
  created_at    timestamptz not null default now()
);

create index if not exists expense_occurred_at_desc on public.expense (occurred_at desc);
create index if not exists expense_category         on public.expense (category);
create index if not exists expense_user_id          on public.expense (user_id);

-- Atualiza também bases já existentes para o canal Notas da Apple.
begin;
alter table public.expense drop constraint if exists expense_source_check;
alter table public.expense add constraint expense_source_check
  check (source in ('telegram', 'app', 'csv', 'api', 'apple_notes'));
commit;

-- ----------------------------------------------------------------------------
-- MIGRAÇÃO 2026-06-07 — coluna `funding` (eixo "quem pagou").
-- Idempotente: rode com segurança mesmo se a tabela já existia. Linhas
-- antigas recebem default 'self' (assume que eram do próprio bolso).
-- ----------------------------------------------------------------------------
alter table public.expense
  add column if not exists funding text not null default 'self'
  check (funding in ('self', 'sponsored'));

create table if not exists public.income (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid,
  amount_cents  integer not null check (amount_cents >= 0),
  description   text not null,
  source_kind   text not null,
  source        text not null check (source in ('telegram', 'app', 'csv', 'api')),
  occurred_at   timestamptz not null,
  created_at    timestamptz not null default now()
);

-- Preserva os identificadores de origem já gravados em versões anteriores.
begin;
alter table public.income drop constraint if exists income_source_kind_check;
alter table public.income add constraint income_source_kind_check
  check (source_kind in ('trabalho', 'transferencia', 'extra', 'estagio', 'pais'));
commit;

create index if not exists income_occurred_at_desc on public.income (occurred_at desc);
create index if not exists income_user_id          on public.income (user_id);

create table if not exists public.investment (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid,
  amount_cents  integer not null check (amount_cents >= 0),
  description   text not null,
  account       text not null,
  source        text not null check (source in ('telegram', 'app', 'csv', 'api')),
  occurred_at   timestamptz not null,
  created_at    timestamptz not null default now()
);

create index if not exists investment_occurred_at_desc on public.investment (occurred_at desc);
create index if not exists investment_user_id          on public.investment (user_id);

-- ============================================================================
-- RLS — DESLIGADO no MVP single-user.
--
-- Quando entrar Supabase Auth + multi-tenant, descomentar TUDO abaixo e rodar.
-- Política: cada user só vê o que é dele. `auth.uid()` é a função built-in
-- do Supabase que resolve pro usuário autenticado da requisição.
--
-- Pré-requisito: backfill `user_id` em todas as linhas existentes ANTES de
-- habilitar RLS — caso contrário linhas órfãs ficam inacessíveis (e o
-- service_role passa por cima, mas o client anon não).
-- ============================================================================
-- alter table public.expense    enable row level security;
-- alter table public.income     enable row level security;
-- alter table public.investment enable row level security;
--
-- create policy "expense_owner"    on public.expense    for all
--   using (auth.uid() = user_id) with check (auth.uid() = user_id);
-- create policy "income_owner"     on public.income     for all
--   using (auth.uid() = user_id) with check (auth.uid() = user_id);
-- create policy "investment_owner" on public.investment for all
--   using (auth.uid() = user_id) with check (auth.uid() = user_id);
