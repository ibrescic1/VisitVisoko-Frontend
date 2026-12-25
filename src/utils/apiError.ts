import axios from 'axios';

interface ApiErrorBody {
  message?: string;
  errors?: Record<string, string[]>;
}

// Pretvara grešku s API-ja u poruku za korisnika. `fallback` se koristi kad server ne kaže šta nije u redu.
export const getErrorMessage = (error: unknown, fallback: string): string => {
  if (!axios.isAxiosError<ApiErrorBody>(error)) return fallback;
  if (!error.response) return 'Server trenutno ne odgovara. Pokušajte ponovo za minutu.';

  const { status, data } = error.response;

  const validationErrors = Object.values(data?.errors ?? {}).flat();
  if (validationErrors.length > 0) return validationErrors.join('\n');
  if (data?.message) return data.message;

  if (status === 401) {
    return 'Prijava je istekla. Prijavite se ponovo u novom tabu, pa se vratite ovdje i ponovite radnju.';
  }
  if (status === 403) return 'Nemate dozvolu za ovu radnju.';
  return fallback;
};
