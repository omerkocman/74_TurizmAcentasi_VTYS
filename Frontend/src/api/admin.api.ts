import { api } from './client'
import type { AdminDashboardStatsApiModel, ApiResponse } from '@/types/api'

export async function getDashboardStats() {
  const response = await api.get<ApiResponse<AdminDashboardStatsApiModel>>('/api/Admin/dashboard-stats')
  return response.data
}
