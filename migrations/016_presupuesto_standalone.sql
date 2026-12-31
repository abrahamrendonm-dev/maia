-- Presupuesto familiar: pasa de vivir dentro de MAIA (015_budget.sql, que
-- usaba public.profiles / linked_mother_id) a ser una app aparte con su
-- propio login (/presupuesto), sin relación con los perfiles mamá/pareja/
-- red de apoyo de MAIA. Mismo proyecto de Supabase, pero su propio modelo
-- de cuentas y vinculación familiar.
--
-- Esto reemplaza por completo lo creado en 015_budget.sql. Como esa versión
-- nunca se usó desde la UI (vivía detrás del login de MAIA, recién agregada),
-- se asume que no hay datos reales que preservar. Si ya capturaste
-- movimientos o gastos fijos reales con 015, AVISA ANTES de correr esto: el
-- DROP de abajo los borra sin posibilidad de recuperarlos.
--
-- Correr manualmente en el SQL Editor de Supabase, después de 015_budget.sql.

drop table if exists public.budget_movements cascade;
drop table if exists public.budget_fixed_payments cascade;
drop table if exists public.budget_fixed_expenses cascade;
drop table if exists public.budget_income cascade;

-- Cuenta "dueña" de un presupuesto, o vinculada a la de alguien más (pareja).
-- Independiente de public.profiles: estas cuentas de Supabase Auth son
-- nuevas, creadas solo para /presupuesto, con su propia sesión aislada
-- (storageKey distinto) para que nunca se mezclen con la de MAIA.
create table public.presupuesto_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  onboarding_completed boolean not null default false,
  invite_code text unique,
  linked_owner_id uuid references public.presupuesto_profiles(id),
  created_at timestamptz not null default now()
);

alter table public.presupuesto_profiles enable row level security;

create policy presupuesto_profiles_own_select on public.presupuesto_profiles for select
  using (id = auth.uid());
create policy presupuesto_profiles_own_insert on public.presupuesto_profiles for insert
  with check (id = auth.uid());
create policy presupuesto_profiles_own_update on public.presupuesto_profiles for update
  using (id = auth.uid());

-- Vincula la cuenta de quien la llama con la del dueño del código, sin
-- necesitar una política de SELECT abierta sobre invite_code de otras
-- cuentas (security definer = corre con permisos elevados, solo para esto).
create or replace function public.presupuesto_link_with_code(p_code text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner_id uuid;
begin
  select id into v_owner_id
  from public.presupuesto_profiles
  where invite_code = upper(trim(p_code));

  if v_owner_id is null then
    raise exception 'Código inválido';
  end if;

  if v_owner_id = auth.uid() then
    raise exception 'Ese código es el tuyo';
  end if;

  insert into public.presupuesto_profiles (id, linked_owner_id, onboarding_completed)
  values (auth.uid(), v_owner_id, true)
  on conflict (id) do update set linked_owner_id = excluded.linked_owner_id, onboarding_completed = true;
end;
$$;

revoke all on function public.presupuesto_link_with_code(text) from public;
grant execute on function public.presupuesto_link_with_code(text) to authenticated;

-- Tablas del presupuesto, ahora referenciando presupuesto_profiles en vez de
-- public.profiles. owner_id = la cuenta "raíz" del presupuesto (la propia,
-- o la de linked_owner_id si esta cuenta se vinculó a otra).

create table public.budget_movements (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.presupuesto_profiles(id) on delete cascade,
  created_by uuid not null references public.presupuesto_profiles(id) on delete cascade,
  tipo text not null check (tipo in ('compra', 'gasolina')),
  fecha date not null,
  tienda text,
  producto text not null,
  categoria text,
  cantidad numeric(10, 3) not null default 1,
  unidad text not null default 'pza',
  precio_unit numeric(10, 2) not null default 0,
  total numeric(10, 2) not null,
  km numeric(10, 1),
  created_at timestamptz not null default now()
);

create table public.budget_fixed_expenses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.presupuesto_profiles(id) on delete cascade,
  nombre text not null,
  dia integer not null check (dia between 1 and 31),
  monto numeric(10, 2) not null default 0,
  cada integer not null default 1 check (cada in (1, 2)),
  mes_inicio text not null, -- 'YYYY-MM'
  created_at timestamptz not null default now()
);

create table public.budget_fixed_payments (
  fijo_id uuid not null references public.budget_fixed_expenses(id) on delete cascade,
  mes text not null, -- 'YYYY-MM'
  monto numeric(10, 2) not null default 0,
  fecha date not null default current_date,
  primary key (fijo_id, mes)
);

create table public.budget_income (
  owner_id uuid not null references public.presupuesto_profiles(id) on delete cascade,
  quincena text not null, -- 'YYYY-MM-1' o 'YYYY-MM-2'
  monto numeric(10, 2) not null default 0,
  primary key (owner_id, quincena)
);

create index if not exists idx_budget_movements_owner_id on public.budget_movements (owner_id);
create index if not exists idx_budget_fixed_expenses_owner_id on public.budget_fixed_expenses (owner_id);

alter table public.budget_movements enable row level security;
alter table public.budget_fixed_expenses enable row level security;
alter table public.budget_fixed_payments enable row level security;
alter table public.budget_income enable row level security;

create policy budget_movements_family_select on public.budget_movements for select
  using (
    owner_id = auth.uid()
    or owner_id = (select linked_owner_id from public.presupuesto_profiles where id = auth.uid())
  );
create policy budget_movements_family_insert on public.budget_movements for insert
  with check (
    (owner_id = auth.uid() or owner_id = (select linked_owner_id from public.presupuesto_profiles where id = auth.uid()))
    and created_by = auth.uid()
  );
create policy budget_movements_family_delete on public.budget_movements for delete
  using (
    owner_id = auth.uid()
    or owner_id = (select linked_owner_id from public.presupuesto_profiles where id = auth.uid())
  );

create policy budget_fixed_expenses_family_select on public.budget_fixed_expenses for select
  using (
    owner_id = auth.uid()
    or owner_id = (select linked_owner_id from public.presupuesto_profiles where id = auth.uid())
  );
create policy budget_fixed_expenses_family_insert on public.budget_fixed_expenses for insert
  with check (
    owner_id = auth.uid()
    or owner_id = (select linked_owner_id from public.presupuesto_profiles where id = auth.uid())
  );
create policy budget_fixed_expenses_family_update on public.budget_fixed_expenses for update
  using (
    owner_id = auth.uid()
    or owner_id = (select linked_owner_id from public.presupuesto_profiles where id = auth.uid())
  );
create policy budget_fixed_expenses_family_delete on public.budget_fixed_expenses for delete
  using (
    owner_id = auth.uid()
    or owner_id = (select linked_owner_id from public.presupuesto_profiles where id = auth.uid())
  );

create policy budget_fixed_payments_family_select on public.budget_fixed_payments for select
  using (
    exists (
      select 1 from public.budget_fixed_expenses f
      where f.id = budget_fixed_payments.fijo_id
        and (f.owner_id = auth.uid() or f.owner_id = (select linked_owner_id from public.presupuesto_profiles where id = auth.uid()))
    )
  );
create policy budget_fixed_payments_family_insert on public.budget_fixed_payments for insert
  with check (
    exists (
      select 1 from public.budget_fixed_expenses f
      where f.id = budget_fixed_payments.fijo_id
        and (f.owner_id = auth.uid() or f.owner_id = (select linked_owner_id from public.presupuesto_profiles where id = auth.uid()))
    )
  );
create policy budget_fixed_payments_family_update on public.budget_fixed_payments for update
  using (
    exists (
      select 1 from public.budget_fixed_expenses f
      where f.id = budget_fixed_payments.fijo_id
        and (f.owner_id = auth.uid() or f.owner_id = (select linked_owner_id from public.presupuesto_profiles where id = auth.uid()))
    )
  );
create policy budget_fixed_payments_family_delete on public.budget_fixed_payments for delete
  using (
    exists (
      select 1 from public.budget_fixed_expenses f
      where f.id = budget_fixed_payments.fijo_id
        and (f.owner_id = auth.uid() or f.owner_id = (select linked_owner_id from public.presupuesto_profiles where id = auth.uid()))
    )
  );

create policy budget_income_family_select on public.budget_income for select
  using (
    owner_id = auth.uid()
    or owner_id = (select linked_owner_id from public.presupuesto_profiles where id = auth.uid())
  );
create policy budget_income_family_insert on public.budget_income for insert
  with check (
    owner_id = auth.uid()
    or owner_id = (select linked_owner_id from public.presupuesto_profiles where id = auth.uid())
  );
create policy budget_income_family_update on public.budget_income for update
  using (
    owner_id = auth.uid()
    or owner_id = (select linked_owner_id from public.presupuesto_profiles where id = auth.uid())
  );
