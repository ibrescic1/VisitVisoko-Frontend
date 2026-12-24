const ROLE_CLAIM = 'http://schemas.microsoft.com/ws/2008/06/identity/claims/role';

interface TokenPayload {
  exp?: number;
  [claim: string]: unknown;
}

const readPayload = (token: string): TokenPayload | null => {
  try {
    const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(base64));
  } catch {
    return null;
  }
};

const isExpired = (payload: TokenPayload): boolean =>
  payload.exp !== undefined && payload.exp * 1000 <= Date.now();

// Vraća token samo dok važi. Istekla prijava zato svuda izgleda isto kao da korisnik nije prijavljen.
export const getToken = (): string | null => {
  const token = localStorage.getItem('token');
  if (!token) return null;

  const payload = readPayload(token);
  return payload && !isExpired(payload) ? token : null;
};

export const isAdmin = (): boolean => {
  const token = getToken();
  if (!token) return false;

  const payload = readPayload(token);
  const role = payload?.[ROLE_CLAIM] ?? payload?.role ?? payload?.Role;
  return Array.isArray(role) ? role.includes('Admin') : role === 'Admin';
};

export const logout = (): void => {
  localStorage.removeItem('token');
};
