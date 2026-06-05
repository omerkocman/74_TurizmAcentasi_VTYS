import { api } from './client'
import type { ApiResponse, UserProfileApiModel } from '@/types/api'

export type CreateUserPayload = {
  name: string
  surname: string
  phoneNumber: string
  email: string
  password: string
  gender?: string
}

export type UpdateProfilePayload = {
  name: string
  surname: string
  email: string
  phoneNumber?: string
  gender?: string
}

export async function createUser(payload: CreateUserPayload) {
  const response = await api.post<ApiResponse<unknown>>('/api/Users/create-user', payload)
  return response.data
}

export async function getMyProfile() {
  const response = await api.get<ApiResponse<UserProfileApiModel>>('/api/Users/my-profile')
  return response.data
}

export async function getUsers() {
  const response = await api.get<ApiResponse<UserProfileApiModel[]>>('/api/Users/getall')
  return response.data
}

export async function updateProfile(payload: UpdateProfilePayload) {
  const response = await api.put<ApiResponse<unknown>>('/api/Users/update-profile', payload)
  return response.data
}

export async function changePassword(payload: {
  email: string
  oldPassword: string
  newPassword: string
  confirmNewPassword: string
}) {
  const response = await api.put<ApiResponse<unknown>>('/api/Users/change-password', payload)
  return response.data
}
