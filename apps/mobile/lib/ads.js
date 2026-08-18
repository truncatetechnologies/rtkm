// AdMob (Google Mobile Ads) helper.
//
// react-native-google-mobile-ads is a NATIVE module — it exists in EAS/dev builds but NOT in Expo Go.
// So we require it defensively: in Expo Go (or if anything is missing) every export becomes a no-op and
// the banner renders nothing, keeping the app runnable. In a real build, real ads show.
//
// Ad unit IDs are the ones from the published Cordova app. In development we use Google's official TEST
// units (using live units on a debug build risks an AdMob policy strike / account ban).
import { View } from "react-native";

let ads = null;
try { ads = require("react-native-google-mobile-ads"); } catch { ads = null; }

const T = ads?.TestIds || {};
export const AD_UNITS = {
  banner: __DEV__ ? (T.BANNER || "") : "ca-app-pub-8240413669235245/3438351511",
  interstitial: __DEV__ ? (T.INTERSTITIAL || "") : "ca-app-pub-8240413669235245/2942677436",
  // NOTE: this reward unit is Google's TEST publisher (3940256099942544) — it was a placeholder in the
  // old Cordova app too. Replace with your own rewarded unit before relying on reward ads.
  reward: __DEV__ ? (T.REWARDED || "") : "ca-app-pub-3940256099942544/5224354917",
};

let initialized = false;
export async function initAds() {
  if (initialized || !ads?.default) return;
  initialized = true;
  try { await ads.default().initialize(); } catch {}
}

// A single preloaded interstitial, auto-reloaded after each show, capped to once per `minGapMs`.
let interstitial = null, loaded = false, lastShown = 0;
function ensureInterstitial() {
  if (interstitial || !ads?.InterstitialAd || !AD_UNITS.interstitial) return;
  const { InterstitialAd, AdEventType } = ads;
  interstitial = InterstitialAd.createForAdRequest(AD_UNITS.interstitial);
  interstitial.addAdEventListener(AdEventType.LOADED, () => { loaded = true; });
  interstitial.addAdEventListener(AdEventType.CLOSED, () => { loaded = false; try { interstitial.load(); } catch {} });
  interstitial.addAdEventListener(AdEventType.ERROR, () => { loaded = false; });
  try { interstitial.load(); } catch {}
}
export function primeInterstitial() { try { ensureInterstitial(); } catch {} }
export function showInterstitial({ minGapMs = 120000 } = {}) {
  try {
    ensureInterstitial();
    const now = Date.now();
    if (loaded && now - lastShown > minGapMs) { lastShown = now; interstitial.show(); }
  } catch {}
}

// Anchored adaptive banner. Renders nothing when the native module isn't present (Expo Go) or no unit id.
export function AdBanner({ style }) {
  if (!ads?.BannerAd || !AD_UNITS.banner) return null;
  const { BannerAd, BannerAdSize } = ads;
  return (
    <View style={[{ alignItems: "center" }, style]}>
      <BannerAd unitId={AD_UNITS.banner} size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER} />
    </View>
  );
}
