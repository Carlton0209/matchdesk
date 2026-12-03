import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ThemeProvider } from '@ui5/webcomponents-react'
import { setTheme } from '@ui5/webcomponents-base/dist/config/Theme.js'
import '@ui5/webcomponents-react/dist/Assets-fetch.js'
import './icons'
import App from './App'
import './index.css'

const dark = window.matchMedia?.('(prefers-color-scheme: dark)').matches
void setTheme(dark ? 'sap_horizon_dark' : 'sap_horizon')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <App />
    </ThemeProvider>
  </StrictMode>,
)
