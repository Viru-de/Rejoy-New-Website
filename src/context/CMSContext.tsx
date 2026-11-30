import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { PublicCmsBootstrap } from '../types/cms';

interface CMSContextValue {
  cms: PublicCmsBootstrap | null;
  loading: boolean;
  refreshCms: () => Promise<void>;
}

const CMSContext = createContext<CMSContextValue>({
  cms: null,
  loading: true,
  refreshCms: async () => {},
});

export const CMSProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [cms, setCms] = useState<PublicCmsBootstrap | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshCms = useCallback(async () => {
    try {
      const res = await fetch('/api/cms/bootstrap', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as Partial<PublicCmsBootstrap> & { fallback?: boolean };
        if (!data.fallback && data.settings) {
          setCms(data as PublicCmsBootstrap);
        }
      }
    } catch (err) {
      console.warn('Failed to load CMS bootstrap, using built-in defaults:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshCms();
  }, [refreshCms]);

  return (
    <CMSContext.Provider value={{ cms, loading, refreshCms }}>
      {children}
    </CMSContext.Provider>
  );
};

export function useCMS(): CMSContextValue {
  return useContext(CMSContext);
}
