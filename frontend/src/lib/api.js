import axios from 'axios'
// La sesión queda en una cookie HttpOnly, invisible al JavaScript del navegador.
const api = axios.create({baseURL:'/api', withCredentials:true})
api.interceptors.response.use(r=>r,err=>{
  if (err.response?.status === 401 && !['/auth/login','/auth/login/empleado','/auth/me'].includes(err.config?.url)) {
    if (window.location.pathname !== '/login') window.location.replace('/login')
  }
  return Promise.reject(err)
})
export default api
