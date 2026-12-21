/**
 * The English names and descriptions of the items the engine and the palette list ship with, keyed
 * by each item's stable ID. The UI looks them up by ID and falls back to the text in the data.
 */
export default {
  rulesetLabel: '{{name}} ({{classification}})',
  rulesetNames: {
    standard: "Conway's Game of Life",
    highlife: 'HighLife',
    'day-and-night': 'Day & Night',
    'life-without-death': 'Life without Death',
  },
  ruleNames: {
    survival2: 'Underpopulation',
    survival3: 'Survival',
    birth3: 'Reproduction',
    birth6: 'HighLife Reproduction (B6)',
    experimentalSpeciesCompetitionBirth: 'Competition Birth',
    experimentalSpeciesCompetitionDominantBirth: 'Competition Dominant Birth',
    experimentalSpeciesCompetitionTieBreakBirth: 'Competition Tie-Break Birth',
    death: 'Overpopulation',
  },
  ruleDescriptions: {
    survival2: 'Live cells with fewer than two live neighbors die, as if by underpopulation.',
    survival3: 'Live cells with two or three live neighbors live on to the next generation.',
    birth3:
      'Dead cells with exactly three live neighbors become live cells, as if by reproduction.',
    birth6: 'Dead cells with exactly six live neighbors become live cells (HighLife B6 rule).',
    experimentalSpeciesCompetitionBirth:
      'Mixed-species births use competition modifiers instead of default color assignment',
    experimentalSpeciesCompetitionDominantBirth:
      'When mixed-species births occur, the color with the highest neighbor count wins reproduction',
    experimentalSpeciesCompetitionTieBreakBirth:
      'When species competition ties, births randomly choose among the tied colors instead of failing',
    death: 'Live cells with more than three live neighbors die, as if by overpopulation.',
  },
  palettes: {
    classic: { name: 'Classic Green', description: 'Traditional green color scheme' },
    github: {
      name: 'GitHub Contributions',
      description: 'GitHub contributions graph inspired palette',
    },
    ocean: { name: 'Ocean Blue', description: 'Cool ocean blue theme' },
    sunset: { name: 'Sunset Orange', description: 'Warm sunset orange theme' },
  },
};
