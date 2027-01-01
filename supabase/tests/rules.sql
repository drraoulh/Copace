\set ON_ERROR_STOP on
insert into sectors values ('Ndzana'), ('Soa');
insert into auth.users (id, email) select ('00000000-0000-0000-0000-00000000000' || i)::uuid, 'u' || i || '@x' from generate_series(1, 6) i;
do $$ begin assert (select count(*) from profiles where not active and name like 'u_') = 6, 'profils automatiques'; end $$;
delete from profiles;
insert into profiles values
  ('00000000-0000-0000-0000-000000000001', 'Agent N', 'agent', '{Ndzana}', true),
  ('00000000-0000-0000-0000-000000000002', 'Agent S', 'agent', '{Soa}', true),
  ('00000000-0000-0000-0000-000000000003', 'Sup N', 'superviseur', '{Ndzana}', true),
  ('00000000-0000-0000-0000-000000000004', 'Parti', 'agent', '{Ndzana}', false),
  ('00000000-0000-0000-0000-000000000005', 'Collègue N', 'agent', '{Ndzana}', true),
  ('00000000-0000-0000-0000-000000000006', 'Admin', 'admin', '{}', true);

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
select pg_temp.eq('avance', push_record('a0000000-0000-0000-0000-000000000006', 'advance', :P, '{"montant":1000}', 0, false) ->> 'ok', 'true');
select pg_temp.fails('avance sans producteur', $$select push_record(gen_random_uuid(),'advance',null,'{}',0,false)$$, 'introuvable');
select pg_temp.eq('mouvement de magasin', push_record('a0000000-0000-0000-0000-000000000007', 'stock', null, '{"poids":10}', 0, false) ->> 'ok', 'true');
\set I '''a0000000-0000-0000-0000-000000000008'''
select pg_temp.eq('inspection', push_record(:I, 'inspection', :P, '{"avis":"Approuver"}', 0, false) ->> 'ok', 'true');
select pg_temp.fails('un agent ne décide pas', $$select push_record('a0000000-0000-0000-0000-000000000008','inspection','a0000000-0000-0000-0000-000000000001','{"avis":"Approuver","decision":"Approuvé"}',1,false)$$, 'décision');
select pg_temp.fails('ni à la création', $$select push_record(gen_random_uuid(),'inspection','a0000000-0000-0000-0000-000000000001','{"decision":"Approuvé"}',0,false)$$, 'décision');
select pg_temp.fails('correction sans inspection', $$select push_record(gen_random_uuid(),'correction','a0000000-0000-0000-0000-000000000001','{}',0,false)$$, 'inspection');
select pg_temp.eq('correction', push_record('a0000000-0000-0000-0000-000000000009', 'correction', :P, '{"inspection":"a0000000-0000-0000-0000-000000000008"}', 0, false) ->> 'ok', 'true');
set test.uid = '00000000-0000-0000-0000-000000000003';
select pg_temp.eq('le superviseur décide', push_record(:I, 'inspection', :P, '{"avis":"Approuver","decision":"Approuvé"}', 1, false) ->> 'ok', 'true');
set test.uid = '00000000-0000-0000-0000-000000000001';
select pg_temp.fails('visite décidée figée pour l''agent', $$select push_record('a0000000-0000-0000-0000-000000000008','inspection','a0000000-0000-0000-0000-000000000001','{"avis":"Suspendre","decision":"Approuvé"}',2,false)$$, 'décision');
select pg_temp.eq('modifiée hors ligne avant la décision : conflit', push_record(:I, 'inspection', :P, '{"avis":"Suspendre"}', 1, false) ->> 'ok', 'false');
select pg_temp.eq('renvoi sans changement accepté', push_record(:I, 'inspection', :P, '{"avis":"Approuver","decision":"Approuvé"}', 1, false) ->> 'ok', 'true');
set test.uid = '00000000-0000-0000-0000-000000000005';
select pg_temp.eq('collègue voit la famille', (select count(*) from records where type = 'family'), 1::bigint);
select pg_temp.eq('mais pas le suivi', (select count(*) from records where type = 'child'), 0::bigint);
select pg_temp.fails('même en essayant d''écrire', $$select push_record('a0000000-0000-0000-0000-000000000005','child','a0000000-0000-0000-0000-000000000001','{"enfant":"a0000000-0000-0000-0000-000000000004"}',0,false)$$, 'confidentielle');

set test.uid = '00000000-0000-0000-0000-000000000002';
select pg_temp.eq('autre secteur ne voit que le magasin commun', (select string_agg(type, ',') from records), 'stock');
select pg_temp.eq('ni les photos', (select count(*) from storage.objects), 0::bigint);
select pg_temp.fails('ni modifier', $$select push_record('a0000000-0000-0000-0000-000000000001','producer',null,'{"secteur":"Soa","consentement":true}',2,false)$$, 'autre secteur');

set test.uid = '00000000-0000-0000-0000-000000000003';
select pg_temp.eq('superviseur voit l''historique', (select count(*) from record_history), 12::bigint);
select pg_temp.eq('superviseur voit le suivi', (select count(*) from records where type = 'child'), 1::bigint);
set test.uid = '00000000-0000-0000-0000-000000000004';
select pg_temp.eq('compte désactivé ne voit rien', (select count(*) from records), 0::bigint);
select pg_temp.fails('ni écrire', $$select push_record(gen_random_uuid(),'lot',null,'{}',0,false)$$, 'actif');
set test.uid = '00000000-0000-0000-0000-000000000003';
select pg_temp.fails('superviseur ne gère pas l''équipe', $$select save_profile('00000000-0000-0000-0000-000000000003','S','admin','{}',true)$$, 'administrateurs');
select pg_temp.fails('ni les secteurs', $$select add_sector('X')$$, 'administrateurs');
set test.uid = '00000000-0000-0000-0000-000000000006';
select pg_temp.eq('admin voit tous les secteurs', (select count(*) from records where type = 'producer'), 1::bigint);
select add_sector(' Obala ');
select save_profile('00000000-0000-0000-0000-000000000004', 'Revenu', 'agent', '{Obala}', true);
select pg_temp.eq('compte réactivé', (select sectors[1] from profiles where name = 'Revenu'), 'Obala');
select pg_temp.fails('admin garde ses droits', $$select save_profile('00000000-0000-0000-0000-000000000006','A','agent','{}',true)$$, 'propres droits');
select pg_temp.fails('secteur inconnu', $$select save_profile('00000000-0000-0000-0000-000000000004','A','agent','{Zzz}',true)$$, 'secteurs');
select pg_temp.fails('secteur en double', $$select add_sector('obala')$$, 'existe déjà');
set role anon;
select pg_temp.fails('visiteur', 'select * from records', 'permission denied');
