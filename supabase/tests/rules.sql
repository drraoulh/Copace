\set ON_ERROR_STOP on
insert into sectors values ('Ndzana'), ('Soa');
insert into auth.users select ('00000000-0000-0000-0000-00000000000' || i)::uuid from generate_series(1, 5) i;
insert into profiles values
  ('00000000-0000-0000-0000-000000000001', 'Agent N', 'agent', '{Ndzana}', true),
  ('00000000-0000-0000-0000-000000000002', 'Agent S', 'agent', '{Soa}', true),
  ('00000000-0000-0000-0000-000000000003', 'Sup N', 'superviseur', '{Ndzana}', true),
  ('00000000-0000-0000-0000-000000000004', 'Parti', 'agent', '{Ndzana}', false),
  ('00000000-0000-0000-0000-000000000005', 'Collègue N', 'agent', '{Ndzana}', true);

create function pg_temp.eq(what text, got anyelement, want anyelement) returns void language plpgsql as
$$ begin if got is distinct from want then raise exception 'ECHEC % : % au lieu de %', what, got, want; end if; raise notice 'ok %', what; end $$;
create function pg_temp.fails(what text, q text, pattern text) returns void language plpgsql as
$$ begin
  begin execute q; exception when others then
    if sqlerrm !~ pattern then raise exception 'ECHEC % : %', what, sqlerrm; end if;
    raise notice 'ok %', what; return;
  end;
  raise exception 'ECHEC % : accepté', what;
end $$;

set role authenticated;
set test.uid = '00000000-0000-0000-0000-000000000001';
\set P '''a0000000-0000-0000-0000-000000000001'''
\set C '''a0000000-0000-0000-0000-000000000002'''
\set A '''a0000000-0000-0000-0000-000000000003'''
\set D '\'{"nom":"X","secteur":"Ndzana","consentement":true}\''

select pg_temp.eq('création', push_record(:P, 'producer', null, :D, 0, false) ->> 'version', '1');
select pg_temp.eq('renvoi identique', push_record(:P, 'producer', null, :D, 0, false) ->> 'version', '1');
select pg_temp.eq('modification', push_record(:P, 'producer', null, :D::jsonb || '{"nom":"Y"}', 1, false) ->> 'version', '2');
select pg_temp.eq('conflit', push_record(:P, 'producer', null, :D::jsonb || '{"nom":"Z"}', 1, false) ->> 'ok', 'false');
select pg_temp.eq('parcelle', push_record(:C, 'plot', :P, '{"nom":"Champ"}', 0, false) ->> 'ok', 'true');
select pg_temp.fails('achat sans parcelle', $$select push_record('a0000000-0000-0000-0000-000000000003','purchase','a0000000-0000-0000-0000-000000000001','{}',0,false)$$, 'parcelle');
select pg_temp.eq('achat', push_record(:A, 'purchase', :P, '{"parcelle":"a0000000-0000-0000-0000-000000000002"}', 0, false) ->> 'ok', 'true');
select pg_temp.fails('sans consentement', $$select push_record(gen_random_uuid(),'producer',null,'{"secteur":"Ndzana"}',0,false)$$, 'consentement');
select pg_temp.fails('autre secteur', $$select push_record(gen_random_uuid(),'producer',null,'{"secteur":"Soa","consentement":true}',0,false)$$, 'accès');
select pg_temp.fails('suppression avec enfants', $$select push_record('a0000000-0000-0000-0000-000000000001','producer',null,'{"secteur":"Ndzana"}',2,true)$$, 'encore');
select pg_temp.fails('écriture directe', 'delete from records', 'permission denied');
select pg_temp.fails('changer son rôle', $$update profiles set role = 'admin'$$, 'permission denied');
select pg_temp.eq('agent ne voit pas l''historique', (select count(*) from record_history), 0::bigint);
insert into storage.objects values ('photos', 'a0000000-0000-0000-0000-000000000001/x.jpg');
select pg_temp.eq('photo visible', (select count(*) from storage.objects), 1::bigint);

\set K '''a0000000-0000-0000-0000-000000000004'''
\set S '''a0000000-0000-0000-0000-000000000005'''
select pg_temp.eq('enfant', push_record(:K, 'family', :P, '{"nom":"E"}', 0, false) ->> 'ok', 'true');
select pg_temp.fails('suivi sans enfant', $$select push_record(gen_random_uuid(),'child','a0000000-0000-0000-0000-000000000001','{}',0,false)$$, 'enfant');
select pg_temp.eq('suivi', push_record(:S, 'child', :P, '{"enfant":"a0000000-0000-0000-0000-000000000004"}', 0, false) ->> 'ok', 'true');
select pg_temp.eq('formation', push_record(gen_random_uuid(), 'training', null, '{"secteur":"Ndzana"}', 0, false) ->> 'ok', 'true');
select pg_temp.fails('formation ailleurs', $$select push_record(gen_random_uuid(),'training',null,'{"secteur":"Soa"}',0,false)$$, 'accès');
select pg_temp.eq('auteur voit le suivi', (select count(*) from records where type = 'child'), 1::bigint);
set test.uid = '00000000-0000-0000-0000-000000000005';
select pg_temp.eq('collègue voit la famille', (select count(*) from records where type = 'family'), 1::bigint);
select pg_temp.eq('mais pas le suivi', (select count(*) from records where type = 'child'), 0::bigint);
select pg_temp.fails('même en essayant d''écrire', $$select push_record('a0000000-0000-0000-0000-000000000005','child','a0000000-0000-0000-0000-000000000001','{"enfant":"a0000000-0000-0000-0000-000000000004"}',0,false)$$, 'confidentielle');

set test.uid = '00000000-0000-0000-0000-000000000002';
select pg_temp.eq('autre secteur ne voit rien', (select count(*) from records), 0::bigint);
select pg_temp.eq('ni les photos', (select count(*) from storage.objects), 0::bigint);
select pg_temp.fails('ni modifier', $$select push_record('a0000000-0000-0000-0000-000000000001','producer',null,'{"secteur":"Soa","consentement":true}',2,false)$$, 'autre secteur');

set test.uid = '00000000-0000-0000-0000-000000000003';
select pg_temp.eq('superviseur voit l''historique', (select count(*) from record_history), 7::bigint);
select pg_temp.eq('superviseur voit le suivi', (select count(*) from records where type = 'child'), 1::bigint);
set test.uid = '00000000-0000-0000-0000-000000000004';
select pg_temp.eq('compte désactivé ne voit rien', (select count(*) from records), 0::bigint);
select pg_temp.fails('ni écrire', $$select push_record(gen_random_uuid(),'lot',null,'{}',0,false)$$, 'actif');
set role anon;
select pg_temp.fails('visiteur', 'select * from records', 'permission denied');
