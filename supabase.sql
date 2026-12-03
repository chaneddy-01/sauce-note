-- 소스노트 '남 레시피'용 Supabase 설정.
-- Supabase 대시보드 → SQL Editor → New query 에 이 파일 내용을 통째로 붙여 넣고 Run.
-- 여러 번 실행해도 괜찮다.

create table if not exists public.recipes (
  id          uuid primary key default gen_random_uuid(),
  owner       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  author      text not null default '' check (char_length(author) <= 20),
  name        text not null check (char_length(name) between 1 and 30),
  description text not null default '' check (char_length(description) <= 60),
  taste       text[] not null default '{}' check (cardinality(taste) <= 4),
  hot         smallint not null default 0 check (hot between 0 and 3),
  items       jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 30 and pg_column_size(items) < 4000),
  tip         text not null default '' check (char_length(tip) <= 120),
  created_at  timestamptz not null default now()
);
create index if not exists recipes_created_at on public.recipes (created_at desc);

-- 누가 무엇을 할 수 있는지(RLS)
--  보기: 누구나 / 올리기: 익명 로그인한 기기, 한 기기에 50개까지 / 내리기: 올린 기기만 / 고치기: 없음
alter table public.recipes enable row level security;

drop policy if exists "anyone can read" on public.recipes;
create policy "anyone can read" on public.recipes for select to anon, authenticated using (true);

drop policy if exists "insert own" on public.recipes;
create policy "insert own" on public.recipes for insert to authenticated
  with check (owner = (select auth.uid())
              and (select count(*) from public.recipes r where r.owner = (select auth.uid())) < 50);

drop policy if exists "delete own" on public.recipes;
create policy "delete own" on public.recipes for delete to authenticated
  using (owner = (select auth.uid()));

grant select on public.recipes to anon, authenticated;
grant insert, delete on public.recipes to authenticated;
