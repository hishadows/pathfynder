import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'

// After a new deploy the old screen files are gone: load the new version (at most once a minute).
window.addEventListener('vite:preloadError', (e) => {
  if (Date.now() - Number(sessionStorage.getItem('hq_reloaded') ?? 0) < 60_000) return
  sessionStorage.setItem('hq_reloaded', String(Date.now()))
  e.preventDefault()
  location.reload()
})

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
