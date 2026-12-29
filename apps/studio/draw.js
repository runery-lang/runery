export const $ = (key) => document.getElementById(key)
const paths = {
  down: 'M6 9l6 6 6-6',
  edit: 'M3 21l5-1 13-13-4-4L4 16l-1 5Zm11-15 4 4',
  close: 'M5 5l14 14M5 19 19 5',
}
export function icon(name, size = 16) {
  return (
    '<svg width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 24 24" aria-hidden="true"><path d="' +
    paths[name] +
    '" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  )
}
