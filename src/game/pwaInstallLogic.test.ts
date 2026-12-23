import assert from 'node:assert/strict';
import test from 'node:test';
import {
  detectIsIOSDevice,
  detectIsStandaloneDisplay,
  getInstallActionMode,
} from './pwaInstallLogic';

test('detectIsIOSDevice identifies iPhone, iPad, and touch-enabled iPadOS Safari', () => {
  assert.equal(
    detectIsIOSDevice(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15',
      5
    ),
    true
  );
  assert.equal(
    detectIsIOSDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5),
    true
  );
  assert.equal(
    detectIsIOSDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0),
    false
  );
  assert.equal(
    detectIsIOSDevice('Mozilla/5.0 (Linux; Android 14; Pixel 8)', 5),
    false
  );
});

test('detectIsStandaloneDisplay recognizes standalone media query and iOS navigator.standalone', () => {
  assert.equal(
    detectIsStandaloneDisplay({ displayModeStandalone: true, navigatorStandalone: false }),
    true
  );
  assert.equal(
    detectIsStandaloneDisplay({ displayModeStandalone: false, navigatorStandalone: true }),
    true
  );
  assert.equal(
    detectIsStandaloneDisplay({ displayModeStandalone: false, navigatorStandalone: false }),
    false
  );
});

test('getInstallActionMode hides banner when installed and routes iOS vs native prompt cleanly', () => {
  assert.equal(
    getInstallActionMode({ isInstalled: true, hasDeferredPrompt: true, isIOS: true }),
    'hidden'
  );
  assert.equal(
    getInstallActionMode({ isInstalled: false, hasDeferredPrompt: true, isIOS: false }),
    'native-prompt'
  );
  assert.equal(
    getInstallActionMode({ isInstalled: false, hasDeferredPrompt: false, isIOS: true }),
    'ios-guide'
  );
  assert.equal(
    getInstallActionMode({ isInstalled: false, hasDeferredPrompt: false, isIOS: false }),
    'hidden'
  );
});
