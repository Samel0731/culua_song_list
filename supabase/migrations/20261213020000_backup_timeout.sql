-- The default limit of a few seconds stops the backup since the archive passed 13,000 performances.
alter function public.archive_export_backup() set statement_timeout='50s';
notify pgrst,'reload schema';
