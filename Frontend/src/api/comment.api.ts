import { api } from './client'
import type { ApiResponse, CommentApiModel } from '@/types/api'

export type CommentPayload = {
  roomId: number
  title: string
  commentContent: string
  star: number
}

export async function createComment(payload: CommentPayload) {
  const response = await api.post<ApiResponse<unknown>>('/api/Comment/createcomment', payload)
  return response.data
}

export async function getRoomComments(roomId: number) {
  const response = await api.get<ApiResponse<CommentApiModel[]>>(`/api/Comment/getbyroomcomment/${roomId}`)
  return response.data
}

export async function getComments() {
  const response = await api.get<ApiResponse<CommentApiModel[]>>('/api/Comment/getall')
  return response.data
}
