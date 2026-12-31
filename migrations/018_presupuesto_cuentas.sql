-- Agrega "cuenta" (medio de pago: efectivo, débito, crédito, banco) a los
-- movimientos del presupuesto, para saber de dónde salió cada gasto.
-- Reutiliza budget_custom_options para las cuentas personalizadas que la
-- familia agregue, igual que ya hace con tiendas y categorías.

alter table public.budget_movements add column cuenta text;

alter table public.budget_custom_options drop constraint budget_custom_options_tipo_check;
alter table public.budget_custom_options add constraint budget_custom_options_tipo_check
  check (tipo in ('tienda', 'categoria', 'cuenta'));
