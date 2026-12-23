export function detectIsIOSDevice(userAgent: string, maxTouchPoints = 0): boolean {
  const ua = userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) {
    return true;
  }
  // Modern iPadOS reports Macintosh in Safari UA with touch points > 1
  if (/macintosh/.test(ua) && maxTouchPoints > 1) {
    return true;
  }
  return false;
}

export function detectIsStandaloneDisplay(params: {
  displayModeStandalone: boolean;
  navigatorStandalone?: boolean;
}): boolean {
  return Boolean(params.displayModeStandalone || params.navigatorStandalone === true);
}

export function getInstallActionMode(params: {
  isInstalled: boolean;
  hasDeferredPrompt: boolean;
  isIOS: boolean;
}): 'hidden' | 'native-prompt' | 'ios-guide' {
  if (params.isInstalled) {
    return 'hidden';
  }
  if (params.hasDeferredPrompt) {
    return 'native-prompt';
  }
  if (params.isIOS) {
    return 'ios-guide';
  }
  return 'hidden';
}
