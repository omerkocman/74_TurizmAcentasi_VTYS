export type ApiResponse<T> = {
  data: T
  message?: string
  errors?: string[]
  isSuccess: boolean
}

export type LoginResponse = string

export type HotelApiModel = {
  id: number
  name: string
  description?: string
  starPoint: number
  images?: string[]
}

export type HotelDetailRoomApiModel = {
  roomId: number
  roomName: string
  roomDescription: string
  roomDailyPrice: number
  roomPeopleCount: number
  roomCount: number
}

export type HotelDetailApiModel = {
  hotelId: number
  hotelName: string
  hotelDescription: string
  hotelStarPoint: number
  hotelImageUrls: string[]
  rooms: HotelDetailRoomApiModel[]
}

export type AdminDashboardStatsApiModel = {
  otelSayisi: number
  odaSayisi: number
  rezervasyonSayisi: number
  yorumSayisi: number
  kullaniciSayisi: number
}

export type PropertyApiModel = {
  id: number
  name: string
}

export type CommentApiModel = {
  id: number
  title?: string
  commentContent?: string
  star: number
  sendTime?: string
  userFullName?: string
  userName?: string
  roomId?: number
  roomName?: string
}

export type RoomDetailApiModel = {
  id: number
  name: string
  description: string
  dailyPrice: number
  peopleCount: number
  count: number
  hotelId: number
  hotelStar: number
  commentAverageStar: number
  imageUrls: string[]
  properties: PropertyApiModel[]
  comments: CommentApiModel[]
}

export type RoomListApiModel = {
  id: number
  name: string
  description: string
  dailyPrice: number
  peopleCount: number
  count: number
  hotelId: number
  hotelStar: number
  commentAverageStar: number
  imageUrls: string[]
  properties: PropertyApiModel[]
}

export type ReservationApiModel = {
  reservationId: number
  startDate: string
  endDate: string
  roomId: number
  roomName: string
  dailyPrice: number
  totalDays: number
  totalPrice: number
}

export type UserProfileApiModel = {
  id: number
  name: string
  surname: string
  phoneNumber?: string
  email: string
  gender?: string
  role: string
}

export type HotelPayload = {
  name: string
  starPoint: number
  description: string
  images?: File[]
}

export type RoomPayload = {
  hotelId: number
  name: string
  dailyPrice: number
  peopleCount: number
  count: number
  description: string
  images?: File[]
}

export type RoomPropPayload = {
  name: string
}
