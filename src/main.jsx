import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App'
import cursorUrl from './assets/xmenu-cursor.svg'
import './index.css'

document.documentElement.style.cursor = `url("${cursorUrl}") 4 4, auto`

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </React.StrictMode>,
)
