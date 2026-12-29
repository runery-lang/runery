export default ({ G, post, rect, p }) => {
  G('I', post(0, { reach: 72 }), 40)
  G('H', [post(0), post(418), rect(0, 350 - p.hair / 2, 418, p.hair)], 40)
}
