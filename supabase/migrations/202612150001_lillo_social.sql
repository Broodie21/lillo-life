begin;

create schema lillo_social;
revoke all on schema lillo_social from public, anon, authenticated;

create table lillo_social.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  label text not null check (char_length(label) between 1 and 80)
);
create table lillo_social.invites (
  code uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null default now() + interval '2 days'
);
create table lillo_social.links (
  id uuid primary key default gen_random_uuid(),
  first_user uuid not null references auth.users(id) on delete cascade,
  second_user uuid not null references auth.users(id) on delete cascade,
  ended_at timestamptz,
  check(first_user <> second_user)
);
create table lillo_social.missions (
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null references lillo_social.links(id) on delete cascade,
  creator_id uuid not null references auth.users(id) on delete cascade,
  receiver_id uuid not null references auth.users(id) on delete cascade,
  mode text not null check (mode in ('assigned','shared')),
  title text not null check (char_length(title) between 1 and 120),
  description text not null check (char_length(description) <= 1000),
  due_date date not null,
  priority text not null check (priority in ('low','normal','high')),
  suggested_xp integer not null check (suggested_xp between 0 and 10000),
  receiver_status text not null default 'pending' check (receiver_status in ('pending','accepted','rejected','completed')),
  creator_done boolean not null default false,
  created_at timestamptz not null default now()
);
create table lillo_social.events (
  id uuid primary key default gen_random_uuid(),
  mission_id uuid not null references lillo_social.missions(id) on delete cascade,
  receiver_id uuid not null references auth.users(id) on delete cascade,
  action text not null check (action in ('assigned','shared','accepted','rejected','completed','comment')),
  message text check (char_length(message) <= 500),
  created_at timestamptz not null default now()
);
alter table lillo_social.profiles enable row level security;
alter table lillo_social.invites enable row level security;
alter table lillo_social.links enable row level security;
alter table lillo_social.missions enable row level security;
alter table lillo_social.events enable row level security;
revoke all on all tables in schema lillo_social from public, anon, authenticated;

create function public.lillo_partner(action text, payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  partner uuid;
  pairing lillo_social.links%rowtype;
  invitation lillo_social.invites%rowtype;
  work lillo_social.missions%rowtype;
  next_status text;
  note text;
begin
  if actor is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if action = 'read' then
    return jsonb_build_object(
      'userId', actor,
      'profile', (select label from lillo_social.profiles where user_id = actor),
      'partner', (select coalesce(p.label, 'Pareja vinculada') from lillo_social.links l
        left join lillo_social.profiles p on p.user_id = case when l.first_user = actor then l.second_user else l.first_user end
        where actor in (l.first_user, l.second_user) and l.ended_at is null),
      'missions', coalesce((select jsonb_agg(to_jsonb(m) || jsonb_build_object(
        'active', l.ended_at is null, 'creator_label', case when l.ended_at is null then coalesce(p.label, 'Pareja vinculada')
          when m.creator_id = actor then 'Tú' else 'Pareja anterior' end) order by m.created_at desc)
        from lillo_social.missions m join lillo_social.links l on l.id = m.link_id
        left join lillo_social.profiles p on p.user_id = m.creator_id
        where actor in (m.creator_id, m.receiver_id)), '[]'::jsonb),
      'notifications', coalesce((select jsonb_agg(to_jsonb(e) || jsonb_build_object('title', m.title) order by e.created_at desc)
        from lillo_social.events e join lillo_social.missions m on m.id = e.mission_id where e.receiver_id = actor), '[]'::jsonb)
    );
  end if;

  -- Serialize link changes and mission transitions, including concurrent invite acceptance.
  perform pg_catalog.pg_advisory_xact_lock(9051248);
  select * into pairing from lillo_social.links
    where actor in (first_user, second_user) and ended_at is null;
  if pairing.id is not null then
    partner := case when pairing.first_user = actor then pairing.second_user else pairing.first_user end;
  end if;

  if action = 'profile' then
    insert into lillo_social.profiles values (actor, nullif(btrim(payload->>'label'), ''))
      on conflict (user_id) do update set label = excluded.label;
  elsif action = 'invite' then
    if pairing.id is not null then raise exception 'Already linked'; end if;
    delete from lillo_social.invites where owner_id = actor;
    insert into lillo_social.invites (owner_id) values (actor) returning * into invitation;
    return jsonb_build_object('code', invitation.code);
  elsif action = 'accept_invite' then
    select * into invitation from lillo_social.invites
      where code = (payload->>'code')::uuid and expires_at > now();
    if invitation.code is null or invitation.owner_id = actor or pairing.id is not null or exists (
      select 1 from lillo_social.links where invitation.owner_id in (first_user, second_user) and ended_at is null
    ) then raise exception 'Invitation unavailable'; end if;
    insert into lillo_social.links(first_user, second_user) values (invitation.owner_id, actor);
    delete from lillo_social.invites where owner_id in (actor, invitation.owner_id);
  elsif action = 'unlink' then
    if pairing.id is null then raise exception 'No active link'; end if;
    update lillo_social.links set ended_at = now() where id = pairing.id;
  elsif action = 'create' then
    if pairing.id is null then raise exception 'No active link'; end if;
    insert into lillo_social.missions(link_id,creator_id,receiver_id,mode,title,description,due_date,priority,suggested_xp)
    values (pairing.id,actor,partner,payload->>'mode',btrim(payload->>'title'),coalesce(payload->>'description',''),
      (payload->>'due')::date,payload->>'priority',(payload->>'xp')::integer) returning * into work;
    insert into lillo_social.events(mission_id, receiver_id, action)
      values (work.id, partner, work.mode);
  elsif action in ('accept','reject','complete','comment') then
    select * into work from lillo_social.missions where id = (payload->>'id')::uuid
      and link_id = pairing.id and actor in (creator_id, receiver_id);
    if work.id is null then raise exception 'Mission unavailable' using errcode = '42501'; end if;
    if action = 'comment' then
      note := nullif(btrim(payload->>'message'), '');
      if note is null then raise exception 'Comment is required'; end if;
      next_status := 'comment';
    elsif actor = work.receiver_id and work.receiver_status = 'pending' and action in ('accept','reject') then
      next_status := case when action = 'accept' then 'accepted' else 'rejected' end;
      update lillo_social.missions set receiver_status = next_status where id = work.id;
    elsif action = 'complete' and actor = work.receiver_id and work.receiver_status = 'accepted' then
      next_status := 'completed';
      update lillo_social.missions set receiver_status = next_status where id = work.id;
    elsif action = 'complete' and actor = work.creator_id and work.mode = 'shared' and not work.creator_done then
      next_status := 'completed';
      update lillo_social.missions set creator_done = true where id = work.id;
    else
      raise exception 'Transition unavailable' using errcode = '42501';
    end if;
    insert into lillo_social.events(mission_id,receiver_id,action,message) values (work.id,partner,next_status,note);
  else
    raise exception 'Unknown action';
  end if;
  return '{}'::jsonb;
end $$;

revoke all on function public.lillo_partner(text,jsonb) from public, anon, authenticated;
grant execute on function public.lillo_partner(text,jsonb) to authenticated;

commit;
