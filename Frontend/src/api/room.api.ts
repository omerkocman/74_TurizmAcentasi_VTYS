import { api } from './client'
import type { ApiResponse, PropertyApiModel, RoomDetailApiModel, RoomListApiModel, RoomPayload, RoomPropPayload } from '@/types/api'

function roomFormData(payload: RoomPayload) {
  const formData = new FormData()
  formData.append('HotelId', String(payload.hotelId))
  formData.append('Name', payload.name)
  formData.append('DailyPrice', String(payload.dailyPrice))
  formData.append('PeopleCount', String(payload.peopleCount))
  formData.append('Count', String(payload.count))
  formData.append('Description', payload.description)
  payload.images?.forEach((image) => formData.append('Images', image))
  return formData
}

export async function createRoom(payload: RoomPayload) {
  const response = await api.post<ApiResponse<unknown>>('/api/Room/createroom', roomFormData(payload))
  return response.data
}

export async function getRoomDetail(id: number) {
  const response = await api.get<ApiResponse<RoomDetailApiModel>>(`/api/Room/detail/${id}`)
  return response.data
}

export async function getRooms() {
  const response = await api.get<ApiResponse<RoomListApiModel[]>>('/api/Room/getall')
  return response.data
}

export async function getRoomsByHotel(hotelId: number) {
  const response = await api.get<ApiResponse<RoomListApiModel[]>>(`/api/Room/getbyhotel/${hotelId}`)
  return response.data
}

export async function deleteRoom(id: number) {
  const response = await api.delete<ApiResponse<unknown>>(`/api/Room/deleteRoom/${id}`)
  return response.data
}

export async function createRoomProp(payload: RoomPropPayload) {
  const response = await api.post<ApiResponse<unknown>>('/api/Room/createroomprop', payload)
  return response.data
}

export async function getRoomProperties() {
  const response = await api.get<ApiResponse<PropertyApiModel[]>>('/api/Room/properties')
  return response.data
}

export async function addPropertyRoom(payload: { roomId: number; propertyId: number }) {
  const response = await api.post<ApiResponse<unknown>>('/api/Room/add-property-room', payload)
  return response.data
}
