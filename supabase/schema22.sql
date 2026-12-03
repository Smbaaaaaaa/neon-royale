-- =====================================================================
-- ROYALE, Schritt 22: Arcade-Gerüst (Spieleliste in der Datenbank, unbegrenzt spielbar, Highscores).
-- Nach schema21.sql ausführen. Mehrfaches Ausführen ist unschädlich.
-- Neue Regel: Spielen ist unbegrenzt. Belohnung (Coins und Trank) gibt es pro Spiel und Tag für die ersten 3 Runden.
-- =====================================================================

create table if not exists public.arcade_games (
  id text primary key, min_seconds int not null default 5, enabled boolean not null default true);
alter table public.arcade_games enable row level security;
insert into public.arcade_games (id, min_seconds) values ('catch', 25), ('memory', 8), ('timing', 5)
  on conflict (id) do update set min_seconds = excluded.min_seconds;

alter table public.minigame_plays add column if not exists points int;
alter table public.minigame_plays add column if not exists rewarded boolean not null default false;
create index if not exists minigame_plays_game_points on public.minigame_plays (game, points desc) where finished;
create index if not exists minigame_plays_user_day on public.minigame_plays (user_id, game, day);

create or replace function public.mini_status() returns jsonb language plpgsql security definer stable set search_path = public as $$
declare u uuid := auth.uid();
begin
  return jsonb_build_object('mult', mini_mult(null), 'limit', 3,
    'by', coalesce((select jsonb_object_agg(id, mini_mult(id)) from arcade_games where enabled), '{}'::jsonb),
    'used', coalesce((select jsonb_object_agg(game, c) from (
      select game, count(*) c from minigame_plays where user_id = u and day = current_date and rewarded group by game) t), '{}'::jsonb));
end $$;

create or replace function public.mini_start(p_game text) returns uuid language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); pid uuid;
begin
  if not exists (select 1 from arcade_games where id = p_game and enabled) then raise exception 'Unbekanntes Spiel'; end if;
  if (select banned from profiles where id = u) then raise exception 'Konto gesperrt'; end if;
  -- alte, nie beendete Runden aufräumen
  delete from minigame_plays where user_id = u and not finished and started_at < now() - interval '1 day';
  insert into minigame_plays (user_id, game) values (u, p_game) returning id into pid;
  return pid;
end $$;

create or replace function public.mini_finish(p_id uuid, p_points int) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare u uuid := auth.uid(); pl minigame_plays; pts int := least(greatest(coalesce(p_points, 0), 0), 100); tier int; m int; rew bigint := 0; chance int; potion text;
  ms int; used int; prev int; capped boolean;
begin
  select * into pl from minigame_plays where id = p_id and user_id = u for update;
  if not found then raise exception 'Runde nicht gefunden'; end if;
  if pl.finished then raise exception 'Diese Runde ist schon abgerechnet'; end if;
  select min_seconds into ms from arcade_games where id = pl.game;
  if extract(epoch from now() - pl.started_at) < coalesce(ms, 5) then raise exception 'Zu schnell, die Runde zählt nicht'; end if;
  select max(points) into prev from minigame_plays where user_id = u and game = pl.game and finished;
  select count(*) into used from minigame_plays where user_id = u and game = pl.game and day = current_date and rewarded;
  capped := used >= 3;
  m := mini_mult(pl.game);
  tier := case when pts >= 95 then 5 when pts >= 75 then 4 when pts >= 50 then 3 when pts >= 25 then 2 else 1 end;
  if not capped then
    rew := (array[10000, 40000, 120000, 300000, 700000])[tier] * m;
    chance := (array[25, 40, 55, 75, 100])[tier];
    if rnd_int(100) < chance then
      potion := case when tier = 5 then (case when rnd_int(100) < 20 then 'luck15' else 'luck10' end)
                     when tier = 4 then (case when rnd_int(100) < 70 then 'luck10' else 'luck5' end) else 'luck5' end;
    end if;
    update profiles set coins = profiles.coins + rew where id = u;
    if potion is not null then insert into potions (user_id, kind, qty) values (u, potion, 1) on conflict (user_id, kind) do update set qty = potions.qty + 1; end if;
  end if;
  update minigame_plays set finished = true, points = pts, rewarded = not capped where id = p_id;
  return jsonb_build_object('points', pts, 'tier', tier, 'coins', rew, 'potion', potion, 'mult', m, 'capped', capped,
    'record', prev is null or pts > prev, 'left', greatest(0, 3 - used - (case when capped then 0 else 1 end)));
end $$;

-- Eigene Bestwerte, Anzahl Runden und der beste Spieler je Spiel
create or replace function public.arcade_stats() returns jsonb language plpgsql security definer stable set search_path = public as $$
declare u uuid := auth.uid();
begin
  return coalesce((select jsonb_object_agg(g.id, jsonb_build_object(
      'best', (select max(points) from minigame_plays where user_id = u and game = g.id and finished),
      'plays', (select count(*) from minigame_plays where user_id = u and game = g.id and finished),
      'left', greatest(0, 3 - (select count(*) from minigame_plays where user_id = u and game = g.id and day = current_date and rewarded)),
      'top', (select jsonb_build_object('name', pr.name, 'points', t.points) from (
          select user_id, max(points) points from minigame_plays where game = g.id and finished group by user_id order by max(points) desc limit 1) t
          join profiles pr on pr.id = t.user_id and not pr.hidden_lb)))
    from arcade_games g where g.enabled), '{}'::jsonb);
end $$;

-- Events dürfen jedes Arcade-Spiel betreffen
create or replace function public.admin_event2(p_kind text, p_title text, p_body text, p_mult int, p_minutes int, p_game text default null) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin_user(auth.uid()) then raise exception 'Kein Zugriff'; end if;
  if p_kind not in ('boost', 'daily', 'quest', 'box') then raise exception 'Unbekannte Event-Art'; end if;
  if nullif(p_game, '') is not null and not exists (select 1 from arcade_games where id = p_game) then raise exception 'Unbekanntes Mini-Spiel'; end if;
  insert into events (kind, title, body, mult, game, ends_at, created_by)
  values (p_kind, left(coalesce(nullif(p_title, ''), 'Event'), 60), left(coalesce(p_body, ''), 200), greatest(least(coalesce(p_mult, 2), 10), 1),
          nullif(p_game, ''), now() + make_interval(mins => greatest(least(coalesce(p_minutes, 60), 20160), 1)), auth.uid());
end $$;

revoke all on function public.mini_status(), public.mini_start(text), public.mini_finish(uuid, int), public.arcade_stats(), public.admin_event2(text, text, text, int, int, text) from public, anon;
grant execute on function public.mini_status(), public.mini_start(text), public.mini_finish(uuid, int), public.arcade_stats(), public.admin_event2(text, text, text, int, int, text) to authenticated;
