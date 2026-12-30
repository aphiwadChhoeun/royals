import { createRoot } from 'react-dom/client'
import '@fontsource/im-fell-english/400.css'
import '@fontsource/im-fell-english/400-italic.css'
import '@fontsource/kaushan-script/400.css'
import './styles.css'
import { App } from './ui/App'
createRoot(document.getElementById('root')!).render(<App />)
