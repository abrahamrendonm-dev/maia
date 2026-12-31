-- Administrador de tiendas y categorías personalizadas para /presupuesto.
-- Las listas base (TIENDAS/CATS en el código) no cambian; esta tabla solo
-- guarda las que cada familia agrega, compartidas entre quien esté
-- vinculado al mismo owner_id (mismo patrón de RLS que budget_movements, etc.).

create table public.budget_custom_options (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.presupuesto_profiles(id) on delete cascade,
  tipo text not null check (tipo in ('tienda', 'categoria')),
  nombre text not null,
  created_at timestamptz not null default now(),
  unique (owner_id, tipo, nombre)
);

create index if not exists idx_budget_custom_options_owner_id on public.budget_custom_options (owner_id);

alter table public.budget_custom_options enable row level security;

create policy budget_custom_options_family_select on public.budget_custom_options for select
  using (
    owner_id = auth.uid()
    or owner_id = (select linked_owner_id from public.presupuesto_profiles where id = auth.uid())
  );
create policy budget_custom_options_family_insert on public.budget_custom_options for insert
  with check (
    owner_id = auth.uid()
    or owner_id = (select linked_owner_id from public.presupuesto_profiles where id = auth.uid())
  );
create policy budget_custom_options_family_delete on public.budget_custom_options for delete
  using (
    owner_id = auth.uid()
    or owner_id = (select linked_owner_id from public.presupuesto_profiles where id = auth.uid())
  );
