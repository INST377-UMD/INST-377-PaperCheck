create table if not exists public.lookups (
  id bigint generated always as identity primary key,
  doi text not null,
  title text,
  journal text,
  status text not null check (status in ('ok', 'corrected', 'concern', 'retracted')),
  notice_count integer not null default 0,
  flagged_reference_count integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists lookups_created_at_idx on public.lookups (created_at desc);

alter table public.lookups enable row level security;

create policy "Anyone can read lookups"
  on public.lookups for select
  using (true);

create policy "Anyone can add lookups"
  on public.lookups for insert
  with check (true);
