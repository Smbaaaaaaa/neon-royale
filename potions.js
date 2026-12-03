export const POTIONS = {
  luck5: { name: 'Glückstrank +5 %', hint: 'Eine verlorene Runde wird mit 5 % Chance zum Gewinn.' },
  luck10: { name: 'Glückstrank +10 %', hint: 'Eine verlorene Runde wird mit 10 % Chance zum Gewinn.' },
  luck15: { name: 'Glückstrank +15 %', hint: 'Eine verlorene Runde wird mit 15 % Chance zum Gewinn.' },
  luck100: { name: 'Ultra-Glückstrank 100 %', hint: 'Garantierter Gewinn bei dieser einen Runde.' },
}
const NAMES = { red: 'Rot', black: 'Schwarz', even: 'Gerade', odd: 'Ungerade', low: '1 bis 18', high: '19 bis 36', d1: '1. Dutzend', d2: '2. Dutzend', d3: '3. Dutzend', c1: 'Spalte 1', c2: 'Spalte 2', c3: 'Spalte 3' }
export const keyLabel = (k, labels) => (labels && labels[k]) || NAMES[k] || (k && k[0] === 'n' ? 'Zahl ' + k.slice(1) : k)
