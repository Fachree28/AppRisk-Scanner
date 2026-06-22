'use client';

import React, { createContext, useContext, useState } from 'react';
import { storePendingSaveIntent } from './local-history';

export type LoginIntent =
  | { type: 'default' }
  | { type: 'save-scan'; scanId: string; scanName: string };

interface ModalContextType {
  showLoginModal: boolean;
  loginIntent: LoginIntent;
  setShowLoginModal: (show: boolean) => void;
  openLoginModal: (intent?: LoginIntent) => void;
  closeLoginModal: () => void;
}

const ModalContext = createContext<ModalContextType | undefined>(undefined);

export function ModalProvider({ children }: { children: React.ReactNode }) {
  const [showLoginModal, setShowLoginModalState] = useState(false);
  const [loginIntent, setLoginIntent] = useState<LoginIntent>({ type: 'default' });

  const openLoginModal = (intent: LoginIntent = { type: 'default' }) => {
    if (intent.type === 'save-scan') {
      storePendingSaveIntent({ scanId: intent.scanId, scanName: intent.scanName });
    }
    setLoginIntent(intent);
    setShowLoginModalState(true);
  };

  const closeLoginModal = () => {
    setShowLoginModalState(false);
    setLoginIntent({ type: 'default' });
  };

  const setShowLoginModal = (show: boolean) => {
    if (show) openLoginModal();
    else closeLoginModal();
  };

  return (
    <ModalContext.Provider value={{ showLoginModal, loginIntent, setShowLoginModal, openLoginModal, closeLoginModal }}>
      {children}
    </ModalContext.Provider>
  );
}

export function useModal() {
  const context = useContext(ModalContext);
  if (undefined === context) {
    throw new Error('useModal must be used within ModalProvider');
  }
  return context;
}
