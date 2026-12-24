import type { AppScreen, GamePhase } from '../types/chess';

export interface BackNavigationSnapshot {
  screen: AppScreen;
  gamePhase: GamePhase;
  gameMode: 'ai' | 'pass-and-play' | 'online';
  hasWaitingRoom: boolean;
  hasAuthModal: boolean;
  hasCustomizationSheet: boolean;
  hasAboutModal: boolean;
  hasIosGuideModal: boolean;
  hasServerUrlModal: boolean;
  hasLeaveMatchModal: boolean;
  hasExitAppModal: boolean;
  hasMobileHistory: boolean;
  hasPromotionModal: boolean;
  hasGameOverModal: boolean;
  hasReplayScreen?: boolean;
  hasPuzzlePlayView?: boolean;
  hasChatSheet?: boolean;
  hasPassPlayTimerModal?: boolean;
}

export type BackAction =
  | 'close_exit_app_modal'
  | 'close_leave_match_modal'
  | 'close_auth_modal'
  | 'close_customization_sheet'
  | 'close_about_modal'
  | 'close_ios_guide_modal'
  | 'close_server_url_modal'
  | 'close_mobile_history'
  | 'close_promotion_modal'
  | 'close_game_over_modal'
  | 'close_replay_screen'
  | 'close_chat_sheet'
  | 'close_pass_play_timer_modal'
  | 'puzzle_back_to_list'
  | 'prompt_leave_match'
  | 'cancel_waiting_room'
  | 'go_to_lobby_after_game'
  | 'go_to_menu'
  | 'prompt_exit_app';

/**
 * Pure priority resolver for Android hardware Back button and browser swipe-back.
 * Priority 1: Close topmost modal / overlay / sheet.
 * Priority 2: Prompt before leaving an active match, or cancel waiting room.
 * Priority 3: Navigate back from sub-pages to Main Menu.
 * Priority 4: Prompt before exiting the app on Main Menu.
 */
export function resolveSystemBackAction(state: BackNavigationSnapshot): BackAction {
  // Priority 1: Open modals / overlays (topmost first)
  if (state.hasExitAppModal) return 'close_exit_app_modal';
  if (state.hasLeaveMatchModal) return 'close_leave_match_modal';
  if (state.hasServerUrlModal) return 'close_server_url_modal';
  if (state.hasAuthModal) return 'close_auth_modal';
  if (state.hasCustomizationSheet) return 'close_customization_sheet';
  if (state.hasAboutModal) return 'close_about_modal';
  if (state.hasIosGuideModal) return 'close_ios_guide_modal';
  if (state.hasPassPlayTimerModal) return 'close_pass_play_timer_modal';
  if (state.hasChatSheet) return 'close_chat_sheet';
  if (state.hasPromotionModal) return 'close_promotion_modal';
  if (state.hasMobileHistory) return 'close_mobile_history';
  if (state.hasReplayScreen) return 'close_replay_screen';
  if (state.screen === 'playing' && state.hasGameOverModal) {
    return 'close_game_over_modal';
  }

  // Priority 2: Active match / Waiting Room
  if (state.screen === 'playing') {
    if (state.gamePhase === 'playing') {
      return 'prompt_leave_match';
    }
    return state.gameMode === 'online' ? 'go_to_lobby_after_game' : 'go_to_menu';
  }

  if (state.screen === 'multiplayer' && state.hasWaitingRoom) {
    return 'cancel_waiting_room';
  }

  if (state.screen === 'puzzle' && state.hasPuzzlePlayView) {
    return 'puzzle_back_to_list';
  }

  // Priority 3: Sub-pages return to Main Menu
  if (
    state.screen === 'campaign' ||
    state.screen === 'profile' ||
    state.screen === 'multiplayer' ||
    state.screen === 'puzzle'
  ) {
    return 'go_to_menu';
  }

  // Priority 4: Main Menu exit confirmation
  return 'prompt_exit_app';
}

export interface CapacitorAppPluginLike {
  addListener?: (
    eventName: 'backButton',
    listenerFunc: (data: { canGoBack?: boolean }) => void
  ) => Promise<{ remove: () => void }> | { remove: () => void };
  exitApp?: () => void;
}

export function getCapacitorAppPlugin(): CapacitorAppPluginLike | null {
  if (typeof window === 'undefined') return null;
  const app = (window as { Capacitor?: { Plugins?: { App?: CapacitorAppPluginLike } } })
    .Capacitor?.Plugins?.App;
  return app ?? null;
}

export function hasNativeCapacitorBackListener(): boolean {
  const app = getCapacitorAppPlugin();
  return Boolean(app && typeof app.addListener === 'function');
}

export function buildCurrentHistoryUrl(): string {
  if (typeof window === 'undefined') return '/';
  return `${window.location.pathname}${window.location.search}${window.location.hash}`;
}
