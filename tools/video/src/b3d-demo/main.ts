// Entrada do navegador. A lista de frentes vem de variantes.ts (gerado por build.mjs a partir das
// pastas src/b3d-*/demo.ts que existem); a régua "Hoje" vem sempre primeiro.
import { VARIANTES } from './variantes';
import { iniciaVisor } from './visor';

iniciaVisor(VARIANTES);
