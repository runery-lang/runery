import { foundationInk } from './foundation-ink.mjs'
import { foundationId } from './foundation-names.mjs'
// A foundation is a deterministic source generator. Both routes end in ordinary
// .letters files and share the same proof, validation and export code.
import { measure, form, controlValues } from './foundation-controls.mjs'
import { reviseExpression } from './part-options.mjs'
import { loopControls } from './serif-loop.mjs'
import { applySerifTail, serifTailControls } from './serif-tail.mjs'
import { figureOne, figureOneControls } from './figure-one.mjs'
import { familyOptions } from './family-options.mjs'
import { romanRegistry, romanFoundation } from './roman-foundation.mjs'
import { octavoControls, textFigures, figureFit } from './octavo.mjs'
import { geometric } from './geometric.mjs'
import { editorialRegistry, editorial } from './editorial-foundation.mjs'
import { geometricAlternates } from './geometric-alternates.mjs'

import { generate as mono, monoRegistry } from './mono-foundation.mjs'
import { generate as humanist, humanistRegistry } from './humanist-foundation.mjs'
import { generate as oldstyle, oldstyleRegistry } from './oldstyle-foundation.mjs'

import {script, scriptRegistry} from './musgrove.mjs'

import { harville, harvilleRegistry } from "./harville.mjs"

import { woodhouse, woodhouseRegistry } from './woodhouse.mjs'

const nativePrograms = { woodhouse, harville, mono, humanist, oldstyle, script }

const slant = measure('Slant', 'Posture', 0, -10, 14, 1, 'Oblique angle in degrees.')
const rhythm={
  spacing:measure('Letter spacing','Spacing',1,.8,1.45,.01,'Scale the optical targets and model sidebearings before pair fitting.'),
  wordSpace:measure('Word space','Spacing',1,.7,1.55,.01,'Set the blank between words independently of letter spacing.'),
}
const uForm=form('Lowercase u','Construction',['stem','round'],'Choose a returning shoulder with an upright or a continuous round bottom.')
const details={
  uForm,
  dotForm:form('Dot shape','Details',['round','square','diamond'],'Shape of the dots on i, j and related punctuation.'),
  dotScale:measure('Dot size','Details',1,.76,1.29,.01,'Change the size of the dots over i and j.'),
  dotLift:measure('Dot lift','Details',0,-32,56,1,'Move the dots above i and j while keeping their stems.'),
  zeroForm:geometricAlternates.zeroForm,
  fourForm:geometricAlternates.fourForm,
  sevenBar:geometricAlternates.sevenBar,
}
const romanFields = Object.freeze({...romanRegistry,...details,...rhythm,...serifTailControls,...figureOneControls,...loopControls})
// Legacy constructions stay addressable by name for existing recipes, outside the new-design menu.
export const registry = Object.freeze(Object.defineProperties({
  geometric: Object.freeze({
    width: measure('Width', 'Proportions', 1, 0.78, 1.15, 0.01, 'Horizontal skeleton scale before inking.'),
    capHeight: measure('Cap height', 'Proportions', 700, 660, 750, 1, 'Capital alignment in font units.'),
    xHeight: measure('X-height', 'Proportions', 500, 460, 540, 1, 'Lowercase alignment in font units.'),
    ascender: measure('Ascender','Proportions',740,680,815,1,'Height of tall lowercase letters, independent of the capitals.'),
    descender: measure('Descender','Proportions',210,180,275,1,'Depth of g, j, p, q, y and thorn below the baseline.'),
    shoulderWidth: measure('Arch width','Proportions',1,.92,1.16,.01,'Distance between the posts of n, m, h and u relative to the family.'),
    weight: measure('Weight', 'Stroke', 86, 66, 132, 1, 'Vertical stem thickness in font units.'),
    contrast: measure(
      'Contrast',
      'Stroke',
      0.08,
      0,
      0.24,
      0.01,
      'Fraction removed from horizontal stroke thickness.',
    ),
    roundness: measure('Roundness', 'Curves', 1, 0.9, 1.1, 0.01, 'Fullness of round bowls.'),
    shoulder: measure('Arch fullness','Curves',0,-.055,.085,.005,'Larger values hold the shoulders flatter before turning.'),
    shoulderJoin: measure('Arch join','Curves',.44,.35,.52,.01,'Height where the counter meets the straight post, relative to x-height.'),
    notch: measure('Bowl join','Curves',0,-.045,.045,.001,'Height of the outer notches on b, d, p, q, a and g.'),
    terminalCut: measure('Terminal cut','Curves',0,-.075,.075,.005,'Angle of the exposed end of C, G and c, as a fraction of a quarter turn.'),
    aperture: measure('Aperture', 'Curves', 0, -15, 15, 1, 'Increase to open the mouth of e.'),
    bar: measure('Crossbar', 'Construction', 342, 285, 400, 1, 'Capital crossbar position.'),
    aForm: Object.freeze({
      label: 'Lowercase a',
      group: 'Construction',
      default: 'single',
      choices: Object.freeze(['single', 'double']),
      description: 'Choose the number of storeys.',
    }),
    yForm: Object.freeze({
      label: 'Lowercase y',
      group: 'Construction',
      default: 'swept',
      choices: Object.freeze(['swept', 'straight']),
      description: 'Turn the descender into a hook or continue the diagonal.',
    }),
    gForm: form('Lowercase g','Construction',['single','double'],'Use an open hook or a closed lower loop with a link and an ear.'),
    earLength: measure('g ear length','Construction',1,.7,1.45,.01,'Length of the ear on a double-storey g.','gForm','double'),
    gExit: measure('g tail length','Construction',1,.84,1.16,.01,'Horizontal reach from the lowest part of the open g loop to the cut.','gForm','single'),
    gLift: measure('g tail lift','Construction',0,-16,20,1,'Height adjustment of the open tail on a single-storey g.','gForm','single'),
    hookLift: measure('Hook lift','Curves',.22,.12,.36,.01,'Rise of the short return on f, j, t and hooked l relative to its run.'),
    hookCut: measure('Hook cut','Details',24,-6,33,1,'Angle of the cut on f, j, t and hooked l in degrees from vertical.','hookEnd',['cut','hollow']),
    lForm: form('Lowercase l','Construction',['straight','hooked','footed'],'Keep a straight ascender, curve its exit or project a foot.'),
    dotForm: form('Dot shape','Details',['round','square','diamond'],'Shape shared by i, j and matching punctuation.'),
    dotScale: measure('Dot size','Details',1,.8,1.3,.01,'Optical size of dots in relation to the stem.'),
    dotGap: measure('Dot height','Details',164,126,207,1,'Height of the dot center above the x-height.'),
    serifStyle: form('Serif profile','Serifs',['bracketed','slab','wedge','flare'],'Shape of the transition from stem to serif.','serif'),
    serifWeight: measure('Serif weight', 'Serifs', 0.36, 0.24, 0.64, 0.01, 'Thickness at the end of a serif as a fraction of the stem.', 'serif'),
    serif: measure('Serif reach', 'Serifs', 0, 0, 60, 1, 'Projection beyond the stem. Zero selects sans.'),
    serifBracket: measure(
      'Bracket rise',
      'Serifs',
      0.46,
      0.3,
      0.65,
      0.01,
      'Rise as a fraction of stem weight.',
      'serif',
    ),
    serifTension: measure(
      'Bracket tension',
      'Serifs',
      0.72,
      0.45,
      0.85,
      0.01,
      'Curvature of the stem-to-foot transition.',
      'serif',
    ),
    cup: measure('Cup depth', 'Serifs', 0, 0, 15, 1, 'Depth of the hollow under a serif.', 'serif'),
    slant,
    ...geometricAlternates,
    uForm,
    legLength: measure('R leg length','Capitals',1,.87,1.16,.01,'Horizontal reach of the leg relative to the bowl for all three constructions.'),
    mWidth: measure('M width','Capitals',1,.87,1.18,.01,'Set the distance between the uprights of M relative to the family.'),
    nWidth: measure('N width','Capitals',1,.85,1.18,.01,'Set the distance between the uprights of N relative to the family.'),
    braceWeight: measure('M and N diagonals','Capitals',.96,.82,1.04,.01,'Pressure of diagonals between upright strokes after slant.'),
    beakDepth: measure('Beak depth','Serifs',1.24,.8,1.48,.01,'Drop of the short ends of E F L T and Z relative to the base serif reach.','serif'),
    forkHeight: measure('Y fork height','Capitals',317,260,383,1,'Height where the two arms land on the stem at the standard cap height.'),
    forkSpread: measure('Y spread','Capitals',1,.83,1.16,.01,'Horizontal reach of each arm relative to the family.'),
    forkWeight: measure('Y arm weight','Capitals',.93,.84,1.02,.01,'Normal pressure of the two arms after the writing angle is applied.'),
    ...rhythm,
    vWidth: measure('v and y width','Construction',1,.88,1.19,.01,'Spread the arms of v and y together.'),
    vWeight: measure('v and y weight','Stroke',.95,.83,1.04,.01,'Arm pressure relative to the stem, measured after slant.'),
    yExit: measure('y tail length','Construction',1,.8,1.31,.01,'Length of the hook below the vertex.','yForm','swept'),
    yLift: measure('y tail lift','Curves',.19,.05,.55,.01,'Rise of the tail at the cut.','yForm','swept'),
    rWidth: measure('r width','Construction',1,.88,1.22,.01,'Reach of the free shoulder from the upright.'),
    rEnd: form('r terminal','Details',['cut','beak','round'],'Finish the shoulder with a cut, angled beak or round end.'),
    rDrop: measure('r terminal drop','Details',1,.8,1.46,.01,'Drop of the terminal below the inside of the shoulder.'),
    rJoin: measure('r shoulder join','Curves',.42,.36,.54,.01,'Height where the shoulder leaves its stem, relative to the x-height.'),
    hookEnd: form('Hook ending','Details',['cut','round','hollow'],'Finish the free ends of f, j, t, hooked l and swept y together.'),
  }),
  roman: romanFields,
  editorial: Object.freeze({...editorialRegistry,...details,...rhythm,...serifTailControls,...figureOneControls,...loopControls}),
  mono: monoRegistry,
  script: scriptRegistry,
  woodhouse: woodhouseRegistry,
  harville: harvilleRegistry,
  octavo: octavoControls(romanFields),
}, { oldstyle: { value:oldstyleRegistry }, humanist: { value:humanistRegistry } }))

// Keep the original tuple API for numeric consumers.
export const controls = Object.fromEntries(
  Object.getOwnPropertyNames(registry).map(name => [
    name,
    Object.fromEntries(
      Object.entries(registry[name]).map(([key, v]) => [
        key,
        v.choices ? [v.default, ...v.choices] : [v.default, v.min, v.max],
      ]),
    ),
  ]),
)
export function parameters(name, patch = {}) {
  name = foundationId(name)
  if (typeof name !== 'string' || !Object.hasOwn(registry, name))
    throw Error('Choose ' + Object.keys(registry).join(', '))
  const values = controlValues(name, registry[name], patch)
  // Preserve the established 40-unit rise when opening a recipe that
  // predates independent ascenders. Explicit controls remain independent.
  if (name === 'geometric' && !Object.hasOwn(patch,'ascender')) values.ascender=values.capHeight+40
  if (name === 'geometric' && values.cup && !values.serif)
    throw Error('A cup needs a serif. Try --set serif=48,cup=10')
  return values
}
export async function foundation(name, patch = {}) {
  return renderRecipe({name,values:patch})
}

// A recipe is plain data. Override one named clause in a generated row while
// preserving its siblings, references and the drawing's current pen settings.
export function recipe(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw Error('Expected a foundation recipe')
  const { version = 2, values = {}, parts = {} } = input
  const name = foundationId(input.name)
  if (version !== 2) throw Error('Unsupported foundation recipe version ' + version)
  if (!parts || Array.isArray(parts) || typeof parts !== 'object') throw Error('Expected named parts')
  for (const [key, clause] of Object.entries(parts)) {
    if (
      !/^(?:_[a-zA-Z0-9_]+|[^.\s:])\.[A-Za-z][A-Za-z0-9_]*$/u.test(key) ||
      typeof clause !== 'string' ||
      !clause.trim() ||
      /[;#\r\n]/.test(clause)
    )
      throw Error('Expected one drawing expression for ' + key)
  }
  return {
    version,
    name,
    values: parameters(name, values),
    ...(Object.keys(parts).length && { parts: { ...parts } }),
  }
}

export async function varyRecipe(input,options={}) {
  // The notation reader can expand a foundation synchronously. Load the
  // proposal search (which itself reads notation) only when requested.
  const {selectVariation}=await import('./variation.mjs')
  const current=recipe(input)
  return (await selectVariation(registry[current.name],current,options,renderRecipe)).recipe
}

// The short program spells out decisions that differ from the defaults.
// Reopening it reuses the installed construction library. renderRecipe
// instead returns the expanded drawing with all of its local pieces.
export function program(input) {
  const {name,values,parts}=recipe(input)
  const defaults=parameters(name)
  if (name === 'geometric') defaults.ascender = values.capHeight + 40
  const first=['foundation',name]
  for (const [key,v] of Object.entries(values))
    if(v!==defaults[key])first.push(key+'='+v)
  const edits=Object.entries(parts??{}).map(([id,expr])=>'replace '+id+': '+expr)
  return [first.join(' '),...edits,''].join('\n')
}

export async function renderRecipe(input,options) {
  return sourceForRecipe(input,options)
}

export function sourceForRecipe(
  input,
  { previous = false, beforeShoulders = false, beforeAnatomy = false, beforeRefinement = false, draftKeys } = {},
) {
  const { name, values, parts } = recipe(input)
  const base = name === 'octavo' ? 'roman' : name
  const native=base==='roman'?romanRegistry:name==='editorial'?editorialRegistry:undefined
  const body=native?Object.fromEntries([...Object.keys(native),...Object.keys(loopControls)].map(k=>[k,values[k]])):values
  if (name === 'octavo') {
    const fit = figureFit('7', values)
    body.sevenAspect = fit.x / fit.y
  }
  const generate = nativePrograms[name]
  let text = generate ? generate(values) :
    name === 'geometric'
      ? geometric(values, { previous, beforeShoulders, beforeAnatomy, beforeRefinement })
      : base === 'roman'
        ? romanFoundation(body, { draftKeys, roundU: values.uForm==='round', beforeShoulders: previous || beforeShoulders, beforeRefinement: beforeAnatomy || beforeRefinement })
        : editorial(body, previous || beforeShoulders || beforeAnatomy || beforeRefinement)
  if (!generate&&!previous&&!beforeShoulders&&!beforeAnatomy&&!beforeRefinement) {
    if (native) {
      text = applySerifTail(text, values)
      text = figureOne(text, base, values)
    }
    text=familyOptions(text,base,values)
    if (name === 'octavo') text = textFigures(text,values)
  }
  // Reproduce the exact managed metric line from the first v2 generator.
  if (previous && name === 'roman') text = text.replace('gap 62 minimum 40', 'gap 62 minimum 16')
  if (previous && name === 'editorial') text = text.replace('gap 48 minimum 40', 'gap 48 minimum 26')
  if (!previous && !beforeShoulders && !beforeAnatomy && !beforeRefinement) {
    // The free terminals and serif brackets have their own authored radii.
    if (name === 'geometric' && !values.serif)
      text += '\ncurveFit regular' + (values.hookEnd === 'round' || values.rEnd === 'round'
        ? ' fairKeys BDPQRUabdgmnpqu' : '') + '\n'
    if (['mono', 'humanist', 'oldstyle'].includes(name)) text += '\ncurveFit strong\n'
  }
  if (!previous && !beforeShoulders && !beforeAnatomy && !beforeRefinement) {
    text = foundationInk(text, name, values, registry[name], parts)
  }
  if (!parts) return text
  const pending = new Set(Object.keys(parts))
  const rows = mapParts(text, (id, original) => (pending.delete(id) ? reviseExpression(original, parts[id]) : original))
  if (pending.size) throw Error('Missing named part in this construction: ' + [...pending].join(', '))
  return rows.join('\n')
}

// Operate on the canonical single-line rows emitted by foundation generators.
// General handwritten notation is handled separately by the letters parser.
function mapParts(text, visit) {
  return text.split('\n').map((row) => {
    const sep = row.indexOf(': ')
    if (sep < 0) return row
    const glyph = row.slice(0, sep)
    return (
      row.slice(0, sep + 2) +
      row
        .slice(sep + 2)
        .split('; ')
        .map((term) => {
          const at = term.indexOf('=')
          if (at < 0 || term.startsWith("adv=") || !/^[A-Za-z][A-Za-z0-9_]*$/.test(term.slice(0, at))) return term
          const id = glyph + '.' + term.slice(0, at)
          return term.slice(0, at + 1) + visit(id, term.slice(at + 1))
        })
        .join('; ')
    )
  })
}
export function namedParts(text) {
  const parts = {}
  mapParts(text, (id, expression) => (parts[id] = expression))
  return parts
}
