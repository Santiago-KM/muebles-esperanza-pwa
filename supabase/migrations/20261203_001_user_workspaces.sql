-- Cada usuario conserva un documento transaccional con su catálogo y operaciones.
-- Aplicar en un proyecto Supabase nuevo. No contiene credenciales ni datos privados.
create table public.user_workspaces (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null,
  revision integer not null default 1 check (revision > 0),
  updated_at timestamptz not null default now(),
  constraint workspace_shape check (
    jsonb_typeof(data) = 'object'
    and data->>'version' = '1'
    and jsonb_typeof(data->'units') = 'array'
    and jsonb_typeof(data->'products') = 'array'
    and jsonb_typeof(data->'quotes') = 'array'
    and jsonb_typeof(data->'orders') = 'array'
    and jsonb_typeof(data->'exchange') = 'string'
    and data ?& array['version','units','products','quotes','orders','exchange']
  )
);

alter table public.user_workspaces enable row level security;
revoke all on public.user_workspaces from anon;
grant select, insert, update, delete on public.user_workspaces to authenticated;

create policy workspace_select on public.user_workspaces for select to authenticated
  using ((select auth.uid()) = user_id);
create policy workspace_insert on public.user_workspaces for insert to authenticated
  with check ((select auth.uid()) = user_id and revision = 1);
create policy workspace_update on public.user_workspaces for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy workspace_delete on public.user_workspaces for delete to authenticated
  using ((select auth.uid()) = user_id);

create function public.check_workspace_revision() returns trigger language plpgsql
  set search_path = '' as $$
begin
  if new.user_id <> old.user_id or new.revision <> old.revision + 1 then
    raise exception 'Conflicto de versión del espacio de trabajo' using errcode = '40001';
  end if;
  new.updated_at = now();
  return new;
end;
$$;
create trigger workspace_revision before update on public.user_workspaces
  for each row execute function public.check_workspace_revision();
