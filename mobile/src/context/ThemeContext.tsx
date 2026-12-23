import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useState } from 'react';
import { darkColors, lightColors, ThemeColors } from '../theme/colors';

interface ThemeContextValue {
  isDark: boolean;
  theme: ThemeColors;
  toggleTheme: () => void;
  setDarkMode: (dark: boolean) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  isDark: false,
  theme: lightColors,
  toggleTheme: () => {},
  setDarkMode: () => {},
});

export const ThemeProvider: React.FC<{ children: React.ReactNode; storageKey?: string }> = ({ children, storageKey = "vivu.theme.user" }) => {
  const [isDark, setIsDark] = useState<boolean>(false);

  const touched = React.useRef(false);
  React.useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(storageKey).then(value => {
      if (mounted && !touched.current) setIsDark(value === 'dark');
    }).catch(() => {});
    return () => { mounted = false; };
  }, [storageKey]);
  const setDarkMode = (dark: boolean) => {
    touched.current = true;
    setIsDark(dark);
    void AsyncStorage.setItem(storageKey, dark ? 'dark' : 'light').catch(() => {});
  };
  const toggleTheme = () => setDarkMode(!isDark);

  return (
    <ThemeContext.Provider
      value={{
        isDark,
        theme: isDark ? darkColors : lightColors,
        toggleTheme,
        setDarkMode,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);
