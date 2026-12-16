-- Unanswered requests expired only when someone happened to open the app. Now the
-- database closes them itself every minute.

create extension if not exists pg_cron with schema pg_catalog;

select cron.schedule('expire-stale-requests', '* * * * *', 'select public.expire_stale_requests()');

-- pg_cron logs every run and never deletes the log.
select cron.schedule('trim-cron-log', '15 19 * * *',
  $$delete from cron.job_run_details where end_time < now() - interval '7 days'$$);
