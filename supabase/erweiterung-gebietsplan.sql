-- =========================================================================
--  Solvera Akademie – Gebietsplanung: Abendfrage (Zeitplan)
--  -------------------------------------------------------------------------
--  Täglich um 16 und 17 Uhr UTC ruft der Zeitplan die Edge Function im Modus
--  "gebiete_abend" auf. Sie handelt nur, wenn es in Berlin 18 Uhr ist (also
--  im Winter um 17 UTC, im Sommer um 16 UTC), und schickt den Admins eine
--  Push-Nachricht mit den Gebieten des nächsten Plantags. Vergeben werden
--  die Gebiete erst nach dem Go in Admin → Gebietsplanung.
--  Übernimmt Adresse und Schlüssel vom Routen-Zeitplan (crm-zeitplan.sql).
-- =========================================================================
select cron.unschedule('crm-gebiete-abend') where exists (select 1 from cron.job where jobname = 'crm-gebiete-abend');
select cron.schedule('crm-gebiete-abend', '0 16,17 * * *',
       replace(command, '"modus": "routen"', '"modus": "gebiete_abend"'))
from cron.job where jobname = 'crm-routen';

select jobname, schedule from cron.job order by jobname;
