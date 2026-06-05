const roleClaim = 'http://schemas.microsoft.com/ws/2008/06/identity/claims/role'

type JwtPayload = {
  sub?: string
  name?: string
  role?: string
  exp?: number
  [roleClaim]?: string
}

export function decodeJwtPayload(token: string): JwtPayload {
  const [, payload] = token.split('.')

  if (!payload) {
    return {}
  }

  try {
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/')
    const json = decodeURIComponent(
      atob(normalized)
        .split('')
        .map((char) => `%${`00${char.charCodeAt(0).toString(16)}`.slice(-2)}`)
        .join(''),
    )

    return JSON.parse(json) as JwtPayload
  } catch {
    return {}
  }
}

export function getRoleFromToken(token: string) {
  const payload = decodeJwtPayload(token)
  return payload[roleClaim] ?? payload.role ?? ''
}

export function getEmailFromToken(token: string) {
  return decodeJwtPayload(token).name ?? ''
}

export function isTokenExpired(token: string) {
  const exp = decodeJwtPayload(token).exp

  if (!exp) {
    return false
  }

  return exp * 1000 <= Date.now()
}
