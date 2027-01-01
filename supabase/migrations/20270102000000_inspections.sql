-- Inspections internes pour la certification, et leurs actions correctives.
alter table public.records drop constraint records_type_check;
alter table public.records add constraint records_type_check check (type in
  ('producer', 'plot', 'family', 'worker', 'purchase', 'lot', 'child', 'action', 'training', 'advance', 'stock', 'inspection', 'correction'));

-- push_record : la décision appartient aux responsables, et fige la visite pour les agents.
do $$
declare
  old text := pg_get_functiondef('public.push_record(uuid, text, uuid, jsonb, integer, boolean)'::regprocedure);
  anchor text := '  if p_type = ''child'' and not p_deleted and not exists (';
  rules text := $r$  if p_type = 'inspection' and my_role = 'agent' and (cur.data is distinct from p_data or cur.deleted <> p_deleted)
    and (cur.id is null or cur.version = p_base_version) -- sinon : conflit signalé plus bas
    and (cur.data ? 'decision' or p_data ? 'decision') then
    raise exception 'La décision sur une inspection appartient au responsable. La visite ne peut plus être modifiée.' using errcode = '42501';
  end if;
  if p_type = 'correction' and not p_deleted and not exists (
    select 1 from public.records where id::text = p_data ->> 'inspection' and type = 'inspection' and parent_id = p_parent
  ) then
    raise exception 'L''inspection de cette action est introuvable.';
  end if;

$r$;
begin
  if array_length(string_to_array(old, anchor), 1) <> 2 then raise exception 'push_record a changé : migration à revoir.'; end if;
  execute replace(old, anchor, rules || anchor);
end
$$;
