-- Orbit platform, migration 0083: the agreements go to version sg-3.
--
-- With the AI coach the terms, the data processing agreement and the privacy
-- policy say something new: where an organisation switches the coach on, a
-- reader's own released report, with names removed, and that reader's
-- messages are sent to a model provider outside Singapore, which keeps
-- nothing of them beyond what the texts state. A changed text is a new
-- version, and every organisation is asked again: app.needs_agreement is
-- true for each until a super administrator has accepted sg-3, and until
-- then nobody is added to it and no run is created in it (migration 0071).
--
-- The texts themselves live in the web application. The database knows the
-- names of the versions and nothing of the words.

update app.agreement_versions v set is_current = false where v.is_current;
insert into app.agreement_versions (kind, version) values ('terms', 'sg-3'), ('dpa', 'sg-3');

do $$
begin
  if app.agreement_version('terms') is distinct from 'sg-3'
    or app.agreement_version('dpa') is distinct from 'sg-3'
  then
    raise exception 'The current agreements are not sg-3.';
  end if;
end
$$;
