const MAX_SIDE = 1600;
const JPEG_QUALITY = 0.85;

// Fotografije s telefona imaju i po 10 MB. Smanjujemo ih prije slanja, da se stranica brže učitava.
// Usput se iz slike uklanjaju skriveni podaci, npr. GPS lokacija.
export const resizeImage = async (file: File): Promise<File> => {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);

  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas nije dostupan.');

  // JPEG nema prozirnost, pa bi prozirni PNG bez ovoga dobio crnu pozadinu.
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY));
  if (!blob) throw new Error('Slika se ne može obraditi.');

  return new File([blob], 'slika.jpg', { type: 'image/jpeg' });
};
