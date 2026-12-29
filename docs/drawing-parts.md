# Runery · reusable shapes

Resolve errors and warnings before screenshots or visual review. Recheck after every edit.

Use a row like `n: stem=post(0,$x); bow=arch(378)`. Numbers are font units. Separate options with commas. You can name dimensions, as in `arch(span=378, height=x)`. Put positional arguments first. Each example runs on its own. Use `runery agent arch` for one entry.

### Linked forms and presets

- `bay(span)` draws a left-headed post s and smooth shoulder a. Use `n: bay(334)`, then `replace n.a: with(span=350)`.
- `chain(source,count)` starts a row with the source, then repeats its unique base-to-exit part. Use `m: chain(n,2)`.
- `invert(source,height)` rotates about the writing frame. Height defaults to $x. Use `u: invert(n)`.
- `tittle(diameter,gap)` places a dot above local s. Use `i: n.s; tittle(114,92)`.
- `derive mui` generates linked rows from n. Also supports h and l. Explicit rows win. Use `derive mui m=-12 dot=110 clearance=90` to adjust shoulder span, dot diameter and gap.
- `serif book` on its own line sets proportional smooth brackets, contrast and spacing. Override dimensions with separate settings, e.g. `thick 102 reach 50`.

### Constructions

| Construction | Meaning and example |
|---|---|
| `finial()` | Apply a foot at the origin. Reflect for a head. `finial(form=split)` |
| `pennant(height)` | Make an entry flag. `pennant(500)` |
| `yard(span,level,drop)` | Bracketed arm with a free end using common lip, thin and tension. Reflect vertically for a foot. `yard(375,700,160)` |
| `beam(span,level)` | Join uprights at a given height. `beam(458,350)` |
| `valley(span,height)` | Draw a v with angled stems and terminals. `valley(318,490)` |
| `eye(span,height)` | Construct an open e with a separate eye cut. `eye(461,490)` |
| `scroll(span,height)` | Reversing curve with angular serif terminals. `scroll(427,490)` |
| `post(y0,y1)` | Upright or diagonal with settings for both ends. On diagonals pressure gives the final perpendicular thickness. On an upright, rightReach, rightLipPull and rightStemPull can differ from reach, lipPull and stemPull. `post(0,$asc,reach=45,head=left,foot=both)` |
| `arch(span,height)` | Use start=free over a bowl or end=free with cap=cut, beak, round or none. Joined arches have base and exit pins. Use smooth=on for a G² centered counter with shared stemRise. `arch(378,apex=.56,inside=.535,join=.44,entry=.69,stemRise=.56)` |
| `shoulder(span,crest)` | Contrasted arch with a foot anchor. For high contrast try profile=fine with fullness=0 or direction=return. `shoulder(276,510,weight=92,thin=26,approach=.167,foot=76)` |
| `flag(width,reach)` | Entry serif attached by its crown. `flag(92,54,lip=18,drop=17,depth=96)` |
| `beak()` | Projecting bar end. `beak(reach=54,lip=22,rise=35,side=right,edge=top)` |
| `ellipse(cx,cy,rx,ry)` | Filled oval. `ellipse(0,0,52,45)` |
| `ring(cx,cy,rx,ry)` | Outer radii with a counter. `ring(200,250,215,260,inner=.58)` |
| `dot(diameter)` | Round, square or diamond mark. `dot(95,form=diamond)` |
| `bowl(span,height)` | Joined bowl. Set inner to shape just the counter. Use join=open for a lower bowl returning inside a stem. `bowl(440,stem=right,notch=.02,inner=.55)` |
| `lobe(flat,span,bottom,top)` | Capital bowl with a waist anchor. `lobe(206,411,280,$cap)` |
| `spine(span,height)` | Add drop=180 for arm returns using lip and pull. This replaces head and foot angles. `spine(449,$cap,head=69,foot=66,tension=.66)` |
| `cup(span,depth)` | Joined bottom with one or both uprights. Anchors at left, right, turn and bottom. `cup(342,173,join=340,side=right)` |
| `hook(bottom,top,radius,exit)` | A stem turning left, right or up. Set lift as a fraction of the exit or set an absolute tip and follow. Use cap=cut or hollow with a cut angle from vertical after slant. Use cap=round for a tangent semicircle. `hook(-210,500,170,128,turn=left,lift=.2,cut=24)` |
| `turn(flat,span,lower,upper)` | Curved return. `turn(124,360,0,345)` |
| `scoop(span,left,right)` | Independent returns. Set neckRadius in units for the left landing, balance for the ratio of the two radii and blend from 0 to 1. `scoop(430,185,206,weight=94,inset=65,thin=17,neckRadius=146)` |
| `ball(span,left,start,top)` | Rounded terminal through left, start, side and tip. Set inset, center and side to move the turns. To reverse it, set top lower than the joins. `ball(109,143,75,206)` |
| `link(run,rise,entry)` | Connection between bowls. Set angle, reach or landing to shape the turn. `link(115,114,52,thin=26)` |
| `bend(run,drop)` | Curved leg starting at 0,0. `bend(214,334,overlap=14)` |
| `branch(topX,topY,join,crossing,footX)` | Arm and leg of a K. Use upstroke for the rising pressure shared with chevron. `branch(392,700,278,352,430)` |
| `chevron(spread,height)` | Two diagonals fitted to the same pressure after slant. Borrow one side or add a straight or swept tail. Swept ends accept cap=cut, hollow or round. `chevron(209,$x,tail=swept,exit=110,lift=.26)` |
| `fork(spread,joint,top)` | Opposing diagonals above a shared stem. `fork(246,297,$cap)` |
| `brace(span,vertex)` | Folded diagonal or single connecting stroke. `brace(500,65)` |

Change a dimension by name with `replace n.bow: with(span=395,fullness=.03)`. Use the names in the table for positional dimensions. The four-point arguments of a diagonal post are `x0,y0,x1,y1`. The original pin, transformations and other dimensions stay live. This also works for parameters declared on a `_piece`.

For a free shoulder write `r: stem=post(0,$x,head=left); shoulder=arch(272,end=free,cap=round)`. Set join and entry in font units, drop as a multiplier, and radius for a rounded end. The join, crest, counter and tip pins follow the drawing. Try `replace r.shoulder: with(join=$(x*.46),drop=1.2)`.

Use `arch(132,500,end=free,cap=none,thin=66)` to attach a separate terminal. The post edge is at x=0. The outer curve ends at crest and the inner one starts at counter. Use `cw` and `ccw` for an exact quarter turn around the center of the box. A pin on the rotated piece moves with it. `fx=$mid` mirrors about x=mid and `fy=0` mirrors about the baseline.

Turn a terminal with `cw` or `ccw` before pinning. For example, use `branch=arch(132,500,end=free,cap=none,thin=66); tip=ball(109,143,75,206) cw pin left at &branch[crest]`. A bracketed post can set `lipPull` and `stemPull` independently for the right side with `rightLipPull` and `rightStemPull`.

Name a part to reuse it. Attach with `pin 0,0 at &bowl[waist]`, read a section with `&bowl[east71%]` or take part of a letter with `I below=$(cap*.68)`. Numeric arguments can read the x or y coordinate of a point or the thickness of a stroke. Try `dot($(&stem[row30%].thickness))`. See [the guide](start.md) for paths and custom pieces.

### Pointed curves and stem profiles

Use `ring(0,246,260,259,peak=.215,k=.60,ky=.76)` for a pointed crown on the outer and inner contours. Keep the axis upright and leave room for each handle below the peak. Use `bowl(356,peak=.46)` to change the slope at the shoulder of a joined bowl. These two parameters have different geometric scales. A shallow cusp can trigger a tangent warning. Inspect the angle and use a smooth crown or a clear corner.

Add `spur=37,level=245,spurSide=left` to a serif post for a point on one rail. Check stem rhythm again after changing the level. Shared settings affect all consumers, while `let spanN=321` and `arch($spanN,smooth=on)` isolate the arch width. Use `runery scout folder` to find usable parents.

### Compact rows

Start with ~ at row start or after a semicolon. All following parts on that row use compact syntax.

These signatures describe the optional `~` syntax. Use literal numbers, spaces between arguments and semicolons between parts. Brackets mark optional arguments. Use ordinary rows when you want a different contour. Place parts with `at=dx,dy`, `pair=dx`, `mx=x` or `my=y`. A dab already takes coordinates.

- `dab x y [diameter]` dot
- `loop span height` asymmetric oval
- `scoop span top` open cup
- `flick bottom top radius exit` round rising end
- `stem height [side] [spur]` side can be both, left, in, out, bare, top or light
- `rail bottom top [side]` post
- `deck width height [depth]` reflected yard
- `eye width` counter and aperture
- `bridge width height` inset beam
- `mouth radius height [opening]` wedge cut
- `slot radius height` shallow wedge cut
- `cross radius y` offset bar
- `arc width` smooth arch
- `beak width` free arch with beak
- `bowl width [peak]` joined bowl
- `round radius height [peak]` ring
- `bar width y` slab beam
- `beam width y [depth]` horizontal beam
- `arm width height [depth]` yard
- `lob width bottom top [flat]` lobe
- `curl width height [thin]` fixed scroll with angular serif terminals
- `hook bottom top radius exit [cut]` left turn
- `turn bottom top radius exit [cut]` right turn
- `cup width depth join` open cup
- `vee halfWidth height [tailLength]` chevron
- `fork halfWidth waistY` fork
- `brace width [lowY]` diagonal brace
- `branch width height [footX]` branch
- `slash width height [direction]` down, up or inset. Up and fork use upstroke (defaults to thin)
- `wedge y right high low` triangular cut
- `notch y right low` rectangular cut
- `sweep x0 y0 x1 y1 thickness` swept ribbon
