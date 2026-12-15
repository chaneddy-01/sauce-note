-- 소스노트 '남 레시피'용 Supabase 설정.
-- Supabase 대시보드 → SQL Editor → New query 에 이 파일 내용을 통째로 붙여 넣고 Run.
-- 여러 번 실행해도 괜찮다.

create table if not exists public.recipes (
  id          uuid primary key default gen_random_uuid(),
  owner       uuid not null default auth.uid(),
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
-- owner가 auth.users를 가리키면 Authentication → Users에서 익명 사용자를 지울 때 그 사람이 올린 레시피까지 지워진다(on delete cascade).
-- 그래서 연결을 끊는다(예전에 만든 표에도 적용). 내리기 권한은 owner 값으로 그대로 확인한다.
alter table public.recipes drop constraint if exists recipes_owner_fkey;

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

-- ── 가게별 소스바 공유 (v1.7) ──
-- 가게 소스바를 저장할 때마다 새 버전 한 줄이 쌓인다(고치거나 지우지 않음). 최신 버전이 기본으로 보이고, 예전 버전은 날짜별로 본다.
create table if not exists public.store_versions (
  id          uuid primary key default gen_random_uuid(),
  store_id    uuid not null,
  owner       uuid not null default auth.uid(),
  author      text not null default '' check (char_length(author) <= 20),
  name        text not null check (char_length(name) between 1 and 40),
  zones       jsonb not null check (jsonb_typeof(zones) = 'array' and jsonb_array_length(zones) <= 20 and pg_column_size(zones) < 30000),
  created_at  timestamptz not null default now()
);
create index if not exists store_versions_store on public.store_versions (store_id, created_at desc);

alter table public.store_versions enable row level security;

drop policy if exists "anyone can read" on public.store_versions;
create policy "anyone can read" on public.store_versions for select to anon, authenticated using (true);

-- 올리기: 익명 로그인한 기기, 한 기기에 1시간 60개까지
drop policy if exists "insert own" on public.store_versions;
create policy "insert own" on public.store_versions for insert to authenticated
  with check (owner = (select auth.uid())
              and (select count(*) from public.store_versions v
                   where v.owner = (select auth.uid()) and v.created_at > now() - interval '1 hour') < 60);

grant select on public.store_versions to anon, authenticated;
grant insert on public.store_versions to authenticated;

-- 가게마다 최신 버전 하나
create or replace view public.store_latest with (security_invoker = true) as
  select distinct on (store_id) id, store_id, author, name, zones, created_at
  from public.store_versions
  order by store_id, created_at desc;
grant select on public.store_latest to anon, authenticated;
