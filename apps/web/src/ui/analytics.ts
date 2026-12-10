/**
 * Google Analytics 4 behind consent (spec FR38, FR39, decision D-028).
 * Basic consent mode: the Google tag is not loaded at all until the player says yes.
 * No user ids, names or scores-with-names are ever sent.
 */
type Gtag = (...args: unknown[]) => void;
declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: Gtag;
  }
}

let loadedId = '';

export function startAnalytics(gaId: string): void {
  if (!gaId || loadedId) return;
  loadedId = gaId;
  window.dataLayer = window.dataLayer ?? [];
  // gtag must push the arguments object itself, not an array.
  window.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer!.push(arguments);
  };
  const g = window.gtag;
  g('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
  g('js', new Date());
  g('config', gaId, { allow_google_signals: false, allow_ad_personalization_signals: false });
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`;
  document.head.appendChild(s);
}

/** Withdraws consent: stops sending and deletes the GA cookies. */
export function stopAnalytics(): void {
  window.gtag?.('consent', 'update', { analytics_storage: 'denied' });
  for (const c of document.cookie.split(';')) {
    const name = c.split('=')[0]?.trim() ?? '';
    if (name === '_ga' || name.startsWith('_ga_')) {
      const host = location.hostname;
      for (const domain of ['', host, `.${host}`, `.${host.split('.').slice(-2).join('.')}`]) {
        document.cookie = `${name}=; Max-Age=0; path=/${domain ? `; domain=${domain}` : ''}`;
      }
    }
  }
  loadedId = '';
}

export function track(event: string, params: Record<string, string | number | boolean> = {}): void {
  if (loadedId) window.gtag?.('event', event, params);
}
