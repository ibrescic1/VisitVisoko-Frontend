import { useEffect } from 'react';

const SITE_TITLE = 'Visit Visoko: znamenitosti, historija i priroda';

export const usePageTitle = (title?: string): void => {
  useEffect(() => {
    document.title = title ? `${title} | Visit Visoko` : SITE_TITLE;
  }, [title]);
};
