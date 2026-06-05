import axios from 'axios'

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
})

api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem('lunastay_token')

  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }

  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      sessionStorage.removeItem('lunastay_role')
      sessionStorage.removeItem('lunastay_email')
      sessionStorage.removeItem('lunastay_token')
      window.dispatchEvent(new Event('lunastay-auth-expired'))
    }

    return Promise.reject(error)
  },
)
