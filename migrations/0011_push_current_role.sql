-- Alerts follow the person's current profile role, not a role saved at subscribe time.
alter table push_subscriptions drop column if exists scope;
