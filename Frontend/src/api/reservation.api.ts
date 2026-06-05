import { api } from './client'
import type { ApiResponse, ReservationApiModel } from '@/types/api'

export type ReservationPayload = {
  roomId: number
  startDate: string
  endDate: string
}

export async function createReservation(payload: ReservationPayload) {
  const response = await api.post<ApiResponse<unknown>>('/api/Reservation/create', payload)
  return response.data
}

export async function getMyReservations() {
  const response = await api.get<ApiResponse<ReservationApiModel[]>>('/api/Reservation/my-reservations')
  return response.data
}

export async function getReservations() {
  const response = await api.get<ApiResponse<ReservationApiModel[]>>('/api/Reservation/getall')
  return response.data
}

export async function cancelReservation(reservationId: number) {
  const response = await api.delete<ApiResponse<unknown>>(`/api/Reservation/cancel/${reservationId}`)
  return response.data
}

export async function cancelReservationAsAdmin(reservationId: number) {
  const response = await api.delete<ApiResponse<unknown>>(`/api/Admin/reservations/cancel/${reservationId}`)
  return response.data
}
