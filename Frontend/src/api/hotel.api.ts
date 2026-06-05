import { api } from './client'
import type { ApiResponse, HotelApiModel, HotelDetailApiModel, HotelPayload } from '@/types/api'

export async function createHotel(payload: HotelPayload) {
  const formData = new FormData()
  formData.append('Name', payload.name)
  formData.append('Description', payload.description)
  formData.append('StarPoint', String(payload.starPoint))

  payload.images?.forEach((image) => {
    formData.append('Images', image)
  })

  const response = await api.post<ApiResponse<unknown>>('/api/Hotel/createhotel', formData)
  return response.data
}

export async function deleteHotel(id: number) {
  const response = await api.delete<ApiResponse<unknown>>(`/api/Hotel/deleteHotel/${id}`)
  return response.data
}

export async function getHotels() {
  const response = await api.get<ApiResponse<HotelApiModel[]>>('/api/Hotel/getall')
  return response.data
}

export async function getHotelById(id: number) {
  const response = await api.get<ApiResponse<HotelApiModel>>(`/api/Hotel/getbyid/${id}`)
  return response.data
}

export async function getHotelDetail(id: number) {
  const response = await api.get<ApiResponse<HotelDetailApiModel>>(`/api/Hotel/Hoteldetail/${id}`)
  return response.data
}
