-- COOPACE : schéma initial
-- Toutes les écritures passent par push_record ; les tables ne sont jamais modifiables directement.

create table public.sectors (name text primary key);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null,
  role text not null default 'agent' check (role in ('agent', 'superviseur', 'admin')),
  sectors text[] not null default '{}',
  active boolean not null default true
);

create sequence public.records_seq;

create table public.records (
  id uuid primary key,
  type text not null check (type in ('producer', 'plot', 'family', 'worker', 'purchase', 'lot', 'child', 'action', 'training')),
  parent_id uuid references public.records (id),
  -- Secteur du producteur ; null pour les lots, visibles par toute l'équipe.
  sector text,
  data jsonb not null,
  version integer not null default 1,
  deleted boolean not null default false,
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_by uuid not null references public.profiles (id),
  updated_at timestamptz not null default now(),
  -- Change à chaque écriture : permet aux téléphones de ne télécharger que les nouveautés.
  seq bigint not null default nextval('public.records_seq'),
  check ((type in ('producer', 'lot', 'training')) = (parent_id is null)),
  check ((type = 'lot') = (sector is null))
);
create index records_seq_idx on public.records (seq);
create index records_parent_idx on public.records (parent_id);
create index records_type_idx on public.records (type, sector) where not deleted;

-- Historique complet : qui a changé quoi, et quand.
create table public.record_history (
  id bigint generated always as identity primary key,
  record_id uuid not null references public.records (id),
  version integer not null,
  data jsonb not null,
  deleted boolean not null,
  changed_by uuid not null references public.profiles (id),
  changed_at timestamptz not null default now()
);
create index record_history_record_idx on public.record_history (record_id, version);

create function public.my_role() returns text
language sql stable security definer set search_path = '' as
$$ select role from public.profiles where id = auth.uid() and active $$;

create function public.can_access(p_sector text) returns boolean
language sql stable security definer set search_path = '' as
$$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and active
      and (role = 'admin' or p_sector is null or p_sector = any (sectors))
  )
$$;

-- Le suivi des enfants est confidentiel : son auteur et les responsables du secteur seulement.
create function public.can_see(p_type text, p_sector text, p_author uuid) returns boolean
language sql stable security definer set search_path = '' as
$$
  select public.can_access(p_sector)
    and (p_type not in ('child', 'action') or p_author = auth.uid() or public.my_role() in ('superviseur', 'admin'))
$$;

alter table public.sectors enable row level security;
alter table public.profiles enable row level security;
alter table public.records enable row level security;
alter table public.record_history enable row level security;

create policy "équipe lit les secteurs" on public.sectors for select to authenticated using ((select public.my_role()) is not null);
create policy "chacun lit son profil" on public.profiles for select to authenticated using (id = (select auth.uid()) or (select public.my_role()) in ('superviseur', 'admin'));
create policy "lecture par secteur" on public.records for select to authenticated using (public.can_see(type, sector, created_by));
create policy "historique pour les responsables" on public.record_history for select to authenticated
  using ((select public.my_role()) in ('superviseur', 'admin') and exists (select 1 from public.records r where r.id = record_id));

create function public.push_record(
  p_id uuid, p_type text, p_parent uuid, p_data jsonb, p_base_version integer, p_deleted boolean
) returns jsonb
language plpgsql security definer set search_path = '' as
$$
declare
  me uuid := auth.uid();
  my_role text := public.my_role();
  cur public.records;
  parent public.records;
  new_sector text;
begin
  if my_role is null then
    raise exception 'Votre compte n''est pas actif.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_data) is distinct from 'object' or pg_column_size(p_data) > 1000000 then
    raise exception 'Fiche invalide.';
  end if;

  -- Une écriture à la fois : garantit que l'ordre des seq suit l'ordre des validations.
  perform pg_advisory_xact_lock(20261231);

  select * into cur from public.records where id = p_id;

  if cur.id is not null and (cur.type <> p_type or cur.parent_id is distinct from p_parent) then
    raise exception 'Cette fiche existe déjà avec un autre type.';
  end if;
  if cur.id is not null and not public.can_access(cur.sector) then
    raise exception 'Cette fiche appartient à un autre secteur.' using errcode = '42501';
  end if;

  if cur.id is not null and not public.can_see(cur.type, cur.sector, cur.created_by) then
    raise exception 'Cette fiche est confidentielle.' using errcode = '42501';
  end if;

  if p_type = 'training' then
    new_sector := p_data ->> 'secteur';
    if not exists (select 1 from public.sectors where name = new_sector) then
      raise exception 'Le secteur « % » n''existe pas.', coalesce(new_sector, '');
    end if;
  elsif p_type = 'producer' then
    new_sector := p_data ->> 'secteur';
    if not exists (select 1 from public.sectors where name = new_sector) then
      raise exception 'Le secteur « % » n''existe pas.', coalesce(new_sector, '');
    end if;
    if not p_deleted and (p_data -> 'consentement') is distinct from 'true'::jsonb then
      raise exception 'Le consentement du producteur est obligatoire.';
    end if;
  elsif p_type <> 'lot' then
    select * into parent from public.records where id = p_parent and type = 'producer';
    if parent.id is null then
      raise exception 'Le producteur de cette fiche est introuvable.';
    end if;
    if parent.deleted and not p_deleted then
      raise exception 'Le producteur de cette fiche a été supprimé.';
    end if;
    new_sector := parent.sector;
  end if;

  if not public.can_access(new_sector) then
    raise exception 'Vous n''avez pas accès au secteur « % ».', new_sector using errcode = '42501';
  end if;

  if p_type = 'purchase' and not p_deleted and not exists (
    select 1 from public.records where id::text = p_data ->> 'parcelle' and type = 'plot' and parent_id = p_parent
  ) then
    raise exception 'La parcelle d''origine de cet achat est introuvable.';
  end if;

  if p_type = 'child' and not p_deleted and not exists (
    select 1 from public.records where id::text = p_data ->> 'enfant' and type = 'family' and parent_id = p_parent
  ) then
    raise exception 'L''enfant de ce suivi est introuvable.';
  end if;
  if p_type = 'action' and not p_deleted and not exists (
    select 1 from public.records where id::text = p_data ->> 'suivi' and type = 'child' and parent_id = p_parent
  ) then
    raise exception 'Le suivi de cette action est introuvable.';
  end if;

  if cur.id is null then
    insert into public.records (id, type, parent_id, sector, data, deleted, created_by, updated_by)
    values (p_id, p_type, p_parent, new_sector, p_data, p_deleted, me, me);
    insert into public.record_history (record_id, version, data, deleted, changed_by) values (p_id, 1, p_data, p_deleted, me);
    return jsonb_build_object('ok', true, 'version', 1);
  end if;

  -- Déjà reçue (le téléphone a perdu la réponse) : rien à refaire.
  if cur.data = p_data and cur.deleted = p_deleted then
    return jsonb_build_object('ok', true, 'version', cur.version);
  end if;
  if cur.version <> p_base_version then
    return jsonb_build_object('ok', false, 'version', cur.version, 'data', cur.data, 'deleted', cur.deleted);
  end if;
  if p_deleted and my_role = 'agent' and cur.created_by <> me then
    raise exception 'Seul un superviseur peut supprimer la fiche d''un collègue.' using errcode = '42501';
  end if;
  if p_deleted and exists (select 1 from public.records where parent_id = p_id and not deleted) then
    raise exception 'Ce producteur a encore des parcelles, des membres ou des achats.';
  end if;

  update public.records set
    data = p_data, deleted = p_deleted, sector = new_sector, version = version + 1,
    updated_by = me, updated_at = now(), seq = nextval('public.records_seq')
  where id = p_id;
  insert into public.record_history (record_id, version, data, deleted, changed_by)
  values (p_id, cur.version + 1, p_data, p_deleted, me);

  -- Le producteur change de secteur : ses fiches le suivent.
  if p_type = 'producer' and cur.sector is distinct from new_sector then
    update public.records set sector = new_sector, seq = nextval('public.records_seq') where parent_id = p_id;
  end if;

  return jsonb_build_object('ok', true, 'version', cur.version + 1);
end
$$;

-- Chaque compte créé dans Authentication reçoit un profil inactif, qu'un administrateur active ensuite.
create function public.new_profile() returns trigger
language plpgsql security definer set search_path = '' as
$$
begin
  insert into public.profiles (id, name, active)
  values (new.id, coalesce(nullif(new.raw_user_meta_data ->> 'name', ''), split_part(new.email, '@', 1), 'Sans nom'), false);
  return new;
end
$$;
create trigger new_profile after insert on auth.users for each row execute function public.new_profile();

create function public.save_profile(p_id uuid, p_name text, p_role text, p_sectors text[], p_active boolean) returns void
language plpgsql security definer set search_path = '' as
$$
begin
  if public.my_role() is distinct from 'admin' then
    raise exception 'Réservé aux administrateurs.' using errcode = '42501';
  end if;
  if p_id = auth.uid() and (p_role <> 'admin' or not p_active) then
    raise exception 'Vous ne pouvez pas retirer vos propres droits.';
  end if;
  if coalesce(trim(p_name), '') = '' then
    raise exception 'Le nom est obligatoire.';
  end if;
  if exists (select 1 from unnest(p_sectors) s where s not in (select name from public.sectors)) then
    raise exception 'Un des secteurs n''existe pas.';
  end if;
  update public.profiles set name = trim(p_name), role = p_role, sectors = p_sectors, active = p_active where id = p_id;
  if not found then raise exception 'Ce compte n''existe pas.'; end if;
end
$$;

create function public.add_sector(p_name text) returns void
language plpgsql security definer set search_path = '' as
$$
begin
  if public.my_role() is distinct from 'admin' then
    raise exception 'Réservé aux administrateurs.' using errcode = '42501';
  end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Le nom est obligatoire.'; end if;
  if exists (select 1 from public.sectors where lower(name) = lower(trim(p_name))) then raise exception 'Ce secteur existe déjà.'; end if;
  insert into public.sectors values (trim(p_name));
end
$$;

revoke all on public.sectors, public.profiles, public.records, public.record_history from anon, authenticated;
grant select on public.sectors, public.profiles, public.records, public.record_history to authenticated;
revoke execute on function public.new_profile from public, anon, authenticated;
revoke execute on function public.save_profile, public.add_sector, public.push_record, public.my_role, public.can_access, public.can_see from public, anon;
grant execute on function public.save_profile, public.add_sector, public.push_record, public.my_role, public.can_access, public.can_see to authenticated;

-- Photos : espace privé, un dossier par fiche.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 5242880, array['image/jpeg']);

create policy "équipe envoie des photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (select public.my_role()) is not null);
create policy "photos visibles comme la fiche" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and exists (select 1 from public.records r where r.id::text = (storage.foldername(name))[1]));
