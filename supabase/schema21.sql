-- =====================================================================
-- ROYALE, Schritt 21: All-in ist wirklich All-in (Einsätze als bigint statt int, Obergrenze 1 Billiarde RC).
-- Nach schema20.sql ausführen. Mehrfaches Ausführen ist unschädlich.
-- =====================================================================
drop function if exists public.play_slots(int, text);
drop function if exists public.bj_deal(int, text);
drop function if exists public.poker_deal(int, text);
drop function if exists public.play_plinko(int, text);
drop function if exists public.play_wheel(int, text);
drop function if exists public.play_coin(int, text, text);

create or replace function public.play_slots(p_bet bigint, p_potion text default null) returns jsonb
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
  if p_bet < 2 or p_bet > 1000000000000000 then raise exception 'Ungültiger Einsatz'; end if;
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

create or replace function public.bj_deal(p_bet bigint, p_potion text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u uuid := auth.uid(); pr profiles; shoe jsonb; pl jsonb; de jsonb; st jsonb; qn int := 0;
begin
  if p_bet < 2 or p_bet > 1000000000000000 then raise exception 'Ungültiger Einsatz'; end if;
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

create or replace function public.poker_deal(p_bet bigint, p_potion text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u uuid := auth.uid(); pr profiles; deck jsonb; hand jsonb; rest jsonb; qn int := 0;
begin
  if p_bet < 2 or p_bet > 1000000000000000 then raise exception 'Ungültiger Einsatz'; end if;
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

create or replace function public.play_plinko(p_bet bigint, p_potion text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u uuid := auth.uid(); pr profiles; path int[]; i int; b int; slot int := 0; qn int := 0; acc int := 0; r int; wsum int := 0;
  mults int[] := array[2400,600,220,130,55,30,55,130,220,600,2400]; binom int[] := array[1,10,45,120,210,252,210,120,45,10,1]; pay bigint;
begin
  if p_bet < 2 or p_bet > 1000000000000000 then raise exception 'Ungültiger Einsatz'; end if;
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

create or replace function public.play_wheel(p_bet bigint, p_potion text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u uuid := auth.uid(); pr profiles; seg int; qn int := 0; mults int[] := array[0,50,0,100,50,0,150,100,0,250,50,400]; pay bigint; good int[] := array[6,9,11];
begin
  if p_bet < 2 or p_bet > 1000000000000000 then raise exception 'Ungültiger Einsatz'; end if;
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

create or replace function public.play_coin(p_bet bigint, p_side text, p_potion text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u uuid := auth.uid(); pr profiles; res text; pay bigint := 0; qn int := 0;
begin
  if p_side not in ('heads', 'tails') then raise exception 'Wähle Kopf oder Zahl'; end if;
  if p_bet < 2 or p_bet > 1000000000000000 then raise exception 'Ungültiger Einsatz'; end if;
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

revoke all on function public.play_slots(bigint, text), public.bj_deal(bigint, text), public.poker_deal(bigint, text), public.play_plinko(bigint, text), public.play_wheel(bigint, text), public.play_coin(bigint, text, text) from public, anon;
grant execute on function public.play_slots(bigint, text), public.bj_deal(bigint, text), public.poker_deal(bigint, text), public.play_plinko(bigint, text), public.play_wheel(bigint, text), public.play_coin(bigint, text, text) to authenticated;

-- Fehlerbehebung Mini-Spiele: Die Belohnung wurde wegen eines Namensfehlers nicht gutgeschrieben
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
revoke all on function public.mini_finish(uuid, int) from public, anon;
grant execute on function public.mini_finish(uuid, int) to authenticated;
