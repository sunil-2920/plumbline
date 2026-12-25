import { createRoot } from 'react-dom/client'
import '@fontsource-variable/figtree'
import '@fontsource/barlow-condensed/600.css'
import './style.css'
import { App } from './ui/App'
import { dressBars } from './ui/native'
dressBars()
createRoot(document.getElementById('root')!).render(<App />)
