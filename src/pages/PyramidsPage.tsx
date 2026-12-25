import { useCallback, useEffect, useRef } from 'react';
import { useTheme } from '../context/ThemeContext';
import { usePageTitle } from '../utils/usePageTitle';

/* Animacija je samostalna stranica u public/gradnja-3d. */
export const PyramidsPage = () => {
  usePageTitle('Gradnja piramida');
  const { isDarkMode } = useTheme();
  const frameRef = useRef<HTMLIFrameElement>(null);

  const applyTheme = useCallback(() => {
    const root = frameRef.current?.contentDocument?.documentElement;
    if (root) root.dataset.theme = isDarkMode ? 'dark' : 'light';
  }, [isDarkMode]);

  useEffect(applyTheme, [applyTheme]);

  return (
    <main style={{ flex: '1 1 auto', display: 'flex' }}>
      <iframe
        ref={frameRef}
        className="pyramids-frame"
        src="/gradnja-3d/index.html"
        title="3D animacija gradnje visočkih piramida"
        allow="fullscreen"
        onLoad={applyTheme}
      />
    </main>
  );
};
