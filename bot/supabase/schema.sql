-- Run once in Supabase: SQL Editor > New query > paste > Run

create table if not exists public.members (
  guild_id   text        not null,          -- Discord server id
  user_id    text        not null,          -- Discord user id
  name       text        not null,          -- character name in game
  char_id    text        not null,          -- bunny, dragon, fox, ...
  job        text        not null,          -- Priest, Dark Lord, ...
  level      integer     not null check (level between 1 and 999),
  build      text        not null default '',  -- สายที่เล่น
  updated_at timestamptz not null default now(),
  primary key (guild_id, user_id)
);

-- One character name per server, ignoring upper/lower case
create unique index if not exists members_guild_name on public.members (guild_id, lower(name));
create index if not exists members_guild_level on public.members (guild_id, level desc);

-- The bot uses the service role key, which skips RLS.
-- RLS stays on with no policies so the public anon key cannot read or change anything.
-- When the guild web app is built, add read policies here.
alter table public.members enable row level security;

-- Parties made on the party web page (/party)
create table if not exists public.parties (
  id         uuid        primary key default gen_random_uuid(),
  guild_id   text        not null,
  name       text        not null,
  note       text        not null default '',
  members    text[]      not null default '{}',   -- Discord user ids, in slot order
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists parties_guild on public.parties (guild_id, created_at);
alter table public.parties enable row level security;

-- News relay: playtrickster.com/news -> Discord (/news picks the channel)
create table if not exists public.news_seen (url text primary key, seen_at timestamptz not null default now());
create table if not exists public.news_channels (guild_id text primary key, channel_id text not null);
create table if not exists public.app_secrets (name text primary key, value text not null);
alter table public.news_seen enable row level security;
alter table public.news_channels enable row level security;
alter table public.app_secrets enable row level security;
insert into public.app_secrets (name, value)
values ('news_cron', encode(extensions.gen_random_bytes(24), 'hex'))
on conflict (name) do nothing;

-- Every 10 minutes, call the bot (change the URL to your Vercel domain).
-- Vercel's free plan only runs its own crons once a day, so Supabase does the timing.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('trickster-news', '*/10 * * * *', $$
  select net.http_post(
    url := 'https://upper-trickster.vercel.app/api/news-cron',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (select value from public.app_secrets where name = 'news_cron')),
    body := '{}'::jsonb)
$$);

-- Optional fixed channel for party announcements (otherwise the channel the link came from)
create table if not exists public.party_channels (guild_id text primary key, channel_id text not null);
alter table public.party_channels enable row level security;

-- Dummy characters for the party page: stand-ins that aren't registered members.
-- A party slot holding one stores "dummy:<id>" in parties.members.
create table if not exists public.party_dummies (
  id         uuid        primary key default gen_random_uuid(),
  guild_id   text        not null,
  name       text        not null,
  char_id    text        not null,
  level      integer     not null check (level between 1 and 999),
  build      text        not null default '',
  created_at timestamptz not null default now()
);
create index if not exists party_dummies_guild on public.party_dummies (guild_id, created_at);
alter table public.party_dummies enable row level security;


-- Guild war leave (ลาวอร์): one row per member per war day they'll miss
create table if not exists public.war_leaves (
  guild_id   text        not null,
  user_id    text        not null,
  war_date   date        not null,          -- Thai date of the war
  reason     text        not null default '',
  created_at timestamptz not null default now(),
  primary key (guild_id, user_id, war_date)
);
create index if not exists war_leaves_guild_date on public.war_leaves (guild_id, war_date);
alter table public.war_leaves enable row level security;

-- Login on the guide site (Discord) and the progress it saves: ticked quests, calculator inputs,
-- the characters a member plays. data is { "<localStorage key>": { "v": <value or null>, "t": <ms> } }.
create table if not exists public.site_users (
  user_id     text        primary key,          -- Discord user id
  username    text        not null default '',
  global_name text        not null default '',
  avatar      text        not null default '',
  created_at  timestamptz not null default now(),
  last_seen   timestamptz not null default now()
);
create table if not exists public.site_progress (
  user_id    text        primary key,
  data       jsonb       not null default '{}',
  updated_at timestamptz not null default now()
);
alter table public.site_users enable row level security;
alter table public.site_progress enable row level security;

-- Merge one device's entries into the saved ones: per key, the newer "t" wins. Locks the row so
-- two devices saving at once don't overwrite each other.
create or replace function public.merge_site_progress(p_user text, p_entries jsonb)
returns jsonb language plpgsql set search_path = public as $$
declare
  old_data jsonb;
  merged   jsonb;
begin
  insert into site_progress (user_id) values (p_user) on conflict (user_id) do nothing;
  select data into old_data from site_progress where user_id = p_user for update;
  select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) into merged from (
    select coalesce(n.key, o.key) as k,
           case when n.key is null then o.value
                when o.key is null then n.value
                when (n.value->>'t')::bigint >= (o.value->>'t')::bigint then n.value
                else o.value end as v
    from jsonb_each(old_data) o
    full join jsonb_each(p_entries) n on n.key = o.key
  ) s;
  if merged is distinct from old_data then
    update site_progress set data = merged, updated_at = now() where user_id = p_user;
  end if;
  return merged;
end $$;
revoke execute on function public.merge_site_progress(text, jsonb) from public, anon, authenticated;
grant execute on function public.merge_site_progress(text, jsonb) to service_role;

-- War scores (คะแนนวอร์): members post score screenshots in one channel, the bot reads them with Gemini.
-- /panel type:คะแนนวอร์ picks the channel. One row per picture.
create table if not exists public.score_channels (
  guild_id        text primary key,
  channel_id      text not null,
  last_message_id text,                          -- newest message already looked at
  delete_read     boolean not null default true  -- delete pictures once counted, keep the bot's summary line
);
alter table public.score_channels add column if not exists delete_read boolean not null default true;
create table if not exists public.war_scores (
  guild_id   text        not null,
  channel_id text        not null,
  message_id text        not null,
  idx        integer     not null default 0,    -- which picture in the message
  user_id    text        not null,
  image_url  text        not null,
  image_hash text        not null default '',   -- sha256 of the picture, to catch the same picture sent twice
  war_type   text        check (war_type in ('castle', 'stone')),   -- castle = ตีปราสาท (Sat), stone = พิทักษ์หิน (Sun)
  war_date   date,                               -- Thai date of the war
  score      bigint,
  rank       integer,                            -- place on the results board (all guilds)
  kills      integer,
  deaths     integer,
  extra      jsonb       not null default '{}', -- war-specific columns, e.g. stone_damage, stones_broken
  status     text        not null check (status in ('counted', 'review', 'duplicate', 'cancelled', 'rejected')),
  note       text        not null default '',
  posted_at  timestamptz not null,
  created_at timestamptz not null default now(),
  primary key (message_id, idx)
);
create index if not exists war_scores_guild_war on public.war_scores (guild_id, war_date, war_type);
create index if not exists war_scores_guild_hash on public.war_scores (guild_id, image_hash);
alter table public.score_channels enable row level security;
alter table public.war_scores enable row level security;
-- If war_scores was created before these columns existed:
alter table public.war_scores add column if not exists rank integer;
alter table public.war_scores add column if not exists kills integer;
alter table public.war_scores add column if not exists deaths integer;
alter table public.war_scores add column if not exists extra jsonb not null default '{}';

-- Every 5 minutes, read new pictures (change the URL to your Vercel domain). Uses the news cron secret.
select cron.schedule('trickster-warscores', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://upper-trickster.vercel.app/api/warscore-cron',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (select value from public.app_secrets where name = 'news_cron')),
    body := '{}'::jsonb,
    timeout_milliseconds := 300000)
$$);
