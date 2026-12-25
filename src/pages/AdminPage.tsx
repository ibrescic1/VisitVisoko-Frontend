import { useState, useEffect, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  createLocation,
  deleteLocation,
  getCategories,
  getLocations,
  updateLocation,
  uploadImage
} from '../services/locationService';
import type { CategoryDto, LocationDto, LocationInput } from '../types/location';
import { useTheme } from '../context/ThemeContext';
import { getErrorMessage } from '../utils/apiError';
import { getImageUrl, showPlaceholder } from '../utils/image';
import { resizeImage } from '../utils/resizeImage';
import { usePageTitle } from '../utils/usePageTitle';

export const AdminPage = () => {
  const [locations, setLocations] = useState<LocationDto[]>([]);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // "Uredi lokacije" na stranici lokacije vodi na /admin?edit=ID.
  const [searchParams, setSearchParams] = useSearchParams();
  const [requestedId] = useState<number>(() => Number(searchParams.get('edit')));

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [latitude, setLatitude] = useState(43.9878);
  const [longitude, setLongitude] = useState(18.1783);
  const [categoryId, setCategoryId] = useState<number>(1);
  const [uploading, setUploading] = useState<boolean>(false);

  const { isDarkMode } = useTheme();
  usePageTitle('Admin');

  const handleEdit = useCallback((loc: LocationDto) => {
    setEditingId(loc.id);
    setTitle(loc.title || '');
    setDescription(loc.description || '');
    setAddress(loc.address || '');
    setImageUrl(loc.imageUrl || '');
    setLatitude(loc.latitude || 43.9878);
    setLongitude(loc.longitude || 18.1783);
    setCategoryId(loc.categoryId);
  }, []);

  useEffect(() => {
    Promise.all([getLocations(), getCategories()])
      .then(([loadedLocations, loadedCategories]) => {
        setLocations(loadedLocations);
        setCategories(loadedCategories);
        setCategoryId(loadedCategories[0]?.id ?? 1);

        const requested = loadedLocations.find((loc) => loc.id === requestedId);
        if (requested) handleEdit(requested);
      })
      .catch((err) => {
        console.error(err);
        setLoadError(getErrorMessage(err, 'Greška pri učitavanju podataka.'));
      })
      .finally(() => setLoading(false));
  }, [handleEdit, requestedId]);

  const refreshLocations = async () => {
    try {
      setLocations(await getLocations());
      setLoadError(null);
    } catch (err) {
      console.error(err);
      setLoadError(getErrorMessage(err, 'Greška pri učitavanju podataka.'));
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setAddress('');
    setImageUrl('');
    setLatitude(43.9878);
    setLongitude(18.1783);
    setCategoryId(categories[0]?.id ?? 1);
    if (searchParams.has('edit')) setSearchParams({}, { replace: true });
  };

  const handleImageSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      let image: File;
      try {
        image = await resizeImage(file);
      } catch (err) {
        console.error(err);
        alert('Ova slika se ne može otvoriti. Odaberite JPG, PNG ili WebP.');
        return;
      }
      setImageUrl(await uploadImage(image));
    } catch (err) {
      console.error(err);
      alert(getErrorMessage(err, 'Greška pri slanju slike.'));
    } finally {
      setUploading(false);
      // Bez ovoga se ista slika ne bi mogla odabrati ponovo nakon greške.
      input.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const payload: LocationInput = {
      title,
      description,
      address,
      imageUrl,
      latitude,
      longitude,
      categoryId
    };

    try {
      if (editingId) {
        await updateLocation(editingId, payload);
      } else {
        await createLocation(payload);
      }
    } catch (err) {
      console.error(err);
      alert(getErrorMessage(err, 'Greška pri spremanju lokacije.'));
      return;
    }

    alert(editingId ? 'Lokacija uspješno izmijenjena!' : 'Nova lokacija dodana!');
    resetForm();
    refreshLocations();
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Jeste li sigurni da želite obrisati ovu lokaciju?')) return;

    try {
      await deleteLocation(id);
    } catch (err) {
      console.error(err);
      alert(getErrorMessage(err, 'Greška pri brisanju lokacije.'));
      return;
    }

    refreshLocations();
  };

  return (
    <div className="page" style={{
      backgroundColor: isDarkMode ? '#0f172a' : '#f8fafc',
      color: isDarkMode ? '#f8fafc' : '#0f172a',
      minHeight: 'calc(100vh - 70px)'
    }}>
      <h1 className="admin-title">Admin Control Panel - Upravljanje Lokacijama</h1>

      {loadError && (
        <p role="alert" style={{ color: '#ef4444', fontWeight: '600', marginBottom: '1.5rem' }}>{loadError}</p>
      )}

      <form onSubmit={handleSubmit} className="admin-form" style={{
        backgroundColor: isDarkMode ? '#1e293b' : '#ffffff',
        padding: '1.5rem',
        borderRadius: '12px',
        marginBottom: '3rem',
        border: isDarkMode ? '1px solid #334155' : '1px solid #e2e8f0',
        display: 'grid',
        gap: '1rem'
      }}>
        <h2 style={{ gridColumn: '1 / -1', margin: 0 }}>
          {loading
            ? 'Učitavanje podataka...'
            : editingId
            ? `Uredi lokaciju (ID: ${editingId})`
            : 'Dodaj novu lokaciju'}
        </h2>

        <input
          type="text"
          placeholder="Naslov lokacije"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          style={{ padding: '0.6rem', borderRadius: '6px' }}
        />

        <input
          type="text"
          placeholder="Adresa"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          required
          style={{ padding: '0.6rem', borderRadius: '6px' }}
        />

        <div style={{ gridColumn: '1 / -1' }}>
          <label style={{ display: 'block', marginBottom: '0.4rem', fontSize: '0.9rem', fontWeight: '600' }}>
            Kategorija lokacije:
          </label>
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(Number(e.target.value))}
            style={{
              width: '100%',
              padding: '0.69rem',
              borderRadius: '6px',
              border: isDarkMode ? '1px solid #475569' : '1px solid #ccc',
              backgroundColor: isDarkMode ? '#0f172a' : '#ffffff',
              color: isDarkMode ? '#f8fafc' : '#0f172a'
            }}
          >
            {categories.length > 0 ? (
              categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))
            ) : (
              <option value={1}>Učitavanje kategorija...</option>
            )}
          </select>
        </div>

        <input
          type="text"
          placeholder="URL Slike (https://... ili /uploads/images/...)"
          value={imageUrl}
          onChange={(e) => setImageUrl(e.target.value)}
          style={{ padding: '0.6rem', borderRadius: '6px', gridColumn: '1 / -1' }}
        />

        <div className="admin-image">
          {imageUrl && (
            <img
              key={imageUrl}
              src={getImageUrl(imageUrl)}
              alt="Pregled odabrane slike"
              onError={showPlaceholder}
              style={{ width: '120px', height: '80px', objectFit: 'cover', borderRadius: '6px' }}
            />
          )}
          <label>
            <span style={{ display: 'block', marginBottom: '0.4rem', fontSize: '0.9rem', fontWeight: '600' }}>
              {uploading ? 'Šaljem sliku...' : 'Ili dodaj sliku s uređaja:'}
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleImageSelected}
              disabled={uploading}
            />
          </label>
        </div>

        <textarea
          placeholder="Detaljan opis..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          required
          rows={3}
          style={{ padding: '0.6rem', borderRadius: '6px', gridColumn: '1 / -1' }}
        />

        <input
          type="number"
          step="any"
          placeholder="Latitude (Npr. 43.9878)"
          value={latitude}
          onChange={(e) => setLatitude(Number(e.target.value))}
          style={{ padding: '0.6rem', borderRadius: '6px' }}
        />

        <input
          type="number"
          step="any"
          placeholder="Longitude (Npr. 18.1783)"
          value={longitude}
          onChange={(e) => setLongitude(Number(e.target.value))}
          style={{ padding: '0.6rem', borderRadius: '6px' }}
        />

        <div style={{ gridColumn: '1 / -1', display: 'flex', flexWrap: 'wrap', gap: '1rem' }}>
          <button type="submit" disabled={loading || uploading} style={{ padding: '0.75rem 1.5rem', backgroundColor: '#16a34a', color: '#fff', border: 'none', borderRadius: '6px', fontWeight: 'bold', cursor: loading || uploading ? 'wait' : 'pointer', opacity: loading || uploading ? 0.6 : 1 }}>
            {editingId ? 'Spremi izmjene' : 'Kreiraj lokaciju'}
          </button>
          {editingId && (
            <button type="button" onClick={resetForm} style={{ padding: '0.75rem 1.5rem', backgroundColor: '#64748b', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer' }}>
              Odustani
            </button>
          )}
        </div>
      </form>

      <h2>Postojeće lokacije ({locations.length})</h2>
      <div style={{ overflowX: 'auto' }}>
        <table className="admin-table" style={{ width: '100%', borderCollapse: 'collapse', marginTop: '1rem' }}>
          <thead>
            <tr style={{ backgroundColor: isDarkMode ? '#1e293b' : '#e2e8f0', textAlign: 'left' }}>
              <th style={{ padding: '0.75rem' }}>ID</th>
              <th style={{ padding: '0.75rem' }}>Slika</th>
              <th style={{ padding: '0.75rem' }}>Naslov</th>
              <th style={{ padding: '0.75rem' }}>Kategorija</th>
              <th style={{ padding: '0.75rem' }}>Adresa</th>
              <th style={{ padding: '0.75rem' }}>Akcije</th>
            </tr>
          </thead>
          <tbody>
            {locations.map((loc: any) => (
              <tr key={loc.id} style={{ borderBottom: isDarkMode ? '1px solid #334155' : '1px solid #e2e8f0' }}>
                <td data-label="ID" style={{ padding: '0.75rem' }}>{loc.id}</td>
                <td className="admin-table-image" style={{ padding: '0.75rem' }}>
                  <img
                    src={getImageUrl(loc.imageUrl)}
                    alt={loc.title || loc.name || 'Lokacija'}
                    onError={showPlaceholder}
                    style={{ width: '45px', height: '45px', objectFit: 'cover', borderRadius: '6px' }}
                  />
                </td>
                <td className="admin-table-title" style={{ padding: '0.75rem', fontWeight: '600' }}>
                  <Link
                    to={`/locations/${loc.id}`}
                    style={{ color: isDarkMode ? '#38bdf8' : '#2563eb', textDecoration: 'none' }}
                    title="Otvori detalje lokacije"
                  >
                    {loc.title || loc.name || 'Bez naslova'} 
                  </Link>
                </td>
                <td data-label="Kategorija" style={{ padding: '0.75rem' }}>
                  {loc.categoryName || categories.find(c => c.id === loc.categoryId)?.name || '-'}
                </td>
                <td data-label="Adresa" style={{ padding: '0.75rem' }}>{loc.address || '-'}</td>
                <td className="admin-table-actions" style={{ padding: '0.75rem' }}>
                  <button onClick={() => handleEdit(loc)} style={{ padding: '0.4rem 0.8rem', backgroundColor: '#2563eb', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>Uredi</button>
                  <button onClick={() => handleDelete(loc.id)} style={{ padding: '0.4rem 0.8rem', backgroundColor: '#ef4444', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>Obriši</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};