// The site was called AutoStudio until 27/12/2026, and named what it keeps in the browser after it.
// This carries those entries over to the new name, once: without it a returning customer would lose
// their imported background and logo choice, and be asked for cookies and the tour again.
//
// An inline script in <head>, before ConsentEarlyMark: everything that reads these entries runs
// later. An entry already written under the new name wins. The consent keeps its own date, which
// decides when to ask again (parseConsentCookie). To remove after June 2027, once the last
// consents given under the old name have expired.
import { CONSENT_COOKIE_NAME, CONSENT_MAX_AGE_SECONDS } from '@/lib/consent'

const SCRIPT = `(function(){
  function move(name) {
    try {
      var store = window[name], keys = Object.keys(store);
      for (var i = 0; i < keys.length; i++) {
        if (keys[i].indexOf('autostudio-') !== 0) continue;
        var to = 'virtuauto-' + keys[i].slice(11), value = store.getItem(keys[i]);
        // Removed first: an imported background can fill the quota, and would not fit twice.
        store.removeItem(keys[i]);
        if (store.getItem(to) === null) store.setItem(to, value);
      }
    } catch (e) {}
  }
  move('localStorage');
  move('sessionStorage');
  try {
    var old = 'autostudio_consent=', all = document.cookie.split('; ');
    var has = function (p) { return all.filter(function (c) { return c.indexOf(p) === 0; })[0]; };
    var row = has(old), secure = location.protocol === 'https:' ? '; Secure' : '';
    if (row) {
      if (!has('${CONSENT_COOKIE_NAME}='))
        document.cookie = '${CONSENT_COOKIE_NAME}=' + row.slice(old.length) + '; Max-Age=${CONSENT_MAX_AGE_SECONDS}; Path=/; SameSite=Lax' + secure;
      document.cookie = old + '; Max-Age=0; Path=/; SameSite=Lax' + secure;
    }
  } catch (e) {}
})();`

export function BrandStorageMigration() {
  return <script dangerouslySetInnerHTML={{ __html: SCRIPT }} />
}
