import { useEffect, useState } from 'react';
import { useTheme } from '../context/ThemeContext';

// Besplatni Render servis se nakon pauze budi oko minutu, pa posjetiocu treba reći da čekanje nije kvar.
const SLOW_LOADING_MS = 5000;

export const LocationsLoading = () => {
  const [isSlow, setIsSlow] = useState<boolean>(false);
  const { isDarkMode } = useTheme();

  useEffect(() => {
    const timer = setTimeout(() => setIsSlow(true), SLOW_LOADING_MS);
    return () => clearTimeout(timer);
  }, []);

  const lineColor = isDarkMode ? '#334155' : '#e2e8f0';

  return (
    <>
      <p role="status" style={{ textAlign: 'center', color: isDarkMode ? '#94a3b8' : '#64748b', margin: '2rem 0' }}>
        {isSlow
          ? 'Lokacije se još učitavaju. Prvo učitavanje može potrajati oko minutu.'
          : 'Učitavanje lokacija...'}
      </p>

      <div className="locations-grid" aria-hidden="true">
        {Array.from({ length: 6 }, (_, i) => (
          <div
            key={i}
            className="skeleton-card"
            style={{
              backgroundColor: isDarkMode ? '#1e293b' : '#ffffff',
              border: `1px solid ${lineColor}`,
              borderRadius: '12px',
              overflow: 'hidden'
            }}
          >
            <div style={{ height: '200px', backgroundColor: lineColor }} />
            <div style={{ padding: '1.25rem', display: 'grid', gap: '0.75rem' }}>
              <div style={{ height: '1.15rem', width: '60%', borderRadius: '6px', backgroundColor: lineColor }} />
              <div style={{ height: '0.9rem', borderRadius: '6px', backgroundColor: lineColor }} />
              <div style={{ height: '0.9rem', width: '80%', borderRadius: '6px', backgroundColor: lineColor }} />
            </div>
          </div>
        ))}
      </div>
    </>
  );
};
