-- Мой Токмок: схема БД. Выполнить целиком в Supabase -> SQL Editor -> Run.

create table if not exists tg_users (
  phone      text primary key,
  tg_id      bigint not null unique,
  chat_id    bigint not null,
  name       text not null default 'Житель',
  username   text,
  created_at timestamptz not null default now()
);

create table if not exists auth_codes (
  phone      text primary key,
  code_hash  text not null,
  attempts   int  not null default 0,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists sessions (
  token_hash text primary key,
  phone      text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists admins (
  phone      text primary key,
  created_at timestamptz not null default now()
);

create table if not exists initiatives (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  category    text not null check (category in ('hatch','roads','yards','light')),
  address     text not null,
  description text not null,
  lat         double precision not null,
  lng         double precision not null,
  photo       text,
  threshold   int  not null,
  moderation  text not null default 'pending' check (moderation in ('pending','approved','rejected','returned')),
  status      text not null default 'open' check (status in ('open','sent','resolved')),
  author_phone text not null,
  author_name  text not null,
  admin_comment text,
  created_at  timestamptz not null default now()
);
create index if not exists initiatives_moderation_idx on initiatives (moderation, created_at desc);
create index if not exists initiatives_author_idx on initiatives (author_phone, created_at desc);

create table if not exists votes (
  initiative_id uuid not null references initiatives(id) on delete cascade,
  phone         text not null,
  created_at    timestamptz not null default now(),
  primary key (initiative_id, phone)
);

create table if not exists results (
  id            uuid primary key default gen_random_uuid(),
  initiative_id uuid references initiatives(id) on delete set null,
  title         text not null,
  address       text not null,
  category      text not null,
  comment       text not null,
  before_photo  text,
  after_photo   text,
  created_at    timestamptz not null default now()
);

create or replace view initiatives_v as
  select i.*, (select count(*)::int from votes v where v.initiative_id = i.id) as votes
  from initiatives i;

-- Защита: через публичный (anon) ключ ничего не доступно.
-- Сервер ходит в базу с service_role ключом, который обходит RLS.
alter table tg_users     enable row level security;
alter table auth_codes   enable row level security;
alter table sessions     enable row level security;
alter table admins       enable row level security;
alter table initiatives  enable row level security;
alter table votes        enable row level security;
alter table results      enable row level security;
revoke all on all tables in schema public from anon, authenticated;
