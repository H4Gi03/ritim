package io.github.h4gi03.ritim;

import android.Manifest;
import android.app.backup.BackupManager;
import android.content.Context;
import android.content.Intent;
import android.hardware.Sensor;
import android.hardware.SensorManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/** Ritim'in telefona özel işleri: adım sayacı, ayarlar ekranı, Google yedeği, Google Play aboneliği. */
@CapacitorPlugin(
    name = "Ritim",
    permissions = { @Permission(alias = "activity", strings = { Manifest.permission.ACTIVITY_RECOGNITION }) }
)
public class RitimPlugin extends Plugin {

    private boolean hasSensor() {
        SensorManager sm = (SensorManager) getContext().getSystemService(Context.SENSOR_SERVICE);
        return sm != null && sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) != null;
    }

    @PluginMethod
    public void stepsStatus(PluginCall call) {
        JSObject r = new JSObject();
        r.put("sensor", hasSensor());
        r.put("granted", StepsAccess.granted(getContext()));
        call.resolve(r);
    }

    @PluginMethod
    public void stepsPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < 29 || getPermissionState("activity") == PermissionState.GRANTED) {
            stepsStatus(call);
            return;
        }
        requestPermissionForAlias("activity", call, "stepsPermCb");
    }

    @PermissionCallback
    private void stepsPermCb(PluginCall call) { stepsStatus(call); }

    /** Sayacı okur, bugünü ve geçmiş günleri döndürür. */
    @PluginMethod
    public void steps(PluginCall call) {
        final Context c = getContext().getApplicationContext();
        if (!hasSensor() || !StepsAccess.granted(c)) {
            JSObject r = new JSObject();
            r.put("ok", false);
            call.resolve(r);
            return;
        }
        StepStore.scheduleMidnight(c);
        StepReceiver.readOnce(c, () -> {
            JSObject r = new JSObject();
            r.put("ok", true);
            r.put("today", StepStore.day(System.currentTimeMillis()));
            try { r.put("days", JSObject.fromJSONObject(StepStore.history(c))); } catch (Exception e) { r.put("days", new JSObject()); }
            call.resolve(r);
        });
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName()));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }

    /** Android'in Google Drive yedeğine "veri değişti" der; yedek telefon şarjda ve Wi-Fi'deyken alınır. */
    @PluginMethod
    public void backupChanged(PluginCall call) {
        new BackupManager(getContext()).dataChanged();
        call.resolve();
    }

    // ---------------- Google Play Billing (abonelik) ----------------
    // Ödeme ekranını Google Play gösterir; kart bilgisi uygulamaya hiç girmez.
    // Satın alma kodu (purchaseToken) sunucuya gönderilir, sunucu Google'a sorup doğrular ve onaylar.

    private BillingClient bc;
    private PluginCall buyCall;
    private final Map<String, ProductDetails> urunler = new HashMap<>();

    private BillingClient client() {
        if (bc == null) {
            bc = BillingClient.newBuilder(getContext())
                .setListener(this::onPurchasesUpdated)
                .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
                .enableAutoServiceReconnection()
                .build();
        }
        return bc;
    }

    private void hazir(PluginCall call, Runnable is) {
        BillingClient c = client();
        if (c.isReady()) { is.run(); return; }
        c.startConnection(new BillingClientStateListener() {
            @Override
            public void onBillingSetupFinished(BillingResult r) {
                if (r.getResponseCode() == BillingClient.BillingResponseCode.OK) is.run();
                else call.reject("billing_" + r.getResponseCode());
            }
            @Override
            public void onBillingServiceDisconnected() { }
        });
    }

    private static JSObject satinAlimJson(Purchase p) {
        JSObject o = new JSObject();
        o.put("token", p.getPurchaseToken());
        o.put("urunler", new JSArray(p.getProducts()));
        o.put("durum", p.getPurchaseState() == Purchase.PurchaseState.PURCHASED ? "alindi" : p.getPurchaseState() == Purchase.PurchaseState.PENDING ? "bekliyor" : "?");
        o.put("onayli", p.isAcknowledged());
        o.put("siparis", p.getOrderId());
        return o;
    }

    @PluginMethod
    public void billingProducts(PluginCall call) {
        JSArray ids = call.getArray("ids");
        List<String> liste = new ArrayList<>();
        try { if (ids != null) liste.addAll(ids.<String>toList()); } catch (Exception e) { }
        if (liste.isEmpty()) liste.add("ritim_premium");
        hazir(call, () -> {
            List<QueryProductDetailsParams.Product> ps = new ArrayList<>();
            for (String id : liste) ps.add(QueryProductDetailsParams.Product.newBuilder().setProductId(id).setProductType(BillingClient.ProductType.SUBS).build());
            client().queryProductDetailsAsync(QueryProductDetailsParams.newBuilder().setProductList(ps).build(), (br, res) -> {
                if (br.getResponseCode() != BillingClient.BillingResponseCode.OK) { call.reject("billing_" + br.getResponseCode()); return; }
                JSArray out = new JSArray();
                for (ProductDetails d : res.getProductDetailsList()) {
                    urunler.put(d.getProductId(), d);
                    List<ProductDetails.SubscriptionOfferDetails> offers = d.getSubscriptionOfferDetails();
                    if (offers == null) continue;
                    for (ProductDetails.SubscriptionOfferDetails of : offers) {
                        JSObject o = new JSObject();
                        o.put("urun", d.getProductId());
                        o.put("plan", of.getBasePlanId());
                        o.put("teklif", of.getOfferId());
                        o.put("offerToken", of.getOfferToken());
                        JSArray fazlar = new JSArray();
                        for (ProductDetails.PricingPhase f : of.getPricingPhases().getPricingPhaseList()) {
                            JSObject x = new JSObject();
                            x.put("fiyat", f.getFormattedPrice());
                            x.put("mikro", f.getPriceAmountMicros());
                            x.put("para", f.getPriceCurrencyCode());
                            x.put("donem", f.getBillingPeriod());
                            x.put("tekrar", f.getBillingCycleCount());
                            fazlar.put(x);
                        }
                        o.put("fazlar", fazlar);
                        out.put(o);
                    }
                }
                JSObject r = new JSObject();
                r.put("paket", getContext().getPackageName());
                r.put("teklifler", out);
                call.resolve(r);
            });
        });
    }

    @PluginMethod
    public void billingBuy(PluginCall call) {
        String urun = call.getString("urun", "ritim_premium");
        String offerToken = call.getString("offerToken");
        String obf = call.getString("obf", "");
        ProductDetails d = urunler.get(urun);
        if (d == null || offerToken == null) { call.reject("urun_yok"); return; }
        hazir(call, () -> {
            BillingFlowParams.Builder b = BillingFlowParams.newBuilder().setProductDetailsParamsList(Collections.singletonList(
                BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(d).setOfferToken(offerToken).build()));
            if (obf != null && !obf.isEmpty()) b.setObfuscatedAccountId(obf.length() > 64 ? obf.substring(0, 64) : obf);
            if (buyCall != null) buyCall.reject("yeni_istek");
            buyCall = call;
            BillingResult r = client().launchBillingFlow(getActivity(), b.build());
            if (r.getResponseCode() != BillingClient.BillingResponseCode.OK) { buyCall = null; call.reject("billing_" + r.getResponseCode()); }
        });
    }

    private void onPurchasesUpdated(BillingResult r, List<Purchase> list) {
        PluginCall c = buyCall;
        buyCall = null;
        JSArray arr = new JSArray();
        if (list != null) for (Purchase p : list) arr.put(satinAlimJson(p));
        if (c == null) {
            // ödeme ekranı dışından gelen güncelleme (ör. bekleyen ödeme tamamlandı): JS'e haber ver
            JSObject ev = new JSObject();
            ev.put("satinAlimlar", arr);
            notifyListeners("satinAlim", ev);
            return;
        }
        JSObject o = new JSObject();
        int kod = r.getResponseCode();
        o.put("kod", kod);
        o.put("iptal", kod == BillingClient.BillingResponseCode.USER_CANCELED);
        o.put("zatenVar", kod == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED);
        o.put("satinAlimlar", arr);
        c.resolve(o);
    }

    @PluginMethod
    public void billingRestore(PluginCall call) {
        hazir(call, () -> client().queryPurchasesAsync(
            QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.SUBS).build(), (br, list) -> {
                if (br.getResponseCode() != BillingClient.BillingResponseCode.OK) { call.reject("billing_" + br.getResponseCode()); return; }
                JSArray arr = new JSArray();
                for (Purchase p : list) arr.put(satinAlimJson(p));
                JSObject o = new JSObject();
                o.put("paket", getContext().getPackageName());
                o.put("satinAlimlar", arr);
                call.resolve(o);
            }));
    }

    @PluginMethod
    public void billingManage(PluginCall call) {
        String urun = call.getString("urun", "ritim_premium");
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/account/subscriptions?sku=" + urun + "&package=" + getContext().getPackageName()));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try { getContext().startActivity(i); call.resolve(); } catch (Exception e) { call.reject("acilamadi"); }
    }
}
