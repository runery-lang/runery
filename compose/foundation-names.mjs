// Keep the construction IDs stable in saved recipes and linked projects.
export const foundationNames = Object.freeze({
  geometric: 'Tilney',
  roman: 'Ferrars',
  editorial: 'Younge',
  mono: 'Yates',
  woodhouse: 'Woodhouse',
  harville: 'Harville',
  octavo: 'Annesley',
  script: 'Musgrove',
})

const byName = new Map(Object.entries(foundationNames).map(([id, name]) => [name.toLowerCase(), id]))
export function foundationId(name) {
  return typeof name === 'string' ? byName.get(name.toLowerCase()) ?? name : name
}
