// Matriz de reglas de re-aplicación (verificación idea #5)
import { pickCycleDays, totalCyclesFor } from '../lib/program';

console.log('MADERA:            ', JSON.stringify(pickCycleDays('MADERA', [])));
console.log('GRANO+CONFIRMADA:  ', JSON.stringify(pickCycleDays('GRANO', [{ idLevel: 'CONFIRMADA' }])));
console.log('GRANO+PROBABLE:    ', JSON.stringify(pickCycleDays('GRANO', [{ idLevel: 'PROBABLE' }])));
console.log('GRANO preventivo:  ', JSON.stringify(pickCycleDays('GRANO', [])));
console.log('ciclos 60/75/90:   ', totalCyclesFor(60), totalCyclesFor(75), totalCyclesFor(90));
