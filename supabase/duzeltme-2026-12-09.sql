-- Ritim güvenlik düzeltmeleri (9 Aralık 2026, 20.000 sanal kullanıcı testinin bulguları)
-- Supabase > SQL Editor'de siralama.sql ve premium.sql'den SONRA bir kez çalıştır. Tekrar çalıştırmak güvenlidir, veri silmez.
--
-- 1) Sıralama: puan artık reddedilmiyor, kırpılıyor. Yeni kimlik en çok 400 puanla başlar, puan son güncellemeden
--    bu yana günde en çok 250 artar, haftalık puan sunucunun bu hafta gördüğü gerçek artışı geçemez.
--    (Eskiden yeni kimlikle tek istekte 1.000.000 puan ve haftalık 2.000 gönderilebiliyordu.)
-- 2) Aynı internet adresinden günde en çok 3 yeni sıralama kaydı (sahte kimlik seli).
-- 3) Takma ad: yalnızca Türkçe/Latin harf, rakam, boşluk ve . _ - (Kiril "Аdmin", görünmez karakter, HTML engellenir).
-- 4) Abonelik taşıma sınırı satın alma kaydında sayılır: bir abonelik 30 günde en çok 3 kez başka telefona geçer.

create extension if not exists pgcrypto;

alter table public.siralama add column if not exists wbase integer not null default 0;

create table if not exists public.siralama_ip (
  ip_hash text not null,
  gun date not null,
  sayi int not null default 0,
  primary key (ip_hash, gun)
);
alter table public.siralama_ip enable row level security;
revoke all on public.siralama_ip from anon, authenticated;

create or replace function public.nick_temiz(p text)
returns boolean language plpgsql immutable set search_path = public as $$
declare n text; k text;
begin
  if coalesce(p,'') !~ '^[A-Za-z0-9ÇĞİÖŞÜçğıöşüÂâÎîÛû ._-]+$' then return false; end if;
  n := lower(coalesce(p,''));
  n := translate(n, 'ıİşŞğĞüÜöÖçÇâîû013457@$!|', 'iisSggUUooccaiuoieastasii');
  n := lower(regexp_replace(n, '[^a-z]', '', 'g'));
  n := regexp_replace(n, '(.)\1+', '\1', 'g');
  if n ~ '(https?|www|com|net|org|tme|telegram|whatsap|instagram|onlyfans)' then return false; end if;
  if n ~ '^(admin|yonetici|yonetim|moderator|destek|ritim|ritimtest|sistem|resmi|official)' then return false; end if;
  if n ~ '(admin|moderator|destek|resmi|official)$' then return false; end if;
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

create or replace function public.submit_score(p_id uuid, p_secret text, p_nick text, p_xp integer, p_week_xp integer, p_week date)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare r public.siralama; bugun date := (now() at time zone 'Europe/Istanbul')::date;
  v_xp int; v_wx int; v_wb int; izin int; ip text; n int;
begin
  if char_length(coalesce(p_secret,'')) < 16 then return 'secret'; end if;
  p_nick := btrim(regexp_replace(coalesce(p_nick,''), '[[:cntrl:]]', '', 'g'));
  if char_length(p_nick) < 2 or char_length(p_nick) > 20 then return 'nick'; end if;
  if not public.nick_temiz(p_nick) then return 'nick_yasak'; end if;
  if p_week > bugun or p_week < bugun - 14 then return 'week'; end if;
  if p_xp is null or p_week_xp is null or p_xp < 0 or p_week_xp < 0 then return 'deger'; end if;
  select * into r from public.siralama where id = p_id;
  if not found then
    begin
      ip := btrim(split_part(coalesce(current_setting('request.headers', true)::json->>'x-forwarded-for', ''), ',', 1));
    exception when others then ip := '';
    end;
    if ip <> '' then
      insert into public.siralama_ip (ip_hash, gun, sayi) values (encode(digest(ip, 'sha256'), 'hex'), bugun, 1)
        on conflict (ip_hash, gun) do update set sayi = public.siralama_ip.sayi + 1 returning sayi into n;
      delete from public.siralama_ip where gun < bugun - 2;
      if n > 3 then return 'limit'; end if;
    end if;
    v_xp := least(p_xp, 400);
    insert into public.siralama (id, nick, xp, week_xp, week, wbase, secret_hash)
    values (p_id, p_nick, v_xp, least(p_week_xp, v_xp), p_week, 0, crypt(p_secret, gen_salt('bf')));
    return case when p_xp > 400 or p_week_xp > v_xp then 'kirpildi' else 'ok' end;
  end if;
  if r.secret_hash <> crypt(p_secret, r.secret_hash) then return 'auth'; end if;
  if r.updated_at > now() - interval '20 seconds' then return 'wait'; end if;
  izin := 250 * greatest(1, ceil(extract(epoch from now() - r.updated_at) / 86400))::int;
  v_xp := least(p_xp, r.xp + izin, 1000000);
  v_wb := case when p_week <> r.week then r.xp else r.wbase end;
  v_wx := greatest(0, least(p_week_xp, v_xp - v_wb, 2000));
  update public.siralama set nick = p_nick, xp = v_xp, week_xp = v_wx, week = p_week, wbase = v_wb, updated_at = now() where id = p_id;
  return case when v_xp < p_xp or v_wx < p_week_xp then 'kirpildi' else 'ok' end;
end $$;
revoke all on function public.submit_score(uuid,text,text,integer,integer,date) from public;
grant execute on function public.submit_score(uuid,text,text,integer,integer,date) to anon, authenticated;

-- 4) abonelik paylaşımı yok: taşıma sınırı satın alma kaydına bağlı (90 günde 1, sadece telefon değişimi)
alter table public.satin_alim add column if not exists tasima_sayisi int not null default 0;
alter table public.satin_alim add column if not exists tasima_at timestamptz;

create or replace function public.r_satin_alim_kaydet(p_id uuid, p_hash text, p_token text, p_platform text, p_paket text, p_urun text,
  p_plan text, p_siparis text, p_durum text, p_bitis timestamptz, p_test boolean, p_obf_ok boolean, p_eski_hash text)
returns text language plpgsql security definer set search_path = public as $$
declare s public.satin_alim; h public.hesap;
begin
  select * into h from public.hesap where id = p_id for update;
  if not found then return 'auth'; end if;
  select * into s from public.satin_alim where token_hash = p_hash for update;
  if found and s.hesap_id is not null and s.hesap_id <> p_id and not p_obf_ok then
    -- Abonelik paylaşılamaz: tek telefonda geçerli. Telefon değişimi için 90 günde 1 taşıma; taşınınca eski telefonun premium'u kapanır.
    if s.tasima_at is not null and s.tasima_at > now() - interval '90 days' then return 'tasima_limit'; end if;
    update public.satin_alim set tasima_sayisi = tasima_sayisi + 1, tasima_at = now() where token_hash = p_hash;
  end if;
  insert into public.satin_alim (token_hash, token, hesap_id, platform, paket, urun, plan, siparis, durum, bitis, test, son_kontrol)
  values (p_hash, p_token, p_id, p_platform, p_paket, p_urun, p_plan, p_siparis, p_durum, p_bitis, coalesce(p_test,false), now())
  on conflict (token_hash) do update set hesap_id = p_id, urun = excluded.urun, plan = excluded.plan, siparis = excluded.siparis,
    durum = excluded.durum, bitis = excluded.bitis, test = excluded.test, son_kontrol = now();
  if p_eski_hash is not null then update public.satin_alim set durum = 'DEGISTI', hesap_id = null where token_hash = p_eski_hash; end if;
  return 'ok';
end $$;
revoke all on function public.r_satin_alim_kaydet(uuid,text,text,text,text,text,text,text,text,timestamptz,boolean,boolean,text) from public, anon, authenticated;
grant execute on function public.r_satin_alim_kaydet(uuid,text,text,text,text,text,text,text,text,timestamptz,boolean,boolean,text) to service_role;

-- görünüm: yeni filtreye takılan eski adlar gizlenir
create or replace view public.siralama_acik as
  select left(id::text, 8) as kid, nick, xp, week_xp, week, updated_at from public.siralama where public.nick_temiz(nick);
grant select on public.siralama_acik to anon, authenticated;

-- 5) Premium olmayan her hesaba 1 ücretsiz deneme fotoğrafı. Toplu sahte hesapla maliyet şişmesin diye
--    tüm hesaplar için günlük üst sınır (varsayılan 300 deneme ≈ 100 TL/gün en kötü durumda).
alter table public.hesap add column if not exists deneme_foto boolean not null default false;

create or replace function public.r_ai_izin(p_id uuid, p_secret text, p_tur text, p_gunluk int, p_aylik int)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare h public.hesap; g int; a int; bugun date := (now() at time zone 'Europe/Istanbul')::date; dn int;
begin
  select * into h from public.hesap where id = p_id for update;
  if not found or h.secret_hash <> crypt(p_secret, h.secret_hash) then return jsonb_build_object('ok',false,'sebep','auth'); end if;
  if not (public.r_premium(p_id)->>'aktif')::boolean then
    if p_tur <> 'foto' or h.deneme_foto then return jsonb_build_object('ok',false,'sebep','premium'); end if;
    if not h.yurtdisi_riza then return jsonb_build_object('ok',false,'sebep','riza'); end if;
    select coalesce(sum(sayi),0) into dn from public.kullanim where gun = bugun and tur = 'deneme';
    if dn >= 300 then return jsonb_build_object('ok',false,'sebep','premium'); end if;
    update public.hesap set deneme_foto = true, son_istek = now() where id = p_id;
    insert into public.kullanim (hesap_id, gun, tur, sayi) values (p_id, bugun, 'deneme', 1)
      on conflict (hesap_id, gun, tur) do update set sayi = public.kullanim.sayi + 1;
    return jsonb_build_object('ok',true,'kalan',0,'deneme',true);
  end if;
  if p_tur = 'foto' and not h.yurtdisi_riza then return jsonb_build_object('ok',false,'sebep','riza'); end if;
  if h.son_istek is not null and h.son_istek > now() - interval '3 seconds' then return jsonb_build_object('ok',false,'sebep','hiz'); end if;
  select coalesce(sum(sayi),0) into g from public.kullanim where hesap_id = p_id and gun = bugun and tur = p_tur;
  if g >= p_gunluk then return jsonb_build_object('ok',false,'sebep','gunluk','limit',p_gunluk); end if;
  select coalesce(sum(sayi),0) into a from public.kullanim where hesap_id = p_id and gun > bugun - 30 and tur <> 'deneme';
  if a >= p_aylik then return jsonb_build_object('ok',false,'sebep','aylik','limit',p_aylik); end if;
  insert into public.kullanim (hesap_id, gun, tur, sayi) values (p_id, bugun, p_tur, 1)
    on conflict (hesap_id, gun, tur) do update set sayi = public.kullanim.sayi + 1;
  update public.hesap set son_istek = now() where id = p_id;
  delete from public.kullanim where hesap_id = p_id and gun < bugun - 90;
  return jsonb_build_object('ok',true,'kalan', p_gunluk - g - 1);
end $$;

-- Claude'a hiç ulaşılamadıysa hak geri verilir; deneme fotoğrafı da geri açılır.
create or replace function public.r_ai_iade(p_id uuid, p_tur text)
returns void language plpgsql security definer set search_path = public as $$
declare bugun date := (now() at time zone 'Europe/Istanbul')::date; n int;
begin
  if p_tur = 'foto' then
    update public.kullanim set sayi = sayi - 1 where hesap_id = p_id and gun = bugun and tur = 'deneme' and sayi > 0;
    get diagnostics n = row_count;
    if n > 0 then update public.hesap set deneme_foto = false where id = p_id; return; end if;
  end if;
  update public.kullanim set sayi = greatest(sayi - 1, 0) where hesap_id = p_id and gun = bugun and tur = p_tur;
end $$;
revoke all on function public.r_ai_izin(uuid,text,text,int,int), public.r_ai_iade(uuid,text) from public, anon, authenticated;
grant execute on function public.r_ai_izin(uuid,text,text,int,int), public.r_ai_iade(uuid,text) to service_role;
