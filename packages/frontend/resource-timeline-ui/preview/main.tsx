import { createRoot } from 'react-dom/client'

import '../src/styles.css'
import { PreviewApp } from './PreviewApp'

const container = document.getElementById('root')
if (container) createRoot(container).render(<PreviewApp />)
