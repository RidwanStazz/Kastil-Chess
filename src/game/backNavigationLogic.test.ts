import assert from 'node:assert/strict';
import test from 'node:test';
import {
  resolveSystemBackAction,
  type BackNavigationSnapshot,
} from './backNavigationLogic';

function makeSnapshot(overrides: Partial<BackNavigationSnapshot> = {}): BackNavigationSnapshot {
  return {
    screen: 'menu',
    gamePhase: 'playing',
    gameMode: 'ai',
    hasWaitingRoom: false,
    hasAuthModal: false,
    hasCustomizationSheet: false,
    hasAboutModal: false,
    hasIosGuideModal: false,
    hasServerUrlModal: false,
    hasLeaveMatchModal: false,
    hasExitAppModal: false,
    hasMobileHistory: false,
    hasPromotionModal: false,
    hasGameOverModal: false,
    ...overrides,
  };
}

test('Priority 1 closes any open modal or overlay before navigating', () => {
  assert.equal(
    resolveSystemBackAction(makeSnapshot({ hasExitAppModal: true })),
    'close_exit_app_modal'
  );
  assert.equal(
    resolveSystemBackAction(makeSnapshot({ screen: 'playing', hasLeaveMatchModal: true })),
    'close_leave_match_modal'
  );
  assert.equal(
    resolveSystemBackAction(makeSnapshot({ screen: 'profile', hasAuthModal: true })),
    'close_auth_modal'
  );
  assert.equal(
    resolveSystemBackAction(makeSnapshot({ screen: 'playing', hasCustomizationSheet: true })),
    'close_customization_sheet'
  );
  assert.equal(
    resolveSystemBackAction(makeSnapshot({ hasAboutModal: true })),
    'close_about_modal'
  );
  assert.equal(
    resolveSystemBackAction(makeSnapshot({ hasIosGuideModal: true })),
    'close_ios_guide_modal'
  );
  assert.equal(
    resolveSystemBackAction(makeSnapshot({ screen: 'menu', hasPassPlayTimerModal: true })),
    'close_pass_play_timer_modal'
  );
  assert.equal(
    resolveSystemBackAction(makeSnapshot({ screen: 'multiplayer', hasServerUrlModal: true })),
    'close_server_url_modal'
  );
  assert.equal(
    resolveSystemBackAction(makeSnapshot({ screen: 'playing', hasPromotionModal: true })),
    'close_promotion_modal'
  );
  assert.equal(
    resolveSystemBackAction(makeSnapshot({ screen: 'playing', hasMobileHistory: true })),
    'close_mobile_history'
  );
  assert.equal(
    resolveSystemBackAction(
      makeSnapshot({ screen: 'playing', gamePhase: 'gameover', hasGameOverModal: true })
    ),
    'close_game_over_modal'
  );
  assert.equal(
    resolveSystemBackAction(
      makeSnapshot({ screen: 'profile', hasReplayScreen: true })
    ),
    'close_replay_screen'
  );
  assert.equal(
    resolveSystemBackAction(
      makeSnapshot({
        screen: 'playing',
        gamePhase: 'playing',
        gameMode: 'online',
        hasChatSheet: true,
      })
    ),
    'close_chat_sheet'
  );
  assert.equal(
    resolveSystemBackAction(
      makeSnapshot({
        screen: 'playing',
        gamePhase: 'gameover',
        gameMode: 'online',
        hasGameOverModal: true,
        hasChatSheet: true,
      })
    ),
    'close_chat_sheet'
  );
});

test('Priority 2 prompts before leaving active match and cancels waiting room', () => {
  assert.equal(
    resolveSystemBackAction(makeSnapshot({ screen: 'playing', gamePhase: 'playing', gameMode: 'ai' })),
    'prompt_leave_match'
  );
  assert.equal(
    resolveSystemBackAction(
      makeSnapshot({ screen: 'playing', gamePhase: 'playing', gameMode: 'pass-and-play' })
    ),
    'prompt_leave_match'
  );
  assert.equal(
    resolveSystemBackAction(
      makeSnapshot({ screen: 'playing', gamePhase: 'playing', gameMode: 'online' })
    ),
    'prompt_leave_match'
  );
  assert.equal(
    resolveSystemBackAction(
      makeSnapshot({ screen: 'multiplayer', hasWaitingRoom: true })
    ),
    'cancel_waiting_room'
  );
});

test('After Game Over modal is dismissed, back returns straight to Lobby or Menu', () => {
  assert.equal(
    resolveSystemBackAction(
      makeSnapshot({ screen: 'playing', gamePhase: 'gameover', gameMode: 'online', hasGameOverModal: false })
    ),
    'go_to_lobby_after_game'
  );
  assert.equal(
    resolveSystemBackAction(
      makeSnapshot({ screen: 'playing', gamePhase: 'gameover', gameMode: 'ai', hasGameOverModal: false })
    ),
    'go_to_menu'
  );
});

test('Priority 3 returns from sub-pages to Main Menu', () => {
  assert.equal(resolveSystemBackAction(makeSnapshot({ screen: 'campaign' })), 'go_to_menu');
  assert.equal(resolveSystemBackAction(makeSnapshot({ screen: 'profile' })), 'go_to_menu');
  assert.equal(resolveSystemBackAction(makeSnapshot({ screen: 'multiplayer' })), 'go_to_menu');
  assert.equal(
    resolveSystemBackAction(makeSnapshot({ screen: 'puzzle', hasPuzzlePlayView: true })),
    'puzzle_back_to_list'
  );
  assert.equal(
    resolveSystemBackAction(makeSnapshot({ screen: 'puzzle', hasPuzzlePlayView: false })),
    'go_to_menu'
  );
});

test('Priority 4 prompts exit confirmation on Main Menu when no modal is open', () => {
  assert.equal(resolveSystemBackAction(makeSnapshot({ screen: 'menu' })), 'prompt_exit_app');
});
