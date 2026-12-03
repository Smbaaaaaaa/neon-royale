-- =====================================================================
-- ROYALE, Schritt 19: Admin-Zugang, Geschenke und Events, Mini-Spiele, Adventskalender,
-- leichtere Quests, Mystery Box 25.000 RC. Nach schema18.sql ausführen. Mehrfaches Ausführen ist unschädlich.
-- =====================================================================

-- ---------- Quests etwas leichter ----------
insert into public.quest_defs (id, period, diff, title, metric, target, reward, potion) values
('q2_de1', 'daily', 'easy', 'Spiele 120 Runden', 'rounds', 120, 50000, null),
('q2_de2', 'daily', 'easy', 'Dreh 90-mal an der Slot Machine', 'game:slots', 90, 50000, null),
('q2_de3', 'daily', 'easy', 'Rubble 24 Lose frei', 'game:scratch', 24, 50000, null),
('q2_de4', 'daily', 'easy', 'Drehe das Glücksrad 36-mal', 'game:wheel', 36, 50000, null),
('q2_dm1', 'daily', 'medium', 'Gewinne 180 Runden', 'wins', 180, 150000, null),
('q2_dm2', 'daily', 'medium', 'Spiele 48 Runden Blackjack', 'game:blackjack', 48, 150000, null),
('q2_dm3', 'daily', 'medium', 'Wirf 120 Kugeln bei Royal Plinko', 'game:plinko', 120, 150000, null),
('q2_dm4', 'daily', 'medium', 'Gewinne 36 Runden Roulette', 'win:roulette', 36, 150000, null),
('q2_dh1', 'daily', 'hard', 'Gewinne 420 Runden', 'wins', 420, 400000, 'luck5'),
('q2_dh2', 'daily', 'hard', 'Gewinne insgesamt 30.000.000 RC', 'won', 30000000, 400000, 'luck5'),
('q2_dh3', 'daily', 'hard', 'Ein einzelner Gewinn von mindestens 15.000.000 RC', 'maxwin', 15000000, 400000, 'luck5'),
('q2_dh4', 'daily', 'hard', 'Gewinne 90 Runden am Würfeltisch', 'win:dice', 90, 400000, 'luck5'),
('q2_we1', 'weekly', 'easy', 'Spiele 900 Runden', 'rounds', 900, 500000, null),
('q2_we2', 'weekly', 'easy', 'Dreh 600-mal an der Slot Machine', 'game:slots', 600, 500000, null),
('q2_we3', 'weekly', 'easy', 'Wirf 480 Kugeln bei Royal Plinko', 'game:plinko', 480, 500000, null),
('q2_we4', 'weekly', 'easy', 'Öffne 3 Mystery Boxen', 'box', 3, 500000, null),
('q2_wm1', 'weekly', 'medium', 'Gewinne 900 Runden', 'wins', 900, 1500000, null),
('q2_wm2', 'weekly', 'medium', 'Gewinne 180 Runden Blackjack', 'win:blackjack', 180, 1500000, null),
('q2_wm3', 'weekly', 'medium', 'Spiele 48 Hold''em-Hände', 'game:holdem', 48, 1500000, null),
('q2_wm4', 'weekly', 'medium', 'Wirf 360-mal die Münze', 'game:coinflip', 360, 1500000, null),
('q2_wh1', 'weekly', 'hard', 'Gewinne 2.100 Runden', 'wins', 2100, 5000000, 'luck5'),
('q2_wh2', 'weekly', 'hard', 'Gewinne insgesamt 300.000.000 RC', 'won', 300000000, 5000000, 'luck5'),
('q2_wh3', 'weekly', 'hard', 'Ein einzelner Gewinn von mindestens 90.000.000 RC', 'maxwin', 90000000, 5000000, 'luck5'),
('q2_wh4', 'weekly', 'hard', 'Gewinne 240 Runden Roulette', 'win:roulette', 240, 5000000, 'luck5'),
('q2_ws1', 'weekly', 'super', 'Gewinne 5.400 Runden', 'wins', 5400, 15000000, 'luck10'),
('q2_ws2', 'weekly', 'super', 'Gewinne insgesamt 3.000.000.000 RC', 'won', 3000000000, 15000000, 'luck10'),
('q2_ws3', 'weekly', 'super', 'Ein einzelner Gewinn von mindestens 600.000.000 RC', 'maxwin', 600000000, 15000000, 'luck10'),
('q2_ws4', 'weekly', 'super', 'Gewinne 540 Runden Blackjack', 'win:blackjack', 540, 15000000, 'luck10'),
('q2_me1', 'monthly', 'easy', 'Spiele 4.800 Runden', 'rounds', 4800, 2000000, null),
('q2_me2', 'monthly', 'easy', 'Gewinne 2.400 Runden', 'wins', 2400, 2000000, null),
('q2_me3', 'monthly', 'easy', 'Öffne 15 Mystery Boxen', 'box', 15, 2000000, null),
('q2_me4', 'monthly', 'easy', 'Hol dir 17-mal den Tagesbonus', 'daily_claim', 17, 2000000, null),
('q2_mm1', 'monthly', 'medium', 'Gewinne 6.000 Runden', 'wins', 6000, 8000000, null),
('q2_mm2', 'monthly', 'medium', 'Gewinne insgesamt 3.000.000.000 RC', 'won', 3000000000, 8000000, null),
('q2_mm3', 'monthly', 'medium', 'Rubble 900 Lose frei', 'game:scratch', 900, 8000000, null),
('q2_mm4', 'monthly', 'medium', 'Gewinne 240 Runden Poker', 'win:poker', 240, 8000000, null),
('q2_mh1', 'monthly', 'hard', 'Gewinne 15.000 Runden', 'wins', 15000, 25000000, 'luck10'),
('q2_mh2', 'monthly', 'hard', 'Gewinne insgesamt 30.000.000.000 RC', 'won', 30000000000, 25000000, 'luck10'),
('q2_mh3', 'monthly', 'hard', 'Ein einzelner Gewinn von mindestens 3.000.000.000 RC', 'maxwin', 3000000000, 25000000, 'luck10'),
('q2_mh4', 'monthly', 'hard', 'Gewinne 480 Hold''em-Hände', 'win:holdem', 480, 25000000, 'luck10'),
('q2_ms1', 'monthly', 'super', 'Gewinne 36.000 Runden', 'wins', 36000, 80000000, 'luck15'),
('q2_ms2', 'monthly', 'super', 'Gewinne insgesamt 300.000.000.000 RC', 'won', 300000000000, 80000000, 'luck15'),
('q2_ms3', 'monthly', 'super', 'Ein einzelner Gewinn von mindestens 30.000.000.000 RC', 'maxwin', 30000000000, 80000000, 'luck15'),
('q2_ms4', 'monthly', 'super', 'Spiele 60.000 Runden', 'rounds', 60000, 80000000, 'luck15')
on conflict (id) do update set title = excluded.title, target = excluded.target, reward = excluded.reward, potion = excluded.potion;

create or replace function public.open_mystery_box(p_kind text default 'normal') returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u uuid := auth.uid(); pr profiles; cost int; res jsonb; new_coins bigint; tox boolean := (p_kind = 'toxic');
begin
  if p_kind not in ('normal', 'toxic') then raise exception 'Unbekannte Box'; end if;
  cost := case when tox then 20000000 else 25000 end;
  select * into pr from profiles where id = u for update;
  if not found then raise exception 'Kein Profil'; end if;
  if pr.coins < cost then raise exception 'Zu wenig Coins'; end if;
  update profiles set coins = coins - cost where id = u;
  res := box_roll(u, tox);
  select coins into new_coins from profiles where id = u;
  return res || jsonb_build_object('coins', new_coins);
end $$;

-- ---------- Admin ----------
alter table public.profiles add column if not exists is_admin boolean not null default false;
alter table public.profiles add column if not exists banned boolean not null default false;
alter table public.profiles add column if not exists ban_reason text;
create table if not exists public.settings (key text primary key, value text not null);
alter table public.settings enable row level security;
insert into public.settings (key, value) values ('admin_pw_hash', '8ac5068295ccbc034d3514a06f9a53a1c004731296bbb5ee2fa5f4fecb21c60f') on conflict (key) do nothing;
create table if not exists public.admin_attempts (user_id uuid primary key references auth.users(id) on delete cascade, fails int not null default 0, locked_until timestamptz);
alter table public.admin_attempts enable row level security;

create or replace function public.is_admin_user(u uuid) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from profiles where id = u), false)
$$;

-- Gesperrte Konten können keine Coins mehr bewegen (also nicht mehr spielen)
create or replace function public.block_banned() returns trigger language plpgsql as $$
begin
  if old.banned and new.coins <> old.coins then raise exception 'Dein Konto ist gesperrt'; end if;
  return new;
end $$;
drop trigger if exists trg_ban on public.profiles;
create trigger trg_ban before update of coins on public.profiles for each row execute function public.block_banned();

create or replace function public.admin_login(p_password text) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare u uuid := auth.uid(); a admin_attempts; h text;
begin
  select * into a from admin_attempts where user_id = u;
  if found and a.locked_until is not null and a.locked_until > now() then
    return jsonb_build_object('ok', false, 'msg', 'Zu viele Versuche, bitte warte ein paar Minuten.');
  end if;
  select value into h from settings where key = 'admin_pw_hash';
  if h is not null and encode(digest(coalesce(p_password, ''), 'sha256'), 'hex') = h then
    update profiles set is_admin = true where id = u;
    delete from admin_attempts where user_id = u;
    return jsonb_build_object('ok', true);
  end if;
  insert into admin_attempts (user_id, fails) values (u, 1)
    on conflict (user_id) do update set fails = admin_attempts.fails + 1,
      locked_until = case when admin_attempts.fails + 1 >= 5 then now() + interval '10 minutes' else null end;
  return jsonb_build_object('ok', false, 'msg', 'Falsches Passwort.');
end $$;

create or replace function public.admin_players(p_q text default null) returns jsonb language plpgsql security definer stable set search_path = public as $$
begin
  if not is_admin_user(auth.uid()) then raise exception 'Kein Zugriff'; end if;
  return coalesce((select jsonb_agg(to_jsonb(t)) from (
    select id, name, coins, banned, is_admin, created_at from profiles
     where p_q is null or p_q = '' or name ilike '%' || p_q || '%' order by created_at desc limit 60) t), '[]'::jsonb);
end $$;

create or replace function public.admin_ban(p_id uuid, p_ban boolean, p_reason text default null) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin_user(auth.uid()) then raise exception 'Kein Zugriff'; end if;
  if is_admin_user(p_id) then raise exception 'Admins lassen sich nicht sperren'; end if;
  update profiles set banned = p_ban, ban_reason = case when p_ban then p_reason else null end where id = p_id;
end $$;

create or replace function public.admin_delete(p_id uuid) returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if not is_admin_user(auth.uid()) then raise exception 'Kein Zugriff'; end if;
  if is_admin_user(p_id) then raise exception 'Admins lassen sich nicht löschen'; end if;
  delete from auth.users where id = p_id;
end $$;

create or replace function public.admin_gift_player(p_id uuid, p_coins bigint, p_potion text default null) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin_user(auth.uid()) then raise exception 'Kein Zugriff'; end if;
  if coalesce(p_coins, 0) > 0 then update profiles set coins = coins + p_coins where id = p_id; end if;
  if p_potion is not null and p_potion <> '' then
    if p_potion not in ('luck5', 'luck10', 'luck15', 'luck100') then raise exception 'Unbekannter Trank'; end if;
    insert into potions (user_id, kind, qty) values (p_id, p_potion, 1) on conflict (user_id, kind) do update set qty = potions.qty + 1;
  end if;
end $$;

-- ---------- Events und Geschenke für alle (erscheinen auf der Startseite) ----------
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(), kind text not null, title text not null, body text not null default '',
  coins bigint not null default 0, potion text, mult int not null default 1, ends_at timestamptz not null,
  created_at timestamptz not null default now(), created_by uuid);
create table if not exists public.event_claims (event_id uuid not null references public.events(id) on delete cascade, user_id uuid not null references auth.users(id) on delete cascade, primary key (event_id, user_id));
alter table public.events enable row level security;
alter table public.event_claims enable row level security;

create or replace function public.admin_gift_all(p_title text, p_body text, p_coins bigint, p_potion text, p_hours int) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin_user(auth.uid()) then raise exception 'Kein Zugriff'; end if;
  if coalesce(p_coins, 0) <= 0 and (p_potion is null or p_potion = '') then raise exception 'Gib Coins oder einen Trank an'; end if;
  if p_potion is not null and p_potion <> '' and p_potion not in ('luck5', 'luck10', 'luck15', 'luck100') then raise exception 'Unbekannter Trank'; end if;
  insert into events (kind, title, body, coins, potion, ends_at, created_by)
  values ('gift', left(coalesce(nullif(p_title, ''), 'Geschenk für alle'), 60), left(coalesce(p_body, ''), 200), greatest(coalesce(p_coins, 0), 0), nullif(p_potion, ''), now() + make_interval(hours => greatest(coalesce(p_hours, 24), 1)), auth.uid());
end $$;

create or replace function public.admin_event(p_title text, p_body text, p_mult int, p_minutes int) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin_user(auth.uid()) then raise exception 'Kein Zugriff'; end if;
  insert into events (kind, title, body, mult, ends_at, created_by)
  values ('boost', left(coalesce(nullif(p_title, ''), 'Mini-Spiel-Event'), 60), left(coalesce(p_body, ''), 200), greatest(least(coalesce(p_mult, 2), 10), 1), now() + make_interval(mins => greatest(coalesce(p_minutes, 60), 1)), auth.uid());
end $$;

create or replace function public.admin_end_event(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin_user(auth.uid()) then raise exception 'Kein Zugriff'; end if;
  update events set ends_at = now() where id = p_id;
end $$;

create or replace function public.events_active() returns jsonb language plpgsql security definer stable set search_path = public as $$
declare u uuid := auth.uid();
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'kind', e.kind, 'title', e.title, 'body', e.body, 'coins', e.coins, 'potion', e.potion,
      'mult', e.mult, 'ends_at', e.ends_at, 'claimed', exists (select 1 from event_claims c where c.event_id = e.id and c.user_id = u)) order by e.created_at desc)
    from events e where e.ends_at > now()), '[]'::jsonb);
end $$;

create or replace function public.gift_claim(p_id uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); e events;
begin
  select * into e from events where id = p_id and kind = 'gift' and ends_at > now();
  if not found then raise exception 'Dieses Geschenk gibt es nicht mehr'; end if;
  insert into event_claims (event_id, user_id) values (p_id, u) on conflict do nothing;
  if not found then raise exception 'Du hast dieses Geschenk schon abgeholt'; end if;
  if e.coins > 0 then update profiles set coins = coins + e.coins where id = u; end if;
  if e.potion is not null then insert into potions (user_id, kind, qty) values (u, e.potion, 1) on conflict (user_id, kind) do update set qty = potions.qty + 1; end if;
  return jsonb_build_object('coins', e.coins, 'potion', e.potion);
end $$;

-- ---------- Mini-Spiele: einfach, mit Geschick, 3 Versuche pro Spiel und Tag ----------
create table if not exists public.minigame_plays (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade, game text not null,
  started_at timestamptz not null default now(), finished boolean not null default false, day date not null default current_date);
alter table public.minigame_plays enable row level security;

create or replace function public.mini_mult() returns int language sql stable security definer set search_path = public as $$
  select coalesce(max(mult), 1) from events where kind = 'boost' and ends_at > now()
$$;

create or replace function public.mini_status() returns jsonb language plpgsql security definer stable set search_path = public as $$
declare u uuid := auth.uid();
begin
  return jsonb_build_object('mult', mini_mult(), 'limit', 3, 'used', coalesce((select jsonb_object_agg(game, c) from (
    select game, count(*) c from minigame_plays where user_id = u and day = current_date group by game) t), '{}'::jsonb));
end $$;

create or replace function public.mini_start(p_game text) returns uuid language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); n int; pid uuid;
begin
  if p_game not in ('catch', 'memory', 'timing') then raise exception 'Unbekanntes Mini-Spiel'; end if;
  select count(*) into n from minigame_plays where user_id = u and game = p_game and day = current_date;
  if n >= 3 then raise exception 'Heute keine Versuche mehr, morgen geht es weiter'; end if;
  insert into minigame_plays (user_id, game) values (u, p_game) returning id into pid;
  return pid;
end $$;

-- Punkte (0 bis 100) bestimmen die Belohnung: Coins immer, Trank mit mindestens 25 % Chance, bei besseren Ergebnissen mehr
create or replace function public.mini_finish(p_id uuid, p_points int) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare u uuid := auth.uid(); pl minigame_plays; pts int := least(greatest(coalesce(p_points, 0), 0), 100); tier int; m int := mini_mult(); coins bigint; chance int; potion text;
begin
  select * into pl from minigame_plays where id = p_id and user_id = u for update;
  if not found then raise exception 'Runde nicht gefunden'; end if;
  if pl.finished then raise exception 'Diese Runde ist schon abgerechnet'; end if;
  if extract(epoch from now() - pl.started_at) < (case pl.game when 'catch' then 25 when 'memory' then 8 else 5 end) then raise exception 'Zu schnell, die Runde zählt nicht'; end if;
  update minigame_plays set finished = true where id = p_id;
  tier := case when pts >= 95 then 5 when pts >= 75 then 4 when pts >= 50 then 3 when pts >= 25 then 2 else 1 end;
  coins := (array[10000, 40000, 120000, 300000, 700000])[tier] * m;
  chance := (array[25, 40, 55, 75, 100])[tier];
  if rnd_int(100) < chance then
    potion := case when tier = 5 then (case when rnd_int(100) < 20 then 'luck15' else 'luck10' end)
                   when tier = 4 then (case when rnd_int(100) < 70 then 'luck10' else 'luck5' end) else 'luck5' end;
  end if;
  update profiles set coins = coins + mini_finish.coins where id = u;
  if potion is not null then insert into potions (user_id, kind, qty) values (u, potion, 1) on conflict (user_id, kind) do update set qty = potions.qty + 1; end if;
  return jsonb_build_object('points', pts, 'tier', tier, 'coins', coins, 'potion', potion, 'mult', m);
end $$;

-- ---------- Adventskalender (Berliner Zeit, 1. bis 24. Dezember) ----------
create table if not exists public.advent_rewards (day int primary key, coins bigint not null, potion text);
create table if not exists public.advent_claims (user_id uuid not null references auth.users(id) on delete cascade, year int not null, day int not null, primary key (user_id, year, day));
alter table public.advent_rewards enable row level security;
alter table public.advent_claims enable row level security;
insert into public.advent_rewards (day, coins, potion)
select d, case when d = 24 then 5000000 else 150000 + d * 50000 end,
       case when d in (3, 9, 15, 21) then 'luck5' when d in (6, 12, 18) then 'luck10' when d = 24 then 'luck15' else null end
  from generate_series(1, 24) d
on conflict (day) do update set coins = excluded.coins, potion = excluded.potion;

create or replace function public.advent_state() returns jsonb language plpgsql security definer stable set search_path = public as $$
declare u uuid := auth.uid(); d date := (now() at time zone 'Europe/Berlin')::date; y int := extract(year from d)::int;
begin
  return jsonb_build_object('month', extract(month from d)::int, 'day', extract(day from d)::int, 'year', y,
    'opened', coalesce((select jsonb_agg(day order by day) from advent_claims where user_id = u and year = y), '[]'::jsonb),
    'rewards', coalesce((select jsonb_agg(jsonb_build_object('day', r.day, 'coins', r.coins, 'potion', r.potion)) from advent_rewards r
                         join advent_claims c on c.day = r.day and c.user_id = u and c.year = y), '[]'::jsonb));
end $$;

create or replace function public.advent_open(p_day int) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); d date := (now() at time zone 'Europe/Berlin')::date; r advent_rewards;
begin
  if extract(month from d) <> 12 then raise exception 'Der Adventskalender öffnet am 1. Dezember'; end if;
  if p_day < 1 or p_day > 24 or p_day > extract(day from d) then raise exception 'Dieses Türchen ist noch zu'; end if;
  select * into r from advent_rewards where day = p_day;
  insert into advent_claims (user_id, year, day) values (u, extract(year from d)::int, p_day) on conflict do nothing;
  if not found then raise exception 'Dieses Türchen hast du schon geöffnet'; end if;
  update profiles set coins = coins + r.coins where id = u;
  if r.potion is not null then insert into potions (user_id, kind, qty) values (u, r.potion, 1) on conflict (user_id, kind) do update set qty = potions.qty + 1; end if;
  return jsonb_build_object('coins', r.coins, 'potion', r.potion);
end $$;

-- ---------- Rechte ----------
revoke all on function public.is_admin_user(uuid), public.mini_mult(), public.block_banned() from public, anon, authenticated;
revoke all on function public.admin_login(text), public.admin_players(text), public.admin_ban(uuid, boolean, text), public.admin_delete(uuid),
  public.admin_gift_player(uuid, bigint, text), public.admin_gift_all(text, text, bigint, text, int), public.admin_event(text, text, int, int), public.admin_end_event(uuid),
  public.events_active(), public.gift_claim(uuid), public.mini_status(), public.mini_start(text), public.mini_finish(uuid, int),
  public.advent_state(), public.advent_open(int), public.open_mystery_box(text) from public, anon;
grant execute on function public.admin_login(text), public.admin_players(text), public.admin_ban(uuid, boolean, text), public.admin_delete(uuid),
  public.admin_gift_player(uuid, bigint, text), public.admin_gift_all(text, text, bigint, text, int), public.admin_event(text, text, int, int), public.admin_end_event(uuid),
  public.events_active(), public.gift_claim(uuid), public.mini_status(), public.mini_start(text), public.mini_finish(uuid, int),
  public.advent_state(), public.advent_open(int), public.open_mystery_box(text) to authenticated;
