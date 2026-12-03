-- =====================================================================
-- ROYALE, Schritt 20: Spieler von der Rangliste nehmen, Event-Vorlagen (Mini-Spiele, Tagesbonus, Quests, Boxen).
-- Nach schema19.sql ausführen. Mehrfaches Ausführen ist unschädlich.
-- =====================================================================

-- ---------- Rangliste: Spieler ausblenden ----------
alter table public.profiles add column if not exists hidden_lb boolean not null default false;

create or replace function public.admin_hide_lb(p_id uuid, p_hide boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin_user(auth.uid()) then raise exception 'Kein Zugriff'; end if;
  update profiles set hidden_lb = p_hide where id = p_id;
end $$;

create or replace function public.admin_players(p_q text default null) returns jsonb language plpgsql security definer stable set search_path = public as $$
begin
  if not is_admin_user(auth.uid()) then raise exception 'Kein Zugriff'; end if;
  return coalesce((select jsonb_agg(to_jsonb(t)) from (
    select id, name, coins, banned, is_admin, hidden_lb, created_at from profiles
     where p_q is null or p_q = '' or name ilike '%' || p_q || '%' order by created_at desc limit 60) t), '[]'::jsonb);
end $$;

create or replace function public.get_leaderboard(p_game text) returns jsonb
language plpgsql security definer stable set search_path = public as $$
begin
  if p_game = 'peak' then
    return coalesce((select jsonb_agg(to_jsonb(t)) from (select id, name, eq, peak as value from profiles where not hidden_lb order by peak desc, name limit 20) t), '[]'::jsonb);
  elsif p_game = 'won' then
    return coalesce((select jsonb_agg(to_jsonb(t)) from (
      select pr.id, pr.name, pr.eq, sum(s.won)::bigint as value from stats s join profiles pr on pr.id = s.user_id
      where not pr.hidden_lb
      group by pr.id having sum(s.won) > 0 order by sum(s.won) desc, pr.name limit 20) t), '[]'::jsonb);
  elsif p_game = 'ranked' then
    return coalesce((select jsonb_agg(to_jsonb(t)) from (
      select pr.id, pr.name, pr.eq, s.wins as value, s.rounds from stats s join profiles pr on pr.id = s.user_id
      where s.game = 'ranked' and not pr.hidden_lb order by s.wins desc, s.rounds desc, pr.name limit 20) t), '[]'::jsonb);
  end if;
  return coalesce((select jsonb_agg(to_jsonb(t)) from (
    select pr.id, pr.name, pr.eq, sum(s.rounds)::int as value from stats s join profiles pr on pr.id = s.user_id
    where (p_game = 'all' or s.game = p_game) and not pr.hidden_lb group by pr.id order by sum(s.rounds) desc, pr.name limit 20) t), '[]'::jsonb);
end $$;

-- ---------- Events: mehrere Arten ----------
-- boost = Mini-Spiele (game leer = alle), daily = Tagesbonus, quest = Quest-Belohnungen, box = Boxen billiger (mult 2 = halber Preis)
alter table public.events add column if not exists game text;

create or replace function public.ev_mult(p_kind text, p_game text default null) returns int language sql stable security definer set search_path = public as $$
  select coalesce(max(mult), 1) from events where kind = p_kind and ends_at > now() and (game is null or p_game is null or game = p_game)
$$;

drop function if exists public.mini_mult();
create or replace function public.mini_mult(p_game text default null) returns int language sql stable security definer set search_path = public as $$
  select ev_mult('boost', p_game)
$$;

create or replace function public.mini_status() returns jsonb language plpgsql security definer stable set search_path = public as $$
declare u uuid := auth.uid();
begin
  return jsonb_build_object('mult', mini_mult(null), 'by', jsonb_build_object('catch', mini_mult('catch'), 'memory', mini_mult('memory'), 'timing', mini_mult('timing')),
    'limit', 3, 'used', coalesce((select jsonb_object_agg(game, c) from (
    select game, count(*) c from minigame_plays where user_id = u and day = current_date group by game) t), '{}'::jsonb));
end $$;

create or replace function public.mini_finish(p_id uuid, p_points int) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare u uuid := auth.uid(); pl minigame_plays; pts int := least(greatest(coalesce(p_points, 0), 0), 100); tier int; m int; rew bigint; chance int; potion text;
begin
  select * into pl from minigame_plays where id = p_id and user_id = u for update;
  if not found then raise exception 'Runde nicht gefunden'; end if;
  if pl.finished then raise exception 'Diese Runde ist schon abgerechnet'; end if;
  if extract(epoch from now() - pl.started_at) < (case pl.game when 'catch' then 25 when 'memory' then 8 else 5 end) then raise exception 'Zu schnell, die Runde zählt nicht'; end if;
  m := mini_mult(pl.game);
  update minigame_plays set finished = true where id = p_id;
  tier := case when pts >= 95 then 5 when pts >= 75 then 4 when pts >= 50 then 3 when pts >= 25 then 2 else 1 end;
  rew := (array[10000, 40000, 120000, 300000, 700000])[tier] * m;
  chance := (array[25, 40, 55, 75, 100])[tier];
  if rnd_int(100) < chance then
    potion := case when tier = 5 then (case when rnd_int(100) < 20 then 'luck15' else 'luck10' end)
                   when tier = 4 then (case when rnd_int(100) < 70 then 'luck10' else 'luck5' end) else 'luck5' end;
  end if;
  update profiles set coins = profiles.coins + rew where id = u;
  if potion is not null then insert into potions (user_id, kind, qty) values (u, potion, 1) on conflict (user_id, kind) do update set qty = potions.qty + 1; end if;
  return jsonb_build_object('points', pts, 'tier', tier, 'coins', rew, 'potion', potion, 'mult', m);
end $$;

create or replace function public.admin_event2(p_kind text, p_title text, p_body text, p_mult int, p_minutes int, p_game text default null) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin_user(auth.uid()) then raise exception 'Kein Zugriff'; end if;
  if p_kind not in ('boost', 'daily', 'quest', 'box') then raise exception 'Unbekannte Event-Art'; end if;
  if p_game is not null and p_game not in ('catch', 'memory', 'timing') then raise exception 'Unbekanntes Mini-Spiel'; end if;
  insert into events (kind, title, body, mult, game, ends_at, created_by)
  values (p_kind, left(coalesce(nullif(p_title, ''), 'Event'), 60), left(coalesce(p_body, ''), 200), greatest(least(coalesce(p_mult, 2), 10), 1),
          nullif(p_game, ''), now() + make_interval(mins => greatest(least(coalesce(p_minutes, 60), 20160), 1)), auth.uid());
end $$;

create or replace function public.events_active() returns jsonb language plpgsql security definer stable set search_path = public as $$
declare u uuid := auth.uid();
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'kind', e.kind, 'title', e.title, 'body', e.body, 'coins', e.coins, 'potion', e.potion,
      'mult', e.mult, 'game', e.game, 'ends_at', e.ends_at, 'claimed', exists (select 1 from event_claims c where c.event_id = e.id and c.user_id = u)) order by e.created_at desc)
    from events e where e.ends_at > now()), '[]'::jsonb);
end $$;

-- ---------- Auswirkungen der Events ----------
create or replace function public.claim_bonus(p_id text) returns void
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); it items;
begin
  select * into it from items where id = p_id and type = 'bonus';
  if not found then raise exception 'Diesen Bonus gibt es nicht'; end if;
  insert into bonus_claims (user_id, item_id, last_date) values (u, p_id, current_date)
    on conflict (user_id, item_id) do update set last_date = current_date where bonus_claims.last_date < current_date;
  if not found then raise exception 'Heute schon abgeholt'; end if;
  update profiles set coins = coins + it.bonus * ev_mult('daily') where id = u;
  if not found then raise exception 'Kein Profil'; end if;
end $$;

create or replace function public.quest_claim(p_id text) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); a record; qp quest_progress; m int := ev_mult('quest');
begin
  select * into a from quest_active() where id = p_id;
  if not found then raise exception 'Diese Quest ist gerade nicht aktiv'; end if;
  select * into qp from quest_progress where user_id = u and quest_id = a.id and period_key = a.pkey for update;
  if not found or qp.value < a.target then raise exception 'Die Quest ist noch nicht geschafft'; end if;
  if qp.claimed then raise exception 'Die Belohnung ist schon abgeholt'; end if;
  update quest_progress set claimed = true where user_id = u and quest_id = a.id and period_key = a.pkey;
  update profiles set coins = coins + a.reward * m where id = u;
  if a.potion is not null then
    insert into potions (user_id, kind, qty) values (u, a.potion, 1) on conflict (user_id, kind) do update set qty = potions.qty + 1;
  end if;
  return jsonb_build_object('reward', a.reward * m, 'potion', a.potion);
end $$;

create or replace function public.open_mystery_box(p_kind text default 'normal') returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u uuid := auth.uid(); pr profiles; cost int; res jsonb; new_coins bigint; tox boolean := (p_kind = 'toxic');
begin
  if p_kind not in ('normal', 'toxic') then raise exception 'Unbekannte Box'; end if;
  cost := (case when tox then 20000000 else 25000 end) / ev_mult('box');
  select * into pr from profiles where id = u for update;
  if not found then raise exception 'Kein Profil'; end if;
  if pr.coins < cost then raise exception 'Zu wenig Coins'; end if;
  update profiles set coins = coins - cost where id = u;
  res := box_roll(u, tox);
  select coins into new_coins from profiles where id = u;
  return res || jsonb_build_object('coins', new_coins);
end $$;

-- ---------- Rechte ----------
revoke all on function public.admin_hide_lb(uuid, boolean), public.admin_event2(text, text, text, int, int, text), public.ev_mult(text, text), public.mini_mult(text) from public, anon, authenticated;
grant execute on function public.admin_hide_lb(uuid, boolean), public.admin_event2(text, text, text, int, int, text) to authenticated;
revoke all on function public.admin_players(text), public.get_leaderboard(text), public.mini_status(), public.mini_finish(uuid, int), public.events_active(),
  public.claim_bonus(text), public.quest_claim(text), public.open_mystery_box(text) from public, anon;
grant execute on function public.admin_players(text), public.get_leaderboard(text), public.mini_status(), public.mini_finish(uuid, int), public.events_active(),
  public.claim_bonus(text), public.quest_claim(text), public.open_mystery_box(text) to authenticated;
