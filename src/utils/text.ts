// Pretraga bez kvačica: "visocica" nalazi "Visočica", a "djurdjevdan" i "durdevdan" nalaze "Đurđevdan".
// Ista pravila koristi i backend (LocationService.NormalizeForSearch).
export const normalizeForSearch = (text: string): string =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Mn}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/dj/g, 'd');
