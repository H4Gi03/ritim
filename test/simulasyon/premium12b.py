# Sadece premium (ücretsiz sürüm yok, reklam yok) 12 aylık tahmini gelir-gider. Sıfırdan başlıyor.
# Tüm oranlar varsayım; kaynaklı olanlar yanında yazıyor.
import json
AY=12
V=dict(
  organik0=600, organik_buyume=.15,      # ilk ay mağaza aramasıyla 600 indirme, her güncelleme/yorumla ayda %15 artış
  tavsiye=.08,                           # her aktif abone ayda 0,08 yeni indirme getirir (arkadaşına önerir)
  infl_butce=[40000,40000,40000,25000,25000,25000,17500,17500,17500,17500,17500,17500],
  infl_tl_indirme=30,                    # influencer ile indirme başı maliyet (varsayım)
  odeme_orani=.07,                       # deneme yok: indirenin %7'si öder (RevenueCat 2025 sert ödeme duvarı medyanı %12,1 denemeli uygulamalar dahil)
  yillik_pay=0, fiyat_ilk=99, fiyat=99, yillik=948,
  yenile_ilk=.75, yenile=.85,            # 59 TL'den 99 TL'ye geçişte %70 kalır, sonra her ay %85
  ai_kisi=2.0,                           # abone başı ayda ~6 fotoğraf × 0,33 TL
  salon=[0,2,4,6,8,10,10,10,10,10,10,10], salon_fiyat=1194, salon_uye=120, salon_indirme=40,  # kurucu indirimli 1.990 TL (%40), salon başı 120 aktif üye; her salon ayda 40 yeni üye getirir
  sunucu=lambda a: 5000 if a<5000 else 9000 if a<15000 else 15000,
  sabit=dict(apple=350, muhasebe=3000, bagkur=9800, salon_satis=5000, araclar=3000),
)
aktif_aylik=[]  # kohortlar: (yaş, kişi)
yillik_aktif=0; rows=[]; nakit=0; abone_hist=[]
for m in range(AY):
    org=V['organik0']*(1+V['organik_buyume'])**m
    abone_onceki=sum(n for _,n in aktif_aylik)+yillik_aktif
    tav=abone_onceki*V['tavsiye']
    inf=V['infl_butce'][m]/V['infl_tl_indirme']
    sal_ind=V['salon'][m]*V['salon_indirme']
    indirme=org+tav+inf+sal_ind
    yeni_odeyen=(org+tav+inf)*V['odeme_orani']   # salon üyeleri ödemez, salonu öder
    # yenilemeler
    gelir=0; yeni_kohort=[]
    for yas,n in aktif_aylik:
        r=V['yenile_ilk'] if yas==1 else V['yenile']
        n2=n*r; gelir+=n2*V['fiyat']; yeni_kohort.append((yas+1,n2))
    ny=yeni_odeyen*V['yillik_pay']; na=yeni_odeyen-ny
    gelir+=na*V['fiyat_ilk']+ny*V['yillik']; yeni_kohort.append((1,na)); yillik_aktif+=ny
    aktif_aylik=yeni_kohort
    abone=sum(n for _,n in aktif_aylik)+yillik_aktif
    salon_ciro=V['salon'][m]*V['salon_fiyat']
    kdv=gelir/6; play=gelir*.15; salon_kdv=0  # salon fiyatı KDV hariç faturalanır, KDV müşteriden ayrıca alınır
    ai=(abone+V['salon'][m]*V['salon_uye'])*V['ai_kisi']
    sunucu=V['sunucu'](abone+V['salon'][m]*V['salon_uye'])
    sabit=sum(V['sabit'].values())-(0 if V['salon'][m] or m>0 else V['sabit']['salon_satis'])
    infl=V['infl_butce'][m]
    ciro=gelir+salon_ciro
    kar=gelir-kdv-play+salon_ciro-ai-sunucu-sabit-infl
    nakit+=kar
    rows.append(dict(ay=m+1,indirme=round(indirme),yeni_odeyen=round(yeni_odeyen),abone=round(abone),salon=V['salon'][m],
      app_satis=round(gelir),salon_ciro=round(salon_ciro),ciro=round(ciro),kdv=-round(kdv),play=-round(play),ai=-round(ai),sunucu=-sunucu,
      sabit=-sabit,infl=-infl,kar=round(kar),kumulatif=round(nakit)))
T={k:sum(r[k] for r in rows) for k in rows[0] if k not in('ay','abone','salon','kumulatif')}
T['abone_son']=rows[-1]['abone']
# gelir vergisi (2026 tarifesi, ücret dışı)
def gv(x):
    if x<=0: return 0
    for lim,base,o,alt in [(190000,0,.15,0),(400000,28500,.20,190000),(1000000,70500,.27,400000),(5300000,232500,.35,1000000),(1e18,1737500,.40,5300000)]:
        if x<=lim: return base+(x-alt)*o
T['gv']=round(gv(T['kar'])); T['gv_genc']=round(gv(T['kar']-400000)); T['net']=T['kar']-T['gv']; T['net_genc']=T['kar']-T['gv_genc']
V.pop('sunucu')
json.dump(dict(rows=rows,T=T,V=V),open('/home/user/sim/p12b.json','w'),ensure_ascii=False)
print('ay  indirme yeniOde abone salon  ciro    kar   kümülatif')
for r in rows: print(f"{r['ay']:2} {r['indirme']:8} {r['yeni_odeyen']:6} {r['abone']:6} {r['salon']:3} {r['ciro']:8} {r['kar']:8} {r['kumulatif']:9}")
print(T)
