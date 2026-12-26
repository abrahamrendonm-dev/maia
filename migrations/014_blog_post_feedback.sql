-- Fase 1 del roadmap (MAIA vs. LactApp), punto 3: rating de contenido
-- (👍/👎) en los artículos del blog público. Voto anónimo, sin login — se
-- evita el doble voto desde el mismo navegador por localStorage en el
-- frontend, no aquí (no hay identidad de usuario que validar).
--
-- Correr manualmente en el SQL Editor de Supabase, después de 013_blog_resources.sql.

create table public.blog_post_feedback (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.blog_posts(id) on delete cascade,
  vote text not null check (vote in ('up', 'down')),
  created_at timestamptz not null default now()
);

create index if not exists idx_blog_post_feedback_post_id on public.blog_post_feedback (post_id);

alter table public.blog_post_feedback enable row level security;

-- Cualquiera (incluso sin sesión) puede dejar su voto, pero solo en un post
-- que de verdad esté publicado.
create policy blog_post_feedback_public_insert
  on public.blog_post_feedback for insert
  with check (
    exists (
      select 1 from public.blog_posts p
      where p.id = post_id and p.status = 'published'
    )
  );

-- El conteo de votos no se expone al público todavía, solo a editores.
create policy blog_post_feedback_editors_select
  on public.blog_post_feedback for select
  using (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'editor')
  );
