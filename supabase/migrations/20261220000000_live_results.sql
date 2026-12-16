-- Whether guests see the ranking while the round is running (organizer toggle). Default: yes, as before.
-- After the round has finished everyone sees the result regardless. Additive.
alter table round add column live_results boolean not null default true;
