export const BETS = [2, 5, 10, 20, 50, 100, 500, 1000, 10000, 100000, 1000000, 10000000] // wählbare Einsätze/Chipwerte in RC; die Gewinntabelle der Slot Machine gilt für 2 RC und skaliert mit dem Einsatz
export const games = [
  { id: 'slots', name: 'Slot Machine', blurb: 'Fünf Walzen, Hebel, 9 Gewinnlinien.', path: '/spiele/slots', featured: true },
  { id: 'roulette', name: 'Roulette', blurb: 'Europäisches Roulette mit einer Null.', path: '/spiele/roulette' },
  { id: 'blackjack', name: 'Blackjack', blurb: 'Schlag den Dealer, ohne über 21 zu gehen.', path: '/spiele/blackjack' },
  { id: 'poker', name: 'Video Poker', blurb: 'Jacks or Better: halte die besten Karten.', path: '/spiele/poker' },
  { id: 'scratch', name: 'Rubbellose', blurb: 'Rubble die Folie mit der Royal-Münze frei.', path: '/spiele/rubbellose' },
  { id: 'plinko', name: 'Royal Plinko', blurb: 'Automat: Die Kugel fällt durch die Stifte, die Ränder zahlen am meisten.', path: '/spiele/plinko' },
  { id: 'wheel', name: 'Glücksrad', blurb: 'Automat: Dreh am Rad, bis zu 4-fach.', path: '/spiele/gluecksrad' },
  { id: 'coinflip', name: 'Münzwurf', blurb: 'Automat: Kopf oder Zahl mit der Royal-Münze.', path: '/spiele/muenzwurf' },
  { id: 'dice', name: 'Würfeltisch', blurb: 'Zwei 3D-Würfel, Wetten auf Summe, Pasch und mehr.', path: '/spiele/wuerfeltisch' },
  { id: 'holdem', name: "Texas Hold'em", blurb: 'Mehrspieler-Poker mit Blinds, Erhöhen und All-in.', path: '/multiplayer' },
]
