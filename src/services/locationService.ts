import api from '../api/axiosInstance';
import type { CategoryDto, LocationDto, LocationInput, LocationParams } from '../types/location';

export const getLocations = async (params?: LocationParams): Promise<LocationDto[]> => {
  const response = await api.get<LocationDto[]>('/locations', {
    params: {
      pageSize: 100,
      ...params,
    },
  });
  return response.data;
};
export const getLocationById = async (id: number): Promise<LocationDto> => {
  const response = await api.get<LocationDto>(`/locations/${id}`);
  return response.data;
};
export const createLocation = async (location: LocationInput): Promise<LocationDto> => {
  const response = await api.post<LocationDto>('/locations', location);
  return response.data;
};
export const updateLocation = async (id: number, location: LocationInput): Promise<void> => {
  await api.put(`/locations/${id}`, location);
};
export const deleteLocation = async (id: number): Promise<void> => {
  await api.delete(`/locations/${id}`);
};
export const uploadImage = async (file: File): Promise<string> => {
  const formData = new FormData();
  formData.append('file', file);

  const response = await api.post<{ url: string }>('/upload/image', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return response.data.url;
};
export const getCategories = async (): Promise<CategoryDto[]> => {
  const response = await api.get<CategoryDto[]>('/categories');
  return response.data;
};