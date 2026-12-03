// Zentrale Liste aller Arcade-Spiele. Ein neues Spiel braucht nur hier einen Eintrag, eine Komponente in ./games und eine Zeile in arcade_games (SQL).
import { lazy } from 'react'
export const GAMES = [
  { id: 'catch', name: 'Münzregen', icon: 'i_catch', diff: 2, players: '1 Spieler', ctrl: 'Maus oder Finger', secs: 30,
    desc: 'Fang die fallenden Münzen mit dem Korb und weich den Bomben aus.', rules: ['Bewege den Korb mit Maus oder Finger.', 'Münzen geben +1, Bomben ziehen 3 Punkte ab.', '40 Münzen bringen die volle Punktzahl.'],
    Comp: lazy(() => import('./games/Catch.jsx')) },
  { id: 'memory', name: 'Royal Memory', icon: 'i_memory', diff: 1, players: '1 Spieler', ctrl: 'Tippen', secs: 60,
    desc: 'Finde alle sechs Paare mit möglichst wenigen Zügen.', rules: ['Tippe zwei Karten an, gleiche Bilder bleiben offen.', 'Weniger Züge bedeuten mehr Punkte.', 'Perfekt sind 6 Züge.'],
    Comp: lazy(() => import('./games/Memory.jsx')) },
  { id: 'timing', name: 'Timing-Meister', icon: 'i_timing', diff: 3, players: '1 Spieler', ctrl: 'Tippen', secs: 30,
    desc: 'Stoppe den Balken in der Mitte. Fünf Runden, jede wird schneller.', rules: ['Tippe auf STOPP, wenn der Block in der Mitte ist.', 'Mitte gibt 3 Punkte, nah dran 2 oder 1.', 'Die Zone wird jede Runde kleiner.'],
    Comp: lazy(() => import('./games/Timing.jsx')) }
]
export const GAME_NAMES = Object.fromEntries(GAMES.map(g => [g.id, g.name]))
export const TIER = ['', 'TEILNAHME', 'BRONZE', 'SILBER', 'GOLD', 'PERFEKT']
