'use client';

import React, { createContext, useContext, useState } from 'react';
import { ScanResponse } from './api';

interface ScanContextType {
  currentScan: ScanResponse | null;
  setCurrentScan: (scan: ScanResponse | null) => void;
  sourceType: string;
  setSourceType: (type: string) => void;
}

const ScanContext = createContext<ScanContextType | undefined>(undefined);

export function ScanProvider({ children }: { children: React.ReactNode }) {
  const [currentScan, setCurrentScan] = useState<ScanResponse | null>(null);
  const [sourceType, setSourceType] = useState('Unknown');

  return (
    <ScanContext.Provider value={{ currentScan, setCurrentScan, sourceType, setSourceType }}>
      {children}
    </ScanContext.Provider>
  );
}

export function useScan() {
  const context = useContext(ScanContext);
  if (undefined === context) {
    throw new Error('useScan must be used within ScanProvider');
  }
  return context;
}
