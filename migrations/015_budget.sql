-- Presupuesto familiar (v1, sin lectura de tickets por IA — captura manual).
-- Reescritura de una app PHP+SQLite aparte al stack de MAIA (Supabase + RLS),
-- usando el mismo patrón de acceso familiar que growth_measurements:
-- parent_id = auth.uid() (la mamá) o = linked_mother_id (pareja/red de apoyo
-- vinculada). No hay acceso de consultoras: es información financiera, no
-- clínica.
--
-- Correr manualmente en el SQL Editor de Supabase, después de 014_blog_post_feedback.sql.

create table public.budget_movements (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references public.profiles(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete cascade,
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
  parent_id uuid not null references public.profiles(id) on delete cascade,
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
  parent_id uuid not null references public.profiles(id) on delete cascade,
  quincena text not null, -- 'YYYY-MM-1' o 'YYYY-MM-2'
  monto numeric(10, 2) not null default 0,
  primary key (parent_id, quincena)
);

create index if not exists idx_budget_movements_parent_id on public.budget_movements (parent_id);
create index if not exists idx_budget_fixed_expenses_parent_id on public.budget_fixed_expenses (parent_id);

alter table public.budget_movements enable row level security;
alter table public.budget_fixed_expenses enable row level security;
alter table public.budget_fixed_payments enable row level security;
alter table public.budget_income enable row level security;

create policy budget_movements_family_select on public.budget_movements for select
  using (
    parent_id = auth.uid()
    or parent_id = (select linked_mother_id from public.profiles where id = auth.uid())
  );
create policy budget_movements_family_insert on public.budget_movements for insert
  with check (
    (parent_id = auth.uid() or parent_id = (select linked_mother_id from public.profiles where id = auth.uid()))
    and created_by = auth.uid()
  );
create policy budget_movements_family_delete on public.budget_movements for delete
  using (
    parent_id = auth.uid()
    or parent_id = (select linked_mother_id from public.profiles where id = auth.uid())
  );

create policy budget_fixed_expenses_family_select on public.budget_fixed_expenses for select
  using (
    parent_id = auth.uid()
    or parent_id = (select linked_mother_id from public.profiles where id = auth.uid())
  );
create policy budget_fixed_expenses_family_insert on public.budget_fixed_expenses for insert
  with check (
    parent_id = auth.uid()
    or parent_id = (select linked_mother_id from public.profiles where id = auth.uid())
  );
create policy budget_fixed_expenses_family_update on public.budget_fixed_expenses for update
  using (
    parent_id = auth.uid()
    or parent_id = (select linked_mother_id from public.profiles where id = auth.uid())
  );
create policy budget_fixed_expenses_family_delete on public.budget_fixed_expenses for delete
  using (
    parent_id = auth.uid()
    or parent_id = (select linked_mother_id from public.profiles where id = auth.uid())
  );

create policy budget_fixed_payments_family_select on public.budget_fixed_payments for select
  using (
    exists (
      select 1 from public.budget_fixed_expenses f
      where f.id = budget_fixed_payments.fijo_id
        and (f.parent_id = auth.uid() or f.parent_id = (select linked_mother_id from public.profiles where id = auth.uid()))
    )
  );
create policy budget_fixed_payments_family_insert on public.budget_fixed_payments for insert
  with check (
    exists (
      select 1 from public.budget_fixed_expenses f
      where f.id = budget_fixed_payments.fijo_id
        and (f.parent_id = auth.uid() or f.parent_id = (select linked_mother_id from public.profiles where id = auth.uid()))
    )
  );
create policy budget_fixed_payments_family_update on public.budget_fixed_payments for update
  using (
    exists (
      select 1 from public.budget_fixed_expenses f
      where f.id = budget_fixed_payments.fijo_id
        and (f.parent_id = auth.uid() or f.parent_id = (select linked_mother_id from public.profiles where id = auth.uid()))
    )
  );
create policy budget_fixed_payments_family_delete on public.budget_fixed_payments for delete
  using (
    exists (
      select 1 from public.budget_fixed_expenses f
      where f.id = budget_fixed_payments.fijo_id
        and (f.parent_id = auth.uid() or f.parent_id = (select linked_mother_id from public.profiles where id = auth.uid()))
    )
  );

create policy budget_income_family_select on public.budget_income for select
  using (
    parent_id = auth.uid()
    or parent_id = (select linked_mother_id from public.profiles where id = auth.uid())
  );
create policy budget_income_family_insert on public.budget_income for insert
  with check (
    parent_id = auth.uid()
    or parent_id = (select linked_mother_id from public.profiles where id = auth.uid())
  );
create policy budget_income_family_update on public.budget_income for update
  using (
    parent_id = auth.uid()
    or parent_id = (select linked_mother_id from public.profiles where id = auth.uid())
  );
