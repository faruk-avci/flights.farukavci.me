// Airlines you can pick in /admin. The color is used for the ticket header.
// Add your own: { name: 'Airline name', color: '#hex' }
const AIRLINES = [
  { name: 'Turkish Airlines', color: '#C8102E' },
  { name: 'Pegasus', color: '#FDB913' },
  { name: 'AJet', color: '#1D1D5C' },
  { name: 'SunExpress', color: '#F6A800' },
  { name: 'Lufthansa', color: '#05164D' },
  { name: 'British Airways', color: '#075AAA' },
  { name: 'KLM', color: '#00A1DE' },
  { name: 'Air France', color: '#002157' },
  { name: 'Emirates', color: '#D71921' },
  { name: 'Qatar Airways', color: '#5C0632' },
  { name: 'Wizz Air', color: '#C6007E' },
  { name: 'Ryanair', color: '#073590' },
  { name: 'easyJet', color: '#FF6600' },
];

const DEFAULT_AIRLINE_COLOR = '#3B4252';

function airlineColor(name) {
  return AIRLINES.find((a) => a.name === name)?.color || DEFAULT_AIRLINE_COLOR;
}

// Dark text on light colors (e.g. Pegasus yellow), white text otherwise.
function textOn(hex) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255];
  return 0.299 * r + 0.587 * g + 0.114 * b > 160 ? '#1a1a1a' : '#ffffff';
}
