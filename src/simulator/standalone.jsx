import React from 'react'
import { createRoot } from 'react-dom/client'
import DbSimulator from './DbSimulator.jsx'
import '../styles.css'
import './simulator.css'

// Einstiegspunkt für die Einzeldatei (public/db-simulator-3d.html).
// Kein Router, kein Login, kein Casino: nur der 3D-Zugsimulator.
createRoot(document.getElementById('root')).render(<DbSimulator />)
