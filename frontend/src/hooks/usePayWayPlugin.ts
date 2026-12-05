import { useCallback, useEffect, useRef, useState } from 'react';

export const PAYWAY_CHECKOUT_PLUGIN_URL =
  'https://checkout.payway.com.kh/plugins/checkout2-0.js';

export type PayWayPluginLoadStatus = 'idle' | 'loading' | 'ready' | 'error';

declare const AbaPayway:
  | {
      checkout?: () => void;
    }
  | undefined;

declare global {
  interface Window {
    AbaPayway?: {
      checkout?: () => void;
    };
  }
}

let activeLoadPromise: Promise<boolean> | null = null;

function getAbaPaywayInstance(): { checkout?: () => void } | null {
  if (
    typeof window !== 'undefined' &&
    typeof window.AbaPayway?.checkout === 'function'
  ) {
    return window.AbaPayway;
  }
  // checkout.prod.js declares top-level `const AbaPayway = new AbaPay()` which does not attach to `window`
  if (
    typeof AbaPayway !== 'undefined' &&
    typeof AbaPayway?.checkout === 'function'
  ) {
    return AbaPayway;
  }
  return null;
}

function isAbaCheckoutReady(): boolean {
  return Boolean(getAbaPaywayInstance());
}

export function cleanupPayWayContainers(): void {
  if (typeof document === 'undefined') return;

  // Preserve #aba-checkout and #aba_checkout_app elements (checkout.prod.js & bs.js insert them once on load)
  const desktopContainer = document.getElementById('aba-checkout');
  if (desktopContainer) {
    desktopContainer.innerHTML = '';
    desktopContainer.className = '';
    desktopContainer.style.display = 'none';
  }

  const mobileApp = document.getElementById('aba_checkout_app');
  if (mobileApp) {
    mobileApp.innerHTML = '';
    mobileApp.classList.remove('aba-checkout-mobile');
  }

  const mobileSheet = document.getElementById('aba_checkout_sheet');
  if (mobileSheet) {
    mobileSheet.style.display = 'none';
    mobileSheet.setAttribute('aria-hidden', 'true');
  }

  document
    .querySelectorAll('#aba_merchant_request input[name="is_plugin_js"]')
    .forEach((node) => node.remove());

  document.body.style.overflowY = '';
}

export function usePayWayPlugin() {
  const [status, setStatus] = useState<PayWayPluginLoadStatus>(() =>
    isAbaCheckoutReady() ? 'ready' : 'idle',
  );
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const ensureLoaded = useCallback(async (timeoutMs = 20000): Promise<boolean> => {
    if (isAbaCheckoutReady()) {
      if (mountedRef.current) {
        setStatus('ready');
        setError(null);
      }
      return true;
    }

    if (mountedRef.current) {
      setStatus('loading');
      setError(null);
    }

    if (!activeLoadPromise) {
      activeLoadPromise = new Promise<boolean>((resolve) => {
        if (typeof document === 'undefined') {
          activeLoadPromise = null;
          resolve(false);
          return;
        }

        const existingScript = document.querySelector<HTMLScriptElement>(
          'script[data-payway-checkout="true"]',
        );

        let scriptFailed = false;
        const onScriptError = () => {
          scriptFailed = true;
        };

        const scriptEl =
          existingScript ?? document.createElement('script');

        if (!existingScript) {
          scriptEl.src = PAYWAY_CHECKOUT_PLUGIN_URL;
          scriptEl.async = true;
          scriptEl.setAttribute('data-payway-checkout', 'true');
          scriptEl.addEventListener('error', onScriptError, { once: true });
          document.head.appendChild(scriptEl);
        } else {
          scriptEl.addEventListener('error', onScriptError, { once: true });
        }

        const startedAt = Date.now();
        // checkout2-0.js waits ~1s then loads checkout.prod.js declaring top-level `const AbaPayway`
        const interval = window.setInterval(() => {
          if (isAbaCheckoutReady()) {
            window.clearInterval(interval);
            activeLoadPromise = null;
            resolve(true);
            return;
          }
          if (scriptFailed || Date.now() - startedAt >= timeoutMs) {
            window.clearInterval(interval);
            if (!isAbaCheckoutReady()) {
              scriptEl.remove();
            }
            activeLoadPromise = null;
            resolve(false);
          }
        }, 60);
      });
    }

    const loaded = await activeLoadPromise;

    if (mountedRef.current) {
      if (loaded) {
        setStatus('ready');
        setError(null);
      } else {
        setStatus('error');
        setError(
          'Unable to load the ABA PayWay Checkout plugin script. Verify network connectivity or Content-Security-Policy rules and retry.',
        );
      }
    }

    return loaded;
  }, []);

  const launchCheckout = useCallback(async (): Promise<boolean> => {
    const loaded = await ensureLoaded();
    const abaPayway = getAbaPaywayInstance();
    if (!loaded || !abaPayway?.checkout) {
      return false;
    }

    const form = document.getElementById('aba_merchant_request');
    if (!form) {
      if (mountedRef.current) {
        setStatus('error');
        setError('Payment request form is not mounted yet. Please try again.');
      }
      return false;
    }

    cleanupPayWayContainers();
    abaPayway.checkout();
    return true;
  }, [ensureLoaded]);

  return {
    status,
    error,
    ensureLoaded,
    cleanupContainers: cleanupPayWayContainers,
    launchCheckout,
  };
}
