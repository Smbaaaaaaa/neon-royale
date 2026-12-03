-- =====================================================================
-- ROYALE, Schritt 18: Preise mal 1.000, kompletter Inventar-Reset (einmalig), ein Tagesbonus (250.000),
-- viel schwerere Quests mit Super-Stufe und Glückstränken, Code 1871, Profil löschen
-- Nach schema17.sql ausführen. Der Reset läuft nur beim allerersten Ausführen, danach nie wieder.
-- =====================================================================

-- ---------- Einmaliger Reset: alle Inventare leeren, alle auf Standard-Ausrüstung ----------
create table if not exists public.migrations (name text primary key, done_at timestamptz not null default now());
do $$ begin
  if not exists (select 1 from public.migrations where name = 'reset_inventory_v1') then
    delete from public.inventory;
    update public.profiles set eq = '{"avatar": "ace-of-spades", "frame": "silverline", "cardback": "matte-black", "felt": "classic-green", "chip": "classic-black", "dice": "classic-black", "anim": "classic-flip", "bg": "matte-black", "namefx": "pure-white", "accent": "silver"}'::jsonb;
    insert into public.migrations (name) values ('reset_inventory_v1');
  end if;
end $$;

-- ---------- Preise (feste Werte, deshalb gefahrlos mehrfach ausführbar) ----------
update public.items set price = case rarity when 'common' then 1000000 when 'rare' then 5000000 when 'epic' then 15000000
  when 'legendary' then 25000000 when 'mythic' then 50000000 else price end
 where not is_default and type <> 'bonus';

-- ---------- Ein einziger Tagesbonus ----------
delete from public.items where id in ('starter3', 'bonus-15k', 'bonus-25k');
insert into public.items (id, type, val, name, rarity, price, bonus, is_default, collection)
values ('bonus-daily', 'bonus', 'bonus', 'Täglicher Bonus', null, 0, 250000, false, null)
on conflict (id) do update set name = excluded.name, bonus = excluded.bonus;

-- ---------- Tränke ----------
create table if not exists public.potions (
  user_id uuid not null references auth.users(id) on delete cascade, kind text not null, qty bigint not null default 0, primary key (user_id, kind));
alter table public.potions enable row level security;
drop policy if exists "eigene Tränke" on public.potions;
create policy "eigene Tränke" on public.potions for select to authenticated using (user_id = auth.uid());

create or replace function public.potion_take(u uuid, k text) returns int language plpgsql security definer set search_path = public as $$
declare ch int;
begin
  if k is null or k = '' then return 0; end if;
  ch := case k when 'luck5' then 500 when 'luck10' then 1000 when 'luck15' then 1500 when 'luck100' then 10000 else null end;
  if ch is null then raise exception 'Unbekannter Trank'; end if;
  update potions set qty = qty - 1 where user_id = u and kind = k and qty > 0;
  if not found then raise exception 'Du hast diesen Trank nicht (mehr)'; end if;
  return ch;
end $$;

-- Karte an eine bestimmte Stelle des Stapels legen (für den Trank bei Blackjack und Video Poker)
create or replace function public.deck_put(d jsonb, pos int, r int, s int) returns jsonb language plpgsql immutable set search_path = public as $$
declare i int; tmp jsonb;
begin
  select (o - 1)::int into i from jsonb_array_elements(d) with ordinality t(c, o) where (c->>'r')::int = r and (c->>'s')::int = s limit 1;
  if i is null then return d; end if;
  tmp := d -> pos;
  d := jsonb_set(d, array[pos::text], d -> i);
  return jsonb_set(d, array[i::text], tmp);
end $$;

create or replace function public.dice_mult(k text, d1 int, d2 int) returns int language sql immutable as $$
  select case k
    when 'low' then (case when d1 + d2 <= 6 then 230 else 0 end)
    when 'high' then (case when d1 + d2 >= 8 then 230 else 0 end)
    when 'seven' then (case when d1 + d2 = 7 then 580 else 0 end)
    when 'double' then (case when d1 = d2 then 580 else 0 end)
    when 'even' then (case when (d1 + d2) % 2 = 0 then 192 else 0 end)
    when 'odd' then (case when (d1 + d2) % 2 = 1 then 192 else 0 end)
    else null end
$$;

-- ---------- Quests neu ----------
alter table public.quest_defs add column if not exists potion text;
delete from public.quest_defs where id not like 'q2\_%';
delete from public.quest_progress where quest_id not like 'q2\_%';
insert into public.quest_defs (id, period, diff, title, metric, target, reward, potion) values
('q2_de1', 'daily', 'easy', 'Spiele 200 Runden', 'rounds', 200, 50000, null),
('q2_de2', 'daily', 'easy', 'Dreh 150-mal an der Slot Machine', 'game:slots', 150, 50000, null),
('q2_de3', 'daily', 'easy', 'Rubble 40 Lose frei', 'game:scratch', 40, 50000, null),
('q2_de4', 'daily', 'easy', 'Drehe das Glücksrad 60-mal', 'game:wheel', 60, 50000, null),
('q2_dm1', 'daily', 'medium', 'Gewinne 300 Runden', 'wins', 300, 150000, null),
('q2_dm2', 'daily', 'medium', 'Spiele 80 Runden Blackjack', 'game:blackjack', 80, 150000, null),
('q2_dm3', 'daily', 'medium', 'Wirf 200 Kugeln bei Royal Plinko', 'game:plinko', 200, 150000, null),
('q2_dm4', 'daily', 'medium', 'Gewinne 60 Runden Roulette', 'win:roulette', 60, 150000, null),
('q2_dh1', 'daily', 'hard', 'Gewinne 700 Runden', 'wins', 700, 400000, 'luck5'),
('q2_dh2', 'daily', 'hard', 'Gewinne insgesamt 50.000.000 RC', 'won', 50000000, 400000, 'luck5'),
('q2_dh3', 'daily', 'hard', 'Ein einzelner Gewinn von mindestens 25.000.000 RC', 'maxwin', 25000000, 400000, 'luck5'),
('q2_dh4', 'daily', 'hard', 'Gewinne 150 Runden am Würfeltisch', 'win:dice', 150, 400000, 'luck5'),
('q2_we1', 'weekly', 'easy', 'Spiele 1.500 Runden', 'rounds', 1500, 500000, null),
('q2_we2', 'weekly', 'easy', 'Dreh 1.000-mal an der Slot Machine', 'game:slots', 1000, 500000, null),
('q2_we3', 'weekly', 'easy', 'Wirf 800 Kugeln bei Royal Plinko', 'game:plinko', 800, 500000, null),
('q2_we4', 'weekly', 'easy', 'Öffne 5 Mystery Boxen', 'box', 5, 500000, null),
('q2_wm1', 'weekly', 'medium', 'Gewinne 1.500 Runden', 'wins', 1500, 1500000, null),
('q2_wm2', 'weekly', 'medium', 'Gewinne 300 Runden Blackjack', 'win:blackjack', 300, 1500000, null),
('q2_wm3', 'weekly', 'medium', 'Spiele 80 Hold''em-Hände', 'game:holdem', 80, 1500000, null),
('q2_wm4', 'weekly', 'medium', 'Wirf 600-mal die Münze', 'game:coinflip', 600, 1500000, null),
('q2_wh1', 'weekly', 'hard', 'Gewinne 3.500 Runden', 'wins', 3500, 5000000, 'luck5'),
('q2_wh2', 'weekly', 'hard', 'Gewinne insgesamt 500.000.000 RC', 'won', 500000000, 5000000, 'luck5'),
('q2_wh3', 'weekly', 'hard', 'Ein einzelner Gewinn von mindestens 150.000.000 RC', 'maxwin', 150000000, 5000000, 'luck5'),
('q2_wh4', 'weekly', 'hard', 'Gewinne 400 Runden Roulette', 'win:roulette', 400, 5000000, 'luck5'),
('q2_ws1', 'weekly', 'super', 'Gewinne 9.000 Runden', 'wins', 9000, 15000000, 'luck10'),
('q2_ws2', 'weekly', 'super', 'Gewinne insgesamt 5.000.000.000 RC', 'won', 5000000000, 15000000, 'luck10'),
('q2_ws3', 'weekly', 'super', 'Ein einzelner Gewinn von mindestens 1.000.000.000 RC', 'maxwin', 1000000000, 15000000, 'luck10'),
('q2_ws4', 'weekly', 'super', 'Gewinne 900 Runden Blackjack', 'win:blackjack', 900, 15000000, 'luck10'),
('q2_me1', 'monthly', 'easy', 'Spiele 8.000 Runden', 'rounds', 8000, 2000000, null),
('q2_me2', 'monthly', 'easy', 'Gewinne 4.000 Runden', 'wins', 4000, 2000000, null),
('q2_me3', 'monthly', 'easy', 'Öffne 25 Mystery Boxen', 'box', 25, 2000000, null),
('q2_me4', 'monthly', 'easy', 'Hol dir 28-mal den Tagesbonus', 'daily_claim', 28, 2000000, null),
('q2_mm1', 'monthly', 'medium', 'Gewinne 10.000 Runden', 'wins', 10000, 8000000, null),
('q2_mm2', 'monthly', 'medium', 'Gewinne insgesamt 5.000.000.000 RC', 'won', 5000000000, 8000000, null),
('q2_mm3', 'monthly', 'medium', 'Rubble 1.500 Lose frei', 'game:scratch', 1500, 8000000, null),
('q2_mm4', 'monthly', 'medium', 'Gewinne 400 Runden Poker', 'win:poker', 400, 8000000, null),
('q2_mh1', 'monthly', 'hard', 'Gewinne 25.000 Runden', 'wins', 25000, 25000000, 'luck10'),
('q2_mh2', 'monthly', 'hard', 'Gewinne insgesamt 50.000.000.000 RC', 'won', 50000000000, 25000000, 'luck10'),
('q2_mh3', 'monthly', 'hard', 'Ein einzelner Gewinn von mindestens 5.000.000.000 RC', 'maxwin', 5000000000, 25000000, 'luck10'),
('q2_mh4', 'monthly', 'hard', 'Gewinne 800 Hold''em-Hände', 'win:holdem', 800, 25000000, 'luck10'),
('q2_ms1', 'monthly', 'super', 'Gewinne 60.000 Runden', 'wins', 60000, 80000000, 'luck15'),
('q2_ms2', 'monthly', 'super', 'Gewinne insgesamt 500.000.000.000 RC', 'won', 500000000000, 80000000, 'luck15'),
('q2_ms3', 'monthly', 'super', 'Ein einzelner Gewinn von mindestens 50.000.000.000 RC', 'maxwin', 50000000000, 80000000, 'luck15'),
('q2_ms4', 'monthly', 'super', 'Spiele 100.000 Runden', 'rounds', 100000, 80000000, 'luck15')
on conflict (id) do update set period = excluded.period, diff = excluded.diff, title = excluded.title, metric = excluded.metric,
  target = excluded.target, reward = excluded.reward, potion = excluded.potion;

drop function if exists public.quest_active();
create or replace function public.quest_active() returns table (id text, period text, pkey text, diff text, title text, metric text, target bigint, reward bigint, potion text)
language sql stable security definer set search_path = public as $$
  select d.id, d.period, k.pkey, d.diff, d.title, d.metric, d.target, d.reward, d.potion
  from (select 'daily'::text as period, current_date::text as pkey
        union all select 'weekly', date_trunc('week', current_date)::date::text
        union all select 'monthly', date_trunc('month', current_date)::date::text) k
  join (select *, row_number() over (partition by period, diff order by id) as rn, count(*) over (partition by period, diff) as cnt from quest_defs) d on d.period = k.period
  where d.rn = 1 + ((hashtext(k.pkey || d.diff)::bigint & 2147483647) % d.cnt)
$$;

create or replace function public.quest_list() returns jsonb language plpgsql security definer stable set search_path = public as $$
declare u uuid := auth.uid();
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'period', a.period, 'pkey', a.pkey, 'diff', a.diff, 'title', a.title,
      'target', a.target, 'reward', a.reward, 'potion', a.potion, 'value', coalesce(qp.value, 0), 'claimed', coalesce(qp.claimed, false))
      order by (case a.period when 'daily' then 1 when 'weekly' then 2 else 3 end), (case a.diff when 'easy' then 1 when 'medium' then 2 when 'hard' then 3 else 4 end))
    from quest_active() a left join quest_progress qp on qp.user_id = u and qp.quest_id = a.id and qp.period_key = a.pkey), '[]'::jsonb);
end $$;

drop function if exists public.quest_claim(text);
create or replace function public.quest_claim(p_id text) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); a record; qp quest_progress;
begin
  select * into a from quest_active() where id = p_id;
  if not found then raise exception 'Diese Quest ist gerade nicht aktiv'; end if;
  select * into qp from quest_progress where user_id = u and quest_id = a.id and period_key = a.pkey for update;
  if not found or qp.value < a.target then raise exception 'Die Quest ist noch nicht geschafft'; end if;
  if qp.claimed then raise exception 'Die Belohnung ist schon abgeholt'; end if;
  update quest_progress set claimed = true where user_id = u and quest_id = a.id and period_key = a.pkey;
  update profiles set coins = coins + a.reward where id = u;
  if a.potion is not null then
    insert into potions (user_id, kind, qty) values (u, a.potion, 1) on conflict (user_id, kind) do update set qty = potions.qty + 1;
  end if;
  return jsonb_build_object('reward', a.reward, 'potion', a.potion);
end $$;

-- ---------- Spiele mit Trank (alte Fassungen entfernen, neue mit Trank-Parameter) ----------
drop function if exists public.play_slots(int);
drop function if exists public.play_roulette(jsonb);
drop function if exists public.bj_deal(int);
drop function if exists public.poker_deal(int);
drop function if exists public.scratch_buy(int);
drop function if exists public.play_plinko(int);
drop function if exists public.play_wheel(int);
drop function if exists public.play_coin(int, text);
drop function if exists public.play_dice(jsonb);

create or replace function public.play_slots(p_bet int, p_potion text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  u uuid := auth.uid(); pr profiles;
  syms text[] := array['cherry','lemon','bell','bar','seven','diamond'];
  w int[] := array[33,28,17,11,7,4];
  pays jsonb := '{"cherry":[1,2,7],"lemon":[1,3,10],"bell":[2,6,17],"bar":[4,11,34],"seven":[9,27,95],"diamond":[15,45,170]}';
  lns int[] := array[[1,1,1,1,1],[0,0,0,0,0],[2,2,2,2,2],[0,1,2,1,0],[2,1,0,1,2],[0,0,1,2,2],[2,2,1,0,0],[1,0,0,0,1],[1,2,2,2,1]];
  g text[]; r int; acc int; i int; j int; k int; li int; s text; n int; m int;
  pay bigint; total bigint := 0; wins jsonb := '[]'::jsonb; qn int := 0; forced boolean := false; tries int := 0;
begin
  if p_bet < 2 or p_bet > 1000000000000 then raise exception 'Ungültiger Einsatz'; end if;
  select * into pr from profiles where id = u for update;
  if not found then raise exception 'Kein Profil'; end if;
  if pr.coins < p_bet then raise exception 'Zu wenig Coins'; end if;
  qn := potion_take(u, p_potion);
  loop
    total := 0; wins := '[]'::jsonb;
  g := array_fill(''::text, array[5,3]);
  for i in 1..5 loop
    for j in 1..3 loop
      r := rnd_int(100); acc := 0;
      for k in 1..6 loop
        acc := acc + w[k];
        if r < acc then g[i][j] := syms[k]; exit; end if;
      end loop;
    end loop;
  end loop;
  for li in 1..9 loop
    s := g[1][lns[li][1] + 1]; n := 1;
    while n < 5 and g[n + 1][lns[li][n + 1] + 1] = s loop n := n + 1; end loop;
    if n >= 3 then
      pay := round(((pays -> s -> (n - 3))::text)::numeric * p_bet / 2.0);
      total := total + pay;
      wins := wins || jsonb_build_object('line', li - 1, 'symbol', s, 'count', n, 'dir', 1, 'pay', pay);
    end if;
    if n < 5 then
      s := g[5][lns[li][5] + 1]; m := 1;
      while m < 5 and g[5 - m][lns[li][5 - m] + 1] = s loop m := m + 1; end loop;
      if m >= 3 then
        pay := round(((pays -> s -> (m - 3))::text)::numeric * p_bet / 2.0);
        total := total + pay;
        wins := wins || jsonb_build_object('line', li - 1, 'symbol', s, 'count', m, 'dir', -1, 'pay', pay);
      end if;
    end if;
  end loop;
    if total > p_bet then exit; end if;
    if not forced and (qn = 0 or rnd_int(10000) >= qn) then exit; end if;
    forced := true; tries := tries + 1; exit when tries > 300;
  end loop;
  update profiles set coins = coins - p_bet + total where id = u;
  perform bump_stat(u, 'slots', p_bet, total);
  return jsonb_build_object('grid', to_jsonb(g), 'wins', wins, 'total', total, 'coins', pr.coins - p_bet + total);
end $$;

create or replace function public.play_roulette(p_bets jsonb, p_potion text default null, p_pkey text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  u uuid := auth.uid(); pr profiles; e record; k text; amt bigint; m int; n int;
  stake bigint := 0; pay bigint := 0; qn int := 0;
  red int[] := array[1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36];
begin
  if p_bets is null or jsonb_typeof(p_bets) <> 'object' then raise exception 'Ungültige Wetten'; end if;
  select * into pr from profiles where id = u for update;
  if not found then raise exception 'Kein Profil'; end if;
  qn := potion_take(u, p_potion);
  n := rnd_int(37);
  if qn > 0 then
    if p_pkey is null or roulette_mult(p_pkey, 0) is null or not jsonb_exists(p_bets, p_pkey) then raise exception 'Wähle ein Feld, auf dem du gesetzt hast, für den Trank'; end if;
    if coalesce(roulette_mult(p_pkey, n), 0) = 0 and rnd_int(10000) < qn then
      select x into n from generate_series(0, 36) x where roulette_mult(p_pkey, x) > 0 order by ('x' || encode(gen_random_bytes(4), 'hex'))::bit(32)::bigint limit 1;
    end if;
  end if;
  for e in select key, value from jsonb_each_text(p_bets) loop
    k := e.key; amt := e.value::bigint;
    if amt <= 0 then raise exception 'Ungültiger Einsatz'; end if;
    stake := stake + amt;
    m := case
      when k ~ '^n([0-9]|[12][0-9]|3[0-6])$' then (case when substr(k, 2)::int = n then 36 else 0 end)
      when k = 'red'   then (case when n = any(red) then 2 else 0 end)
      when k = 'black' then (case when n > 0 and not (n = any(red)) then 2 else 0 end)
      when k = 'even'  then (case when n > 0 and n % 2 = 0 then 2 else 0 end)
      when k = 'odd'   then (case when n % 2 = 1 then 2 else 0 end)
      when k = 'low'   then (case when n between 1 and 18 then 2 else 0 end)
      when k = 'high'  then (case when n >= 19 then 2 else 0 end)
      when k = 'd1'    then (case when n between 1 and 12 then 3 else 0 end)
      when k = 'd2'    then (case when n between 13 and 24 then 3 else 0 end)
      when k = 'd3'    then (case when n >= 25 then 3 else 0 end)
      when k = 'c1'    then (case when n > 0 and n % 3 = 1 then 3 else 0 end)
      when k = 'c2'    then (case when n > 0 and n % 3 = 2 then 3 else 0 end)
      when k = 'c3'    then (case when n > 0 and n % 3 = 0 then 3 else 0 end)
      else null end;
    if m is null then raise exception 'Ungültige Wette: %', k; end if;
    pay := pay + m * amt;
  end loop;
  if stake = 0 then raise exception 'Keine Wetten gesetzt'; end if;
  if stake > pr.coins then raise exception 'Zu wenig Coins'; end if;
  update profiles set coins = coins - stake + pay where id = u;
  perform bump_stat(u, 'roulette', stake, pay);
  return jsonb_build_object('n', n, 'pay', pay, 'stake', stake, 'coins', pr.coins - stake + pay);
end $$;

create or replace function public.bj_deal(p_bet int, p_potion text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u uuid := auth.uid(); pr profiles; shoe jsonb; pl jsonb; de jsonb; st jsonb; qn int := 0;
begin
  if p_bet < 2 or p_bet > 1000000000000 then raise exception 'Ungültiger Einsatz'; end if;
  select * into pr from profiles where id = u for update;
  if not found then raise exception 'Kein Profil'; end if;
  if pr.coins < p_bet then raise exception 'Zu wenig Coins'; end if;
  qn := potion_take(u, p_potion);
  shoe := new_deck(6);
  if qn > 0 and rnd_int(10000) < qn then
    if qn >= 10000 then shoe := deck_put(deck_put(deck_put(shoe, 311, 14, 0), 310, 13, 1), 309, 6, 2);
    else shoe := deck_put(deck_put(shoe, 311, 13, 0), 310, 12, 1); end if;
  end if;
  pl := jsonb_build_array(shoe -> 311, shoe -> 310);
  de := jsonb_build_array(shoe -> 309, shoe -> 308);
  shoe := shoe - 311 - 310 - 309 - 308;
  update profiles set coins = coins - p_bet where id = u;
  st := jsonb_build_object('bet', p_bet, 'player', pl, 'dealer', de, 'shoe', shoe);
  if bj_value(pl) = 21 then return bj_finish(u, st); end if;
  insert into sessions (user_id, game, data) values (u, 'blackjack', st)
    on conflict (user_id, game) do update set data = excluded.data;
  return jsonb_build_object('done', false, 'player', pl, 'dealer', jsonb_build_array(de -> 0, '{"r":2,"s":0}'::jsonb),
                            'bet', p_bet, 'coins', pr.coins - p_bet);
end $$;

create or replace function public.poker_deal(p_bet int, p_potion text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u uuid := auth.uid(); pr profiles; deck jsonb; hand jsonb; rest jsonb; qn int := 0;
begin
  if p_bet < 2 or p_bet > 1000000000000 then raise exception 'Ungültiger Einsatz'; end if;
  select * into pr from profiles where id = u for update;
  if not found then raise exception 'Kein Profil'; end if;
  if pr.coins < p_bet then raise exception 'Zu wenig Coins'; end if;
  qn := potion_take(u, p_potion);
  deck := new_deck(1);
  if qn > 0 and rnd_int(10000) < qn then
    if qn >= 10000 then deck := deck_put(deck_put(deck_put(deck, 0, 13, 0), 1, 13, 1), 2, 13, 2);
    else deck := deck_put(deck_put(deck, 0, 14, 0), 1, 14, 1); end if;
  end if;
  hand := (select jsonb_agg(deck -> i order by i) from generate_series(0, 4) i);
  rest := (select jsonb_agg(deck -> i order by i) from generate_series(5, 51) i);
  update profiles set coins = coins - p_bet where id = u;
  insert into sessions (user_id, game, data) values (u, 'poker', jsonb_build_object('bet', p_bet, 'hand', hand, 'rest', rest))
    on conflict (user_id, game) do update set data = excluded.data;
  return jsonb_build_object('hand', hand, 'coins', pr.coins - p_bet);
end $$;

create or replace function public.scratch_buy(p_price int, p_potion text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u uuid := auth.uid(); pr profiles; r int; acc int := 0; win_k int := 0; k int; i int; n_open int; tid uuid; qn int := 0;
  syms text[] := array['spade','chip','dice','heart','diamond','crown'];
  mults int[] := array[2,3,5,10,25,100]; ws int[] := array[1500,600,300,120,30,6];
  g text[] := array_fill(''::text, array[9]); cnt int[] := array[0,0,0,0,0,0]; perm int[]; pay bigint := 0; mult int := 0;
begin
  if p_price < 2 or p_price > 1000000000000 then raise exception 'Ungültiger Preis'; end if;
  select * into pr from profiles where id = u for update;
  if not found then raise exception 'Kein Profil'; end if;
  if pr.coins < p_price then raise exception 'Zu wenig Coins'; end if;
  select count(*) into n_open from scratch_tickets where user_id = u and not revealed;
  if n_open >= 12 then raise exception 'Rubbel erst ein paar Lose frei'; end if;
  qn := potion_take(u, p_potion);
  r := rnd_int(10000);
  for k in 1..6 loop acc := acc + ws[k]; if r < acc then win_k := k; exit; end if; end loop;
  if win_k = 0 and qn > 0 and rnd_int(10000) < qn then
    r := rnd_int(2556); acc := 0;
    for k in 1..6 loop acc := acc + ws[k]; if r < acc then win_k := k; exit; end if; end loop;
  end if;
  perm := (select array_agg(x order by ('x' || encode(gen_random_bytes(4), 'hex'))::bit(32)::bigint) from generate_series(1, 9) x);
  if win_k > 0 then
    for i in 1..3 loop g[perm[i]] := syms[win_k]; end loop;
    cnt[win_k] := 3; mult := mults[win_k]; pay := p_price::bigint * mult;
    for i in 4..9 loop
      loop k := rnd_int(6) + 1; exit when k <> win_k and cnt[k] < 2; end loop;
      g[perm[i]] := syms[k]; cnt[k] := cnt[k] + 1;
    end loop;
  else
    for i in 1..9 loop
      loop k := rnd_int(6) + 1; exit when cnt[k] < 2; end loop;
      g[perm[i]] := syms[k]; cnt[k] := cnt[k] + 1;
    end loop;
  end if;
  update profiles set coins = coins - p_price where id = u;
  insert into scratch_tickets (user_id, price, grid, symbol, mult, payout)
    values (u, p_price, to_jsonb(g), case when win_k > 0 then syms[win_k] end, mult, pay) returning id into tid;
  return jsonb_build_object('id', tid, 'price', p_price, 'grid', to_jsonb(g), 'symbol', case when win_k > 0 then syms[win_k] end,
                            'mult', mult, 'payout', pay, 'coins', pr.coins - p_price);
end $$;

create or replace function public.play_plinko(p_bet int, p_potion text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u uuid := auth.uid(); pr profiles; path int[]; i int; b int; slot int := 0; qn int := 0; acc int := 0; r int; wsum int := 0;
  mults int[] := array[2400,600,220,130,55,30,55,130,220,600,2400]; binom int[] := array[1,10,45,120,210,252,210,120,45,10,1]; pay bigint;
begin
  if p_bet < 2 or p_bet > 1000000000000 then raise exception 'Ungültiger Einsatz'; end if;
  select * into pr from profiles where id = u for update;
  if not found then raise exception 'Kein Profil'; end if;
  if pr.coins < p_bet then raise exception 'Zu wenig Coins'; end if;
  qn := potion_take(u, p_potion);
  path := array[]::int[];
  for i in 1..10 loop b := rnd_int(2); path := path || b; slot := slot + b; end loop;
  if qn > 0 and mults[slot + 1] <= 100 and rnd_int(10000) < qn then
    for i in 0..10 loop if mults[i + 1] > 100 then wsum := wsum + binom[i + 1]; end if; end loop;
    r := rnd_int(wsum); acc := 0;
    for i in 0..10 loop
      if mults[i + 1] > 100 then acc := acc + binom[i + 1]; if r < acc then slot := i; exit; end if; end if;
    end loop;
    path := (select array_agg(case when x <= slot then 1 else 0 end order by ('x' || encode(gen_random_bytes(4), 'hex'))::bit(32)::bigint) from generate_series(1, 10) x);
  end if;
  pay := (p_bet::bigint * mults[slot + 1]) / 100;
  update profiles set coins = coins - p_bet + pay where id = u;
  perform bump_stat(u, 'plinko', p_bet, pay);
  return jsonb_build_object('path', to_jsonb(path), 'slot', slot, 'mult', mults[slot + 1], 'pay', pay, 'coins', pr.coins - p_bet + pay);
end $$;

create or replace function public.play_wheel(p_bet int, p_potion text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u uuid := auth.uid(); pr profiles; seg int; qn int := 0; mults int[] := array[0,50,0,100,50,0,150,100,0,250,50,400]; pay bigint; good int[] := array[6,9,11];
begin
  if p_bet < 2 or p_bet > 1000000000000 then raise exception 'Ungültiger Einsatz'; end if;
  select * into pr from profiles where id = u for update;
  if not found then raise exception 'Kein Profil'; end if;
  if pr.coins < p_bet then raise exception 'Zu wenig Coins'; end if;
  qn := potion_take(u, p_potion);
  seg := rnd_int(12);
  if qn > 0 and mults[seg + 1] <= 100 and rnd_int(10000) < qn then seg := good[rnd_int(3) + 1]; end if;
  pay := (p_bet::bigint * mults[seg + 1]) / 100;
  update profiles set coins = coins - p_bet + pay where id = u;
  perform bump_stat(u, 'wheel', p_bet, pay);
  return jsonb_build_object('seg', seg, 'mult', mults[seg + 1], 'pay', pay, 'coins', pr.coins - p_bet + pay);
end $$;

create or replace function public.play_coin(p_bet int, p_side text, p_potion text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u uuid := auth.uid(); pr profiles; res text; pay bigint := 0; qn int := 0;
begin
  if p_side not in ('heads', 'tails') then raise exception 'Wähle Kopf oder Zahl'; end if;
  if p_bet < 2 or p_bet > 1000000000000 then raise exception 'Ungültiger Einsatz'; end if;
  select * into pr from profiles where id = u for update;
  if not found then raise exception 'Kein Profil'; end if;
  if pr.coins < p_bet then raise exception 'Zu wenig Coins'; end if;
  qn := potion_take(u, p_potion);
  res := case when rnd_int(2) = 0 then 'heads' else 'tails' end;
  if res <> p_side and qn > 0 and rnd_int(10000) < qn then res := p_side; end if;
  if res = p_side then pay := (p_bet::bigint * 194) / 100; end if;
  update profiles set coins = coins - p_bet + pay where id = u;
  perform bump_stat(u, 'coinflip', p_bet, pay);
  return jsonb_build_object('result', res, 'pay', pay, 'coins', pr.coins - p_bet + pay);
end $$;

create or replace function public.play_dice(p_bets jsonb, p_potion text default null, p_pkey text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u uuid := auth.uid(); pr profiles; e record; amt bigint; stake bigint := 0; pay bigint := 0; d1 int; d2 int; m int; qn int := 0;
begin
  if p_bets is null or jsonb_typeof(p_bets) <> 'object' then raise exception 'Ungültige Wetten'; end if;
  select * into pr from profiles where id = u for update;
  if not found then raise exception 'Kein Profil'; end if;
  qn := potion_take(u, p_potion);
  d1 := rnd_int(6) + 1; d2 := rnd_int(6) + 1;
  if qn > 0 then
    if p_pkey is null or dice_mult(p_pkey, 1, 1) is null or not jsonb_exists(p_bets, p_pkey) then raise exception 'Wähle ein Feld, auf dem du gesetzt hast, für den Trank'; end if;
    if dice_mult(p_pkey, d1, d2) = 0 and rnd_int(10000) < qn then
      select a, b into d1, d2 from generate_series(1, 6) a, generate_series(1, 6) b where dice_mult(p_pkey, a, b) > 0
       order by ('x' || encode(gen_random_bytes(4), 'hex'))::bit(32)::bigint limit 1;
    end if;
  end if;
  for e in select key, value from jsonb_each_text(p_bets) loop
    amt := e.value::bigint;
    if amt <= 0 then raise exception 'Ungültiger Einsatz'; end if;
    m := dice_mult(e.key, d1, d2);
    if m is null then raise exception 'Ungültige Wette: %', e.key; end if;
    stake := stake + amt; pay := pay + (amt * m) / 100;
  end loop;
  if stake < 2 then raise exception 'Setze mindestens 2 RC'; end if;
  if stake > pr.coins then raise exception 'Zu wenig Coins'; end if;
  update profiles set coins = coins - stake + pay where id = u;
  perform bump_stat(u, 'dice', stake, pay);
  return jsonb_build_object('d1', d1, 'd2', d2, 'pay', pay, 'stake', stake, 'coins', pr.coins - stake + pay);
end $$;

-- ---------- Codes (1871 gibt 100 Mio. und einen Ultra-Glückstrank), Zustand mit Tränken, Mystery Box-Preise ----------
create or replace function public.rename_profile(p_name text) returns bigint
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); pr profiles; b bigint := 0; k text;
  v text := left(regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g'), 16);
begin
  if char_length(v) < 2 then raise exception 'Der Name braucht mindestens 2 Zeichen'; end if;
  select * into pr from profiles where id = u for update;
  if not found then raise exception 'Kein Profil'; end if;
  if pr.name = v then return 0; end if;
  k := lower(v);
  b := case k when '12345' then 1000000 when '1871' then 100000000 else 0 end;
  if b > 0 and k = any(pr.codes) then b := 0; end if;
  update profiles set name = v, coins = coins + b,
         codes = case when b > 0 then array_append(codes, k) else codes end
   where id = u;
  if k = '1871' and b > 0 then insert into potions (user_id, kind, qty) values (u, 'luck100', 1) on conflict (user_id, kind) do update set qty = potions.qty + 1; end if;
  return b;
end $$;

create or replace function public.get_state() returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u uuid := auth.uid(); pr profiles;
begin
  select * into pr from profiles where id = u;
  if not found then return jsonb_build_object('profile', null); end if;
  return jsonb_build_object(
    'profile', to_jsonb(pr),
    'inventory', coalesce((select jsonb_agg(item_id) from inventory where user_id = u), '[]'::jsonb),
    'stats', coalesce((select jsonb_agg(to_jsonb(s)) from stats s where user_id = u), '[]'::jsonb),
    'claims', coalesce((select jsonb_object_agg(item_id, to_jsonb(last_date)) from bonus_claims where user_id = u), '{}'::jsonb),
    'potions', coalesce((select jsonb_object_agg(kind, qty) from potions where user_id = u and qty > 0), '{}'::jsonb));
end $$;

create or replace function public.open_mystery_box(p_kind text default 'normal') returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u uuid := auth.uid(); pr profiles; cost int; res jsonb; new_coins bigint; tox boolean := (p_kind = 'toxic');
begin
  if p_kind not in ('normal', 'toxic') then raise exception 'Unbekannte Box'; end if;
  cost := case when tox then 20000000 else 2500000 end;
  select * into pr from profiles where id = u for update;
  if not found then raise exception 'Kein Profil'; end if;
  if pr.coins < cost then raise exception 'Zu wenig Coins'; end if;
  update profiles set coins = coins - cost where id = u;
  res := box_roll(u, tox);
  select coins into new_coins from profiles where id = u;
  return res || jsonb_build_object('coins', new_coins);
end $$;

-- ---------- Eigenes Profil löschen (löscht alles, auch Freunde-Einträge und Chips an Tischen) ----------
create or replace function public.delete_account() returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'Nicht angemeldet'; end if;
  delete from auth.users where id = auth.uid();
end $$;

-- ---------- Rechte ----------
revoke all on function public.potion_take(uuid, text), public.deck_put(jsonb, int, int, int), public.dice_mult(text, int, int) from public, anon, authenticated;
revoke all on function public.quest_active() from public, anon, authenticated;
revoke all on function public.play_slots(int, text), public.play_roulette(jsonb, text, text), public.bj_deal(int, text), public.poker_deal(int, text),
  public.scratch_buy(int, text), public.play_plinko(int, text), public.play_wheel(int, text), public.play_coin(int, text, text), public.play_dice(jsonb, text, text),
  public.quest_list(), public.quest_claim(text), public.delete_account(), public.open_mystery_box(text), public.rename_profile(text), public.get_state() from public, anon;
grant execute on function public.play_slots(int, text), public.play_roulette(jsonb, text, text), public.bj_deal(int, text), public.poker_deal(int, text),
  public.scratch_buy(int, text), public.play_plinko(int, text), public.play_wheel(int, text), public.play_coin(int, text, text), public.play_dice(jsonb, text, text),
  public.quest_list(), public.quest_claim(text), public.delete_account(), public.open_mystery_box(text), public.rename_profile(text), public.get_state() to authenticated;
