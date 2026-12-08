-- Ritim çevrim içi sıralama tablosu
-- Supabase > SQL Editor'de çalıştır (tekrar çalıştırmak güvenlidir, veriyi silmez). Hesap yok: her telefon rastgele bir kimlik ve gizli anahtar üretir.
-- Tabloya doğrudan yazılamaz; puan yalnızca submit_score fonksiyonuyla, aynı telefonun gizli anahtarıyla güncellenir.

create extension if not exists pgcrypto;

create table if not exists public.siralama (
  id uuid primary key,
  nick text not null check (char_length(nick) between 2 and 20),
  xp integer not null check (xp between 0 and 1000000),
  week_xp integer not null check (week_xp between 0 and 2000),
  week date not null,
  secret_hash text not null,
  updated_at timestamptz not null default now()
);
create index if not exists siralama_week on public.siralama (week, week_xp desc);
create index if not exists siralama_xp on public.siralama (xp desc);

alter table public.siralama enable row level security;
revoke all on public.siralama from anon, authenticated;

-- herkese açık görünüm: gizli anahtar ve kimlik görünmez
create or replace view public.siralama_acik as
  select left(id::text, 8) as kid, nick, xp, week_xp, week, updated_at from public.siralama;
grant select on public.siralama_acik to anon, authenticated;

create or replace function public.submit_score(p_id uuid, p_secret text, p_nick text, p_xp integer, p_week_xp integer, p_week date)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare r public.siralama;
begin
  if char_length(coalesce(p_secret,'')) < 16 then return 'secret'; end if;
  p_nick := btrim(regexp_replace(coalesce(p_nick,''), '[[:cntrl:]]', '', 'g'));
  if char_length(p_nick) < 2 or char_length(p_nick) > 20 then return 'nick'; end if;
  if p_week > current_date + 1 or p_week < current_date - 14 then return 'week'; end if;
  select * into r from public.siralama where id = p_id;
  if not found then
    insert into public.siralama (id, nick, xp, week_xp, week, secret_hash)
    values (p_id, p_nick, least(p_xp, 1000000), least(p_week_xp, 2000), p_week, crypt(p_secret, gen_salt('bf')));
    return 'ok';
  end if;
  if r.secret_hash <> crypt(p_secret, r.secret_hash) then return 'auth'; end if;
  if r.updated_at > now() - interval '20 seconds' then return 'wait'; end if;
  -- gerçek dışı sıçrama: son güncellemeden bu yana günde en çok 250 puan (+400 rozet payı)
  if p_xp - r.xp > 400 + 250 * ceil(extract(epoch from now() - r.updated_at) / 86400) then return 'jump'; end if;
  update public.siralama set nick = p_nick, xp = least(p_xp, 1000000), week_xp = least(p_week_xp, 2000), week = p_week, updated_at = now() where id = p_id;
  return 'ok';
end $$;

create or replace function public.leave_board(p_id uuid, p_secret text)
returns text language plpgsql security definer set search_path = public, extensions as $$
begin
  delete from public.siralama where id = p_id and secret_hash = crypt(p_secret, secret_hash);
  return 'ok';
end $$;

revoke all on function public.submit_score(uuid,text,text,integer,integer,date) from public;
revoke all on function public.leave_board(uuid,text) from public;
grant execute on function public.submit_score(uuid,text,text,integer,integer,date) to anon, authenticated;
grant execute on function public.leave_board(uuid,text) to anon, authenticated;

-- eski sürümden kalan tablo için haftalık tavanı güncelle
alter table public.siralama drop constraint if exists siralama_week_xp_check;
update public.siralama set week_xp = least(week_xp, 2000);
alter table public.siralama add constraint siralama_week_xp_check check (week_xp between 0 and 2000);
