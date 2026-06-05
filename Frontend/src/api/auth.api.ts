import { api } from './client'
import type { ApiResponse, LoginResponse } from '@/types/api'

export type LoginPayload = {
  email: string
  password: string
}

export async function login(payload: LoginPayload) {
  const response = await api.post<ApiResponse<LoginResponse>>('/api/Auth/login', payload)
  return response.data
}
