-- Ritim premium, güvenlik ve KVKK altyapısı
-- Supabase > SQL Editor'de, siralama.sql'den SONRA çalıştır. Tekrar çalıştırmak güvenlidir, veriyi silmez.
--
-- Bu tablolara uygulama (publishable key) hiç erişemez. Hepsini yalnızca sunucu fonksiyonu
-- (supabase/functions/ritim-api) secret key ile kullanır. Sağlık verisi (kilo, öğün, ölçü) burada YOK:
-- sadece rastgele cihaz kimliği, rıza kaydı, abonelik durumu ve günlük kullanım sayıları tutulur.

create extension if not exists pgcrypto;

-- 1) Hesap: telefonun rastgele kimliği. Ad, e-posta, telefon numarası tutulmaz.
create table if not exists public.hesap (
  id uuid primary key,
  secret_hash text not null,
  created_at timestamptz not null default now(),
  son_istek timestamptz,
  -- KVKK: hangi metin sürümüne, ne zaman onay verildi (ispat yükü veri sorumlusundadır)
  riza_surum text,
  riza_at timestamptz,
  saglik_riza boolean not null default false,
  yurtdisi_riza boolean not null default false,
  tasima_sayisi int not null default 0,
  tasima_at timestamptz
);

-- 2) Satın almalar: Google Play'den doğrulanmış abonelikler. Kart bilgisi asla buraya gelmez.
create table if not exists public.satin_alim (
  token_hash text primary key,              -- sha256(purchaseToken)
  token text not null,                      -- yenilemeyi tekrar doğrulamak için
  hesap_id uuid references public.hesap(id) on delete set null,
  platform text not null check (platform in ('google','apple')),
  paket text not null,
  urun text not null,
  plan text,
  siparis text,
  durum text not null,
  bitis timestamptz,
  test boolean not null default false,
  onaylandi boolean not null default false,
  son_kontrol timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists satin_alim_hesap on public.satin_alim (hesap_id);

-- 3) Günlük yapay zekâ kullanımı (fotoğraf limiti ve maliyet tavanı için)
create table if not exists public.kullanim (
  hesap_id uuid not null references public.hesap(id) on delete cascade,
  gun date not null,
  tur text not null,
  sayi int not null default 0,
  primary key (hesap_id, gun, tur)
);

alter table public.hesap enable row level security;
alter table public.satin_alim enable row level security;
alter table public.kullanim enable row level security;
revoke all on public.hesap, public.satin_alim, public.kullanim from anon, authenticated;

-- Kimlik doğrulama yardımcısı
create or replace function public.r_dogrula(p_id uuid, p_secret text)
returns boolean language sql stable security definer set search_path = public, extensions as $$
  select exists(select 1 from public.hesap h where h.id = p_id and h.secret_hash = crypt(p_secret, h.secret_hash));
$$;

-- Hesap aç (ilk açılışta, rıza ile birlikte) ya da rızayı güncelle
create or replace function public.r_kayit(p_id uuid, p_secret text, p_surum text, p_saglik boolean, p_yurtdisi boolean)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare r public.hesap;
begin
  if char_length(coalesce(p_secret,'')) < 32 then return 'secret'; end if;
  select * into r from public.hesap where id = p_id;
  if not found then
    insert into public.hesap (id, secret_hash, riza_surum, riza_at, saglik_riza, yurtdisi_riza)
    values (p_id, crypt(p_secret, gen_salt('bf')), left(p_surum, 20), now(), coalesce(p_saglik,false), coalesce(p_yurtdisi,false));
    return 'ok';
  end if;
  if r.secret_hash <> crypt(p_secret, r.secret_hash) then return 'auth'; end if;
  update public.hesap set riza_surum = left(p_surum, 20), riza_at = now(),
    saglik_riza = coalesce(p_saglik,false), yurtdisi_riza = coalesce(p_yurtdisi,false) where id = p_id;
  return 'ok';
end $$;

-- Premium durumu: aktif, iptal edilmiş ama süresi dolmamış ya da ödeme ek süresindeki abonelik
create or replace function public.r_premium(p_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((
    select jsonb_build_object('aktif', true, 'bitis', s.bitis, 'plan', s.plan, 'durum', s.durum)
    from public.satin_alim s
    where s.hesap_id = p_id and s.bitis > now()
      and s.durum in ('SUBSCRIPTION_STATE_ACTIVE','SUBSCRIPTION_STATE_IN_GRACE_PERIOD','SUBSCRIPTION_STATE_CANCELED')
    order by s.bitis desc limit 1), jsonb_build_object('aktif', false));
$$;

-- Yapay zekâ isteği için izin: kimlik + premium + hız sınırı + günlük ve aylık tavan. Atomik.
create or replace function public.r_ai_izin(p_id uuid, p_secret text, p_tur text, p_gunluk int, p_aylik int)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare h public.hesap; g int; a int; bugun date := (now() at time zone 'Europe/Istanbul')::date;
begin
  select * into h from public.hesap where id = p_id for update;
  if not found or h.secret_hash <> crypt(p_secret, h.secret_hash) then return jsonb_build_object('ok',false,'sebep','auth'); end if;
  if not (public.r_premium(p_id)->>'aktif')::boolean then return jsonb_build_object('ok',false,'sebep','premium'); end if;
  if p_tur = 'foto' and not h.yurtdisi_riza then return jsonb_build_object('ok',false,'sebep','riza'); end if;
  if h.son_istek is not null and h.son_istek > now() - interval '3 seconds' then return jsonb_build_object('ok',false,'sebep','hiz'); end if;
  select coalesce(sum(sayi),0) into g from public.kullanim where hesap_id = p_id and gun = bugun and tur = p_tur;
  if g >= p_gunluk then return jsonb_build_object('ok',false,'sebep','gunluk','limit',p_gunluk); end if;
  select coalesce(sum(sayi),0) into a from public.kullanim where hesap_id = p_id and gun > bugun - 30;
  if a >= p_aylik then return jsonb_build_object('ok',false,'sebep','aylik','limit',p_aylik); end if;
  insert into public.kullanim (hesap_id, gun, tur, sayi) values (p_id, bugun, p_tur, 1)
    on conflict (hesap_id, gun, tur) do update set sayi = public.kullanim.sayi + 1;
  update public.hesap set son_istek = now() where id = p_id;
  delete from public.kullanim where hesap_id = p_id and gun < bugun - 90;   -- 90 günden eski sayılar tutulmaz
  return jsonb_build_object('ok',true,'kalan', p_gunluk - g - 1);
end $$;

-- Claude cevap veremezse hakkı geri ver
create or replace function public.r_ai_iade(p_id uuid, p_tur text)
returns void language sql security definer set search_path = public as $$
  update public.kullanim set sayi = greatest(sayi - 1, 0)
  where hesap_id = p_id and gun = (now() at time zone 'Europe/Istanbul')::date and tur = p_tur;
$$;

-- Bugünkü kullanım
create or replace function public.r_kullanim(p_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(tur, sayi), '{}'::jsonb) from public.kullanim
  where hesap_id = p_id and gun = (now() at time zone 'Europe/Istanbul')::date;
$$;

-- KVKK md. 7 / 11: hesabı ve sunucudaki tüm kişisel verileri sil.
-- Satın alma kaydı vergi/muhasebe yükümlülüğü için hesaptan KOPARILIR (hesap_id boşalır), kişiyle bağı kalmaz.
create or replace function public.r_sil(p_id uuid, p_secret text)
returns text language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.r_dogrula(p_id, p_secret) then
    -- hesap yoksa yine de sıralama kaydını (aynı kimlik) silmeyi dene
    delete from public.siralama where id = p_id and secret_hash = crypt(p_secret, secret_hash);
    return 'yok';
  end if;
  delete from public.siralama where id = p_id;
  update public.satin_alim set hesap_id = null where hesap_id = p_id;
  delete from public.hesap where id = p_id;   -- kullanim cascade ile silinir
  return 'ok';
end $$;

revoke all on function public.r_dogrula(uuid,text), public.r_kayit(uuid,text,text,boolean,boolean), public.r_premium(uuid),
  public.r_ai_izin(uuid,text,text,int,int), public.r_ai_iade(uuid,text), public.r_kullanim(uuid), public.r_sil(uuid,text)
  from public, anon, authenticated;
grant execute on function public.r_dogrula(uuid,text), public.r_kayit(uuid,text,text,boolean,boolean), public.r_premium(uuid),
  public.r_ai_izin(uuid,text,text,int,int), public.r_ai_iade(uuid,text), public.r_kullanim(uuid), public.r_sil(uuid,text)
  to service_role;

-- 4) Takma ad filtresi: küfür, hakaret, yetkili taklidi ve iletişim bilgisi engellenir.
create or replace function public.nick_temiz(p text)
returns boolean language plpgsql immutable set search_path = public as $$
declare n text; k text;
begin
  n := lower(coalesce(p,''));
  n := translate(n, 'ıİşŞğĞüÜöÖçÇâîû013457@$!|', 'iisSggUUooccaiuoieastasii');
  n := lower(regexp_replace(n, '[^a-z]', '', 'g'));
  n := regexp_replace(n, '(.)\1+', '\1', 'g');           -- "amkkk" -> "amk"
  if n ~ '(https?|www|com|net|org|tme|telegram|whatsap|instagram|onlyfans)' then return false; end if;
  if n ~ '^(admin|yonetici|moderator|destek|ritim|ritimtest|sistem|resmi|official)' then return false; end if;
  foreach k in array array[
    'amk','amq','aminako','amina','amcik','amck','orospu','orosbu','orspu','pic','pezevenk','gavat','yavsak','yarak','yarrak',
    'sik','sikt','sikerim','siktir','sokuk','got','gotveren','ibne','ipne','kahpe','kaltak','surtuk','fahise','dalyarak','tasak','tassak',
    'ananiz','anani','bacini','yavsag','serefsiz','haysiyetsiz','pust','kevase','gerizekal','salak','aptal','dangalak',
    'fuck','shit','bitch','cunt','dick','pussy','nigger','nigga','fag','whore','slut','porn','sex','nazi','hitler','isis','pkk','teror'
  ] loop
    if (char_length(k) <= 3 and (n = k or n like k || '%')) or (char_length(k) > 3 and position(k in n) > 0) then
      return false;
    end if;
  end loop;
  return true;
end $$;

-- submit_score'u takma ad filtresiyle yeniden tanımla (siralama.sql'deki sürümün yerine geçer)
create or replace function public.submit_score(p_id uuid, p_secret text, p_nick text, p_xp integer, p_week_xp integer, p_week date)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare r public.siralama;
begin
  if char_length(coalesce(p_secret,'')) < 16 then return 'secret'; end if;
  p_nick := btrim(regexp_replace(coalesce(p_nick,''), '[[:cntrl:]]', '', 'g'));
  if char_length(p_nick) < 2 or char_length(p_nick) > 20 then return 'nick'; end if;
  if not public.nick_temiz(p_nick) then return 'nick_yasak'; end if;
  if p_week > current_date + 1 or p_week < current_date - 14 then return 'week'; end if;
  select * into r from public.siralama where id = p_id;
  if not found then
    insert into public.siralama (id, nick, xp, week_xp, week, secret_hash)
    values (p_id, p_nick, least(p_xp, 1000000), least(p_week_xp, 2000), p_week, crypt(p_secret, gen_salt('bf')));
    return 'ok';
  end if;
  if r.secret_hash <> crypt(p_secret, r.secret_hash) then return 'auth'; end if;
  if r.updated_at > now() - interval '20 seconds' then return 'wait'; end if;
  if p_xp - r.xp > 400 + 250 * ceil(extract(epoch from now() - r.updated_at) / 86400) then return 'jump'; end if;
  update public.siralama set nick = p_nick, xp = least(p_xp, 1000000), week_xp = least(p_week_xp, 2000), week = p_week, updated_at = now() where id = p_id;
  return 'ok';
end $$;
revoke all on function public.submit_score(uuid,text,text,integer,integer,date) from public;
grant execute on function public.submit_score(uuid,text,text,integer,integer,date) to anon, authenticated;

-- Filtreye takılan eski takma adları gizle (kayıt silinmez, sahibi yeni ad yazınca görünür olur)
create or replace view public.siralama_acik as
  select left(id::text, 8) as kid, nick, xp, week_xp, week, updated_at from public.siralama where public.nick_temiz(nick);
grant select on public.siralama_acik to anon, authenticated;

-- 5) Doğrulanmış satın almayı kaydet ve hesaba bağla.
-- Aynı abonelik başka telefona "geri yükle" ile taşınabilir; ama 30 günde en çok 3 kez (abonelik paylaşımı engeli).
-- Taşınınca eski telefonun premium'u kapanır, çünkü kayıt tek bir hesaba bağlıdır.
create or replace function public.r_satin_alim_kaydet(p_id uuid, p_hash text, p_token text, p_platform text, p_paket text, p_urun text,
  p_plan text, p_siparis text, p_durum text, p_bitis timestamptz, p_test boolean, p_obf_ok boolean, p_eski_hash text)
returns text language plpgsql security definer set search_path = public as $$
declare s public.satin_alim; h public.hesap;
begin
  select * into h from public.hesap where id = p_id for update;
  if not found then return 'auth'; end if;
  select * into s from public.satin_alim where token_hash = p_hash for update;
  if found and s.hesap_id is not null and s.hesap_id <> p_id and not p_obf_ok then
    if h.tasima_at is not null and h.tasima_at > now() - interval '30 days' and h.tasima_sayisi >= 3 then return 'tasima_limit'; end if;
    update public.hesap set tasima_sayisi = case when tasima_at is null or tasima_at < now() - interval '30 days' then 1 else tasima_sayisi + 1 end,
      tasima_at = case when tasima_at is null or tasima_at < now() - interval '30 days' then now() else tasima_at end where id = p_id;
  end if;
  insert into public.satin_alim (token_hash, token, hesap_id, platform, paket, urun, plan, siparis, durum, bitis, test, son_kontrol)
  values (p_hash, p_token, p_id, p_platform, p_paket, p_urun, p_plan, p_siparis, p_durum, p_bitis, coalesce(p_test,false), now())
  on conflict (token_hash) do update set hesap_id = p_id, urun = excluded.urun, plan = excluded.plan, siparis = excluded.siparis,
    durum = excluded.durum, bitis = excluded.bitis, test = excluded.test, son_kontrol = now();
  -- yükseltme / yeniden abonelikte eski token artık geçersiz
  if p_eski_hash is not null then update public.satin_alim set durum = 'DEGISTI', hesap_id = null where token_hash = p_eski_hash; end if;
  return 'ok';
end $$;

create or replace function public.r_onaylandi(p_hash text)
returns void language sql security definer set search_path = public as $$
  update public.satin_alim set onaylandi = true where token_hash = p_hash;
$$;

-- Süresi geçmiş görünen ama yenilenmiş olabilecek abonelikler (saatte en çok bir kez sorulur)
create or replace function public.r_yenilenecek(p_id uuid)
returns table (paket text, token text) language sql security definer set search_path = public as $$
  select s.paket, s.token from public.satin_alim s
  where s.hesap_id = p_id and s.platform = 'google' and (s.bitis is null or s.bitis < now())
    and s.durum not in ('SUBSCRIPTION_STATE_EXPIRED','DEGISTI','SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED')
    and s.son_kontrol < now() - interval '1 hour'
  order by s.bitis desc nulls last limit 2;
$$;

revoke all on function public.r_satin_alim_kaydet(uuid,text,text,text,text,text,text,text,text,timestamptz,boolean,boolean,text),
  public.r_onaylandi(text), public.r_yenilenecek(uuid) from public, anon, authenticated;
grant execute on function public.r_satin_alim_kaydet(uuid,text,text,text,text,text,text,text,text,timestamptz,boolean,boolean,text),
  public.r_onaylandi(text), public.r_yenilenecek(uuid) to service_role;
