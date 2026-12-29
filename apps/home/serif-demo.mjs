import { family, range, rect, stem } from 'runery-lang'

export function draw(reach) {
  const serif = { reach, rise: 40, lip: 16 }
  const post = stem([0, 0], [0, 700], 96, {
    top: serif,
    bottom: serif
  })

  const H = [
    post,
    post.translate(420, 0),
    rect(0, 330, 420, 40)
  ]
  const I = [post]
  return { H, I }
}

const font = family('HI', { reach: range(60, 24, 80) })
for (const key of 'HI') font.letter(key, ({ reach }) => draw(reach)[key], 40)
export default font
