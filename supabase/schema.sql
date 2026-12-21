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
