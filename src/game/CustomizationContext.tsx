import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { CustomizationSheet } from '../components/CustomizationSheet';
import { audioEngine } from './audioEngine';
import {
  getBoardThemeConfig,
  getCaptureFxConfig,
  readSavedBoardTheme,
  readSavedCaptureFx,
  saveBoardTheme,
  saveCaptureFx,
  type BoardThemeConfig,
  type BoardThemeId,
  type CaptureFxConfig,
  type CaptureFxId,
} from './themeConfig';

interface CustomizationContextValue {
  boardTheme: BoardThemeId;
  boardThemeConfig: BoardThemeConfig;
  setBoardTheme: (theme: BoardThemeId) => void;
  captureFx: CaptureFxId;
  captureFxConfig: CaptureFxConfig;
  setCaptureFx: (fx: CaptureFxId) => void;
  isSheetOpen: boolean;
  openSheet: () => void;
  closeSheet: () => void;
}

const CustomizationContext = createContext<CustomizationContextValue | null>(null);

export function CustomizationProvider({ children }: { children: ReactNode }) {
  const [boardTheme, setBoardThemeState] = useState<BoardThemeId>(() => readSavedBoardTheme());
  const [captureFx, setCaptureFxState] = useState<CaptureFxId>(() => readSavedCaptureFx());
  const [isSheetOpen, setIsSheetOpen] = useState(false);

  const setBoardTheme = useCallback((next: BoardThemeId) => {
    setBoardThemeState(next);
    saveBoardTheme(next);
  }, []);

  const setCaptureFx = useCallback((next: CaptureFxId) => {
    setCaptureFxState(next);
    saveCaptureFx(next);
    audioEngine.setCaptureFxStyle(next);
  }, []);

  const openSheet = useCallback(() => {
    setIsSheetOpen(true);
  }, []);

  const closeSheet = useCallback(() => {
    setIsSheetOpen(false);
  }, []);

  useEffect(() => {
    audioEngine.setCaptureFxStyle(captureFx);
  }, [captureFx]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.boardTheme = boardTheme;
      document.documentElement.dataset.captureFx = captureFx;
    }
  }, [boardTheme, captureFx]);

  const value = useMemo<CustomizationContextValue>(
    () => ({
      boardTheme,
      boardThemeConfig: getBoardThemeConfig(boardTheme),
      setBoardTheme,
      captureFx,
      captureFxConfig: getCaptureFxConfig(captureFx),
      setCaptureFx,
      isSheetOpen,
      openSheet,
      closeSheet,
    }),
    [boardTheme, captureFx, isSheetOpen, setBoardTheme, setCaptureFx, openSheet, closeSheet]
  );

  return (
    <CustomizationContext.Provider value={value}>
      {children}
      <CustomizationSheet />
    </CustomizationContext.Provider>
  );
}

export function useCustomization(): CustomizationContextValue {
  const ctx = useContext(CustomizationContext);
  if (!ctx) {
    throw new Error('useCustomization must be used within CustomizationProvider');
  }
  return ctx;
}
