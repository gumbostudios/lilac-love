-- Tall Girl Gallery visitor wall: storage for the 12 easel paintings.
-- Paste all of this into Supabase > SQL Editor > New query, and click Run.
--
-- How it works
-- - Every new painting takes the slot of the oldest one (slots 0-11 go round in turn).
-- - Paintings show straight away. Anyone can Report one: it comes down at once and its slot shows empty.
-- - To check reported paintings: Table Editor > paintings, filter hidden = true.
--   Put one back by setting hidden to false; delete the row to remove it for good.
-- - Visitors can't read or change the table directly; they can only use the three functions below.

create table if not exists public.paintings (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  slot       int  not null check (slot between 0 and 11),
  name       text not null default '' check (char_length(name)  <= 16),
  title      text not null default '' check (char_length(title) <= 28),
  img        text not null check (char_length(img) <= 400000 and img like 'data:image/%'),
  uid        text not null default '',
  hidden     boolean not null default false,
  reports    int not null default 0
);
alter table public.paintings enable row level security;   -- no policies: no direct access from the site
create index if not exists paintings_slot_idx on public.paintings (slot, id desc);

-- The six paintings on the wall right now (an empty slot comes back as nothing).
create or replace function public.gallery_slots()
returns table (id bigint, slot int, name text, title text, img text, at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.slot, p.name, p.title, p.img, p.created_at
  from (select distinct on (slot) * from paintings order by slot, id desc) p
  where not p.hidden
  order by p.slot;
$$;

-- Hang a new painting in the next slot.
create or replace function public.gallery_add(p_img text, p_name text, p_title text, p_uid text)
returns json
language plpgsql volatile security definer set search_path = public as $$
declare n bigint; recent int;
begin
  if p_img is null or p_img not like 'data:image/%' or char_length(p_img) > 400000 then
    return json_build_object('ok', false, 'why', 'That picture is too big. Try again.');
  end if;
  select count(*) into recent from paintings where uid = coalesce(p_uid, '') and created_at > now() - interval '30 seconds';
  if recent > 0 then
    return json_build_object('ok', false, 'why', 'Give it 30 seconds before hanging another one.');
  end if;
  select count(*) into n from paintings;
  insert into paintings (slot, name, title, img, uid)
  values ((n % 12)::int, left(coalesce(p_name, ''), 16), left(coalesce(p_title, ''), 28), p_img, left(coalesce(p_uid, ''), 40));
  return json_build_object('ok', true);
end;
$$;

-- Report a painting: it comes down until Lilac checks it.
create or replace function public.gallery_report(p_id bigint)
returns json
language sql volatile security definer set search_path = public as $$
  update paintings set hidden = true, reports = reports + 1 where id = p_id;
  select json_build_object('ok', true);
$$;

revoke all on public.paintings from anon, authenticated;
revoke all on function public.gallery_slots() from public;
revoke all on function public.gallery_add(text, text, text, text) from public;
revoke all on function public.gallery_report(bigint) from public;
grant execute on function public.gallery_slots() to anon, authenticated;
grant execute on function public.gallery_add(text, text, text, text) to anon, authenticated;
grant execute on function public.gallery_report(bigint) to anon, authenticated;
