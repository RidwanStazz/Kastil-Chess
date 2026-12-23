import { useCallback, useEffect, useState } from 'react';
import {
  detectIsIOSDevice,
  detectIsStandaloneDisplay,
  getInstallActionMode,
} from '../game/pwaInstallLogic';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const mq = window.matchMedia?.('(display-mode: standalone)').matches ?? false;
    const navStandalone = (window.navigator as { standalone?: boolean }).standalone;
    return detectIsStandaloneDisplay({
      displayModeStandalone: mq,
      navigatorStandalone: navStandalone,
    });
  });
  const [isIOS, setIsIOS] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return detectIsIOSDevice(
      window.navigator.userAgent ?? '',
      window.navigator.maxTouchPoints ?? 0
    );
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const mediaQuery = window.matchMedia?.('(display-mode: standalone)');
    const syncStandalone = () => {
      const navStandalone = (window.navigator as { standalone?: boolean }).standalone;
      setIsInstalled(
        detectIsStandaloneDisplay({
          displayModeStandalone: mediaQuery?.matches ?? false,
          navigatorStandalone: navStandalone,
        })
      );
    };

    syncStandalone();
    setIsIOS(
      detectIsIOSDevice(
        window.navigator.userAgent ?? '',
        window.navigator.maxTouchPoints ?? 0
      )
    );

    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);
    mediaQuery?.addEventListener?.('change', syncStandalone);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
      mediaQuery?.removeEventListener?.('change', syncStandalone);
    };
  }, []);

  const promptNativeInstall = useCallback(async (): Promise<boolean> => {
    if (!deferredPrompt) return false;
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
        setDeferredPrompt(null);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, [deferredPrompt]);

  const installMode = getInstallActionMode({
    isInstalled,
    hasDeferredPrompt: Boolean(deferredPrompt),
    isIOS,
  });

  return {
    installMode,
    isInstalled,
    isIOS,
    promptNativeInstall,
  };
}
