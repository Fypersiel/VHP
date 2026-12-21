-- Formation opérationnel VHP — étape 1 : comptes, rôles, historique des résultats
-- À coller une seule fois dans Supabase : SQL Editor → New query → Run.

create type public.role_t as enum ('eleve', 'prof', 'superadmin');

create table public.profiles (
  id           uuid primary key references auth.users on delete cascade,
  email        text,
  prenom       text,
  nom          text,
  role         public.role_t not null default 'eleve',
  demande_prof boolean not null default false,
  created_at   timestamptz not null default now()
);

create table public.results (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  module     text not null,
  label      text not null,
  score      numeric not null,
  total      numeric not null,
  details    jsonb,
  created_at timestamptz not null default now()
);
create index results_user_idx on public.results (user_id, created_at desc);

-- Rôle de la personne connectée (security definer : évite la récursion des règles)
create function public.my_role() returns public.role_t
language sql stable security definer set search_path = public as
$$ select role from public.profiles where id = auth.uid() $$;

-- Profil créé automatiquement à l'inscription
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as
$$
begin
  insert into public.profiles (id, email, prenom, nom, demande_prof)
  values (new.id, new.email,
          new.raw_user_meta_data->>'prenom',
          new.raw_user_meta_data->>'nom',
          coalesce((new.raw_user_meta_data->>'demande_prof')::boolean, false));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Seul le super admin peut changer un rôle
create function public.set_role(uid uuid, r public.role_t) returns void
language plpgsql security definer set search_path = public as
$$
begin
  if coalesce(public.my_role()::text, '') <> 'superadmin' then raise exception 'Réservé au super admin'; end if;
  update public.profiles set role = r, demande_prof = false where id = uid;
end $$;
revoke execute on function public.set_role(uuid, public.role_t) from public, anon;
grant execute on function public.set_role(uuid, public.role_t) to authenticated;

-- Sécurité ligne par ligne
alter table public.profiles enable row level security;
alter table public.results  enable row level security;

create policy "profil : lire le sien ou staff" on public.profiles for select
  using (id = auth.uid() or public.my_role() in ('prof', 'superadmin'));
create policy "profil : modifier le sien" on public.profiles for update
  using (id = auth.uid());
revoke update on public.profiles from authenticated, anon;
grant update (prenom, nom) on public.profiles to authenticated;

create policy "résultats : lire les siens ou staff" on public.results for select
  using (user_id = auth.uid() or public.my_role() in ('prof', 'superadmin'));
create policy "résultats : ajouter les siens" on public.results for insert
  with check (user_id = auth.uid());
create policy "résultats : supprimer (super admin)" on public.results for delete
  using (public.my_role() = 'superadmin');

-- Droits d'accès explicites (Data API)
grant usage on schema public to anon, authenticated;
grant select on public.profiles to authenticated;
grant update (prenom, nom) on public.profiles to authenticated;
grant select, insert, delete on public.results to authenticated;
grant execute on function public.my_role() to authenticated;

-- APRÈS t'être inscrit sur le site, lance cette ligne avec TON e-mail pour devenir super admin :
-- update public.profiles set role = 'superadmin', demande_prof = false where email = 'ton.email@exemple.be';

-- Inscription réservée aux adresses @zone-vhp.be
create or replace function public.check_email_domain() returns trigger
language plpgsql as
$$
begin
  if lower(new.email) not like '%@zone-vhp.be' then
    raise exception 'Inscription réservée aux adresses @zone-vhp.be';
  end if;
  return new;
end $$;
drop trigger if exists check_email_domain on auth.users;
create trigger check_email_domain before insert or update of email on auth.users
  for each row execute function public.check_email_domain();

-- Modules et thèmes mis en ligne par les formateurs (absent = en ligne)
create table if not exists public.visibility (
  key        text primary key,
  visible    boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid() references auth.users on delete set null
);
alter table public.visibility enable row level security;
create policy "visibilité : lecture connectés" on public.visibility for select to authenticated using (true);
create policy "visibilité : ajout staff" on public.visibility for insert to authenticated with check (public.my_role() in ('prof', 'superadmin'));
create policy "visibilité : modif staff" on public.visibility for update to authenticated using (public.my_role() in ('prof', 'superadmin'));
grant select, insert, update on public.visibility to authenticated;
-- Sessions de classe (QR code)
create table if not exists public.sessions (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,
  titre       text,
  module      text not null,
  sections    int[],
  n_questions int not null default 20,
  duree_min   int not null default 20,
  seed        bigint not null default (floor(random()*2147483647))::bigint,
  ouverte     boolean not null default true,
  created_by  uuid not null default auth.uid() references auth.users on delete cascade,
  created_at  timestamptz not null default now()
);
create table if not exists public.session_joins (
  session_id uuid not null references public.sessions on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  joined_at  timestamptz not null default now(),
  primary key (session_id, user_id)
);
alter table public.results add column if not exists session_id uuid references public.sessions on delete set null;
create unique index if not exists results_one_per_session on public.results (session_id, user_id) where session_id is not null;

alter table public.sessions enable row level security;
alter table public.session_joins enable row level security;
create policy "sessions : lecture connectés" on public.sessions for select to authenticated using (true);
create policy "sessions : création staff" on public.sessions for insert to authenticated with check (public.my_role() in ('prof','superadmin'));
create policy "sessions : modif staff" on public.sessions for update to authenticated using (public.my_role() in ('prof','superadmin'));
create policy "sessions : suppression staff" on public.sessions for delete to authenticated using (public.my_role() in ('prof','superadmin'));
create policy "participants : lire les siens ou staff" on public.session_joins for select to authenticated using (user_id = auth.uid() or public.my_role() in ('prof','superadmin'));
create policy "participants : rejoindre une session ouverte" on public.session_joins for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.sessions s where s.id = session_id and s.ouverte));
grant select, insert, update, delete on public.sessions to authenticated;
grant select, insert on public.session_joins to authenticated;

-- Compteur de connexions
create table if not exists public.logins (
  id      bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  at      timestamptz not null default now()
);
create index if not exists logins_at_idx on public.logins (at desc);
alter table public.logins enable row level security;
create policy "connexions : ajouter la sienne" on public.logins for insert to authenticated with check (user_id = auth.uid());
create policy "connexions : lire les siennes ou staff" on public.logins for select to authenticated using (user_id = auth.uid() or public.my_role() in ('prof','superadmin'));
grant select, insert on public.logins to authenticated;

-- ===================== Questions protégées (contenu des cours) =====================
create table if not exists public.questions (
  id bigint generated always as identity primary key,
  module text not null,
  kind text not null,
  pos integer not null default 0,
  data jsonb not null,
  hidden boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid() references auth.users(id) on delete set null
);
create index if not exists questions_module_pos on public.questions (module, pos);
alter table public.questions enable row level security;
create policy "questions : lecture connectés zone" on public.questions for select to authenticated
  using (not hidden or public.my_role() in ('prof','superadmin'));
create policy "questions : ajout staff" on public.questions for insert to authenticated with check (public.my_role() in ('prof','superadmin'));
create policy "questions : modif staff" on public.questions for update to authenticated using (public.my_role() in ('prof','superadmin'));
create policy "questions : suppression staff" on public.questions for delete to authenticated using (public.my_role() in ('prof','superadmin'));
revoke all on public.questions from anon;
grant select, insert, update, delete on public.questions to authenticated;
-- ===================== Éditeur de questions : historique + signalements =====================
drop policy if exists "questions : suppression staff" on public.questions;
revoke delete on public.questions from authenticated;

create table if not exists public.question_history (
  id bigint generated always as identity primary key,
  question_id bigint not null,
  module text,
  action text not null,
  before jsonb,
  after jsonb,
  by uuid default auth.uid(),
  by_name text,
  at timestamptz not null default now()
);
create index if not exists question_history_q on public.question_history (question_id, at desc);
create index if not exists question_history_at on public.question_history (at desc);
alter table public.question_history enable row level security;
create policy "historique : lecture staff" on public.question_history for select to authenticated
  using (public.my_role() in ('prof','superadmin'));
grant select on public.question_history to authenticated;

create or replace function public.questions_log() returns trigger
language plpgsql security definer set search_path = public as $$
declare a text; nm text;
begin
  if tg_op = 'UPDATE' then
    if new.data = old.data and new.hidden = old.hidden and new.kind = old.kind then return new; end if;
    new.updated_at := now(); new.updated_by := auth.uid();
  end if;
  if auth.uid() is null then return new; end if;
  select trim(coalesce(prenom,'') || ' ' || coalesce(nom,'')) into nm from public.profiles where id = auth.uid();
  if tg_op = 'INSERT' then a := 'ajout';
  elsif new.hidden and not old.hidden then a := 'masquage';
  elsif old.hidden and not new.hidden then a := 'réaffichage';
  else a := 'modification'; end if;
  insert into public.question_history (question_id, module, action, before, after, by, by_name)
  values (new.id, new.module, a,
    case when tg_op = 'UPDATE' then jsonb_build_object('kind', old.kind, 'data', old.data, 'hidden', old.hidden) end,
    jsonb_build_object('kind', new.kind, 'data', new.data, 'hidden', new.hidden),
    auth.uid(), nm);
  return new;
end $$;
revoke execute on function public.questions_log() from public, anon, authenticated;
drop trigger if exists questions_log on public.questions;
create trigger questions_log before insert or update on public.questions
  for each row execute function public.questions_log();

create table if not exists public.reports (
  id bigint generated always as identity primary key,
  module text,
  page text,
  question text,
  correction text not null,
  nom text,
  user_id uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  traite boolean not null default false,
  traite_par uuid,
  traite_le timestamptz
);
alter table public.reports enable row level security;
create policy "signalements : envoyer" on public.reports for insert to authenticated with check (user_id = auth.uid() and traite = false);
create policy "signalements : lecture staff" on public.reports for select to authenticated using (public.my_role() in ('prof','superadmin'));
create policy "signalements : traiter staff" on public.reports for update to authenticated using (public.my_role() in ('prof','superadmin'));
grant select, insert, update on public.reports to authenticated;
