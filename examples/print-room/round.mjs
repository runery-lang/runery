export default ({ G, C, p, shoulder }) => {
  const shell = shoulder(p.bowl, 362)
  const counter = shoulder(p.bowl - p.stem, 362 - p.hair)
  G('O', C(shell.close(), counter.close()).translate(0, 350), 37)
}
