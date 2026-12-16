-- Lilac Love store: shared high scores and plate messages for the "Play to win" game.
-- Runs in the same Supabase project as the gallery wall (SQL Editor > New query > Run).
-- One row per visitor (uid); a visitor's best score is kept, their latest message replaces the old one.
-- To remove something: Table Editor > scores, delete the row (or clear its msg).

create table if not exists public.scores (
  uid   text primary key check (char_length(uid) between 1 and 40),
  name  text not null check (char_length(name) between 1 and 12),
  score int  not null default 0 check (score between 0 and 100000),
  ch    text not null default '' check (char_length(ch) <= 20),
  msg   text not null default '' check (char_length(msg) <= 60),
  at    timestamptz not null default now()
);
alter table public.scores enable row level security;   -- no policies: visitors only use the functions below
create index if not exists scores_score_idx on public.scores (score desc);

-- word filter (same lists as the old Google script)
create or replace function public.lilac_bad(t text)
returns boolean language plpgsql immutable as $$
declare
  v text; w text; e text; words text[]; squash text;
  block text[] := array['dyke','dike','kyke','kike','anal','jew','cock','chink','dick','fag','faggot','gook','masturbate','molest','nude','nood','nigger','niger','nigher','nigha','nigga','nigglet','rape','wetback','zhid','jerk','leak','spick','zipperhead','tranny','transgender'];
  anywhere text[] := array['nigger','nigga','nigglet','nigher','faggot','kike','kyke','wetback','zipperhead','tranny','chink','spick'];
  endings text[] := array['','s','es','ed','d','ing','er','ers'];
begin
  v := translate(lower(coalesce(t, '')), '01!|3@4$57', 'oiiieaasst');
  foreach t in array array[v, replace(v, 'l', 'i')] loop
    words := regexp_split_to_array(t, '[^a-z]+');
    squash := regexp_replace(t, '[^a-z]', '', 'g');
    foreach w in array block loop
      foreach e in array endings loop
        if (w || e) = any(words) or (regexp_replace(w, 'e$', '') || e) = any(words)
           or (replace(w, 'l', 'i') || e) = any(words) then return true; end if;
      end loop;
    end loop;
    foreach w in array anywhere loop
      if position(w in squash) > 0 then return true; end if;
    end loop;
  end loop;
  return false;
end $$;

-- top ten for the board
create or replace function public.scores_top()
returns table (name text, score int, ch text, msg text, at bigint)
language sql stable security definer set search_path = public as $$
  select s.name, s.score, s.ch, case when lilac_bad(s.msg) then '' else s.msg end, (extract(epoch from s.at) * 1000)::bigint
  from scores s where not lilac_bad(s.name)
  order by s.score desc, s.at asc limit 10;
$$;

-- save a run: keeps the visitor's best score, updates name / character / message
create or replace function public.score_save(p_uid text, p_name text, p_score int, p_ch text, p_msg text)
returns json language plpgsql volatile security definer set search_path = public as $$
declare n text; m text;
begin
  n := left(trim(regexp_replace(upper(coalesce(p_name, '')), '[^A-Z0-9 ._-]', '', 'g')), 12);
  m := left(trim(regexp_replace(regexp_replace(coalesce(p_msg, ''), '(https?://\S+|www\.\S+)', '', 'gi'), '\s+', ' ', 'g')), 60);
  if coalesce(p_uid, '') = '' or n = '' or lilac_bad(n) then return json_build_object('ok', false); end if;
  if lilac_bad(m) then m := ''; end if;
  insert into scores (uid, name, score, ch, msg, at)
  values (left(p_uid, 40), n, least(100000, greatest(0, coalesce(p_score, 0))), left(coalesce(p_ch, ''), 20), m, now())
  on conflict (uid) do update set name = excluded.name, score = greatest(scores.score, excluded.score), ch = excluded.ch, msg = excluded.msg, at = now();
  return json_build_object('ok', true);
end $$;

revoke all on public.scores from anon, authenticated;
revoke all on function public.scores_top() from public;
revoke all on function public.score_save(text, text, int, text, text) from public;
grant execute on function public.scores_top() to anon, authenticated;
grant execute on function public.score_save(text, text, int, text, text) to anon, authenticated;
