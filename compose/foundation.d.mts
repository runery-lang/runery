export interface FoundationSettings {
  script: { pitch:number; dotScale:number; dotLift:number; wordSpace:number }
  geometric: {
    width: number
    capHeight: number
    xHeight: number
    ascender: number
    descender: number
    shoulderWidth: number
    weight: number
    contrast: number
    roundness: number
    shoulder: number
    shoulderJoin: number
    notch: number
    terminalCut: number
    aperture: number
    bar: number
    aForm: 'single' | 'double'
    yForm: 'swept' | 'straight'
    gForm: 'single' | 'double'
    earLength: number
    gExit: number
    gLift: number
    hookLift: number
    hookCut: number
    lForm: 'straight' | 'hooked' | 'footed'
    dotForm: 'round' | 'square' | 'diamond'
    dotScale: number
    dotGap: number
    serifStyle: 'bracketed' | 'slab' | 'wedge' | 'flare'
    serifWeight: number
    serif: number
    serifBracket: number
    serifTension: number
    cup: number
    slant: number
    legForm: 'straight' | 'curved' | 'swept'
    tailForm: 'crossing' | 'outward' | 'swept'
    tailLength: number
    iBars: 'natural' | 'barred'
    gSpur: 'plain' | 'spurred'
    mVertex: number
    oneFlag: 'diagonal' | 'short' | 'beaked'
    fourForm: 'closed' | 'open'
    sevenBar: 'plain' | 'crossed'
    zeroForm: 'plain' | 'slashed' | 'dotted'
    uForm: 'stem' | 'round'
    legLength: number
    mWidth: number
    nWidth: number
    braceWeight: number
    beakDepth: number
    forkHeight: number
    forkSpread: number
    forkWeight: number
    spacing: number
    wordSpace: number
    vWidth: number
    vWeight: number
    yExit: number
    yLift: number
    rWidth: number
    rEnd: 'cut' | 'beak' | 'round'
    rDrop: number
    rJoin: number
    hookEnd: 'cut' | 'round' | 'hollow'
  }
  roman: {
    width: number
    slant: number
    capHeight: number
    xHeight: number
    ascender: number
    descender: number
    aperture: number
    lip: number
    serifStyle: 'bracketed' | 'wedge' | 'slab' | 'hairline' | 'flare'
    aForm: 'double' | 'single'
    gForm: 'double' | 'single'
    tailLength: number
    legForm: 'swept' | 'straight'
    stem: number
    hair: number
    reach: number
    bracket: number
    tension: number
    cup: number
    roundness: number
    shoulder: number
    crossbar: number
    uForm: 'stem' | 'round'
    dotForm: 'round' | 'square' | 'diamond'
    dotScale: number
    dotLift: number
    zeroForm: 'plain' | 'slashed' | 'dotted'
    fourForm: 'closed' | 'open'
    sevenBar: 'plain' | 'crossed'
    spacing: number
    wordSpace: number
    tailForm: 'native' | 'crossing' | 'outward' | 'swept'
    tailDrop: number
    tailWeight: number
    oneFlag: 'original' | 'diagonal' | 'curved' | 'shelf'
    oneFlagReach: number
    oneFlagDrop: number
    oneFoot: 'original' | 'bare' | 'slab' | 'flare' | 'bracketed'
    oneFootReach: number
    oneFootWeight: number
    gEyeHeight: number
    gLoopWidth: number
    gLoopWeight: number
    gLinkWeight: number
    earLength: number
    earLift: number
    earForm: 'ball' | 'wedge' | 'flag'
  }
  editorial: {
    width: number
    capHeight: number
    xHeight: number
    ascender: number
    descender: number
    stem: number
    hair: number
    serifStyle: 'bracketed' | 'wedge' | 'slab' | 'flare'
    reach: number
    lip: number
    bracket: number
    tension: number
    cup: number
    roundness: number
    shoulder: number
    aperture: number
    crossbar: number
    tailLength: number
    aForm: 'double' | 'single'
    gForm: 'double' | 'single'
    legForm: 'swept' | 'straight'
    slant: number
    uForm: 'stem' | 'round'
    dotForm: 'round' | 'square' | 'diamond'
    dotScale: number
    dotLift: number
    zeroForm: 'plain' | 'slashed' | 'dotted'
    fourForm: 'closed' | 'open'
    sevenBar: 'plain' | 'crossed'
    spacing: number
    wordSpace: number
    tailForm: 'native' | 'crossing' | 'outward' | 'swept'
    tailDrop: number
    tailWeight: number
    oneFlag: 'original' | 'diagonal' | 'curved' | 'shelf'
    oneFlagReach: number
    oneFlagDrop: number
    oneFoot: 'original' | 'bare' | 'slab' | 'flare' | 'bracketed'
    oneFootReach: number
    oneFootWeight: number
    gEyeHeight: number
    gLoopWidth: number
    gLoopWeight: number
    gLinkWeight: number
    earLength: number
    earLift: number
    earForm: 'ball' | 'wedge' | 'flag'
  }
  mono: {
    width: number
    capHeight: number
    xHeight: number
    ascender: number
    descender: number
    weight: number
    contrast: number
    signWeight: number
    squareness: number
    aperture: number
    shoulderJoin: number
    crossbar: number
    mVertex: number
    wVertex: number
    footLength: number
    tailLength: number
    axis: number
    dotForm: 'round' | 'square' | 'diamond'
    dotScale: number
    dotLift: number
    aForm: 'double' | 'single'
    gForm: 'single' | 'double' | 'book' | 'open' | 'square' | 'tilt'
    iForm: 'slab' | 'tail'
    lForm: 'tail' | 'slab' | 'hook'
    rForm: 'slab' | 'plain'
    yForm: 'straight' | 'swept'
    zeroForm: 'slashed' | 'dotted' | 'plain'
    oneForm: 'slab' | 'plain'
    threeForm: 'round' | 'flat'
    fourForm: 'closed' | 'open'
    sevenBar: 'plain' | 'crossed'
    tailForm: 'crossing' | 'short'
    starForm: 'operator' | 'raised'
  }
  woodhouse: {
    weight: number
    slab: number
    toe: number
    window: number
    lean: number
    smile: number
    ball: number
  }
  harville: {
    width: number
    weight: number
    pitch: number
    bevel: number
    cross: number
    slant: number
    aForm: 'double' | 'single'
  }
  humanist: {
    width: number
    capHeight: number
    xHeight: number
    ascender: number
    descender: number
    classic: number
    weight: number
    contrast: number
    capWeight: number
    stress: number
    roundness: number
    aperture: number
    branch: number
    shoulder: number
    penCut: number
    terminalCut: number
    flare: number
    crossbar: number
    eSlope: number
    mSplay: number
    mVertex: number
    legLength: number
    tailLength: number
    earLength: number
    aForm: 'double' | 'single'
    gForm: 'single' | 'double'
    yForm: 'straight' | 'swept'
    uForm: 'stem' | 'round'
    lForm: 'straight' | 'hooked'
    legForm: 'straight' | 'swept'
    zeroForm: 'plain' | 'slashed' | 'dotted'
    fourForm: 'closed' | 'open'
    sevenBar: 'plain' | 'crossed'
    dotForm: 'round' | 'square' | 'diamond'
    dotScale: number
    dotLift: number
    slant: number
    spacing: number
    wordSpace: number
  }
  octavo: FoundationSettings['roman'] & {
    figureForm: 'text' | 'lining'
    figureRise: number
    figureWidth: number
  }
  oldstyle: {
    width: number
    capHeight: number
    xHeight: number
    ascender: number
    descender: number
    stem: number
    hair: number
    stress: number
    roundness: number
    shoulderJoin: number
    aperture: number
    serifStyle: 'bracketed' | 'wedge' | 'slab' | 'flare'
    reach: number
    lip: number
    bracket: number
    tension: number
    cup: number
    asymmetry: number
    flag: number
    crossbar: number
    eBar: number
    splay: number
    legLength: number
    tailLength: number
    aForm: 'double' | 'single'
    gForm: 'double' | 'single'
    uForm: 'stem' | 'round'
    legForm: 'swept' | 'straight'
    terminalForm: 'teardrop' | 'cut'
    terminalSize: number
    dotForm: 'round' | 'square' | 'diamond'
    dotScale: number
    dotLift: number
    figureForm: 'lining' | 'oldstyle'
    zeroForm: 'plain' | 'slashed' | 'dotted'
    fourForm: 'closed' | 'open'
    sevenBar: 'plain' | 'crossed'
    slant: number
    spacing: number
    wordSpace: number
  }
}
export type FoundationName = keyof FoundationSettings
export type FoundationRecipe<N extends FoundationName> = {
  [F in N]: {
    version?: 2
    name: F
    values?: Partial<FoundationSettings[F]>
    parts?: Record<string, string>
  }
}[N]
export type ResolvedRecipe<N extends FoundationName> = {
  [F in N]: FoundationRecipe<F> & {
    version: 2
    values: FoundationSettings[F]
  }
}[N]
type Control<V> = Readonly<
  {
    label: string
    group: string
    description: string
    default: V
    dependsOn?: string
    when?: string | readonly string[]
  } & ([V] extends [number] ? { min: number; max: number; step: number } : { choices: readonly V[] })
>
export const registry: {
  readonly [N in FoundationName]: {
    readonly [K in keyof FoundationSettings[N]]: Control<FoundationSettings[N][K]>
  }
}
export const controls: {
  [N in FoundationName]: { [K in keyof FoundationSettings[N]]: FoundationSettings[N][K][] }
}
export function parameters<N extends FoundationName>(
  name: N,
  patch?: Partial<FoundationSettings[NoInfer<N>]>,
): FoundationSettings[N]
export function program<N extends FoundationName>(input: FoundationRecipe<N>): string
export function sourceForRecipe<N extends FoundationName>(input: FoundationRecipe<N>): string
export function foundation<N extends FoundationName>(
  name: N,
  patch?: Partial<FoundationSettings[NoInfer<N>]>,
): Promise<string>
export function recipe<N extends FoundationName>(input: FoundationRecipe<N>): ResolvedRecipe<N>
export interface VariationOptions<N extends FoundationName> {
  seed?: number
  mode?: 'randomize' | 'vary'
  locks?: Iterable<keyof FoundationSettings[NoInfer<N>]>
}
export function varyRecipe<N extends FoundationName>(
  input: FoundationRecipe<N>,
  options?: VariationOptions<N>,
): Promise<ResolvedRecipe<N>>
export function namedParts(source: string): Record<string, string>
export function renderRecipe<N extends FoundationName>(input: FoundationRecipe<N>): Promise<string>
