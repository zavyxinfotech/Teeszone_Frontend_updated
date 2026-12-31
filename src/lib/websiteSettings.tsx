"use client";

import React, { createContext, useContext, useEffect, useMemo, useState } from "react";

const CLIENT_API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4010/api";

export interface WebsiteSettingItem {
  id: string;
  settingKey: string;
  category: string;
  label: string;
  description: string | null;
  isVisible: boolean;
  sortOrder: number;
  configJson: Record<string, unknown>;
}

export interface WebsiteSettingsPayload {
  items: WebsiteSettingItem[];
  byKey: Record<string, WebsiteSettingItem>;
  navigation: WebsiteSettingItem[];
  sections: WebsiteSettingItem[];
  footer: WebsiteSettingItem[];
  customization: WebsiteSettingItem[];
}

interface WebsiteSettingsContextValue {
  settings: WebsiteSettingsPayload | null;
  isVisible: (key: string, defaultVisible?: boolean) => boolean;
  getLabel: (key: string, fallback: string) => string;
  getConfig: <T = Record<string, unknown>>(key: string) => T;
  getSortOrder: (key: string, fallback?: number) => number;
  refresh: () => Promise<void>;
}

const WebsiteSettingsContext = createContext<WebsiteSettingsContextValue>({
  settings: null,
  isVisible: (_k, d = true) => d,
  getLabel: (_k, f) => f,
  getConfig: <T,>() => ({} as T),
  getSortOrder: (_k, f = 999) => f,
  refresh: async () => {},
});

export function WebsiteSettingsProvider({
  initialSettings,
  children,
}: {
  initialSettings: WebsiteSettingsPayload | null;
  children: React.ReactNode;
}) {
  const [settings, setSettings] = useState<WebsiteSettingsPayload | null>(
    initialSettings
  );

  const refresh = async () => {
    try {
      const res = await fetch(`${CLIENT_API_URL}/website-settings`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = await res.json();
      if (json?.data) {
        setSettings(json.data as WebsiteSettingsPayload);
      }
    } catch {
      // keep existing settings on transient failure
    }
  };

  useEffect(() => {
    if (!initialSettings) {
      void refresh();
    }
  }, [initialSettings]);

  const value = useMemo<WebsiteSettingsContextValue>(() => {
    const byKey = settings?.byKey || {};
    return {
      settings,
      isVisible: (key: string, defaultVisible = true) => {
        const item = byKey[key];
        return item ? Boolean(item.isVisible) : defaultVisible;
      },
      getLabel: (key: string, fallback: string) => {
        const item = byKey[key];
        return item?.label ? item.label : fallback;
      },
      getConfig: <T = Record<string, unknown>,>(key: string): T => {
        const item = byKey[key];
        return ((item?.configJson || {}) as unknown) as T;
      },
      getSortOrder: (key: string, fallback = 999) => {
        const item = byKey[key];
        return typeof item?.sortOrder === "number" ? item.sortOrder : fallback;
      },
      refresh,
    };
  }, [settings]);

  return (
    <WebsiteSettingsContext.Provider value={value}>
      {children}
    </WebsiteSettingsContext.Provider>
  );
}

export function useWebsiteSettings() {
  return useContext(WebsiteSettingsContext);
}
