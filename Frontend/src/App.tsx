import {
  ArrowLeft,
  BedDouble,
  Building2,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Eye,
  Heart,
  Hotel,
  Home,
  Lock,
  Mail,
  Map,
  MapPin,
  MessageSquare,
  MoonStar,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  User,
  Users,
  Utensils,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import { getDashboardStats } from '@/api/admin.api'
import { login } from '@/api/auth.api'
import { createComment, getComments, getRoomComments } from '@/api/comment.api'
import { createHotel, deleteHotel, getHotelDetail, getHotels } from '@/api/hotel.api'
import { cancelReservation, cancelReservationAsAdmin, createReservation, getMyReservations, getReservations } from '@/api/reservation.api'
import { addPropertyRoom, createRoom, createRoomProp, deleteRoom, getRoomProperties, getRooms } from '@/api/room.api'
import { changePassword, createUser, getMyProfile, getUsers, updateProfile } from '@/api/users.api'
import type { AdminDashboardStatsApiModel, CommentApiModel, HotelApiModel, HotelDetailApiModel, HotelDetailRoomApiModel, PropertyApiModel, ReservationApiModel, RoomListApiModel, UserProfileApiModel } from '@/types/api'
import { getEmailFromToken, getRoleFromToken, isTokenExpired } from '@/utils/auth'

type Page = 'home' | 'hotels' | 'rooms' | 'reservations' | 'admin' | 'detail' | 'hotel-detail' | 'profile' | 'login'

const pages: Page[] = ['home', 'hotels', 'rooms', 'reservations', 'admin', 'detail', 'hotel-detail', 'profile', 'login']

function parseRouteHash() {
  const [pagePart = 'home', idPart] = window.location.hash.replace('#', '').split('/')
  const page = pages.includes(pagePart as Page) ? (pagePart as Page) : 'home'
  const id = idPart ? Number(idPart) : null

  return {
    page,
    id: Number.isFinite(id) ? id : null,
  }
}

type HotelItem = {
  id: number
  name: string
  location: string
  image: string
  images: string[]
  rating: number
  reviews: number
  roomCount: number
  description: string
}

type Room = {
  id: number
  hotelId: number
  name: string
  image: string
  images: string[]
  rating: number
  description: string
  people: number
  price: number
  count: number
  tags: string[]
}

type RoomFilters = {
  hotelIds: number[]
  properties: string[]
  capacities: number[]
  priceRanges: string[]
}

type MobileFilterGroup = 'hotel' | 'properties' | 'capacities' | 'priceRanges'

const formatPrice = (price: number) => `${price.toLocaleString('tr-TR')} TL`
const formatDateInput = (date: Date) => date.toISOString().slice(0, 10)
const addDays = (date: Date, days: number) => {
  const nextDate = new Date(date)
  nextDate.setDate(nextDate.getDate() + days)
  return nextDate
}
const apiBaseUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:5252'
const hotelPlaceholderImage =
  'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1200&q=85'
const roomPlaceholderImage =
  'https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=1100&q=85'

type AdminMessage = {
  tone: 'success' | 'error' | 'info'
  text: string
}

type AdminTableRow = {
  id: string
  cells: string[]
  action?: ReactNode
}

function apiMessage(response: { message?: string; errors?: string[] }, fallback: string) {
  return response.errors?.[0] || response.message || fallback
}

function apiErrorMessage(error: unknown, fallback: string) {
  const maybeError = error as {
    response?: { status?: number; data?: { message?: string; errors?: string[] } }
    message?: string
  }

  if (maybeError.response?.status === 401) {
    return 'Oturum suresi doldu veya admin yetkisi bulunamadi. Lutfen tekrar giris yap.'
  }

  return maybeError.response?.data
    ? apiMessage(maybeError.response.data, fallback)
    : maybeError.message || fallback
}

function getAssetUrl(path?: string, fallback = hotelPlaceholderImage) {
  if (!path) {
    return fallback
  }

  if (path.startsWith('http')) {
    return path
  }

  const cleanPath = path.replace(/^\/+/, '')
  const assetPath = cleanPath.includes('/') ? cleanPath : `uploads/${cleanPath}`
  return `${apiBaseUrl}/${assetPath}`
}

function getAssetUrls(paths: string[] | undefined, fallback: string) {
  const urls = paths?.map((path) => getAssetUrl(path, fallback)).filter(Boolean) ?? []
  return urls.length > 0 ? urls : [fallback]
}

function mapHotelApiToHotelItem(hotel: HotelApiModel, roomsList: Room[] = []): HotelItem {
  const images = getAssetUrls(hotel.images, hotelPlaceholderImage)

  return {
    id: hotel.id,
    name: hotel.name,
    location: '',
    image: images[0],
    images,
    rating: Number(hotel.starPoint) || 0,
    reviews: 0,
    roomCount: roomsList.filter((room) => room.hotelId === hotel.id).length,
    description: hotel.description || '',
  }
}

function mapRoomApiToRoom(room: RoomListApiModel): Room {
  const images = getAssetUrls(room.imageUrls, roomPlaceholderImage)

  return {
    id: room.id,
    hotelId: room.hotelId,
    name: room.name,
    image: images[0],
    images,
    rating: Number(room.commentAverageStar || room.hotelStar || 0),
    description: room.description || '',
    people: Number(room.peopleCount) || 0,
    price: Number(room.dailyPrice) || 0,
    count: Number(room.count) || 0,
    tags: room.properties?.map((property) => property.name).filter(Boolean) ?? [],
  }
}

function App() {
  const [, setTick] = useState(0)
  const [hotelsList, setHotelsList] = useState<HotelItem[]>([])
  const [roomsList, setRoomsList] = useState<Room[]>([])
  const [selectedHotel, setSelectedHotel] = useState<HotelItem | null>(null)
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null)
  const [hotelsLoadedFromApi, setHotelsLoadedFromApi] = useState(false)
  const route = parseRouteHash()
  const currentPage = route.page
  const currentRouteId = route.id
  const go = (page: Page, id?: number) => window.history.pushState(null, '', id ? `#${page}/${id}` : `#${page}`)
  const currentToken = sessionStorage.getItem('lunastay_token')
  const hasValidToken = Boolean(currentToken && !isTokenExpired(currentToken))
  const currentRole = hasValidToken && currentToken ? getRoleFromToken(currentToken) : null
  const currentEmail = hasValidToken && currentToken
    ? getEmailFromToken(currentToken) || sessionStorage.getItem('lunastay_email')
    : null
  const isAdmin = currentRole?.toLowerCase() === 'admin'
  const setPage = (page: Page, hotelItem?: HotelItem, roomItem?: Room) => {
    if (page === 'rooms' && !hotelItem) {
      setSelectedHotel(null)
    } else if (hotelItem) {
      setSelectedHotel(hotelItem)
    }

    if (roomItem) {
      setSelectedRoom(roomItem)
    }
    const routeId =
      page === 'hotel-detail' || page === 'rooms'
        ? hotelItem?.id
        : page === 'detail'
          ? roomItem?.id
          : undefined

    go(page, routeId)
    setTick((tick) => tick + 1)
  }

  useEffect(() => {
    localStorage.removeItem('lunastay_role')
    localStorage.removeItem('lunastay_email')
    localStorage.removeItem('lunastay_token')
    const rerender = () => setTick((tick) => tick + 1)
    const clearExpiredAuth = () => {
      sessionStorage.removeItem('lunastay_role')
      sessionStorage.removeItem('lunastay_email')
      sessionStorage.removeItem('lunastay_token')
      go('login')
      setTick((tick) => tick + 1)
    }
    window.addEventListener('hashchange', rerender)
    window.addEventListener('lunastay-auth-expired', clearExpiredAuth)
    return () => {
      window.removeEventListener('hashchange', rerender)
      window.removeEventListener('lunastay-auth-expired', clearExpiredAuth)
    }
  }, [])

  const refreshContent = async () => {
    try {
      const [hotelsResponse, roomsResponse] = await Promise.all([getHotels(), getRooms()])
      const nextRooms = (roomsResponse.data ?? []).map(mapRoomApiToRoom)
      const nextHotels = (hotelsResponse.data ?? []).map((hotel) => mapHotelApiToHotelItem(hotel, nextRooms))

      setHotelsLoadedFromApi(Boolean(hotelsResponse.isSuccess))
      setRoomsList(nextRooms)
      setHotelsList(nextHotels)
      setSelectedHotel((currentHotel) => {
        if ((currentPage === 'hotel-detail' || currentPage === 'rooms') && currentRouteId) {
          return nextHotels.find((hotel) => hotel.id === currentRouteId) ?? null
        }

        if (currentPage === 'detail' && currentRouteId) {
          const routedRoom = nextRooms.find((room) => room.id === currentRouteId)
          return routedRoom ? nextHotels.find((hotel) => hotel.id === routedRoom.hotelId) ?? null : null
        }

        if (currentHotel && nextHotels.some((hotel) => hotel.id === currentHotel.id)) {
          return nextHotels.find((hotel) => hotel.id === currentHotel.id) ?? currentHotel
        }

        return null
      })
      setSelectedRoom((currentRoom) => {
        if (currentPage === 'detail' && currentRouteId) {
          return nextRooms.find((room) => room.id === currentRouteId) ?? null
        }

        if (currentRoom && nextRooms.some((room) => room.id === currentRoom.id)) {
          return nextRooms.find((room) => room.id === currentRoom.id) ?? currentRoom
        }

        return null
      })
    } catch {
      setHotelsLoadedFromApi(false)
      setRoomsList([])
      setHotelsList([])
      setSelectedHotel(null)
      setSelectedRoom(null)
    }
  }

  useEffect(() => {
    const timerId = window.setTimeout(() => {
      void refreshContent()
    }, 0)

    return () => window.clearTimeout(timerId)
  }, [])

  return (
    <div className="min-h-screen bg-[#fbfaf8] text-[#071735]">
      {currentPage === 'login' || (currentPage === 'admin' && !isAdmin) ? (
        <LoginPage onNavigate={setPage} />
      ) : (
        <>
          <Header
            onNavigate={setPage}
            active={currentPage}
            isAdmin={isAdmin}
            currentRole={currentRole}
            currentEmail={currentEmail}
          />
          {currentPage === 'home' && <HomePage onNavigate={setPage} hotelsList={hotelsList} />}
          {currentPage === 'hotels' && <HotelsPage onNavigate={setPage} hotelsList={hotelsList} />}
          {currentPage === 'rooms' && (
            <RoomsPage
              onNavigate={setPage}
              hotel={selectedHotel}
              hotelsList={hotelsList}
              roomsList={roomsList}
            />
          )}
          {currentPage === 'reservations' && <ReservationsPage onNavigate={setPage} hotel={selectedHotel} />}
          {currentPage === 'profile' && <ProfilePage />}
          {currentPage === 'admin' && (
            <AdminPage
              hotelsList={hotelsList}
              roomsList={roomsList}
              hotelsLoadedFromApi={hotelsLoadedFromApi}
              onContentChanged={refreshContent}
            />
          )}
          {currentPage === 'hotel-detail' && (
            <HotelDetailPage
              onNavigate={setPage}
              hotel={selectedHotel}
              roomsList={roomsList}
              routeHotelId={currentRouteId}
            />
          )}
          {currentPage === 'detail' && (
            <DetailPage
              onNavigate={setPage}
              hotel={selectedHotel}
              room={selectedRoom}
              routeRoomId={currentRouteId}
            />
          )}
          {currentPage !== 'detail' && <MobileNav onNavigate={setPage} active={currentPage} />}
        </>
      )}
    </div>
  )
}

function Header({
  onNavigate,
  active,
  isAdmin,
  currentRole,
  currentEmail,
}: {
  onNavigate: (page: Page) => void
  active: Page
  isAdmin: boolean
  currentRole: string | null
  currentEmail: string | null
}) {
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false)
  const nav = [
    ['Ana Sayfa', 'home'],
    ['Odalar', 'rooms'],
    ['Oteller', 'hotels'],
    ...(isAdmin ? ([['Admin Panel', 'admin']] as const) : []),
  ] as const

  return (
    <header className="sticky top-0 z-40 border-b border-[#eadfD2] bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-[86px] max-w-[1500px] items-center justify-between px-6 lg:px-16">
        <button className="flex items-center gap-3" onClick={() => onNavigate('home')}>
          <span className="grid h-12 w-12 place-items-center rounded-full bg-[#071735] text-white">
            <MoonStar className="h-8 w-8" />
          </span>
          <span className="font-serif text-3xl font-semibold tracking-normal xl:text-4xl">
            Luna<span className="text-[#b9824e]">Stay</span>
          </span>
        </button>

        <nav className="hidden items-center gap-5 text-[15px] font-medium xl:flex xl:gap-9">
          {nav.map(([label, page]) => (
            <button
              key={label}
              className={`border-b-2 py-8 ${
                active === page ? 'border-[#b9824e] text-[#b9824e]' : 'border-transparent'
              }`}
              onClick={() => onNavigate(page)}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="hidden items-center gap-5 lg:flex">
          {currentRole ? (
            <div className="relative">
              <button
                className="flex items-center gap-2 rounded border border-[#eadfD2] px-4 py-3"
                onClick={() => setIsProfileMenuOpen((isOpen) => !isOpen)}
              >
                <User className="h-5 w-5" />
                <span>
                  <b>{isAdmin ? 'Admin' : 'Profil'}</b>
                  <span className="block text-xs text-slate-500">{currentEmail}</span>
                </span>
                <ChevronDown className="h-4 w-4" />
              </button>
              {isProfileMenuOpen && (
                <div className="absolute right-0 top-[calc(100%+8px)] z-50 w-52 rounded-lg border border-[#eadfD2] bg-white p-2 shadow-xl shadow-slate-900/10">
                  <button
                    className="w-full rounded px-3 py-2 text-left text-sm font-semibold text-slate-600 hover:bg-slate-50"
                    onClick={() => {
                      setIsProfileMenuOpen(false)
                      onNavigate('profile')
                    }}
                  >
                    Profil Ayarlari
                  </button>
                  <button
                    className="w-full rounded px-3 py-2 text-left text-sm font-semibold text-slate-600 hover:bg-slate-50"
                    onClick={() => {
                      setIsProfileMenuOpen(false)
                      onNavigate(isAdmin ? 'admin' : 'reservations')
                    }}
                  >
                    {isAdmin ? 'Admin Panel' : 'Rezervasyonlarim'}
                  </button>
                  <button
                    className="w-full rounded px-3 py-2 text-left text-sm font-semibold text-red-600 hover:bg-red-50"
                    onClick={() => {
                      sessionStorage.removeItem('lunastay_role')
                      sessionStorage.removeItem('lunastay_email')
                      sessionStorage.removeItem('lunastay_token')
                      setIsProfileMenuOpen(false)
                      onNavigate('login')
                    }}
                  >
                    Cikis Yap
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button className="flex items-center gap-2" onClick={() => onNavigate('login')}>
              <User className="h-5 w-5" /> Giris Yap
            </button>
          )}
          <button
            className="rounded bg-[#071735] px-7 py-4 font-semibold text-white shadow-lg shadow-slate-900/15"
            onClick={() => onNavigate('reservations')}
          >
            Rezervasyonlarim
          </button>
        </div>

        <div className="relative lg:hidden">
          {currentRole ? (
            <>
              <button
                className="grid h-11 w-11 place-items-center rounded-full border border-[#eadfD2] bg-white"
                onClick={() => setIsProfileMenuOpen((isOpen) => !isOpen)}
                aria-label="Profil"
              >
                <User className="h-6 w-6" />
              </button>
              {isProfileMenuOpen && (
                <div className="absolute right-0 top-[calc(100%+8px)] z-50 w-56 rounded-lg border border-[#eadfD2] bg-white p-2 shadow-xl shadow-slate-900/10">
                  <div className="border-b border-[#eadfD2] px-3 py-2">
                    <b className="block text-sm">{isAdmin ? 'Admin' : 'Profil'}</b>
                    <span className="text-xs text-slate-500">{currentEmail}</span>
                  </div>
                  <button
                    className="mt-2 w-full rounded px-3 py-2 text-left text-sm font-semibold text-slate-600 hover:bg-slate-50"
                    onClick={() => {
                      setIsProfileMenuOpen(false)
                      onNavigate('profile')
                    }}
                  >
                    Profil Ayarlari
                  </button>
                  <button
                    className="w-full rounded px-3 py-2 text-left text-sm font-semibold text-slate-600 hover:bg-slate-50"
                    onClick={() => {
                      setIsProfileMenuOpen(false)
                      onNavigate(isAdmin ? 'admin' : 'reservations')
                    }}
                  >
                    {isAdmin ? 'Admin Panel' : 'Rezervasyonlarim'}
                  </button>
                  <button
                    className="w-full rounded px-3 py-2 text-left text-sm font-semibold text-red-600 hover:bg-red-50"
                    onClick={() => {
                      sessionStorage.removeItem('lunastay_role')
                      sessionStorage.removeItem('lunastay_email')
                      sessionStorage.removeItem('lunastay_token')
                      setIsProfileMenuOpen(false)
                      onNavigate('login')
                    }}
                  >
                    Cikis Yap
                  </button>
                </div>
              )}
            </>
          ) : (
            <button
              className="grid h-11 w-11 place-items-center rounded-full border border-[#eadfD2] bg-white"
              onClick={() => onNavigate('login')}
              aria-label="Giris Yap"
            >
              <User className="h-6 w-6" />
            </button>
          )}
        </div>
      </div>
    </header>
  )
}

function HomePage({
  onNavigate,
  hotelsList,
}: {
  onNavigate: (page: Page, hotelItem?: HotelItem) => void
  hotelsList: HotelItem[]
}) {
  return (
    <div className="page-transition">
      <section className="relative min-h-[390px] bg-[url('https://images.unsplash.com/photo-1578683010236-d716f9a3f461?auto=format&fit=crop&w=2200&q=85')] bg-cover bg-center">
        <div className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/30 to-transparent" />
        <div className="relative mx-auto max-w-[1500px] px-6 py-14 text-white lg:px-24">
          <h1 className="max-w-2xl font-serif text-4xl font-semibold leading-tight md:text-6xl">
            Konforu Kesfedin, Unutulmaz Anlar Biriktirin
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-8">
            LunaStay ile hayalinizdeki konaklama deneyimini yasayin. Size ozel odalar ve
            ayricalikli hizmetler.
          </p>
          <div className="mt-8 flex flex-wrap gap-6 text-sm">
            <Badge icon={ShieldCheck} label="En iyi Fiyat Garantisi" />
            <Badge icon={ShieldCheck} label="Ucretsiz Iptal" />
            <Badge icon={Utensils} label="7/24 Destek" />
          </div>
        </div>
      </section>

      <FeaturedHotels onNavigate={onNavigate} hotelsList={hotelsList} />
      <Footer />
    </div>
  )
}

function FeaturedHotels({
  onNavigate,
  hotelsList,
}: {
  onNavigate: (page: Page, hotelItem?: HotelItem) => void
  hotelsList: HotelItem[]
}) {
  return (
    <section className="mx-auto max-w-[1380px] px-5 py-10">
      <div className="mb-5 flex items-center justify-between">
        <h2 className="font-serif text-3xl font-semibold">One Cikan Oteller</h2>
        <button className="flex items-center gap-2 font-medium" onClick={() => onNavigate('hotels')}>
          Tum Otelleri Gor <ChevronRight className="h-5 w-5" />
        </button>
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        {hotelsList.map((hotelItem) => (
          <HotelCard key={hotelItem.id} hotel={hotelItem} onNavigate={onNavigate} />
        ))}
      </div>
      {hotelsList.length === 0 && <EmptySearchResult label="Otel kaydi bulunamadi" />}
    </section>
  )
}

function HotelCard({
  hotel: hotelItem,
  onNavigate,
}: {
  hotel: HotelItem
  onNavigate: (page: Page, hotelItem?: HotelItem) => void
}) {
  return (
    <article className="overflow-hidden rounded-lg border border-[#eadfD2] bg-white shadow-sm">
      <div className="relative h-56">
        <img src={hotelItem.image} alt={hotelItem.name} className="h-full w-full object-cover" />
        <span className="absolute left-4 top-4 rounded bg-white/95 px-3 py-2 text-sm font-semibold text-[#071735]">
          {hotelItem.roomCount} oda
        </span>
      </div>
      <div className="p-5">
        <h3 className="font-serif text-2xl font-semibold">{hotelItem.name}</h3>
        {hotelItem.location && (
          <p className="mt-1 flex items-center gap-2 text-slate-600">
            <MapPin className="h-4 w-4" /> {hotelItem.location}
          </p>
        )}
        <div className="mt-3 flex items-center gap-2 text-sm">
          <Star className="h-5 w-5 fill-[#e58a28] text-[#e58a28]" />
          <b className="text-[#e58a28]">{hotelItem.rating}</b>
          <span className="text-slate-500">({hotelItem.reviews} yorum)</span>
        </div>
        {hotelItem.description && (
          <p className="mt-3 min-h-12 text-sm leading-6 text-slate-600">{hotelItem.description}</p>
        )}
        <button
          className="mt-5 flex w-full items-center justify-center gap-2 rounded bg-[#071735] px-5 py-4 font-semibold text-white"
          onClick={() => onNavigate('hotel-detail', hotelItem)}
        >
          <Hotel className="h-5 w-5" /> Detaylari Gor
        </button>
      </div>
    </article>
  )
}

function HotelsPage({
  onNavigate,
  hotelsList,
}: {
  onNavigate: (page: Page, hotelItem?: HotelItem) => void
  hotelsList: HotelItem[]
}) {
  const [searchTerm, setSearchTerm] = useState('')
  const filteredHotels = hotelsList.filter((hotelItem) =>
    hotelItem.name.toLowerCase().includes(searchTerm.toLowerCase().trim()),
  )

  return (
    <main className="page-transition mx-auto max-w-[1500px] px-5 py-10 pb-28 lg:px-16">
      <div className="mb-8 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm text-slate-500">Ana Sayfa / Oteller</p>
          <h1 className="font-serif text-4xl font-semibold">LunaStay Otelleri</h1>
          <p className="mt-2 max-w-2xl text-slate-600">
            Once oteli sec, sonra o otele ait odalari inceleyip rezervasyon akisini baslat.
          </p>
        </div>
        <SearchInput
          label="Otel ara"
          value={searchTerm}
          onChange={setSearchTerm}
          placeholder="Otel ismine gore ara"
        />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        {filteredHotels.map((hotelItem) => (
          <HotelCard key={hotelItem.id} hotel={hotelItem} onNavigate={onNavigate} />
        ))}
      </div>
      {filteredHotels.length === 0 && <EmptySearchResult label="Otel bulunamadi" />}
    </main>
  )
}

function RoomsPage({
  onNavigate,
  hotel,
  hotelsList,
  roomsList,
}: {
  onNavigate: (page: Page, hotelItem?: HotelItem, roomItem?: Room) => void
  hotel: HotelItem | null
  hotelsList: HotelItem[]
  roomsList: Room[]
}) {
  const [searchTerm, setSearchTerm] = useState('')
  const [filters, setFilters] = useState<RoomFilters>({
    hotelIds: [],
    properties: [],
    capacities: [],
    priceRanges: [],
  })
  const [mobileFilterGroup, setMobileFilterGroup] = useState<MobileFilterGroup | null>(null)
  const showHotelFilter = !hotel
  const visibleHotels = hotel ? [hotel] : hotelsList
  const hotelRooms = hotel ? roomsList.filter((room) => room.hotelId === hotel.id) : roomsList
  const filteredRooms = hotelRooms.filter((room) =>
    room.name.toLowerCase().includes(searchTerm.toLowerCase().trim())
    && (!showHotelFilter || filters.hotelIds.length === 0 || filters.hotelIds.includes(room.hotelId))
    && (filters.properties.length === 0 || filters.properties.every((property) => room.tags.includes(property)))
    && (filters.capacities.length === 0 || filters.capacities.includes(room.people))
    && (filters.priceRanges.length === 0 || filters.priceRanges.some((range) => {
      if (range === '0-3000') return room.price <= 3000
      if (range === '3000-5000') return room.price > 3000 && room.price <= 5000
      return room.price > 5000
    })),
  )
  const activeFilterCount =
    (showHotelFilter ? filters.hotelIds.length : 0)
    + filters.properties.length
    + filters.capacities.length
    + filters.priceRanges.length

  return (
    <>
    <main className="page-transition mx-auto max-w-[1500px] px-5 py-8 pb-28 lg:px-16">
      <MobileRoomsHeader
        onNavigate={onNavigate}
        hotel={hotel}
        showHotelFilter={showHotelFilter}
        activeFilterCount={activeFilterCount}
        onOpenFilter={(group) => setMobileFilterGroup((currentGroup) => currentGroup === group ? null : group)}
      />
      {mobileFilterGroup && (
        <MobileFilterSheet
          activeGroup={mobileFilterGroup}
          filters={filters}
          hotelsList={visibleHotels}
          roomsList={hotelRooms}
          showHotelFilter={showHotelFilter}
          onChange={setFilters}
          onClose={() => setMobileFilterGroup(null)}
        />
      )}
      <div className="mb-6 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm text-slate-500">Ana Sayfa / Oteller / Odalar</p>
          <h1 className="font-serif text-4xl font-semibold">{hotel ? `${hotel.name} odalari` : 'Tum Odalar'}</h1>
          <p className="mt-1 text-slate-600">
            {filteredRooms.length} / {hotelRooms.length} oda gosteriliyor
          </p>
        </div>
        <SearchInput
          label="Oda ara"
          value={searchTerm}
          onChange={setSearchTerm}
          placeholder="Oda ismine gore ara"
        />
      </div>
      <div className="grid items-start gap-7 lg:grid-cols-[280px_1fr]">
        <FilterSidebar
          filters={filters}
          hotelsList={visibleHotels}
          roomsList={hotelRooms}
          activeFilterCount={activeFilterCount}
          showHotelFilter={showHotelFilter}
          onChange={setFilters}
        />
        <div className="grid auto-rows-max content-start gap-5">
          {filteredRooms.map((room) => (
            <RoomListItem
              key={room.id}
              room={room}
              primaryAction="Detaylari Incele"
              onNavigate={onNavigate}
              hotel={hotel ?? undefined}
            />
          ))}
          {filteredRooms.length === 0 && <EmptySearchResult label="Oda kaydi bulunamadi" />}
        </div>
      </div>
    </main>
    </>
  )
}

function SearchInput({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder: string
}) {
  return (
    <label className="w-full max-w-md">
      <span className="mb-2 block text-sm font-semibold text-slate-600">{label}</span>
      <span className="flex h-14 items-center gap-3 rounded-lg border border-[#eadfD2] bg-white px-4 shadow-sm">
        <Search className="h-5 w-5 text-slate-500" />
        <input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          className="min-w-0 flex-1 bg-transparent outline-none"
        />
      </span>
    </label>
  )
}

function EmptySearchResult({ label }: { label: string }) {
  return (
    <div className="rounded-lg border border-dashed border-[#eadfD2] bg-white p-8 text-center text-slate-600">
      {label}
    </div>
  )
}

function MobileRoomsHeader({
  onNavigate,
  hotel,
  showHotelFilter,
  activeFilterCount,
  onOpenFilter,
}: {
  onNavigate: (page: Page) => void
  hotel: HotelItem | null
  showHotelFilter: boolean
  activeFilterCount: number
  onOpenFilter: (group: MobileFilterGroup) => void
}) {
  const mobileFilters: Array<{ label: string; group: MobileFilterGroup }> = showHotelFilter
    ? [
        { label: 'Otel', group: 'hotel' },
        { label: 'Ozellik', group: 'properties' },
        { label: 'Kapasite', group: 'capacities' },
        { label: 'Fiyat', group: 'priceRanges' },
      ]
    : [
        { label: 'Ozellik', group: 'properties' },
        { label: 'Kapasite', group: 'capacities' },
        { label: 'Fiyat', group: 'priceRanges' },
      ]

  return (
    <div className="mb-7 lg:hidden">
      <div className="mb-6 flex items-center justify-between">
        <button onClick={() => onNavigate('home')}>
          <ArrowLeft className="h-8 w-8" />
        </button>
        <h1 className="font-serif text-3xl font-semibold">Otel Odalari</h1>
        <Map className="h-8 w-8" />
      </div>
      <div className="rounded-lg border bg-white p-4 shadow-sm">
        <div className="grid grid-cols-3 divide-x text-sm">
          <span>{hotel?.name ?? 'Tum oteller'}</span>
          <span className="px-3">Filtre</span>
          <span className="px-3">Odalar</span>
        </div>
      </div>
      <div className="mt-5 flex gap-3 overflow-x-auto pb-1">
        {mobileFilters.map((item) => (
          <button
            key={item.group}
            className="flex shrink-0 items-center gap-2 rounded-full border px-6 py-3"
            onClick={() => onOpenFilter(item.group)}
            type="button"
          >
            {item.group === 'hotel' && <SlidersHorizontal className="h-5 w-5" />} {item.label}
            <ChevronDown className="h-4 w-4" />
          </button>
        ))}
        {activeFilterCount > 0 && (
          <span className="flex shrink-0 items-center rounded-full bg-[#071735] px-4 py-3 text-sm font-semibold text-white">
            {activeFilterCount} secili
          </span>
        )}
      </div>
    </div>
  )
}

function MobileFilterSheet({
  activeGroup,
  filters,
  hotelsList,
  roomsList,
  showHotelFilter,
  onChange,
  onClose,
}: {
  activeGroup: MobileFilterGroup
  filters: RoomFilters
  hotelsList: HotelItem[]
  roomsList: Room[]
  showHotelFilter: boolean
  onChange: (filters: RoomFilters) => void
  onClose: () => void
}) {
  const propertyOptions = Array.from(new Set(roomsList.flatMap((room) => room.tags))).filter(Boolean)
  const capacityOptions = Array.from(new Set(roomsList.map((room) => room.people))).filter(Boolean)
  const priceOptions = [
    ['0-3000', '0 - 3.000 TL'],
    ['3000-5000', '3.000 - 5.000 TL'],
    ['5000+', '5.000 TL+'],
  ] as const

  const groupLabels: Record<MobileFilterGroup, string> = {
    hotel: 'Otel',
    properties: 'Oda Ozellikleri',
    capacities: 'Kapasite',
    priceRanges: 'Fiyat Araligi',
  }

  const toggleNumberFilter = (key: 'hotelIds' | 'capacities', value: number) => {
    const currentValues = filters[key]
    onChange({
      ...filters,
      [key]: currentValues.includes(value)
        ? currentValues.filter((item) => item !== value)
        : [...currentValues, value],
    })
  }

  const toggleStringFilter = (key: 'properties' | 'priceRanges', value: string) => {
    const currentValues = filters[key]
    onChange({
      ...filters,
      [key]: currentValues.includes(value)
        ? currentValues.filter((item) => item !== value)
        : [...currentValues, value],
    })
  }

  const clearGroup = (key: keyof RoomFilters) => {
    onChange({ ...filters, [key]: [] })
  }

  const renderOptions = () => {
    if (activeGroup === 'hotel') {
      if (!showHotelFilter) {
        return <p className="text-sm text-slate-500">Bu sayfada otel zaten secili.</p>
      }

      return (
        <div className="grid gap-3">
          <MobileFilterOption label="Tumu" checked={filters.hotelIds.length === 0} onChange={() => clearGroup('hotelIds')} />
          {hotelsList.map((hotelItem) => (
            <MobileFilterOption
              key={hotelItem.id}
              label={hotelItem.name}
              checked={filters.hotelIds.includes(hotelItem.id)}
              onChange={() => toggleNumberFilter('hotelIds', hotelItem.id)}
            />
          ))}
        </div>
      )
    }

    if (activeGroup === 'properties') {
      return (
        <div className="grid gap-3">
          <MobileFilterOption label="Tumu" checked={filters.properties.length === 0} onChange={() => clearGroup('properties')} />
          {propertyOptions.map((option) => (
            <MobileFilterOption
              key={option}
              label={option}
              checked={filters.properties.includes(option)}
              onChange={() => toggleStringFilter('properties', option)}
            />
          ))}
          {propertyOptions.length === 0 && <p className="text-sm text-slate-500">Ozellik bulunamadi.</p>}
        </div>
      )
    }

    if (activeGroup === 'capacities') {
      return (
        <div className="grid gap-3">
          <MobileFilterOption label="Tumu" checked={filters.capacities.length === 0} onChange={() => clearGroup('capacities')} />
          {capacityOptions.map((capacity) => (
            <MobileFilterOption
              key={capacity}
              label={`${capacity} Kisi`}
              checked={filters.capacities.includes(capacity)}
              onChange={() => toggleNumberFilter('capacities', capacity)}
            />
          ))}
        </div>
      )
    }

    return (
      <div className="grid gap-3">
        <MobileFilterOption label="Tumu" checked={filters.priceRanges.length === 0} onChange={() => clearGroup('priceRanges')} />
        {priceOptions.map(([value, label]) => (
          <MobileFilterOption
            key={value}
            label={label}
            checked={filters.priceRanges.includes(value)}
            onChange={() => toggleStringFilter('priceRanges', value)}
          />
        ))}
      </div>
    )
  }

  return (
    <section className="mb-6 rounded-lg border border-[#eadfD2] bg-white p-5 shadow-sm lg:hidden">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <p className="text-sm text-slate-500">Filtrele</p>
          <h2 className="font-serif text-3xl font-semibold">{groupLabels[activeGroup]}</h2>
        </div>
        <button className="rounded border border-[#eadfD2] px-4 py-2 font-semibold" onClick={onClose} type="button">
          Kapat
        </button>
      </div>
      {renderOptions()}
      <div className="mt-6 grid grid-cols-2 gap-3 bg-white pt-4">
        <button
          className="rounded border border-[#c69a72] px-5 py-4 font-semibold text-[#9b673a]"
          onClick={() => clearGroup(activeGroup === 'hotel' ? 'hotelIds' : activeGroup)}
          type="button"
        >
          Temizle
        </button>
        <button className="rounded bg-[#071735] px-5 py-4 font-semibold text-white" onClick={onClose} type="button">
          Uygula
        </button>
      </div>
    </section>
  )
}

function MobileFilterOption({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: () => void
}) {
  return (
    <label className="flex min-h-14 items-center justify-between rounded-lg border border-[#eadfD2] bg-[#fbfaf8] px-4 py-3 text-sm font-semibold text-slate-700">
      <span>{label}</span>
      <input className="h-5 w-5 accent-[#071735]" type="checkbox" checked={checked} onChange={onChange} />
    </label>
  )
}

function FilterSidebar({
  filters,
  hotelsList,
  roomsList,
  activeFilterCount,
  showHotelFilter,
  onChange,
}: {
  filters: RoomFilters
  hotelsList: HotelItem[]
  roomsList: Room[]
  activeFilterCount: number
  showHotelFilter: boolean
  onChange: (filters: RoomFilters) => void
}) {
  const propertyOptions = Array.from(new Set(roomsList.flatMap((room) => room.tags))).filter(Boolean)
  const capacityOptions = Array.from(new Set(roomsList.map((room) => `${room.people} Kisi`))).filter(Boolean)
  const toggleNumberFilter = (key: 'hotelIds' | 'capacities', value: number) => {
    const currentValues = filters[key]
    onChange({
      ...filters,
      [key]: currentValues.includes(value)
        ? currentValues.filter((item) => item !== value)
        : [...currentValues, value],
    })
  }

  const toggleStringFilter = (key: 'properties' | 'priceRanges', value: string) => {
    const currentValues = filters[key]
    onChange({
      ...filters,
      [key]: currentValues.includes(value)
        ? currentValues.filter((item) => item !== value)
        : [...currentValues, value],
    })
  }

  const clearGroup = (key: keyof RoomFilters) => {
    onChange({ ...filters, [key]: [] })
  }

  return (
    <aside className="hidden rounded-lg border border-[#eadfD2] bg-white p-5 lg:block">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm font-bold uppercase">Filtreler</span>
        <button
          className="text-sm font-semibold text-[#9b673a] disabled:text-slate-300"
          onClick={() => onChange({ hotelIds: [], properties: [], capacities: [], priceRanges: [] })}
          disabled={activeFilterCount === 0}
        >
          Temizle
        </button>
      </div>

      {showHotelFilter && (
        <div className="border-b py-5">
          <div className="mb-4 flex items-center justify-between text-sm font-bold uppercase">
            Otel <ChevronDown className="h-4 w-4" />
          </div>
          <div className="space-y-3 text-sm text-slate-600">
            <label className="flex gap-2">
              <input
                type="checkbox"
                checked={filters.hotelIds.length === 0}
                onChange={() => clearGroup('hotelIds')}
              /> Tumu
            </label>
            {hotelsList.map((hotelItem) => (
              <label key={hotelItem.id} className="flex gap-2">
                <input
                  type="checkbox"
                  checked={filters.hotelIds.includes(hotelItem.id)}
                  onChange={() => toggleNumberFilter('hotelIds', hotelItem.id)}
                /> {hotelItem.name}
              </label>
            ))}
          </div>
        </div>
      )}

      <div className="border-b py-5">
        <div className="mb-4 flex items-center justify-between text-sm font-bold uppercase">
          Oda Ozellikleri <ChevronDown className="h-4 w-4" />
        </div>
        <div className="space-y-3 text-sm text-slate-600">
          <label className="flex gap-2">
            <input
              type="checkbox"
              checked={filters.properties.length === 0}
              onChange={() => clearGroup('properties')}
            /> Tumu
          </label>
          {propertyOptions.map((option) => (
            <label key={option} className="flex gap-2">
              <input
                type="checkbox"
                checked={filters.properties.includes(option)}
                onChange={() => toggleStringFilter('properties', option)}
              /> {option}
            </label>
          ))}
          {propertyOptions.length === 0 && <p className="text-xs text-slate-400">Ozellik bulunamadi</p>}
        </div>
      </div>

      <div className="border-b py-5">
        <div className="mb-4 flex items-center justify-between text-sm font-bold uppercase">
          Kapasite <ChevronDown className="h-4 w-4" />
        </div>
        <div className="space-y-3 text-sm text-slate-600">
          <label className="flex gap-2">
            <input
              type="checkbox"
              checked={filters.capacities.length === 0}
              onChange={() => clearGroup('capacities')}
            /> Tumu
          </label>
          {capacityOptions.map((option) => {
            const capacity = Number(option.split(' ')[0])
            return (
              <label key={option} className="flex gap-2">
                <input
                  type="checkbox"
                  checked={filters.capacities.includes(capacity)}
                  onChange={() => toggleNumberFilter('capacities', capacity)}
                /> {option}
              </label>
            )
          })}
        </div>
      </div>

      <div className="py-5">
        <div className="mb-4 flex items-center justify-between text-sm font-bold uppercase">
          Fiyat Araligi <ChevronDown className="h-4 w-4" />
        </div>
        <div className="space-y-3 text-sm text-slate-600">
          <label className="flex gap-2">
            <input
              type="checkbox"
              checked={filters.priceRanges.length === 0}
              onChange={() => clearGroup('priceRanges')}
            /> Tumu
          </label>
          {[
            ['0-3000', '0 - 3.000 TL'],
            ['3000-5000', '3.000 - 5.000 TL'],
            ['5000+', '5.000 TL+'],
          ].map(([value, label]) => (
            <label key={value} className="flex gap-2">
              <input
                type="checkbox"
                checked={filters.priceRanges.includes(value)}
                onChange={() => toggleStringFilter('priceRanges', value)}
              /> {label}
            </label>
          ))}
        </div>
      </div>
    </aside>
  )
}

function RoomListItem({
  room,
  primaryAction,
  onNavigate,
  hotel,
}: {
  room: Room
  primaryAction: string
  onNavigate: (page: Page, hotelItem?: HotelItem, roomItem?: Room) => void
  hotel?: HotelItem
}) {
  return (
    <article className="grid self-start overflow-hidden rounded-lg border border-[#eadfD2] bg-white shadow-sm md:grid-cols-[280px_1fr] lg:grid-cols-[320px_minmax(0,1fr)_230px]">
      <div className="relative h-64 md:h-72 lg:h-72">
        <img src={room.image} alt={room.name} className="h-full w-full object-cover" />
        <Heart className="absolute right-4 top-4 h-9 w-9 text-white drop-shadow" />
      </div>
      <div className="p-6">
        <h2 className="font-serif text-2xl font-semibold lg:text-3xl">{room.name}</h2>
        {room.description && <p className="mt-2 text-lg text-slate-600">{room.description}</p>}
        <Rating room={room} />
        <div className="mt-5 flex flex-wrap gap-3">
          {room.tags.map((tag) => (
            <span key={tag} className="rounded border px-3 py-2 text-sm text-slate-600">{tag}</span>
          ))}
        </div>
      </div>
      <div className="flex flex-col justify-center border-t p-6 md:col-span-2 lg:col-span-1 lg:border-l lg:border-t-0">
        <p className="text-sm text-slate-500">Gecelik fiyat</p>
        <p className="mt-1 text-3xl font-extrabold tracking-normal text-[#071735]">
          {formatPrice(room.price)} <span className="align-baseline text-sm font-semibold text-slate-500">/ gece</span>
        </p>
        <button
          className="mt-5 rounded bg-[#071735] px-5 py-4 font-semibold text-white"
          onClick={() => onNavigate('detail', hotel, room)}
        >
          {primaryAction}
        </button>
      </div>
    </article>
  )
}

function AdminPage({
  hotelsList,
  roomsList,
  hotelsLoadedFromApi,
  onContentChanged,
}: {
  hotelsList: HotelItem[]
  roomsList: Room[]
  hotelsLoadedFromApi: boolean
  onContentChanged: () => Promise<void>
}) {
  const [activeTab, setActiveTab] = useState('hotels')
  const [stats, setStats] = useState<AdminDashboardStatsApiModel | null>(null)
  const tabs = [
    { id: 'hotels', label: 'Oteller', icon: Building2 },
    { id: 'rooms', label: 'Odalar', icon: BedDouble },
    { id: 'reservations', label: 'Rezervasyonlar', icon: ClipboardList },
    { id: 'comments', label: 'Yorumlar', icon: MessageSquare },
    { id: 'users', label: 'Kullanicilar', icon: Users },
  ]

  useEffect(() => {
    getDashboardStats()
      .then((response) => {
        if (response.isSuccess) {
          setStats(response.data)
        }
      })
      .catch(() => setStats(null))
  }, [hotelsList.length, roomsList.length])

  return (
    <main className="page-transition mx-auto max-w-[1500px] px-5 py-8 pb-28 lg:px-16">
      <div className="mb-8 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm text-slate-500">Admin / Panel</p>
          <h1 className="mt-2 font-serif text-4xl font-semibold">Admin Panel</h1>
          <p className="mt-2 max-w-3xl text-slate-600">
            Otel, oda, rezervasyon, yorum ve kullanici islemleri icin yonetim arayuzu.
            Oturum tokeni islemlerden once otomatik olarak Authorization headerina eklenir.
          </p>
        </div>
        <span className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold ${
          hotelsLoadedFromApi
            ? 'border-green-200 bg-green-50 text-green-700'
            : 'border-amber-200 bg-amber-50 text-amber-700'
        }`}>
          <Settings className="h-4 w-4" /> {hotelsLoadedFromApi ? 'API verisi aktif' : 'API verisi bekleniyor'}
        </span>
      </div>

      <div className="mb-6 grid gap-4 md:grid-cols-5">
        <AdminMetric label="Otel" value={stats?.otelSayisi ?? (hotelsLoadedFromApi ? hotelsList.length : '-')} />
        <AdminMetric label="Oda" value={stats?.odaSayisi ?? roomsList.length} />
        <AdminMetric label="Rezervasyon" value={stats?.rezervasyonSayisi ?? '-'} />
        <AdminMetric label="Yorum" value={stats?.yorumSayisi ?? '-'} />
        <AdminMetric label="Kullanici" value={stats?.kullaniciSayisi ?? '-'} />
      </div>

      <div className="grid gap-7 lg:grid-cols-[250px_1fr]">
        <aside className="rounded-lg border border-[#eadfD2] bg-white p-3 shadow-sm">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={`mb-2 flex w-full items-center gap-3 rounded px-4 py-3 text-left font-semibold ${
                activeTab === id ? 'bg-[#071735] text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
              onClick={() => setActiveTab(id)}
            >
              <Icon className="h-5 w-5" /> {label}
            </button>
          ))}
        </aside>

        <section className="rounded-lg border border-[#eadfD2] bg-white p-5 shadow-sm">
          {activeTab === 'hotels' && (
            <AdminHotels
              hotelsList={hotelsList}
              hotelsLoadedFromApi={hotelsLoadedFromApi}
              onHotelsChanged={onContentChanged}
            />
          )}
          {activeTab === 'rooms' && <AdminRooms hotelsList={hotelsList} roomsList={roomsList} onRoomsChanged={onContentChanged} />}
          {activeTab === 'reservations' && <AdminReservations />}
          {activeTab === 'comments' && <AdminComments />}
          {activeTab === 'users' && <AdminUsers />}
        </section>
      </div>
    </main>
  )
}

function AdminMetric({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border border-[#eadfD2] bg-white p-5 shadow-sm">
      <p className="text-sm font-semibold text-slate-500">{label}</p>
      <p className="mt-2 font-serif text-4xl font-bold">{value}</p>
    </div>
  )
}

function AdminHotels({
  hotelsList,
  hotelsLoadedFromApi,
  onHotelsChanged,
}: {
  hotelsList: HotelItem[]
  hotelsLoadedFromApi: boolean
  onHotelsChanged: () => Promise<void>
}) {
  const [name, setName] = useState('')
  const [starPoint, setStarPoint] = useState('5')
  const [description, setDescription] = useState('')
  const [images, setImages] = useState<File[]>([])
  const [imageInputKey, setImageInputKey] = useState(0)
  const [message, setMessage] = useState<AdminMessage | null>(null)
  const [busy, setBusy] = useState(false)

  const handleCreate = async () => {
    const parsedStarPoint = Number(starPoint)

    if (!name.trim() || !description.trim()) {
      setMessage({ tone: 'error', text: 'Otel adi ve aciklama bos birakilamaz.' })
      return
    }

    if (!Number.isFinite(parsedStarPoint) || parsedStarPoint < 1 || parsedStarPoint > 5) {
      setMessage({ tone: 'error', text: 'Yildiz puani 1 ile 5 arasinda olmalidir.' })
      return
    }

    setBusy(true)
    setMessage(null)

    try {
      const response = await createHotel({
        name: name.trim(),
        description: description.trim(),
        starPoint: parsedStarPoint,
        images,
      })
      setMessage({ tone: response.isSuccess ? 'success' : 'error', text: apiMessage(response, 'Otel kaydedildi.') })

      if (response.isSuccess) {
        setName('')
        setStarPoint('5')
        setDescription('')
        setImages([])
        setImageInputKey((key) => key + 1)
        await onHotelsChanged()
      }
    } catch (error) {
      setMessage({ tone: 'error', text: apiErrorMessage(error, 'Otel kaydedilirken backend hatasi olustu.') })
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async (id: number) => {
    setBusy(true)
    setMessage(null)

    try {
      const response = await deleteHotel(id)
      setMessage({ tone: response.isSuccess ? 'success' : 'error', text: apiMessage(response, 'Otel silindi.') })
      await onHotelsChanged()
    } catch (error) {
      setMessage({ tone: 'error', text: apiErrorMessage(error, 'Otel silinirken backend hatasi olustu.') })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <AdminSectionHeader
        title="Otel Yonetimi"
        endpoint="/api/Hotel/createhotel, /api/Hotel/getall, /api/Hotel/deleteHotel/{id}"
      />
      <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr]">
        <form
          className="rounded-lg border border-[#eadfD2] bg-[#fbfaf8] p-5"
          onSubmit={(event) => {
            event.preventDefault()
            void handleCreate()
          }}
        >
          <h3 className="font-serif text-2xl font-semibold">Yeni Otel Ekle</h3>
          <div className="mt-4 grid gap-3">
            <AdminTextInput label="Otel adi" value={name} onChange={setName} />
            <AdminTextInput label="Yildiz puani" value={starPoint} onChange={setStarPoint} type="number" />
            <AdminTextarea label="Aciklama" value={description} onChange={setDescription} />
            <label>
              <span className="mb-1 block text-sm font-semibold text-slate-600">Otel resimleri</span>
              <input
                key={imageInputKey}
                className="block h-12 w-full cursor-pointer rounded border border-[#eadfD2] bg-white px-3 py-2 text-sm outline-none file:mr-3 file:cursor-pointer file:rounded file:border-0 file:bg-[#071735] file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white"
                type="file"
                accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                multiple
                onChange={(event) => setImages(Array.from(event.target.files ?? []))}
              />
            </label>
          </div>
          <AdminMessageBox message={message} />
          <button
            type="submit"
            className="mt-5 rounded bg-[#071735] px-5 py-3 font-semibold text-white disabled:opacity-60"
            disabled={busy}
          >
            {busy ? 'Isleniyor...' : 'Otel Kaydet'}
          </button>
        </form>
        <AdminTable
          headers={['Otel', 'Lokasyon', 'Puan', 'Oda']}
          rows={hotelsList.map((hotelItem) => [
            String(hotelItem.id),
            [hotelItem.name, hotelItem.location, String(hotelItem.rating), String(hotelItem.roomCount)],
            hotelsLoadedFromApi ? (
              <button
                className="rounded border border-red-200 px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60"
                onClick={() => handleDelete(hotelItem.id)}
                disabled={busy}
              >
                Sil
              </button>
            ) : (
              <span className="text-xs font-semibold text-slate-400">API verisi bekleniyor</span>
            ),
          ]).map(([id, cells, action]) => ({ id, cells, action } as AdminTableRow))}
        />
      </div>
    </div>
  )
}

function AdminRooms({
  hotelsList,
  roomsList,
  onRoomsChanged,
}: {
  hotelsList: HotelItem[]
  roomsList: Room[]
  onRoomsChanged: () => Promise<void>
}) {
  const [hotelId, setHotelId] = useState(String(hotelsList[0]?.id ?? ''))
  const [name, setName] = useState('')
  const [dailyPrice, setDailyPrice] = useState('')
  const [peopleCount, setPeopleCount] = useState('2')
  const [count, setCount] = useState('1')
  const [description, setDescription] = useState('')
  const [images, setImages] = useState<File[]>([])
  const [propertyName, setPropertyName] = useState('')
  const [propertyRoomId, setPropertyRoomId] = useState('')
  const [propertyId, setPropertyId] = useState('')
  const [properties, setProperties] = useState<PropertyApiModel[]>([])
  const [deleteRoomId, setDeleteRoomId] = useState('')
  const [message, setMessage] = useState<AdminMessage | null>(null)
  const [busy, setBusy] = useState(false)

  const refreshProperties = async () => {
    try {
      const response = await getRoomProperties()
      if (response.isSuccess) {
        setProperties(response.data ?? [])
      }
    } catch {
      setProperties([])
    }
  }

  useEffect(() => {
    void refreshProperties()
  }, [])

  const handleCreateRoom = async () => {
    setBusy(true)
    setMessage(null)

    try {
      const response = await createRoom({
        hotelId: Number(hotelId),
        name,
        dailyPrice: Number(dailyPrice),
        peopleCount: Number(peopleCount),
        count: Number(count),
        description,
        images,
      })
      setMessage({ tone: response.isSuccess ? 'success' : 'error', text: apiMessage(response, 'Oda kaydi tamamlandi.') })

      if (response.isSuccess) {
        setName('')
        setDailyPrice('')
        setDescription('')
        setImages([])
        await onRoomsChanged()
      }
    } catch (error) {
      setMessage({ tone: 'error', text: apiErrorMessage(error, 'Oda eklenirken backend hatasi olustu.') })
    } finally {
      setBusy(false)
    }
  }

  const handleCreateProperty = async () => {
    setBusy(true)
    setMessage(null)

    try {
      const response = await createRoomProp({ name: propertyName })
      setMessage({ tone: response.isSuccess ? 'success' : 'error', text: apiMessage(response, 'Oda ozelligi kaydedildi.') })
      if (response.isSuccess) {
        setPropertyName('')
        await refreshProperties()
      }
    } catch (error) {
      setMessage({ tone: 'error', text: apiErrorMessage(error, 'Oda ozelligi eklenirken backend hatasi olustu.') })
    } finally {
      setBusy(false)
    }
  }

  const handleAddPropertyRoom = async () => {
    if (!propertyRoomId || !propertyId) {
      setMessage({ tone: 'error', text: 'Once oda ve ozellik secmelisin.' })
      return
    }

    setBusy(true)
    setMessage(null)

    try {
      const response = await addPropertyRoom({
        roomId: Number(propertyRoomId),
        propertyId: Number(propertyId),
      })
      setMessage({ tone: response.isSuccess ? 'success' : 'error', text: apiMessage(response, 'Ozellik odaya baglandi.') })
      if (response.isSuccess) {
        await onRoomsChanged()
      }
    } catch (error) {
      setMessage({ tone: 'error', text: apiErrorMessage(error, 'Ozellik odaya baglanirken backend hatasi olustu.') })
    } finally {
      setBusy(false)
    }
  }

  const handleDeleteRoom = async () => {
    setBusy(true)
    setMessage(null)

    try {
      const response = await deleteRoom(Number(deleteRoomId))
      setMessage({ tone: response.isSuccess ? 'success' : 'error', text: apiMessage(response, 'Oda silindi.') })
      if (response.isSuccess) {
        setDeleteRoomId('')
        await onRoomsChanged()
      }
    } catch (error) {
      setMessage({ tone: 'error', text: apiErrorMessage(error, 'Oda silinirken backend hatasi olustu.') })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <AdminSectionHeader
        title="Oda Yonetimi"
        endpoint="/api/Room/createroom, /api/Room/createroomprop, /api/Room/add-property-room, /api/Room/deleteRoom/{id}, /api/Room/detail/{id}"
      />
      <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr]">
        <div className="grid gap-5">
          <form className="rounded-lg border border-[#eadfD2] bg-[#fbfaf8] p-5" onSubmit={(event) => event.preventDefault()}>
            <h3 className="font-serif text-2xl font-semibold">Yeni Oda Ekle</h3>
            <div className="mt-4 grid gap-3">
              <label>
                <span className="mb-1 block text-sm font-semibold text-slate-600">Otel sec</span>
                <select
                  className="h-12 w-full rounded border border-[#eadfD2] bg-white px-3 outline-none"
                  value={hotelId}
                  onChange={(event) => setHotelId(event.target.value)}
                >
                  {hotelsList.map((hotelItem) => (
                    <option key={hotelItem.id} value={hotelItem.id}>{hotelItem.name}</option>
                  ))}
                </select>
              </label>
              <AdminTextInput label="Oda adi" value={name} onChange={setName} />
              <AdminTextInput label="Gunluk fiyat" value={dailyPrice} onChange={setDailyPrice} type="number" />
              <AdminTextInput label="Kisi sayisi" value={peopleCount} onChange={setPeopleCount} type="number" />
              <AdminTextInput label="Stok adedi" value={count} onChange={setCount} type="number" />
              <AdminTextarea label="Aciklama" value={description} onChange={setDescription} />
              <label>
                <span className="mb-1 block text-sm font-semibold text-slate-600">Oda gorselleri</span>
                <input
                  className="w-full rounded border border-[#eadfD2] bg-white px-3 py-3 outline-none"
                  type="file"
                  multiple
                  onChange={(event) => setImages(Array.from(event.target.files ?? []))}
                />
              </label>
            </div>
            <AdminMessageBox message={message} />
            <button
              type="button"
              className="mt-5 rounded bg-[#071735] px-5 py-3 font-semibold text-white disabled:opacity-60"
              onClick={handleCreateRoom}
              disabled={busy}
            >
              {busy ? 'Isleniyor...' : 'Oda Kaydet'}
            </button>
          </form>
          <form className="rounded-lg border border-[#eadfD2] bg-[#fbfaf8] p-5" onSubmit={(event) => event.preventDefault()}>
            <h3 className="font-serif text-2xl font-semibold">Oda Ozelligi</h3>
            <div className="mt-4 grid gap-3">
              <AdminTextInput label="Yeni ozellik adi" value={propertyName} onChange={setPropertyName} />
              <button
                type="button"
                className="rounded bg-[#071735] px-5 py-3 font-semibold text-white disabled:opacity-60"
                onClick={handleCreateProperty}
                disabled={busy}
              >
                Ozellik Kaydet
              </button>
              <label>
                <span className="mb-1 block text-sm font-semibold text-slate-600">Oda sec</span>
                <select
                  className="h-12 w-full rounded border border-[#eadfD2] bg-white px-3 outline-none"
                  value={propertyRoomId}
                  onChange={(event) => setPropertyRoomId(event.target.value)}
                >
                  <option value="">Oda sec</option>
                  {roomsList.map((roomItem) => {
                    const hotelName = hotelsList.find((hotelItem) => hotelItem.id === roomItem.hotelId)?.name

                    return (
                      <option key={roomItem.id} value={roomItem.id}>
                        {roomItem.name}{hotelName ? ` - ${hotelName}` : ''}
                      </option>
                    )
                  })}
                </select>
              </label>
              <label>
                <span className="mb-1 block text-sm font-semibold text-slate-600">Ozellik sec</span>
                <select
                  className="h-12 w-full rounded border border-[#eadfD2] bg-white px-3 outline-none"
                  value={propertyId}
                  onChange={(event) => setPropertyId(event.target.value)}
                >
                  <option value="">Ozellik sec</option>
                  {properties.map((property) => (
                    <option key={property.id} value={property.id}>
                      {property.name}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="rounded border border-[#c69a72] px-5 py-3 font-semibold text-[#9b673a] disabled:opacity-60"
                onClick={handleAddPropertyRoom}
                disabled={busy || roomsList.length === 0 || properties.length === 0}
              >
                Ozelligi Odaya Bagla
              </button>
            </div>
          </form>
        </div>
        <div className="grid gap-5">
          <div className="rounded-lg border border-[#eadfD2] bg-white p-5">
            <h3 className="font-serif text-2xl font-semibold">Oda Sil</h3>
            <p className="mt-2 text-sm text-slate-600">
              Silme islemi oda ID ile calisir.
            </p>
            <div className="mt-4 flex gap-3">
              <input
                className="h-12 min-w-0 flex-1 rounded border border-[#eadfD2] bg-white px-3 outline-none"
                placeholder="Oda ID"
                value={deleteRoomId}
                onChange={(event) => setDeleteRoomId(event.target.value)}
                type="number"
              />
              <button
                className="rounded border border-red-200 px-5 py-3 font-semibold text-red-600 disabled:opacity-60"
                onClick={handleDeleteRoom}
                disabled={busy}
              >
                Sil
              </button>
            </div>
          </div>
          <AdminTable
            headers={['Oda', 'Kapasite', 'Fiyat', 'Ozellik']}
            rows={roomsList.map((room) => ({
              id: String(room.id),
              cells: [room.name, `${room.people} kisi`, formatPrice(room.price), room.tags.slice(0, 2).join(', ')],
            }))}
          />
        </div>
      </div>
    </div>
  )
}

function AdminReservations() {
  const [reservations, setReservations] = useState<ReservationApiModel[]>([])
  const [message, setMessage] = useState<AdminMessage>({ tone: 'info', text: 'Tum rezervasyonlar admin yetkisiyle okunur.' })
  const [busyReservationId, setBusyReservationId] = useState<number | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  const refreshReservations = async () => {
    setIsLoading(true)
    try {
      const response = await getReservations()
      setReservations(response.data ?? [])
      setMessage({ tone: response.isSuccess ? 'success' : 'error', text: apiMessage(response, 'Rezervasyonlar yuklendi.') })
    } catch (error) {
      setReservations([])
      setMessage({ tone: 'error', text: apiErrorMessage(error, 'Rezervasyonlar backendden okunamadi.') })
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    void refreshReservations()
  }, [])

  const handleCancel = async (reservationId: number) => {
    setBusyReservationId(reservationId)
    setMessage({ tone: 'info', text: 'Rezervasyon siliniyor...' })

    try {
      const response = await cancelReservationAsAdmin(reservationId)
      setMessage({ tone: response.isSuccess ? 'success' : 'error', text: apiMessage(response, 'Rezervasyon silindi.') })
      if (response.isSuccess) {
        await refreshReservations()
      }
    } catch (error) {
      setMessage({ tone: 'error', text: apiErrorMessage(error, 'Rezervasyon silinemedi.') })
    } finally {
      setBusyReservationId(null)
    }
  }

  return (
    <div>
      <AdminSectionHeader
        title="Rezervasyonlar"
        endpoint="/api/Reservation/create, /api/Reservation/my-reservations, /api/Reservation/getall, /api/Admin/reservations/cancel/{reservationId}"
      />
      <button
        className="mb-4 rounded border border-[#c69a72] px-4 py-2 text-sm font-semibold text-[#9b673a] disabled:opacity-60"
        onClick={refreshReservations}
        disabled={isLoading}
        type="button"
      >
        {isLoading ? 'Yukleniyor...' : 'Rezervasyonlari Yenile'}
      </button>
      <span className="mb-4 ml-3 inline-block text-sm text-slate-500">{reservations.length} rezervasyon</span>
      <AdminMessageBox message={message} />
      <AdminTable
        headers={['Rezervasyon', 'Oda', 'Tarih', 'Gece', 'Toplam']}
        rows={reservations.map((reservation) => ({
          id: String(reservation.reservationId),
          cells: [
            `#${reservation.reservationId}`,
            reservation.roomName,
            `${new Date(reservation.startDate).toLocaleDateString('tr-TR')} - ${new Date(reservation.endDate).toLocaleDateString('tr-TR')}`,
            String(reservation.totalDays),
            formatPrice(Number(reservation.totalPrice)),
          ],
          action: (
            <button
              className="rounded border border-red-200 px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60"
              disabled={busyReservationId === reservation.reservationId}
              onClick={() => handleCancel(reservation.reservationId)}
            >
              {busyReservationId === reservation.reservationId ? 'Siliniyor' : 'Sil'}
            </button>
          ),
        }))}
      />
    </div>
  )
}

function AdminComments() {
  const [roomId, setRoomId] = useState('')
  const [title, setTitle] = useState('')
  const [commentContent, setCommentContent] = useState('')
  const [star, setStar] = useState('5')
  const [comments, setComments] = useState<CommentApiModel[]>([])
  const [message, setMessage] = useState<AdminMessage | null>(null)
  const [busy, setBusy] = useState(false)

  const refreshComments = async () => {
    setBusy(true)
    setMessage(null)

    try {
      const response = await getComments()
      setComments(response.data ?? [])
      setMessage({ tone: response.isSuccess ? 'success' : 'error', text: apiMessage(response, 'Yorumlar yuklendi.') })
    } catch (error) {
      setComments([])
      setMessage({ tone: 'error', text: apiErrorMessage(error, 'Yorumlar backendden okunamadi.') })
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    void refreshComments()
  }, [])

  const handleCreate = async () => {
    if (title.trim().length > 20 || commentContent.trim().length > 200) {
      setMessage({ tone: 'error', text: 'Baslik en fazla 20, yorum en fazla 200 karakter olabilir.' })
      return
    }

    setBusy(true)
    setMessage(null)

    try {
      const response = await createComment({
        roomId: Number(roomId),
        title,
        commentContent,
        star: Number(star),
      })
      setMessage({ tone: response.isSuccess ? 'success' : 'error', text: apiMessage(response, 'Yorum kaydedildi.') })
      if (response.isSuccess) {
        setTitle('')
        setCommentContent('')
        setStar('5')
        await refreshComments()
      }
    } catch (error) {
      setMessage({ tone: 'error', text: apiErrorMessage(error, 'Yorum kaydedilirken backend hatasi olustu.') })
    } finally {
      setBusy(false)
    }
  }

  const handleGetComments = async () => {
    setBusy(true)
    setMessage(null)

    try {
      const response = await getRoomComments(Number(roomId))
      setComments(response.data ?? [])
      setMessage({ tone: response.isSuccess ? 'success' : 'error', text: apiMessage(response, 'Yorumlar getirildi.') })
    } catch (error) {
      setComments([])
      setMessage({ tone: 'error', text: apiErrorMessage(error, 'Yorumlar backendden okunamadi.') })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <AdminSectionHeader
        title="Yorumlar"
        endpoint="/api/Comment/createcomment, /api/Comment/getbyroomcomment/{roomId}, /api/Comment/getall"
      />
      <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr]">
        <form className="rounded-lg border border-[#eadfD2] bg-[#fbfaf8] p-5" onSubmit={(event) => event.preventDefault()}>
          <h3 className="font-serif text-2xl font-semibold">Yorum Islemleri</h3>
          <div className="mt-4 grid gap-3">
            <AdminTextInput label="Oda ID" value={roomId} onChange={setRoomId} type="number" />
            <AdminTextInput label="Baslik" value={title} onChange={setTitle} maxLength={20} />
            <AdminTextarea label="Yorum metni" value={commentContent} onChange={setCommentContent} maxLength={200} />
            <AdminTextInput label="Puan" value={star} onChange={setStar} type="number" />
          </div>
          <AdminMessageBox message={message} />
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              className="rounded bg-[#071735] px-5 py-3 font-semibold text-white disabled:opacity-60"
              onClick={handleCreate}
              disabled={busy}
            >
              Yorumu Kaydet
            </button>
            <button
              type="button"
              className="rounded border border-[#c69a72] px-5 py-3 font-semibold text-[#9b673a] disabled:opacity-60"
              onClick={handleGetComments}
              disabled={busy}
            >
              Oda Yorumlarini Getir
            </button>
            <button
              type="button"
              className="rounded border border-[#c69a72] px-5 py-3 font-semibold text-[#9b673a] disabled:opacity-60"
              onClick={refreshComments}
              disabled={busy}
            >
              Tum Yorumlar
            </button>
          </div>
        </form>
        <div>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <button
              className="rounded border border-[#c69a72] px-4 py-2 text-sm font-semibold text-[#9b673a] disabled:opacity-60"
              onClick={refreshComments}
              disabled={busy}
              type="button"
            >
              {busy ? 'Yukleniyor...' : 'Yorumlari Yenile'}
            </button>
            <span className="text-sm text-slate-500">{comments.length} yorum</span>
          </div>
          <AdminTable
            headers={['Yorum', 'Oda', 'Kullanici', 'Puan', 'Tarih']}
            rows={comments.map((comment) => ({
              id: String(comment.id),
              cells: [
                `${comment.title || 'Basliksiz'} - ${comment.commentContent || ''}`,
                comment.roomName || (comment.roomId ? `Oda #${comment.roomId}` : roomId ? `Oda #${roomId}` : '-'),
                comment.userName || comment.userFullName || '-',
                String(comment.star),
                comment.sendTime ? new Date(comment.sendTime).toLocaleDateString('tr-TR') : '-',
              ],
            }))}
          />
        </div>
      </div>
    </div>
  )
}

function AdminUsers() {
  const [users, setUsers] = useState<UserProfileApiModel[]>([])
  const [name, setName] = useState('')
  const [surname, setSurname] = useState('')
  const [phoneNumber, setPhoneNumber] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [gender, setGender] = useState('')
  const [message, setMessage] = useState<AdminMessage | null>(null)
  const [busy, setBusy] = useState(false)
  const [usersLoading, setUsersLoading] = useState(true)

  const refreshUsers = async () => {
    setUsersLoading(true)
    try {
      const response = await getUsers()
      setUsers(response.data ?? [])
      setMessage({ tone: response.isSuccess ? 'success' : 'error', text: apiMessage(response, 'Kullanicilar yuklendi.') })
    } catch (error) {
      setUsers([])
      setMessage({ tone: 'error', text: apiErrorMessage(error, 'Kullanicilar okunamadi.') })
    } finally {
      setUsersLoading(false)
    }
  }

  useEffect(() => {
    void refreshUsers()
  }, [])

  const handleCreate = async () => {
    setBusy(true)
    setMessage(null)

    try {
      const response = await createUser({
        name,
        surname,
        phoneNumber,
        email,
        password,
        gender: gender || undefined,
      })
      setMessage({ tone: response.isSuccess ? 'success' : 'error', text: apiMessage(response, 'Kullanici kaydedildi.') })

      if (response.isSuccess) {
        setName('')
        setSurname('')
        setPhoneNumber('')
        setEmail('')
        setPassword('')
        setGender('')
        await refreshUsers()
      }
    } catch (error) {
      setMessage({ tone: 'error', text: apiErrorMessage(error, 'Kullanici kaydedilirken backend hatasi olustu.') })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
        <AdminSectionHeader
          title="Kullanici Yonetimi"
          endpoint="/api/Users/create-user, /api/Users/getall, /api/Users/my-profile"
        />
      <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr]">
        <form className="rounded-lg border border-[#eadfD2] bg-[#fbfaf8] p-5" onSubmit={(event) => event.preventDefault()}>
          <h3 className="font-serif text-2xl font-semibold">Kullanici Olustur</h3>
          <div className="mt-4 grid gap-3">
            <AdminTextInput label="Ad" value={name} onChange={setName} />
            <AdminTextInput label="Soyad" value={surname} onChange={setSurname} />
            <AdminTextInput label="Telefon" value={phoneNumber} onChange={setPhoneNumber} />
            <AdminTextInput label="E-posta" value={email} onChange={setEmail} type="email" />
            <AdminTextInput label="Sifre" value={password} onChange={setPassword} type="password" />
            <AdminTextInput label="Cinsiyet" value={gender} onChange={setGender} />
          </div>
          <AdminMessageBox message={message} />
          <button
            type="button"
            className="mt-5 rounded bg-[#071735] px-5 py-3 font-semibold text-white disabled:opacity-60"
            onClick={handleCreate}
            disabled={busy}
          >
            {busy ? 'Isleniyor...' : 'Kullanici Kaydet'}
          </button>
        </form>
        <div>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <button
              className="rounded border border-[#c69a72] px-4 py-2 text-sm font-semibold text-[#9b673a] disabled:opacity-60"
              onClick={refreshUsers}
              disabled={usersLoading}
              type="button"
            >
              {usersLoading ? 'Yukleniyor...' : 'Kullanicilari Yenile'}
            </button>
            <span className="text-sm text-slate-500">{users.length} kullanici</span>
          </div>
          <AdminTable
            headers={['Kullanici', 'E-posta', 'Rol', 'Telefon']}
            rows={users.map((user) => ({
              id: String(user.id),
              cells: [`${user.name} ${user.surname}`, user.email, user.role || '-', user.phoneNumber || '-'],
            }))}
          />
        </div>
      </div>
    </div>
  )
}

function ProfilePage() {
  const [profile, setProfile] = useState<UserProfileApiModel | null>(null)
  const [name, setName] = useState('')
  const [surname, setSurname] = useState('')
  const [email, setEmail] = useState('')
  const [phoneNumber, setPhoneNumber] = useState('')
  const [gender, setGender] = useState('')
  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
  const [message, setMessage] = useState<AdminMessage | null>(null)
  const [passwordMessage, setPasswordMessage] = useState<AdminMessage | null>(null)
  const [busy, setBusy] = useState(false)
  const [passwordBusy, setPasswordBusy] = useState(false)

  useEffect(() => {
    getMyProfile()
      .then((response) => {
        const nextProfile = response.data
        setProfile(nextProfile)
        setName(nextProfile?.name ?? '')
        setSurname(nextProfile?.surname ?? '')
        setEmail(nextProfile?.email ?? '')
        setPhoneNumber(nextProfile?.phoneNumber ?? '')
        setGender(nextProfile?.gender ?? '')
      })
      .catch((error) => {
        setMessage({ tone: 'error', text: apiErrorMessage(error, 'Profil bilgileri backendden okunamadi.') })
      })
  }, [])

  const handleUpdateProfile = async () => {
    setBusy(true)
    setMessage(null)

    try {
      const response = await updateProfile({
        name: name.trim(),
        surname: surname.trim(),
        email: email.trim(),
        phoneNumber: phoneNumber.trim() || undefined,
        gender: gender.trim() || undefined,
      })
      setMessage({ tone: response.isSuccess ? 'success' : 'error', text: apiMessage(response, 'Profil guncellendi.') })
      if (response.isSuccess) {
        sessionStorage.setItem('lunastay_email', email.trim())
        const profileResponse = await getMyProfile()
        setProfile(profileResponse.data)
      }
    } catch (error) {
      setMessage({ tone: 'error', text: apiErrorMessage(error, 'Profil guncellenemedi.') })
    } finally {
      setBusy(false)
    }
  }

  const handleChangePassword = async () => {
    setPasswordMessage(null)

    if (!oldPassword || !newPassword || !confirmNewPassword) {
      setPasswordMessage({ tone: 'error', text: 'Parola alanlari bos birakilamaz.' })
      return
    }

    if (newPassword !== confirmNewPassword) {
      setPasswordMessage({ tone: 'error', text: 'Yeni parola tekrari eslesmiyor.' })
      return
    }

    setPasswordBusy(true)

    try {
      const response = await changePassword({
        email: profile?.email ?? email,
        oldPassword,
        newPassword,
        confirmNewPassword,
      })
      setPasswordMessage({ tone: response.isSuccess ? 'success' : 'error', text: apiMessage(response, 'Parola guncellendi.') })
      if (response.isSuccess) {
        setOldPassword('')
        setNewPassword('')
        setConfirmNewPassword('')
      }
    } catch (error) {
      setPasswordMessage({ tone: 'error', text: apiErrorMessage(error, 'Parola guncellenemedi.') })
    } finally {
      setPasswordBusy(false)
    }
  }

  return (
    <main className="page-transition mx-auto max-w-[1180px] px-5 py-10 pb-28 lg:px-16">
      <div className="mb-8">
        <p className="text-sm text-slate-500">Hesabim / Profil</p>
        <h1 className="mt-2 font-serif text-4xl font-semibold">Profil Ayarlari</h1>
        <p className="mt-2 max-w-2xl text-slate-600">
          Hesap bilgilerini ve parolani buradan guncelle.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <form className="rounded-lg border border-[#eadfD2] bg-white p-6 shadow-sm" onSubmit={(event) => event.preventDefault()}>
          <h2 className="font-serif text-2xl font-semibold">Profil Bilgileri</h2>
          <div className="mt-5 grid gap-3">
            <AdminTextInput label="Ad" value={name} onChange={setName} />
            <AdminTextInput label="Soyad" value={surname} onChange={setSurname} />
            <AdminTextInput label="E-posta" value={email} onChange={setEmail} type="email" />
            <AdminTextInput label="Telefon" value={phoneNumber} onChange={setPhoneNumber} />
            <AdminTextInput label="Cinsiyet" value={gender} onChange={setGender} />
          </div>
          <AdminMessageBox message={message} />
          <button
            className="mt-5 rounded bg-[#071735] px-5 py-3 font-semibold text-white disabled:opacity-60"
            disabled={busy}
            onClick={handleUpdateProfile}
            type="button"
          >
            {busy ? 'Guncelleniyor...' : 'Profili Guncelle'}
          </button>
        </form>

        <form className="rounded-lg border border-[#eadfD2] bg-white p-6 shadow-sm" onSubmit={(event) => event.preventDefault()}>
          <h2 className="font-serif text-2xl font-semibold">Parola Guncelle</h2>
          <div className="mt-5 grid gap-3">
            <AdminTextInput label="Mevcut sifre" value={oldPassword} onChange={setOldPassword} type="password" />
            <AdminTextInput label="Yeni sifre" value={newPassword} onChange={setNewPassword} type="password" />
            <AdminTextInput label="Yeni sifre tekrar" value={confirmNewPassword} onChange={setConfirmNewPassword} type="password" />
          </div>
          <AdminMessageBox message={passwordMessage} />
          <button
            className="mt-5 rounded bg-[#071735] px-5 py-3 font-semibold text-white disabled:opacity-60"
            disabled={passwordBusy}
            onClick={handleChangePassword}
            type="button"
          >
            {passwordBusy ? 'Guncelleniyor...' : 'Parolayi Guncelle'}
          </button>
        </form>
      </div>
    </main>
  )
}

function AdminSectionHeader({ title, endpoint }: { title: string; endpoint: string }) {
  return (
    <div className="mb-5 flex flex-col gap-2 border-b border-[#eadfD2] pb-4">
      <h2 className="font-serif text-3xl font-semibold">{title}</h2>
      <p className="text-sm text-slate-500">{endpoint}</p>
    </div>
  )
}

function AdminTextInput({
  label,
  value,
  onChange,
  type = 'text',
  maxLength,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  type?: string
  maxLength?: number
}) {
  return (
    <label>
      <span className="mb-1 block text-sm font-semibold text-slate-600">{label}</span>
      <input
        className="h-12 w-full rounded border border-[#eadfD2] bg-white px-3 outline-none"
        placeholder={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        type={type}
        maxLength={maxLength}
      />
    </label>
  )
}

function AdminTextarea({
  label,
  value,
  onChange,
  maxLength,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  maxLength?: number
}) {
  return (
    <label>
      <span className="mb-1 block text-sm font-semibold text-slate-600">{label}</span>
      <textarea
        className="min-h-28 w-full rounded border border-[#eadfD2] bg-white px-3 py-3 outline-none"
        placeholder={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        maxLength={maxLength}
      />
    </label>
  )
}

function AdminMessageBox({ message }: { message: AdminMessage | null }) {
  if (!message) {
    return null
  }

  const classes = {
    success: 'border-green-200 bg-green-50 text-green-700',
    error: 'border-red-200 bg-red-50 text-red-700',
    info: 'border-blue-200 bg-blue-50 text-blue-700',
  }

  return (
    <p className={`mt-4 rounded border px-4 py-3 text-sm ${classes[message.tone]}`}>
      {message.text}
    </p>
  )
}

function AdminTable({ headers, rows }: { headers: string[]; rows: AdminTableRow[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-[#eadfD2]">
      <table className="min-w-[760px] w-full border-collapse bg-white text-left text-sm">
        <thead className="bg-[#f6f0e9] text-[#071735]">
          <tr>
            {headers.map((header) => (
              <th key={header} className="px-4 py-3 font-semibold">
                {header}
              </th>
            ))}
            <th className="px-4 py-3 font-semibold">Islem</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-t border-[#eadfD2]">
              {row.cells.map((cell) => (
                <td key={cell} className="px-4 py-4 text-slate-600">
                  {cell}
                </td>
              ))}
              <td className="px-4 py-4">
                {row.action ?? <span className="text-xs text-slate-400">-</span>}
              </td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr className="border-t border-[#eadfD2]">
              <td className="px-4 py-5 text-slate-500" colSpan={headers.length + 1}>
                Kayit bulunamadi.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}

function ImageCarousel({
  images,
  alt,
  className,
}: {
  images: string[]
  alt: string
  className: string
}) {
  const safeImages = images.length > 0 ? images : [hotelPlaceholderImage]
  const [activeIndex, setActiveIndex] = useState(0)
  const activeImage = safeImages[activeIndex] ?? safeImages[0]
  const hasMultipleImages = safeImages.length > 1
  const goToImage = (direction: -1 | 1) => {
    setActiveIndex((index) => (index + direction + safeImages.length) % safeImages.length)
  }

  return (
    <div className={`relative overflow-hidden bg-slate-100 ${className}`}>
      <img src={activeImage} alt={alt} className="h-full w-full object-cover" />
      {hasMultipleImages && (
        <>
          <button
            className="absolute left-4 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-[#071735] shadow"
            onClick={() => goToImage(-1)}
            aria-label="Onceki gorsel"
            type="button"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            className="absolute right-4 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-[#071735] shadow"
            onClick={() => goToImage(1)}
            aria-label="Sonraki gorsel"
            type="button"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
          <div className="absolute bottom-5 left-1/2 flex -translate-x-1/2 gap-2">
            {safeImages.map((image, index) => (
              <button
                key={`${image}-${index}`}
                className={`h-2.5 w-2.5 rounded-full ${activeIndex === index ? 'bg-white' : 'bg-white/50'}`}
                onClick={() => setActiveIndex(index)}
                aria-label={`${index + 1}. gorsele git`}
                type="button"
              />
            ))}
          </div>
        </>
      )}
      <span className="absolute bottom-5 right-5 rounded-full bg-black/55 px-4 py-2 text-white">
        {activeIndex + 1} / {safeImages.length}
      </span>
    </div>
  )
}

function mapHotelDetailRoomToRoom(room: HotelDetailRoomApiModel, hotelId: number, roomsList: Room[]): Room {
  const existingRoom = roomsList.find((roomItem) => roomItem.id === room.roomId)

  if (existingRoom) {
    return existingRoom
  }

  return {
    id: room.roomId,
    hotelId,
    name: room.roomName,
    image: roomPlaceholderImage,
    images: [roomPlaceholderImage],
    rating: 0,
    description: room.roomDescription || '',
    people: Number(room.roomPeopleCount) || 0,
    price: Number(room.roomDailyPrice) || 0,
    count: Number(room.roomCount) || 0,
    tags: [],
  }
}

function HotelDetailPage({
  onNavigate,
  hotel,
  roomsList,
  routeHotelId,
}: {
  onNavigate: (page: Page, hotelItem?: HotelItem, roomItem?: Room) => void
  hotel: HotelItem | null
  roomsList: Room[]
  routeHotelId: number | null
}) {
  const [detail, setDetail] = useState<HotelDetailApiModel | null>(null)
  const [message, setMessage] = useState<AdminMessage | null>(null)
  const [isLoading, setIsLoading] = useState(Boolean(hotel))
  const [filters, setFilters] = useState<RoomFilters>({
    hotelIds: [],
    properties: [],
    capacities: [],
    priceRanges: [],
  })
  const [mobileFilterGroup, setMobileFilterGroup] = useState<MobileFilterGroup | null>(null)

  useEffect(() => {
    if (!hotel) {
      setDetail(null)
      setIsLoading(false)
      return
    }

    setIsLoading(true)
    setMessage(null)
    getHotelDetail(hotel.id)
      .then((response) => {
        if (response.isSuccess) {
          setDetail(response.data)
        } else {
          setMessage({ tone: 'error', text: apiMessage(response, 'Otel detayi getirilemedi.') })
        }
      })
      .catch((error) => {
        setMessage({ tone: 'error', text: apiErrorMessage(error, 'Otel detayi backendden okunamadi.') })
      })
      .finally(() => setIsLoading(false))
  }, [hotel])

  if (!hotel) {
    if (routeHotelId) {
      return (
        <main className="page-transition mx-auto max-w-[900px] px-5 py-16 pb-28 lg:px-16">
          <EmptySearchResult label="Otel bilgileri yukleniyor" />
        </main>
      )
    }

    return (
      <main className="page-transition mx-auto max-w-[900px] px-5 py-16 pb-28 lg:px-16">
        <EmptySearchResult label="Detay icin once bir otel secmelisin" />
        <button
          className="mt-6 rounded bg-[#071735] px-5 py-3 font-semibold text-white"
          onClick={() => onNavigate('hotels')}
        >
          Otellere Don
        </button>
      </main>
    )
  }

  const hotelRooms = (detail?.rooms ?? []).map((room) => mapHotelDetailRoomToRoom(room, hotel.id, roomsList))
  const filteredHotelRooms = hotelRooms.filter((room) =>
    (filters.properties.length === 0 || filters.properties.every((property) => room.tags.includes(property)))
    && (filters.capacities.length === 0 || filters.capacities.includes(room.people))
    && (filters.priceRanges.length === 0 || filters.priceRanges.some((range) => {
      if (range === '0-3000') return room.price <= 3000
      if (range === '3000-5000') return room.price > 3000 && room.price <= 5000
      return room.price > 5000
    })),
  )
  const activeFilterCount = filters.properties.length + filters.capacities.length + filters.priceRanges.length
  const hotelImages = getAssetUrls(detail?.hotelImageUrls ?? hotel.images, hotelPlaceholderImage)

  return (
    <main className="page-transition mx-auto max-w-[1500px] px-5 py-8 pb-28 lg:px-16">
      <button className="mb-5 flex items-center gap-2 font-semibold text-slate-600" onClick={() => onNavigate('hotels')}>
        <ArrowLeft className="h-5 w-5" /> Otellere Don
      </button>

      <section className="grid gap-8 lg:grid-cols-[1.1fr_0.9fr]">
        <ImageCarousel images={hotelImages} alt={hotel.name} className="h-[340px] rounded-lg lg:h-[560px]" />
        <div className="flex flex-col justify-center">
          <p className="text-sm text-slate-500">Ana Sayfa / Otel Detayi</p>
          <h1 className="mt-2 font-serif text-5xl font-semibold">{detail?.hotelName ?? hotel.name}</h1>
          <div className="mt-4 flex items-center gap-2 text-[#e58a28]">
            <Star className="h-5 w-5 fill-current" />
            <b>{Number(detail?.hotelStarPoint ?? hotel.rating).toLocaleString('tr-TR')} yildiz</b>
          </div>
          <p className="mt-5 max-w-2xl text-lg leading-8 text-slate-600">
            {detail?.hotelDescription || hotel.description}
          </p>
          <div className="mt-7 grid gap-3 sm:grid-cols-2">
            <div className="rounded border border-[#eadfD2] bg-white p-4">
              <b className="block text-[#071735]">{hotelRooms.length || hotel.roomCount}</b>
              <span className="text-sm text-slate-500">Oda tipi</span>
            </div>
            <div className="rounded border border-[#eadfD2] bg-white p-4">
              <b className="block text-[#071735]">{hotelImages.length}</b>
              <span className="text-sm text-slate-500">Gorsel</span>
            </div>
          </div>
          {message && <AdminMessageBox message={message} />}
        </div>
      </section>

      <section className="mt-10">
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-serif text-3xl font-semibold">Otel Odalari</h2>
            <p className="mt-1 text-slate-600">
              {isLoading ? 'Odalar yukleniyor' : `${filteredHotelRooms.length} / ${hotelRooms.length} oda tipi listeleniyor`}
            </p>
          </div>
        </div>
        <div className="mb-5 flex gap-3 overflow-x-auto pb-1 lg:hidden">
          {[
            { label: 'Ozellik', group: 'properties' },
            { label: 'Kapasite', group: 'capacities' },
            { label: 'Fiyat', group: 'priceRanges' },
          ].map((item) => (
            <button
              key={item.group}
              className="flex shrink-0 items-center gap-2 rounded-full border px-6 py-3"
              onClick={() => setMobileFilterGroup((currentGroup) => currentGroup === item.group ? null : item.group as MobileFilterGroup)}
              type="button"
            >
              {item.label}
              <ChevronDown className="h-4 w-4" />
            </button>
          ))}
          {activeFilterCount > 0 && (
            <span className="flex shrink-0 items-center rounded-full bg-[#071735] px-4 py-3 text-sm font-semibold text-white">
              {activeFilterCount} secili
            </span>
          )}
        </div>
        {mobileFilterGroup && (
          <MobileFilterSheet
            activeGroup={mobileFilterGroup}
            filters={filters}
            hotelsList={[hotel]}
            roomsList={hotelRooms}
            showHotelFilter={false}
            onChange={setFilters}
            onClose={() => setMobileFilterGroup(null)}
          />
        )}
        <div className="grid items-start gap-7 lg:grid-cols-[280px_1fr]">
          <FilterSidebar
            filters={filters}
            hotelsList={[hotel]}
            roomsList={hotelRooms}
            activeFilterCount={activeFilterCount}
            showHotelFilter={false}
            onChange={setFilters}
          />
          <div className="grid gap-5">
            {filteredHotelRooms.map((room) => (
              <RoomListItem
                key={room.id}
                room={room}
                primaryAction="Oda Detayina Git"
                onNavigate={onNavigate}
                hotel={hotel}
              />
            ))}
            {!isLoading && filteredHotelRooms.length === 0 && <EmptySearchResult label="Bu otel icin uygun oda bulunamadi" />}
          </div>
        </div>
      </section>
    </main>
  )
}

function DetailPage({
  onNavigate,
  hotel,
  room,
  routeRoomId,
}: {
  onNavigate: (page: Page) => void
  hotel: HotelItem | null
  room: Room | null
  routeRoomId: number | null
}) {
  if (!room) {
    if (routeRoomId) {
      return (
        <main className="page-transition mx-auto max-w-[900px] px-5 py-16 pb-28 lg:px-16">
          <EmptySearchResult label="Oda bilgileri yukleniyor" />
        </main>
      )
    }

    return (
      <main className="page-transition mx-auto max-w-[900px] px-5 py-16 pb-28 lg:px-16">
        <EmptySearchResult label="Detay icin oda kaydi secilmedi" />
        <button
          className="mt-6 rounded bg-[#071735] px-5 py-3 font-semibold text-white"
          onClick={() => onNavigate('rooms')}
        >
          Odalara Don
        </button>
      </main>
    )
  }

  return (
    <main className="page-transition pb-32 lg:pb-10">
      <div className="mx-auto max-w-[1500px] px-0 lg:px-16 lg:py-8">
        <div className="flex h-20 items-center justify-between px-5 lg:hidden">
          <button onClick={() => onNavigate('rooms')}><ArrowLeft className="h-8 w-8" /></button>
          <h1 className="font-serif text-2xl font-semibold">Oda Detayi</h1>
          <div className="flex gap-5"><Heart /><ChevronRight /></div>
        </div>
        <div className="grid gap-10 lg:grid-cols-[1fr_370px]">
          <section>
            <ImageCarousel images={room.images} alt={room.name} className="h-[360px] lg:h-[520px] lg:rounded-lg" />
            <div className="px-5 py-8 lg:px-0">
              <h1 className="font-serif text-4xl font-semibold lg:text-5xl">{room.name}</h1>
              <p className="mt-4 flex items-center gap-2 text-lg text-slate-600"><MapPin /> {hotel?.name ?? 'Otel bilgisi yok'}</p>
              <Rating room={room} large />
              <p className="mt-4 max-w-3xl text-lg leading-8 text-slate-600">
                {room.description}
              </p>
              <RoomFeaturePanel room={room} />
              <RoomComments room={room} />
              <ReservationSummary room={room} onNavigate={onNavigate} mobile />
            </div>
          </section>
          <aside className="hidden lg:block">
            <ReservationSummary room={room} onNavigate={onNavigate} />
          </aside>
        </div>
      </div>
      <div className="fixed bottom-0 left-0 right-0 z-30 flex items-center gap-5 border-t bg-white p-5 lg:hidden">
        <div className="w-32">
          <p className="text-sm text-slate-500">Toplam</p>
          <p className="whitespace-nowrap font-serif text-2xl font-bold">{formatPrice(room.price)}</p>
        </div>
        <button
          className="flex-1 rounded bg-[#071735] py-5 text-base font-semibold text-white"
          onClick={() => document.getElementById('reservation-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
        >
          Simdi Rezervasyon Yap
        </button>
      </div>
    </main>
  )
}

function RoomFeaturePanel({ room }: { room: Room }) {
  const featureItems = [
    { label: `${room.people} kisi kapasite`, icon: Users },
    { label: `${room.count} musait oda`, icon: BedDouble },
    ...room.tags.map((tag) => ({ label: tag, icon: ShieldCheck })),
  ].slice(0, 8)

  return (
    <section className="mt-8 max-w-4xl">
      <div className="mb-4 flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded border border-[#eadfD2] bg-[#fbfaf8] text-[#071735]">
          <SlidersHorizontal className="h-5 w-5" />
        </span>
        <div>
          <h2 className="font-serif text-2xl font-semibold">Oda Ozellikleri</h2>
          <p className="text-sm text-slate-500">Bu oda icin tanimli kapasite ve imkanlar</p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {featureItems.map(({ label, icon: Icon }) => (
          <div
            key={label}
            className="flex min-h-14 items-center gap-3 rounded border border-[#eadfD2] bg-white px-4 py-3 text-sm font-medium text-slate-700"
          >
            <Icon className="h-4 w-4 shrink-0 text-[#9b673a]" />
            <span className="min-w-0 truncate">{label}</span>
          </div>
        ))}
      </div>

      {room.tags.length === 0 && (
        <p className="rounded border border-dashed border-[#eadfD2] bg-white px-4 py-3 text-sm text-slate-500">
          Bu oda icin henuz ekstra ozellik tanimlanmamis.
        </p>
      )}
    </section>
  )
}

function RoomComments({ room }: { room: Room }) {
  const [comments, setComments] = useState<CommentApiModel[]>([])
  const [title, setTitle] = useState('')
  const [commentContent, setCommentContent] = useState('')
  const [star, setStar] = useState('5')
  const [message, setMessage] = useState<AdminMessage | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const refreshComments = async () => {
    try {
      const response = await getRoomComments(room.id)
      setComments(response.data ?? [])
    } catch {
      setComments([])
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    setIsLoading(true)
    void refreshComments()
  }, [room.id])

  const handleCreateComment = async () => {
    setMessage(null)

    if (!sessionStorage.getItem('lunastay_token')) {
      setMessage({ tone: 'error', text: 'Yorum yapmak icin once giris yapmalisin.' })
      return
    }

    if (!commentContent.trim()) {
      setMessage({ tone: 'error', text: 'Yorum metni bos olamaz.' })
      return
    }

    if (title.trim().length > 20 || commentContent.trim().length > 200) {
      setMessage({ tone: 'error', text: 'Baslik en fazla 20, yorum en fazla 200 karakter olabilir.' })
      return
    }

    setIsSubmitting(true)

    try {
      const response = await createComment({
        roomId: room.id,
        title: title.trim(),
        commentContent: commentContent.trim(),
        star: Number(star),
      })

      if (!response.isSuccess) {
        setMessage({ tone: 'error', text: apiMessage(response, 'Yorum kaydedilemedi.') })
        return
      }

      setTitle('')
      setCommentContent('')
      setStar('5')
      setMessage({ tone: 'success', text: apiMessage(response, 'Yorum kaydedildi.') })
      await refreshComments()
    } catch (error) {
      setMessage({ tone: 'error', text: apiErrorMessage(error, 'Yorum backendden kaydedilemedi.') })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section className="mt-10 max-w-4xl">
      <div className="mb-4 flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded border border-[#eadfD2] bg-[#fbfaf8] text-[#071735]">
          <MessageSquare className="h-5 w-5" />
        </span>
        <div>
          <h2 className="font-serif text-2xl font-semibold">Oda Yorumlari</h2>
          <p className="text-sm text-slate-500">Konaklama deneyimini yorum olarak ekle</p>
        </div>
      </div>

      <form className="rounded-lg border border-[#eadfD2] bg-white p-5" onSubmit={(event) => event.preventDefault()}>
        <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
          <input
            className="rounded border border-[#eadfD2] px-4 py-3 text-sm font-medium outline-none focus:border-[#071735]"
            placeholder="Baslik"
            maxLength={20}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
          <select
            className="rounded border border-[#eadfD2] px-4 py-3 text-sm font-semibold outline-none focus:border-[#071735]"
            value={star}
            onChange={(event) => setStar(event.target.value)}
          >
            {[5, 4, 3, 2, 1].map((value) => (
              <option key={value} value={value}>{value} yildiz</option>
            ))}
          </select>
        </div>
        <textarea
          className="mt-3 min-h-28 w-full resize-y rounded border border-[#eadfD2] px-4 py-3 text-sm font-medium outline-none focus:border-[#071735]"
          placeholder="Yorumun"
          maxLength={200}
          value={commentContent}
          onChange={(event) => setCommentContent(event.target.value)}
        />
        {message && (
          <p
            className={`mt-3 rounded border px-4 py-3 text-sm ${
              message.tone === 'success'
                ? 'border-green-200 bg-green-50 text-green-700'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            {message.text}
          </p>
        )}
        <button
          className="mt-4 rounded bg-[#071735] px-5 py-3 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
          disabled={isSubmitting}
          onClick={handleCreateComment}
          type="button"
        >
          {isSubmitting ? 'Yorum kaydediliyor...' : 'Yorum Yap'}
        </button>
      </form>

      <div className="mt-5 grid gap-3">
        {comments.map((comment) => (
          <article key={comment.id} className="rounded-lg border border-[#eadfD2] bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-serif text-xl font-semibold">{comment.title || 'Basliksiz yorum'}</h3>
                <p className="mt-1 text-sm text-slate-500">
                  {comment.userName || comment.userFullName || 'Kullanici'} · {comment.sendTime ? new Date(comment.sendTime).toLocaleDateString('tr-TR') : 'Tarih yok'}
                </p>
              </div>
              <span className="flex items-center gap-1 rounded-full bg-[#fbfaf8] px-3 py-1 text-sm font-semibold text-[#9b673a]">
                <Star className="h-4 w-4 fill-current" /> {Number(comment.star).toLocaleString('tr-TR')}
              </span>
            </div>
            <p className="mt-3 leading-7 text-slate-700">{comment.commentContent}</p>
          </article>
        ))}

        {!isLoading && comments.length === 0 && (
          <p className="rounded border border-dashed border-[#eadfD2] bg-white px-4 py-3 text-sm text-slate-500">
            Bu oda icin henuz yorum yok.
          </p>
        )}
      </div>
    </section>
  )
}

function ReservationsPage({ onNavigate, hotel }: { onNavigate: (page: Page) => void; hotel: HotelItem | null }) {
  const [reservations, setReservations] = useState<ReservationApiModel[]>([])
  const [isLoading, setIsLoading] = useState(Boolean(sessionStorage.getItem('lunastay_token')))
  const [message, setMessage] = useState<AdminMessage | null>(null)
  const [busyReservationId, setBusyReservationId] = useState<number | null>(null)

  const refreshReservations = async () => {
    if (!sessionStorage.getItem('lunastay_token')) {
      return
    }

    try {
      const response = await getMyReservations()
      setReservations(response.data ?? [])
    } catch {
      setReservations([])
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    void refreshReservations()
  }, [])

  const handleCancel = async (reservationId: number) => {
    setBusyReservationId(reservationId)
    setMessage(null)

    try {
      const response = await cancelReservation(reservationId)
      setMessage({ tone: response.isSuccess ? 'success' : 'error', text: apiMessage(response, 'Rezervasyon iptal edildi.') })
      if (response.isSuccess) {
        await refreshReservations()
      }
    } catch (error) {
      setMessage({ tone: 'error', text: apiErrorMessage(error, 'Rezervasyon iptal edilemedi.') })
    } finally {
      setBusyReservationId(null)
    }
  }

  return (
    <main className="page-transition mx-auto max-w-[1180px] px-5 py-10 pb-28 lg:px-16">
      <div className="mb-8 flex items-start justify-between gap-5">
        <div>
          <p className="text-sm text-slate-500">Ana Sayfa / Rezervasyonlarim</p>
          <h1 className="mt-2 font-serif text-4xl font-semibold">Rezervasyonlarim</h1>
          <p className="mt-2 max-w-2xl text-slate-600">
            Yaklasan ve gecmis konaklama planlarini buradan takip edebilirsin.
          </p>
        </div>
        <button
          className="hidden rounded bg-[#071735] px-6 py-4 font-semibold text-white lg:block"
          onClick={() => onNavigate('hotels')}
        >
          Yeni Rezervasyon
        </button>
      </div>

      <AdminMessageBox message={message} />
      <section className="grid gap-5">
        {reservations.map((reservation) => (
          <article key={reservation.reservationId} className="grid overflow-hidden rounded-lg border border-[#eadfD2] bg-white shadow-sm md:grid-cols-[260px_1fr]">
            <img
              src={hotel?.image ?? hotelPlaceholderImage}
              alt={hotel?.name ?? reservation.roomName}
              className="h-56 w-full object-cover md:h-full"
            />
            <div className="p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="mt-4 font-serif text-3xl font-semibold">{reservation.roomName}</h2>
                  <p className="mt-2 flex items-center gap-2 text-slate-600">
                    <MapPin className="h-4 w-4" /> {hotel?.name ?? 'Otel bilgisi yok'}
                  </p>
                </div>
                <p className="font-serif text-3xl font-bold">{formatPrice(Number(reservation.totalPrice))}</p>
              </div>
              <div className="mt-6 grid gap-3 text-sm text-slate-700 sm:grid-cols-3">
                <div className="rounded border p-4">
                  <b className="block text-[#071735]">Giris</b>
                  {new Date(reservation.startDate).toLocaleDateString('tr-TR')}
                </div>
                <div className="rounded border p-4">
                  <b className="block text-[#071735]">Cikis</b>
                  {new Date(reservation.endDate).toLocaleDateString('tr-TR')}
                </div>
                <div className="rounded border p-4">
                  <b className="block text-[#071735]">Gece</b>
                  {reservation.totalDays}
                </div>
              </div>
              <button
                className="mt-6 rounded border border-red-200 px-5 py-3 font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60"
                disabled={busyReservationId === reservation.reservationId}
                onClick={() => handleCancel(reservation.reservationId)}
              >
                {busyReservationId === reservation.reservationId ? 'Iptal ediliyor...' : 'Rezervasyonu Iptal Et'}
              </button>
            </div>
          </article>
        ))}
        {!isLoading && reservations.length === 0 && <EmptySearchResult label="Rezervasyon kaydi bulunamadi" />}
      </section>
    </main>
  )
}

function ReservationSummary({
  room,
  onNavigate,
  mobile = false,
}: {
  room: Room
  onNavigate: (page: Page) => void
  mobile?: boolean
}) {
  const today = formatDateInput(new Date())
  const tomorrow = formatDateInput(addDays(new Date(), 1))
  const [startDate, setStartDate] = useState(today)
  const [endDate, setEndDate] = useState(tomorrow)
  const [message, setMessage] = useState<AdminMessage | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const totalDays = Math.max(1, Math.ceil((new Date(endDate).getTime() - new Date(startDate).getTime()) / 86400000))
  const totalPrice = room.price * totalDays

  const handleReserve = async () => {
    setMessage(null)

    if (!sessionStorage.getItem('lunastay_token')) {
      setMessage({ tone: 'error', text: 'Rezervasyon yapmak icin once giris yapmalisin.' })
      return
    }

    if (!startDate || !endDate || new Date(endDate) <= new Date(startDate)) {
      setMessage({ tone: 'error', text: 'Cikis tarihi giris tarihinden sonra olmalidir.' })
      return
    }

    setIsSubmitting(true)

    try {
      const response = await createReservation({
        roomId: room.id,
        startDate,
        endDate,
      })

      if (!response.isSuccess) {
        setMessage({ tone: 'error', text: apiMessage(response, 'Rezervasyon olusturulamadi.') })
        return
      }

      setMessage({ tone: 'success', text: apiMessage(response, 'Rezervasyon olusturuldu.') })
      onNavigate('reservations')
    } catch (error) {
      setMessage({ tone: 'error', text: apiErrorMessage(error, 'Rezervasyon backendden olusturulamadi.') })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div
      id={mobile ? 'reservation-form' : undefined}
      className={`${mobile ? 'mt-8 lg:hidden' : ''} rounded-lg border border-[#eadfD2] bg-white p-6 shadow-xl shadow-slate-900/10`}
    >
      <p className="text-sm font-semibold uppercase text-slate-500">Gecelik fiyat</p>
      <p className="mt-2 font-serif text-4xl font-bold">{formatPrice(room.price)} <span className="text-base font-normal">/ gece</span></p>
      <div className="mt-6 grid gap-3">
        <label className="grid gap-2 text-sm font-semibold text-[#071735]">
          Giris Tarihi
          <input
            className="rounded border border-[#eadfD2] bg-white px-4 py-3 text-sm font-medium outline-none focus:border-[#071735]"
            min={today}
            type="date"
            value={startDate}
            onChange={(event) => {
              const nextStart = event.target.value
              setStartDate(nextStart)
              if (new Date(endDate) <= new Date(nextStart)) {
                setEndDate(formatDateInput(addDays(new Date(nextStart), 1)))
              }
            }}
          />
        </label>
        <label className="grid gap-2 text-sm font-semibold text-[#071735]">
          Cikis Tarihi
          <input
            className="rounded border border-[#eadfD2] bg-white px-4 py-3 text-sm font-medium outline-none focus:border-[#071735]"
            min={formatDateInput(addDays(new Date(startDate), 1))}
            type="date"
            value={endDate}
            onChange={(event) => setEndDate(event.target.value)}
          />
        </label>
      </div>
      <div className="mt-6 grid gap-3">
        <div className="flex items-center justify-between rounded border border-[#eadfD2] px-4 py-3 text-sm">
          <span className="text-slate-500">Kapasite</span>
          <b>{room.people} kisi</b>
        </div>
        <div className="flex items-center justify-between rounded border border-[#eadfD2] px-4 py-3 text-sm">
          <span className="text-slate-500">Musait oda</span>
          <b>{room.count}</b>
        </div>
      </div>
      <div className="my-6 space-y-3 border-b pb-6 text-base">
        <div className="flex justify-between"><span>{totalDays} Gece</span><b>{formatPrice(totalPrice)}</b></div>
        <div className="flex justify-between"><span>Vergiler ve Ucretler</span><b>Toplama dahil</b></div>
      </div>
      <div className="flex justify-between font-serif text-2xl font-bold">
        <span>Toplam</span><span>{formatPrice(totalPrice)}</span>
      </div>
      {message && (
        <p
          className={`mt-4 rounded border px-4 py-3 text-sm ${
            message.tone === 'success'
              ? 'border-green-200 bg-green-50 text-green-700'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {message.text}
        </p>
      )}
      <button
        className="mt-7 w-full rounded bg-[#071735] py-5 text-lg font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
        disabled={isSubmitting}
        onClick={handleReserve}
      >
        {isSubmitting ? 'Rezervasyon yapiliyor...' : 'Simdi Rezervasyon Yap'}
      </button>
    </div>
  )
}

function LoginPage({ onNavigate }: { onNavigate: (page: Page) => void }) {
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [registerName, setRegisterName] = useState('')
  const [registerSurname, setRegisterSurname] = useState('')
  const [registerPhone, setRegisterPhone] = useState('')
  const [registerEmail, setRegisterEmail] = useState('')
  const [registerPassword, setRegisterPassword] = useState('')
  const [registerGender, setRegisterGender] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  const handleLogin = async () => {
    setError('')
    setSuccess('')
    setIsLoading(true)

    try {
      const response = await login({ email, password })

      if (!response.isSuccess || !response.data) {
        setError(response.message || response.errors?.[0] || 'Giris basarisiz.')
        return
      }

      const token = response.data
      const role = getRoleFromToken(token)
      const tokenEmail = getEmailFromToken(token) || email

      sessionStorage.setItem('lunastay_token', token)
      sessionStorage.setItem('lunastay_role', role)
      sessionStorage.setItem('lunastay_email', tokenEmail)

      onNavigate(role.toLowerCase() === 'admin' ? 'admin' : 'home')
    } catch {
      setError('Backend girisi basarisiz. API calisiyor mu ve bilgiler dogru mu kontrol et.')
    } finally {
      setIsLoading(false)
    }
  }

  const handleRegister = async () => {
    setError('')
    setSuccess('')

    if (!registerName.trim() || !registerSurname.trim() || !registerPhone.trim() || !registerEmail.trim() || !registerPassword.trim()) {
      setError('Ad, soyad, telefon, e-posta ve sifre alanlari zorunludur.')
      return
    }

    if (registerPassword.length < 6) {
      setError('Sifre en az 6 karakter olmalidir.')
      return
    }

    setIsLoading(true)

    try {
      const response = await createUser({
        name: registerName.trim(),
        surname: registerSurname.trim(),
        phoneNumber: registerPhone.trim(),
        email: registerEmail.trim(),
        password: registerPassword,
        gender: registerGender.trim().slice(0, 1) || undefined,
      })

      if (!response.isSuccess) {
        setError(apiMessage(response, 'Kayit basarisiz.'))
        return
      }

      setEmail(registerEmail.trim())
      setPassword('')
      setRegisterName('')
      setRegisterSurname('')
      setRegisterPhone('')
      setRegisterEmail('')
      setRegisterPassword('')
      setRegisterGender('')
      setAuthMode('login')
      setSuccess('Kayit basarili. Simdi sifrenle giris yapabilirsin.')
    } catch (registerError) {
      setError(apiErrorMessage(registerError, 'Kayit yapilirken backend hatasi olustu.'))
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <main className="page-transition min-h-screen bg-white lg:grid lg:min-h-screen lg:grid-cols-2">
      <section className="relative min-h-[215px] bg-[url('https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=1600&q=85')] bg-cover bg-center p-5 sm:min-h-[360px] sm:p-8 lg:min-h-0">
        <div className="absolute inset-0 bg-gradient-to-b from-white/80 via-white/45 to-white/85" />
        <button
          className="relative mx-auto flex max-w-max items-center gap-3 pt-12 lg:mx-0 lg:pt-0"
          onClick={() => onNavigate('home')}
        >
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#071735] text-white sm:h-16 sm:w-16">
            <MoonStar className="h-8 w-8 sm:h-11 sm:w-11" />
          </span>
          <span className="whitespace-nowrap font-serif text-[34px] font-semibold leading-none sm:text-5xl lg:text-6xl">
            Luna<span className="text-[#b9824e]">Stay</span>
          </span>
        </button>
      </section>
      <section className="-mt-1 rounded-t-2xl bg-white px-7 py-8 lg:mt-0 lg:flex lg:flex-col lg:justify-center lg:rounded-none lg:px-20 lg:py-6">
        <h1 className="font-serif text-4xl font-semibold leading-[1.05] sm:text-5xl lg:text-5xl">
          {authMode === 'login' ? 'Tekrar Hos Geldiniz' : 'LunaStay Hesabi Olustur'}
        </h1>
        <p className="mt-2 text-base leading-6 text-slate-600 sm:text-2xl sm:leading-9 lg:text-xl lg:leading-7">
          {authMode === 'login'
            ? 'LunaStay ile konforlu konaklama deneyiminize devam edin.'
            : 'Kaydini olusturup konaklama deneyimine basla.'}
        </p>
        <p className="mt-3 rounded bg-[#f6f0e9] px-4 py-3 text-sm text-slate-600">
          {authMode === 'login'
            ? 'Giris bilgilerin hesabina guvenli sekilde baglanmak icin kullanilir.'
            : 'Kayit olan kullanicilar admin panelindeki Kullanici Yonetimi listesinde gorunur.'}
        </p>
        <div className="mt-5 space-y-3 sm:mt-10 sm:space-y-5">
          {authMode === 'login' ? (
            <>
              <Input icon={Mail} placeholder="E-posta" value={email} onChange={setEmail} />
              <Input
                icon={Lock}
                placeholder="Sifre"
                rightIcon={Eye}
                value={password}
                onChange={setPassword}
                type="password"
              />
            </>
          ) : (
            <>
              <Input icon={User} placeholder="Ad" value={registerName} onChange={setRegisterName} />
              <Input icon={User} placeholder="Soyad" value={registerSurname} onChange={setRegisterSurname} />
              <Input icon={Mail} placeholder="E-posta" value={registerEmail} onChange={setRegisterEmail} type="email" />
              <Input icon={User} placeholder="Telefon" value={registerPhone} onChange={setRegisterPhone} />
              <Input
                icon={Lock}
                placeholder="Sifre"
                rightIcon={Eye}
                value={registerPassword}
                onChange={setRegisterPassword}
                type="password"
              />
              <Input icon={User} placeholder="Cinsiyet (E/K)" value={registerGender} onChange={setRegisterGender} />
            </>
          )}
        </div>
        {error && <p className="mt-3 rounded border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
        {success && <p className="mt-3 rounded border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">{success}</p>}
        <button
          className="mt-4 w-full rounded bg-[#071735] py-3.5 text-lg font-semibold text-white sm:mt-8 sm:py-5 sm:text-2xl lg:mt-5 lg:py-3.5 lg:text-xl"
          onClick={authMode === 'login' ? handleLogin : handleRegister}
          disabled={isLoading}
        >
          {isLoading ? 'Isleniyor...' : authMode === 'login' ? 'Giris Yap' : 'Kayit Ol'}
        </button>
        <button
          className="mt-3 w-full rounded-lg border py-3 text-sm sm:mt-6 sm:py-5 sm:text-xl lg:mt-4 lg:py-3 lg:text-base"
          onClick={() => {
            setAuthMode(authMode === 'login' ? 'register' : 'login')
            setError('')
            setSuccess('')
          }}
        >
          {authMode === 'login' ? (
            <>Hesabin yok mu? <b>Kayit Ol</b></>
          ) : (
            <>Zaten hesabin var mi? <b>Giris Yap</b></>
          )}
        </button>
        {authMode === 'login' && (
          <>
            <p className="mt-4 text-center text-sm text-slate-500 sm:mt-10 sm:text-xl lg:mt-5 lg:text-base">veya</p>
            <button className="mt-3 w-full rounded-lg border py-3 text-sm sm:mt-6 sm:py-5 sm:text-xl lg:mt-4 lg:py-3 lg:text-base">Google ile devam et</button>
            <button className="mt-2.5 w-full rounded-lg border py-3 text-sm sm:mt-4 sm:py-5 sm:text-xl lg:mt-3 lg:py-3 lg:text-base">Apple ile devam et</button>
          </>
        )}
        <p className="mt-3 flex justify-center gap-2 text-xs text-slate-500 sm:mt-10 sm:text-lg lg:mt-5 lg:text-sm"><ShieldCheck className="h-4 w-4 text-[#b9824e] sm:h-6 sm:w-6 lg:h-5 lg:w-5" /> Guvenliginiz bizim icin onceliklidir.</p>
      </section>
    </main>
  )
}

function Input({
  icon: Icon,
  rightIcon: RightIcon,
  placeholder,
  value,
  onChange,
  type = 'text',
}: {
  icon: LucideIcon
  rightIcon?: LucideIcon
  placeholder: string
  value?: string
  onChange?: (value: string) => void
  type?: string
}) {
  return (
    <label className="flex h-12 items-center gap-4 rounded-lg border px-5 sm:h-20 sm:gap-5 sm:px-6 lg:h-14 lg:px-5">
      <Icon className="h-5 w-5 sm:h-8 sm:w-8 lg:h-6 lg:w-6" />
      <input
        className="min-w-0 flex-1 text-base outline-none sm:text-2xl lg:text-lg"
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange?.(event.target.value)}
        type={type}
      />
      {RightIcon && <RightIcon className="h-6 w-6 text-slate-500 sm:h-8 sm:w-8 lg:h-6 lg:w-6" />}
    </label>
  )
}

function Rating({ room, large = false }: { room: Room; large?: boolean }) {
  const rating = Math.max(0, Math.min(5, Number(room.rating) || 0))
  const filledStars = Math.round(rating)

  return (
    <div className={`mt-3 flex items-center gap-2 ${large ? 'text-2xl' : 'text-sm'}`}>
      <span className="flex">
        {Array.from({ length: 5 }).map((_, index) => (
          <Star
            key={index}
            className={`h-5 w-5 ${
              index < filledStars
                ? 'fill-[#e58a28] text-[#e58a28]'
                : 'fill-slate-200 text-slate-300'
            }`}
          />
        ))}
      </span>
      <b className="text-[#e58a28]">{rating.toLocaleString('tr-TR', { maximumFractionDigits: 1 })}</b>
    </div>
  )
}

function Badge({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  return <span className="flex items-center gap-2"><Icon className="h-6 w-6 text-[#d19855]" /> {label}</span>
}

function MobileNav({ onNavigate, active }: { onNavigate: (page: Page) => void; active: Page }) {
  const items = [
    ['Ana Sayfa', Home, 'home'],
    ['Oteller', Hotel, 'hotels'],
    ['Odalar', Search, 'rooms'],
    ['Rezervasyonlarim', CalendarDays, 'reservations'],
  ] as const
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 grid grid-cols-4 border-t bg-white px-2 py-3 lg:hidden">
      {items.map(([label, Icon, page]) => (
        <button key={label} className={`flex flex-col items-center gap-1 text-xs ${active === page ? 'text-[#071735]' : 'text-slate-500'}`} onClick={() => onNavigate(page)}>
          <Icon className="h-7 w-7" /> {label}
        </button>
      ))}
    </nav>
  )
}

function Footer() {
  return (
    <footer className="hidden border-t border-[#eadfD2] bg-white lg:block">
      <div className="mx-auto grid max-w-[1380px] grid-cols-4 gap-10 px-5 py-8">
        <div>
          <h3 className="font-serif text-3xl font-semibold">Luna<span className="text-[#b9824e]">Stay</span></h3>
          <p className="mt-3 text-sm text-slate-600">Konforlu ve unutulmaz konaklama deneyimleri sunan premium otel markasi.</p>
        </div>
        <div><b>Kesfet</b><p className="mt-3 text-sm text-slate-600">Oteller<br />Odalar</p></div>
        <div><b>Bize Ulasin</b><p className="mt-3 text-sm text-slate-600">Bodrum / Mugla<br />0850 123 45 67<br />info@lunastay.com</p></div>
        <div><b>E-bultenimize Abone Olun</b><div className="mt-3 flex rounded border"><input className="min-w-0 flex-1 px-3" placeholder="E-posta adresiniz" /><button className="bg-[#071735] px-4 text-white">→</button></div></div>
      </div>
      <div className="bg-[#071735] px-5 py-4 text-center text-sm text-white">© 2025 LunaStay. Tum haklari saklidir.</div>
    </footer>
  )
}

export default App
