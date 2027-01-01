-- Deux nouveaux types de fiches : « advance » (avance, rattachée à un producteur) et « stock » (mouvement de magasin, commun à l'équipe comme les lots).
alter table public.records drop constraint records_type_check, drop constraint records_check, drop constraint records_check1;
alter table public.records
  add constraint records_type_check check (type in ('producer', 'plot', 'family', 'worker', 'purchase', 'lot', 'child', 'action', 'training', 'advance', 'stock')),
  add constraint records_check check ((type in ('producer', 'lot', 'training', 'stock')) = (parent_id is null)),
  add constraint records_check1 check ((type in ('lot', 'stock')) = (sector is null));

-- push_record : un mouvement de magasin n'a pas de producteur. Le reste de la fonction ne change pas.
do $$
declare
  old text := pg_get_functiondef('public.push_record(uuid, text, uuid, jsonb, integer, boolean)'::regprocedure);
  new text := replace(old, 'elsif p_type <> ''lot'' then', 'elsif p_type not in (''lot'', ''stock'') then');
begin
  if new = old then raise exception 'push_record a changé : migration à revoir.'; end if;
  execute new;
end
$$;
