-- Conteo real de dinero disponible por cuenta (efectivo, débito, crédito,
-- bancos), para compararlo contra el "Disponible" que calcula la app para
-- la quincena y detectar si falta dinero (desfalco) o un movimiento que no
-- se registró.

create table public.budget_account_checks (
  owner_id uuid not null references public.presupuesto_profiles(id) on delete cascade,
  quincena text not null, -- 'YYYY-MM-1' o 'YYYY-MM-2', igual que budget_income
  cuenta text not null,
  monto numeric(10, 2) not null default 0,
  updated_at timestamptz not null default now(),
  primary key (owner_id, quincena, cuenta)
);

alter table public.budget_account_checks enable row level security;

create policy budget_account_checks_family_select on public.budget_account_checks for select
  using (
    owner_id = auth.uid()
    or owner_id = (select linked_owner_id from public.presupuesto_profiles where id = auth.uid())
  );
create policy budget_account_checks_family_insert on public.budget_account_checks for insert
  with check (
    owner_id = auth.uid()
    or owner_id = (select linked_owner_id from public.presupuesto_profiles where id = auth.uid())
  );
create policy budget_account_checks_family_update on public.budget_account_checks for update
  using (
    owner_id = auth.uid()
    or owner_id = (select linked_owner_id from public.presupuesto_profiles where id = auth.uid())
  );
