import type data from './enData';
import type { Translation } from './translation';

/** The Spanish names and descriptions of the engine's rulesets and rules and the color palettes. */
const esData: Translation<typeof data> = {
  rulesetLabel: '{{name}} ({{classification}})',
  rulesetNames: {
    standard: 'Juego de la Vida de Conway',
    highlife: 'HighLife',
    'day-and-night': 'Día y Noche',
    'life-without-death': 'Vida sin Muerte',
  },
  ruleNames: {
    survival2: 'Subpoblación',
    survival3: 'Supervivencia',
    birth3: 'Reproducción',
    birth6: 'Reproducción HighLife (B6)',
    experimentalSpeciesCompetitionBirth: 'Nacimiento por competencia',
    experimentalSpeciesCompetitionDominantBirth: 'Nacimiento dominante por competencia',
    experimentalSpeciesCompetitionTieBreakBirth: 'Nacimiento con desempate por competencia',
    death: 'Sobrepoblación',
  },
  ruleDescriptions: {
    survival2: 'Las células vivas con menos de dos vecinos vivos mueren, como por subpoblación.',
    survival3:
      'Las células vivas con dos o tres vecinos vivos continúan vivas en la siguiente generación.',
    birth3:
      'Las células muertas con exactamente tres vecinos vivos se vuelven vivas, como por reproducción.',
    birth6:
      'Las células muertas con exactamente seis vecinos vivos se vuelven vivas (regla B6 de HighLife).',
    experimentalSpeciesCompetitionBirth:
      'Los nacimientos de especies mezcladas usan modificadores de competencia en lugar de la asignación de color predeterminada',
    experimentalSpeciesCompetitionDominantBirth:
      'Cuando nacen células de especies mezcladas, el color con más vecinos gana la reproducción',
    experimentalSpeciesCompetitionTieBreakBirth:
      'Cuando la competencia entre especies empata, los nacimientos eligen al azar entre los colores empatados en lugar de fallar',
    death: 'Las células vivas con más de tres vecinos vivos mueren, como por sobrepoblación.',
  },
  palettes: {
    classic: { name: 'Verde clásico', description: 'Esquema de color verde tradicional' },
    github: {
      name: 'Contribuciones de GitHub',
      description: 'Paleta inspirada en el gráfico de contribuciones de GitHub',
    },
    ocean: { name: 'Azul océano', description: 'Tema azul océano fresco' },
    sunset: { name: 'Naranja atardecer', description: 'Tema naranja atardecer cálido' },
  },
};

export default esData;
