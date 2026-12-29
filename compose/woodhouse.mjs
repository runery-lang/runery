import { measure } from './foundation-controls.mjs'

export const woodhouseRegistry = Object.freeze({
  weight: measure('Weight', 'Stroke', 158, 157, 159, 1, 'Thickness of the main stems.'),
  slab: measure('Slab thickness', 'Stroke', 108, 108, 110, 1, 'Depth of the rounded slabs.'),
  toe: measure('Serif reach', 'Details', 58, 57, 58, 1, 'How far the feet extend beyond the stems.'),
  window: measure('Counter width', 'Proportions', 150, 142, 162, 1, 'Space between the stems.'),
  lean: measure('Counter lean', 'Details', 16, 4, 24, 1, 'Offset of the oval counters.'),
  smile: measure('Smile', 'Details', 20, 6, 27, 1, 'Bend of the crossbars.'),
  ball: measure('Ball diameter', 'Details', 148, 147, 149, 1, 'Size of the round terminals.'),
})

export function woodhouse({weight, slab, toe, window, lean, smile, ball}) {
  return `let fat=${weight} slab=${slab} toe=${toe} window=${window} lean=${lean} smile=${smile} ball=${ball}
${drawing}`
}

const drawing = String.raw`cap 690 x 500 asc 700 desc -226
thick $fat thin $slab
corner 46 web 18
marks soft bar 92 dot 138
gap 34 space 190 minimum 24
let ov=10 drop=92 curve=.62 roof=122 mouthGap=40
_box: params l=0 b=0 r=100 t=100; path M$l,$b L$r,$b L$r,$t L$l,$t Z
_egg: params l=0 b=0 r=100 t=100 k=.57 e=0; let cx=$((l+r)/2) cy=$((b+t)/2) aw=$(sqrt((r-l)*(r-l)/4-e*e)) bh=$((t-b)/2) kx=$(k*sqrt((r-l)*(r-l)/4-e*e)) ky=$(k*(t-b)/2) ke=$(k*e); path M$(cx-aw),$cy C$(cx-aw+ke),$(cy-ky) $(cx+e-kx),$b $(cx+e),$b C$(cx+e+kx),$b $(cx+aw+ke),$(cy-ky) $(cx+aw),$cy C$(cx+aw-ke),$(cy+ky) $(cx-e+kx),$t $(cx-e),$t C$(cx-e-kx),$t $(cx-aw-ke),$(cy+ky) $(cx-aw),$cy Z
_arch: params l=0 r=280; let p=$(l+(r-l)*.52) s=$(x-190) t=$(x+ov); path M$(l-40),0 L$r,0 L$r,$s C$r,$(s+(t-s)*curve) $(p+(r-p)*curve),$t $p,$t C$(p-(p-l)*.6),$t $(l+20),$(x-drop*.55) $l,$(x-drop) L$(l-40),$(x-drop-drop*.9) Z
_door: params l=0 r=78; let m=$((l+r)/2) g=$(mouthGap/2) t=$(x-roof) q=$((r-l)*.6); path M$(m-g),-30 L$(m+g),-30 L$(m+g),$slab L$r,$slab L$r,$(t-q) C$r,$(t-q*.42) $(m+(r-m)*.58),$t $m,$t C$(m-(m-l)*.58),$t $l,$(t-q*.42) $l,$(t-q) L$l,$slab L$(m-g),$slab Z
_cup: params l=0 r=280; let p=$(l+(r-l)*.48) s=190 b=$(-ov); path M$l,$x L$l,$s C$l,$(s-(s-b)*curve) $(p-(p-l)*curve),$b $p,$b C$(p+(r-p)*.6),$b $(r-20),$(drop*.55) $r,$drop L$(r+40),$(drop+drop*.9) L$(r+40),$x Z
_hatch: params l=0 r=78; let m=$((l+r)/2) b=$roof t=$(x-slab) q=$((r-l)*.6) h=$(r-toe); path M$l,$(x+30) L$l,$(b+q) C$l,$(b+q*.42) $(m-(m-l)*.58),$b $m,$b C$(m+(r-m)*.58),$b $r,$(b+q*.42) $r,$(b+q) L$r,$t L$h,$t L$h,$(x+30) Z
m: let s=$(fat-6) a=$(toe+s) b=$(toe+2*s+window) c=$(toe+3*s+2*window); post=_box(l=$toe,b=0,r=$a,t=$x); head=_box(l=0,b=$(x-slab),r=$(toe+40),t=$x); foot=_box(l=0,b=0,r=$(toe+40),t=$slab); one=_arch(l=$a,r=$b); two=_arch(l=$b,r=$c); toeR=_box(l=$(c-40),b=0,r=$(c+toe),t=$slab); d1=_door(l=$a,r=$(a+window)) cut; d2=_door(l=$b,r=$(b+window)) cut
u: let a=$(toe+fat) b=$(toe+fat+window) c=$(toe+2*fat+window); cup=_cup(l=$toe,r=$b); post=_box(l=$b,b=0,r=$c,t=$x); head=_box(l=0,b=$(x-slab),r=$(toe+40),t=$x); toeR=_box(l=$(c-40),b=0,r=$(c+toe),t=$slab); d=_hatch(l=$a,r=$b) cut
r: let a=$(toe+fat) bl=$(a+62) bt=$(x+ov) m=$(a+62+ball/2); post=_box(l=$toe,b=0,r=$a,t=$x); head=_box(l=0,b=$(x-slab),r=$(toe+40),t=$x); foot=_box(l=0,b=0,r=$(a+toe+10),t=$slab); drop=_egg(l=$bl,b=$(bt-ball-8),r=$(bl+ball),t=$bt); neck=path M$(a-40),$(x-230) L$(a-40),$(x-drop-drop*.9) L$a,$(x-drop) C$(a+20),$(x-drop*.55) $(m-(m-a)*.45),$bt $m,$bt L$m,$(bt-104) C$(m-40),$(bt-104) $a,$(x-150) $a,$(x-206) Z
b: let a=$(toe+fat) rr=$(toe+2*fat+window+14) t=$(x+ov); post=_box(l=$toe,b=0,r=$a,t=$cap); head=_box(l=0,b=$(cap-slab),r=$(toe+40),t=$cap); base=_box(l=$toe,b=0,r=$((toe+48+rr)/2),t=60); bowl=_egg(l=$(toe+48),b=0,r=$rr,t=$t,k=.6); eye=_egg(l=$(a-6),b=$(slab+4),r=$(rr-fat-4),t=$(x-slab-4),e=$lean) cut
a: let l=250 r=$(250+fat) p=214 t=$(x+ov) seam=306; post=_box(l=$l,b=0,r=$r,t=$(x-200)); base=_box(l=$((l+60)/2),b=0,r=$(r+toe),t=60); foot=_box(l=$(r-40),b=0,r=$(r+toe),t=$slab); crown=path M$r,240 L$r,$(x-186) C$r,$(x-58) $(p+112),$t $p,$t C$(p-92),$t 16,$(x-34) 16,$(x-103) L116,$(x-132) C132,$(x-96) $(p-46),$(t-104) $(p-6),$(t-104) C$(l-14),$(t-104) $l,$(x-124) $l,$(x-186) L$l,240 Z; drop=_egg(l=16,b=$(x-172),r=$(ball+12),t=$(x-34)); belly=_egg(l=0,b=0,r=$(l+60),t=$seam,k=.6); eye=_egg(l=$(fat-20),b=86,r=$(l+6),t=$(seam-88),e=$(lean*.5)) cut
e: let w=476 i=$(fat-8) j=$(476-fat+10) y=$(x/2-60) tilt=$(smile*1.5); bowl=_egg(l=0,b=$(-ov),r=$w,t=$(x+ov),k=.57); eye=cut path M$i,$(y+84) L$j,$(y+84+tilt) C$j,$(x-124) $((i+j)/2+52),$(x-92) $((i+j)/2),$(x-92) C$((i+j)/2-56),$(x-92) $i,$(x-130) $i,$(y+84) Z; mouth=cut path M$i,$y L$(w+40),$(y+tilt*2) L$(w+40),$(y+tilt*2-52) C$(w-50),$(y-50) $((i+j)/2+92),96 $((i+j)/2+6),96 C$((i+j)/2-54),96 $i,136 $i,$y Z; blunt=cut path M$(w-96),$(y-20) L$(w-24),46 L$(w+40),46 L$(w+40),$(y-10) Z
_bow: params a=216 r=538; let p=$(a+(r-a)*.46) c=$(x/2) t=$(x+ov) q=$((r-a)*.54*.6); path M$(a-40),$(drop*1.9) L$(a-40),$(x-drop*1.9) L$a,$(x-drop) C$(a+20),$(x-drop*.55) $(p-(p-a)*.6),$t $p,$t C$(p+q),$t $r,$(c+(t-c)*.6) $r,$c C$r,$(c-(t-c)*.6) $(p+q),$(-ov) $p,$(-ov) C$(p-(p-a)*.6),$(-ov) $(a+20),$(drop*.55) $a,$drop Z
g: let gw=400 et=134 bb=140; bowl=_egg(l=6,b=$bb,r=$(6+gw),t=$(x+ov),k=.6); link=path M84,$(bb+116) L56,$(bb+56) C28,$(bb+6) 26,54 58,8 L190,8 L190,50 C156,66 156,$(bb-26) 214,$(bb+20) L220,$(bb+116) Z; under=_egg(l=-6,b=$desc,r=488,t=76,k=.6); eye=_egg(l=$(6+fat-28),b=$(bb+84),r=$(6+gw-fat+28),t=$(x-78),e=$(lean*.7)) cut; hole=_egg(l=132,b=$(desc+84),r=358,t=-4,k=.6,e=$lean) cut; ear=_box(l=$(6+gw/2),b=$(x+ov-slab),r=$(6+gw+116),t=$(x+ov))
c: let w=452 i=$(fat-8) y=$(x/2-60) tilt=$(smile*1.5) m=236 bl=$(452-ball-6) bc=$(452-6-ball/2) bb=$(x-ball-52); bowl=_egg(l=0,b=$(-ov),r=$w,t=$(x+ov),k=.57); mouth=cut path M$i,$(x/2) C$i,146 $(m-60),96 $(m+10),96 C$(m+86),96 $(w-50),$(y-50) $(w+40),$(y+tilt*2-52) L$(w+40),$bb L$bl,$bb L$bl,$(bb+72) C$(bl-16),$(x-104) $(m+40),$(x-96) $(m+8),$(x-96) C$(m-44),$(x-96) $i,$(x-146) $i,$(x/2) Z; blunt=cut path M$(w-96),$(y-20) L$(w-24),46 L$(w+40),46 L$(w+40),$(y-10) Z
o: let w=488; bowl=_egg(l=0,b=$(-ov),r=$w,t=$(x+ov),k=.58); eye=_egg(l=$(fat-6),b=96,r=$(w-fat+6),t=$(x-96),e=$lean) cut
d: let l=$(fat+window+14) r=$(2*fat+window+14); post=_box(l=$l,b=0,r=$r,t=$cap); head=_box(l=$(l-toe),b=$(cap-slab),r=$(l+40),t=$cap); base=_box(l=$((r-48)/2),b=0,r=$r,t=60); foot=_box(l=$(r-40),b=0,r=$(r+toe),t=$slab); bowl=_egg(l=0,b=0,r=$(r-48),t=$(x+ov),k=.6); eye=_egg(l=$(fat+4),b=$(slab+4),r=$(l+6),t=$(x-slab-4),e=$lean) cut
p: let a=$(toe+fat) r=$(toe+2*fat+window+14); post=_box(l=$toe,b=$desc,r=$a,t=$x); head=_box(l=0,b=$(x-slab),r=$(toe+40),t=$x); foot=_box(l=0,b=$desc,r=$(a+toe),t=$(desc+slab)); bowl=_bow(a=$a,r=$r); eye=_egg(l=$(a-6),b=$(slab-4),r=$(r-fat-4),t=$(x-slab+4),e=$lean) cut
q: let r=$(2*fat+window+14) l=$(fat+window+14); post=_box(l=$l,b=$desc,r=$r,t=$x); head=_box(l=$(r-40),b=$(x-slab),r=$(r+toe-10),t=$x); foot=_box(l=$(l-toe),b=$desc,r=$(r+toe),t=$(desc+slab)); bowl=_bow(a=$l,r=$(2*l)) fx=$l; eye=_egg(l=$(fat+4),b=$(slab-4),r=$(l+6),t=$(x-slab+4),e=$lean) cut
n: let a=$(toe+fat) b=$(toe+2*fat+window+6); post=_box(l=$toe,b=0,r=$a,t=$x); head=_box(l=0,b=$(x-slab),r=$(toe+40),t=$x); foot=_box(l=0,b=0,r=$(toe+40),t=$slab); one=_arch(l=$a,r=$b); toeR=_box(l=$(b-40),b=0,r=$(b+toe),t=$slab); d1=_door(l=$a,r=$(a+window+6)) cut
h: n; -post; -head; post=_box(l=$toe,b=0,r=$(toe+fat),t=$cap); head=_box(l=0,b=$(cap-slab),r=$(toe+40),t=$cap)
l: let a=$(toe+fat); post=_box(l=$toe,b=0,r=$a,t=$cap); head=_box(l=0,b=$(cap-slab),r=$(toe+40),t=$cap); foot=_box(l=0,b=0,r=$(a+toe),t=$slab)
i: let a=$(toe+fat) d=$(ball+22) m=$(toe+fat/2-8); post=_box(l=$toe,b=0,r=$a,t=$x); head=_box(l=0,b=$(x-slab),r=$(toe+40),t=$x); foot=_box(l=0,b=0,r=$(a+toe),t=$slab); dot=_egg(l=$(m-d/2),b=$(x+52),r=$(m+d/2),t=$(x+52+d-6))
j: let l=118 r=$(118+fat) d=$(ball+22) m=$(118+fat/2-8) h=$(desc+100); post=_box(l=$l,b=-40,r=$r,t=$x); head=_box(l=$(l-toe),b=$(x-slab),r=$(l+40),t=$x); tail=path M$r,40 L$r,-60 C$r,-168 $(r-76),$desc $(r-190),$desc L$(r-228),$desc L$(r-228),$h L$(r-190),$h C$(r-156),$h $l,$(h+22) $l,-50 L$l,40 Z; tip=_egg(l=$(r-300),b=$desc,r=$(r-300+ball-4),t=$(desc+ball)); dot=_egg(l=$(m-d/2),b=$(x+52),r=$(m+d/2),t=$(x+52+d-6))
k: let a=$(toe+fat); post=_box(l=$toe,b=0,r=$a,t=$cap); head=_box(l=0,b=$(cap-slab),r=$(toe+40),t=$cap); foot=_box(l=0,b=0,r=$(a+46),t=$slab); arm=path M$(a-30),150 L$(a-30),268 L$(a+150),$(x-60) L$(a+290),$(x-60) Z; armhead=_box(l=$(a+140),b=$(x-slab),r=$(a+314),t=$x); leg=path M$(a+44),250 L$(a+140),370 L$(a+318),60 L$(a+136),60 Z; legfoot=_box(l=$(a+86),b=0,r=$(a+368),t=$slab)
s: let v=$((fat-158)/2) h=$(slab-108); part=path M216,$(x+ov) C98,$(x+ov) 16,452 16,356 C16,250 $(98-v),$(222-v) $(188-v),$(204-v) C$(248-v),$(192-v) 286,182 286,146 C286,$(112+h) 252,$(94+h) 206,$(94+h) C166,$(94+h) 126,108 78,140 L10,80 C48,22 112,$(-ov) 212,$(-ov) C348,$(-ov) 436,48 436,154 C436,262 $(352+v),$(291+v) $(258+v),$(310+v) C$(198+v),$(322+v) 160,332 160,362 C160,$(392-h) 192,$(408-h) 228,$(408-h) C264,$(408-h) 300,396 344,366 L410,424 C372,480 308,$(x+ov) 216,$(x+ov) Z
t: let l=$toe a=$(toe+fat); post=path M$l,$(x+138) L$l,150 C$l,46 $(l+62),$(-ov) $(l+166),$(-ov) C$(l+226),$(-ov) $(l+272),14 $(l+302),52 L$(l+250),136 C$(l+236),116 $(l+222),104 $(l+200),104 C$(l+174),104 $a,116 $a,150 L$a,$(x+138) Z; bar=_box(l=0,b=$(x-slab),r=$(a+110),t=$x)
v: let f=$(fat+14) g=$(fat-26) e=$(fat+14+218); left=path M48,$x L$(48+f),$x L$(48+f+132),100 L270,0 L190,0 Z; right=path M$(48+f+178),$x L$(48+f+178+g),$x L$(48+f+178+g-202),0 L$(48+f+178-202),0 Z; under=path M190,0 L$(48+f+178+g-202),0 L$(48+f+90),220 Z; h1=_box(l=0,b=$(x-slab),r=$(48+f),t=$x); h2=_box(l=$(48+f+178),b=$(x-slab),r=$(48+f+178+g+48),t=$x)
y: let f=$(fat+14) g=$(fat-26) r=$(48+fat+14+178) o=$(48+fat+14+178+fat-26); left=path M48,$x L$(48+f),$x L$(48+f+140),76 L$(r-90),-10 L216,-10 Z; ease=path M156.7,$(x-330) C176.5,110 204,20 180,-40 L300,-40 L300,170 Z; right=path M$r,$x L$o,$x L$(o-202),0 C$(o-255),-131 $(o-292),$desc $(o-422),$desc L$(o-422),$(desc+106) C$(o-390),$(desc+106) $(r-240),-94 $(r-218),-40 Z; h1=_box(l=0,b=$(x-slab),r=$(48+f),t=$x); h2=_box(l=$r,b=$(x-slab),r=$(o+48),t=$x); tip=_egg(l=$(o-508),b=$desc,r=$(o-508+ball),t=$(desc+ball))
_vv: params f=165 g=124; path M46,$x L$(46+f),$x L$(46+f+76),$(x-254) L$(46+f+152),$x L$(46+f+152+g),$x L$(46+f+152+g-150),0 L196,0 Z
w: let f=$(fat+4) g=$(fat-34) d=$(fat+192); one=_vv(f=$f,g=$g); two=_vv(f=$f,g=$g) +$d,0; h1=_box(l=0,b=$(x-slab),r=$(46+f),t=$x); h2=_box(l=$(d+46+f+152),b=$(x-slab),r=$(d+46+f+152+g+48),t=$x)
x: let f=$(fat+22) g=$(fat-16); down=path M86,440 L$(86+f),440 L$(314+f),60 L314,60 Z; up=path M$(494-g),440 L494,440 L$(86+g),60 L86,60 Z; a1=_box(l=0,b=$(x-slab),r=$(86+f),t=$x); a2=_box(l=$(494-g),b=$(x-slab),r=578,t=$x); b1=_box(l=0,b=0,r=$(86+g),t=$slab); b2=_box(l=314,b=0,r=584,t=$slab)
z: let w=466; top=_box(l=4,b=$(x-slab),r=$(w-6),t=$x); base=_box(l=0,b=0,r=$w,t=$slab); diag=path M$(w-fat-52),$(x-40) L$(w-6),$(x-40) L$(w-6),$(x-slab) L$(fat+52),40 L0,40 L0,$slab Z; flick=_box(l=4,b=$(x-slab-68),r=104,t=$x); kick=_box(l=$(w-100),b=0,r=$w,t=$(slab+68))
f: let l=$toe a=$(toe+fat) m=$(toe+fat+98) t=$(asc+ov); post=path M$l,0 L$l,$(asc-180) C$l,$(asc-86) $(m-88),$t $m,$t L$m,$(t-104) C$(m-52),$(t-104) $a,$(t-122) $a,$(t-180) L$a,0 Z; tip=_egg(l=$(m-ball/2),b=$(t-ball),r=$(m+ball/2),t=$t); bar=_box(l=0,b=$(x-slab),r=$(a+100),t=$x); foot=_box(l=0,b=0,r=$(a+toe+10),t=$slab)
let cs=$(fat+12) cl=$(slab+6) mid=$(cap/2-34)
# capital upright with a slab at each end: o outward left, i inward right
_up: params l=58 w=170 o=58 i=58 h=$cap; post=_box(l=$l,b=0,r=$(l+w),t=$h); foot=_box(l=$(l-o),b=0,r=$(l+w+i),t=$cl); head=_box(l=$(l-o),b=$(h-cl),r=$(l+w+i),t=$h)
_grin: params l=0 r=200 y=$mid h=104 s=$smile; let w=$(r-l); path M$(l-20),$(y+s) C$(l+w*.3),$(y-s) $(r-w*.3),$(y-s) $(r+20),$(y+s) L$(r+20),$(y+s+h) C$(r-w*.3),$(y-s+h) $(l+w*.3),$(y-s+h) $(l-20),$(y+s+h) Z
_beak: params x0=0 x1=100 y0=0 y1=100; _box(l=$x0,b=$y0,r=$x1,t=$y1)
A: let f=$cs g=$(cs-34) w=$(cs+cs+330); left=path M50,40 L$(50+g),40 L$(w/2+30),$(cap-60) L$(w/2-52),$cap L$(w/2-96),$cap Z; right=path M$(w-50-f),40 L$(w-50),40 L$(w/2+92),$cap L$(w/2-60),$cap Z; f1=_box(l=0,b=0,r=$(50+g+54),t=$cl); f2=_box(l=$(w-50-f-54),b=0,r=$w,t=$cl); bar=_box(l=170,b=190,r=$(w-190),t=282)
B: let a=$(toe+cs) u=$(cap*.53) r=$(toe+cs+306) q=$(toe+cs+276); post=_box(l=$toe,b=0,r=$(a+60),t=$cap); h=_box(l=0,b=$(cap-cl),r=$(toe+50),t=$cap); f=_box(l=0,b=0,r=$(toe+50),t=$cl); top=path M$a,$(u-30) L$a,$cap L$(a+90),$cap C$(a+206),$cap $q,$(cap-70) $q,$(cap-176) C$q,$(u+66) $(a+190),$(u-30) $(a+90),$(u-30) Z; low=path M$a,0 L$a,$(u+26) L$(a+110),$(u+26) C$(a+226),$(u+26) $r,$(u-60) $r,196 C$r,76 $(a+226),0 $(a+110),0 Z; e1=_egg(l=$(a-4),b=$(u+50),r=$(q-fat+4),t=$(cap-cl+4),k=.58,e=$(lean*.5)) cut; e2=_egg(l=$(a-4),b=$(cl-6),r=$(r-fat-2),t=$(u-44),k=.58,e=$(lean*.6)) cut
C: let w=626 i=$cs m=336 bl=458; bowl=_egg(l=0,b=$(-ov),r=$w,t=$(cap+ov),k=.58); mouth=cut path M$i,$(cap/2) C$i,196 $(m-94),106 $(m+16),106 C$(m+112),106 $(w-84),148 $(w+20),226 L$(w+40),440 L$bl,440 L$bl,540 C$(bl-36),$(cap-122) $(m+54),$(cap-106) $(m+10),$(cap-106) C$(m-94),$(cap-106) $i,$(cap-196) $i,$(cap/2) Z; blunt=cut path M$(w-104),208 L$(w-24),92 L$(w+40),92 L$(w+40),240 Z
G: let w=666 i=$cs m=336 bl=458; base=_box(l=314,b=0,r=$(466+cs-8),t=60); bowl=_egg(l=0,b=0,r=628,t=$(cap+ov),k=.58); mouth=cut path M$i,$(cap/2) C$i,196 $(m-94),104 $(m+16),104 C$(m+66),104 $(m+100),110 $(m+130),124 L$(m+130),222 L$(m+20),222 L$(m+20),$(222+cl) L$(w+40),$(222+cl) L$(w+40),446 L$bl,446 L$bl,540 C$(bl-36),$(cap-122) $(m+54),$(cap-106) $(m+10),$(cap-106) C$(m-94),$(cap-106) $i,$(cap-196) $i,$(cap/2) Z; post=_box(l=466,b=0,r=$(466+cs-8),t=$(222+cl)); tongue=_box(l=$(m+20),b=222,r=$w,t=$(222+cl))
D: let a=$(toe+cs) r=$(toe+cs+386); post=_box(l=$toe,b=0,r=$(a+60),t=$cap); h=_box(l=0,b=$(cap-cl),r=$(toe+50),t=$cap); f=_box(l=0,b=0,r=$(toe+50),t=$cl); bowl=path M$a,0 L$a,$cap L$(a+120),$cap C$(a+286),$cap $r,$(cap-140) $r,$(cap/2) C$r,140 $(a+286),0 $(a+120),0 Z; eye=_egg(l=$(a-4),b=$(cl-8),r=$(r-cs+2),t=$(cap-cl+8),k=.62,e=$lean) cut
E: let a=$(toe+cs) w=$(toe+cs+342); stem=_up(w=$cs); top=_box(l=$a,b=$(cap-cl),r=$(w-14),t=$cap); base=_box(l=$a,b=0,r=$w,t=$cl); bar=_box(l=$a,b=$(mid+4),r=$(a+186),t=$(mid+104)); t1=_box(l=$(w-122),b=$(cap-226),r=$(w-14),t=$cap); t2=_box(l=$(w-108),b=0,r=$w,t=232); t3=_box(l=$(a+112),b=$(mid-34),r=$(a+206),t=$(mid+146))
F: let a=$(toe+cs) w=$(toe+cs+322); stem=_up(w=$cs,i=$(toe+20)); top=_box(l=$a,b=$(cap-cl),r=$w,t=$cap); bar=_box(l=$a,b=$(mid-14),r=$(a+176),t=$(mid+86)); t1=_box(l=$(w-108),b=$(cap-232),r=$w,t=$cap); t3=_box(l=$(a+104),b=$(mid-52),r=$(a+198),t=$(mid+128))
H: let c=$(toe+cs+206); one=_up(w=$cs); two=_up(l=$c,w=$cs); bar=_grin(l=$(toe+cs),r=$c)
I: one=_up(w=$cs)
J: let l=250 r=$(250+cs); post=_box(l=$l,b=236,r=$r,t=$cap); head=_box(l=$(l-toe-20),b=$(cap-cl),r=$(r+toe),t=$cap); hook=path M$r,240 L$r,206 C$r,66 $(r-76),$(-ov) $(r-222),$(-ov) C70,$(-ov) 0,58 0,156 L0,240 L148,240 L148,168 C148,124 164,104 196,104 C232,104 $l,130 $l,190 L$l,240 Z
K: let a=$(toe+cs); stem=_up(w=$cs,i=44); arm=path M$(a-30),200 L$(a-30),352 L$(a+186),$(cap-60) L$(a+340),$(cap-60) Z; head=_box(l=$(a+130),b=$(cap-cl),r=$(a+386),t=$cap); leg=path M$(a+46),330 L$(a+150),470 L$(a+388),60 L$(a+196),60 Z; foot=_box(l=$(a+86),b=0,r=$(a+440),t=$cl)
L: let a=$(toe+cs) w=$(toe+cs+318); stem=_up(w=$cs); base=_box(l=$a,b=0,r=$w,t=$cl); tip=_box(l=$(w-110),b=0,r=$w,t=268)
M: let g=$(cs-36) a=$(toe+cs-36) c=$(toe+cs-36+306); one=_box(l=$toe,b=0,r=$a,t=$cap); f1=_box(l=0,b=0,r=$(a+46),t=$cl); h1=_box(l=0,b=$(cap-cl),r=$a,t=$cap); two=_box(l=$c,b=0,r=$(c+cs),t=$cap); f2=_box(l=$(c-46),b=0,r=$(c+cs+toe),t=$cl); h2=_box(l=$c,b=$(cap-cl),r=$(c+cs+toe),t=$cap); vee=path M$(a-60),$cap L$(a+56),$cap L$((a+c)/2+6),$(cap-256) L$(c-44),$cap L$(c+60),$cap L$(c+20),$(cap-250) L$((a+c)/2+62),180 L$((a+c)/2-62),180 L$(a-20),$(cap-240) Z
N: let g=$(cs-36) a=$(toe+cs-36) c=$(toe+cs-36+260); one=_box(l=$toe,b=0,r=$a,t=$cap); f1=_box(l=0,b=0,r=$(a+toe+12),t=$cl); h1=_box(l=0,b=$(cap-cl),r=$a,t=$cap); two=_box(l=$c,b=0,r=$(c+g),t=$cap); h2=_box(l=$(c-toe),b=$(cap-cl),r=$(c+g+toe+12),t=$cap); diag=path M$(a-60),$cap L$(a+54),$cap L$(c+30),220 L$(c+g),0 L$(c-44),0 L$(a-30),$(cap-250) Z
O: let w=664; bowl=_egg(l=0,b=$(-ov),r=$w,t=$(cap+ov),k=.58); eye=_egg(l=$cs,b=104,r=$(w-cs),t=$(cap-104),e=$(lean*1.3)) cut
P: let a=$(toe+cs) r=$(toe+cs+312) u=246; stem=_box(l=$toe,b=0,r=$a,t=$cap); h=_box(l=0,b=$(cap-cl),r=$(toe+50),t=$cap); foot=_box(l=0,b=0,r=$(a+toe+16),t=$cl); bowl=path M$(a-20),$u L$(a-20),$cap L$(a+106),$cap C$(a+232),$cap $r,$(cap-88) $r,$((cap+u)/2) C$r,$(u+88) $(a+232),$u $(a+106),$u Z; eye=_egg(l=$(a-4),b=$(u+100),r=$(r-cs+6),t=$(cap-cl+4),k=.58,e=$(lean*.6)) cut
Q: O; tail=path M360,190 L486,190 C520,120 556,56 600,8 L640,-34 L560,-150 L520,-146 C440,-60 390,60 360,190 Z
R: let a=$(toe+cs) r=$(toe+cs+300) u=290; stem=_box(l=$toe,b=0,r=$a,t=$cap); h=_box(l=0,b=$(cap-cl),r=$(toe+50),t=$cap); foot=_box(l=0,b=0,r=$(a+48),t=$cl); bowl=path M$(a-20),$u L$(a-20),$cap L$(a+100),$cap C$(a+222),$cap $r,$(cap-78) $r,$((cap+u)/2) C$r,$(u+78) $(a+222),$u $(a+100),$u Z; eye=_egg(l=$(a-4),b=$(u+94),r=$(r-cs+10),t=$(cap-cl+6),k=.58,e=$(lean*.5)) cut; leg=path M$(a+40),$(u+40) L$(a+210),$(u+60) L$(a+352),60 L$(a+168),60 Z; foot2=_box(l=$(a+88),b=0,r=$(a+398),t=$cl)
S: let v=$((fat-158)/2) h=$(slab-108); part=path M262,$(cap+ov) C122,$(cap+ov) 22,618 22,496 C22,372 $(118-v),$(326-v) $(222-v),$(298-v) C$(302-v),$(276-v) 352,254 352,196 C352,$(136+h) 310,$(106+h) 246,$(106+h) C190,$(106+h) 138,130 78,176 L0,96 C54,28 142,$(-ov) 252,$(-ov) C424,$(-ov) 528,66 528,202 C528,336 $(430+v),$(384+v) $(326+v),$(412+v) C$(246+v),$(433+v) 196,450 196,502 C196,$(552-h) 234,$(584-h) 284,$(584-h) C332,$(584-h) 376,566 430,524 L508,600 C454,668 372,$(cap+ov) 262,$(cap+ov) Z
T: let w=$(cs+396) l=198; post=_box(l=$l,b=0,r=$(l+cs),t=$cap); foot=_box(l=$(l-toe-12),b=0,r=$(l+cs+toe+12),t=$cl); top=_box(l=0,b=$(cap-cl),r=$w,t=$cap); t1=_box(l=0,b=$(cap-240),r=106,t=$cap); t2=_box(l=$(w-106),b=$(cap-240),r=$w,t=$cap)
U: let g=$(cs-30) a=$(toe+cs) c=$(toe+cs+196) r=$(toe+cs+196+cs-30) p=$((toe+toe+cs+196+cs-30)/2); part=path M$toe,$cap L$toe,250 C$toe,90 $(p-130),$(-ov) $p,$(-ov) C$(p+130),$(-ov) $r,90 $r,250 L$r,$cap L$c,$cap L$c,226 C$c,150 $(p+72),112 $(p+10),112 C$(p-52),112 $a,150 $a,226 L$a,$cap Z; h1=_box(l=0,b=$(cap-cl),r=$(a+toe),t=$cap); h2=_box(l=$(c-toe),b=$(cap-cl),r=$(r+toe),t=$cap)
V: let f=$(cs+12) g=$(cs-32) b=$(50+cs+12+206); left=path M50,$cap L$(50+f),$cap L$(50+f+142),240 L$(b-100),0 L222,0 Z; right=path M$b,$cap L$(b+g),$cap L$(b+g-216),0 L$(b-216),0 Z; under=path M222,0 L$(b+g-216),0 L$(50+f+92),300 Z; h1=_box(l=0,b=$(cap-cl),r=$(50+f),t=$cap); h2=_box(l=$b,b=$(cap-cl),r=$(b+g+50),t=$cap)
_VV: params f=170 g=132; path M50,$cap L$(50+f),$cap L$(50+f+84),$(cap-352) L$(50+f+168),$cap L$(50+f+168+g),$cap L$(50+f+168+g-162),0 L212,0 Z
W: let f=$cs g=$(cs-34) d=$(cs+216); one=_VV(f=$f,g=$g); two=_VV(f=$f,g=$g) +$d,0; h1=_box(l=0,b=$(cap-cl),r=$(50+f),t=$cap); h2=_box(l=$(d+50+f+168),b=$(cap-cl),r=$(d+50+f+168+g+50),t=$cap)
X: let f=$(cs+22) g=$(cs-14); down=path M86,630 L$(86+f),630 L$(388+f),60 L388,60 Z; up=path M$(574-g),630 L574,630 L$(80+g),60 L80,60 Z; a1=_box(l=0,b=$(cap-cl),r=$(86+f),t=$cap); a2=_box(l=$(574-g),b=$(cap-cl),r=656,t=$cap); b1=_box(l=0,b=0,r=$(80+g),t=$cl); b2=_box(l=388,b=0,r=664,t=$cl)
Y: let f=$(cs+16) g=$(cs-24) l=248 r=$(248+cs) o=618; post=_box(l=$l,b=0,r=$r,t=330); foot=_box(l=$(l-toe-10),b=0,r=$(r+toe+10),t=$cl); left=path M50,$cap L$(50+f),$cap L$(l+cs*.56),412 L$r,300 L$l,300 Z; right=path M$(o-g),$cap L$o,$cap L$r,300 L$l,300 L$(l+cs*.5),400 Z; h1=_box(l=0,b=$(cap-cl),r=$(50+f),t=$cap); h2=_box(l=$(o-g),b=$(cap-cl),r=$(o+50),t=$cap)
Z: let w=566; top=_box(l=6,b=$(cap-cl),r=$(w-8),t=$cap); base=_box(l=0,b=0,r=$w,t=$cl); diag=path M$(w-cs-56),$(cap-40) L$(w-8),$(cap-40) L$(w-8),$(cap-70) L$(cs+56),40 L0,40 L0,70 Z; flick=_box(l=6,b=$(cap-226),r=112,t=$cap); kick=_box(l=$(w-108),b=0,r=$w,t=232)
0: let w=520; bowl=_egg(l=0,b=$(-ov),r=$w,t=$(cap+ov),k=.6); eye=_egg(l=$(fat+4),b=106,r=$(w-fat-4),t=$(cap-106),e=$lean,k=.6) cut
1: let l=126 r=$(126+fat+6); post=_box(l=$l,b=0,r=$r,t=$cap); foot=_box(l=$(l-toe-20),b=0,r=$(r+toe+20),t=$slab); flag=_box(l=0,b=$(cap-slab-14),r=$(l+40),t=$cap)
2: part=path M42,604 C94,664 170,700 262,700 C408,700 500,616 500,500 C500,404 434,346 362,282 L200,138 L200,20 L0,20 L0,76 L232,318 C291,375 336,420 336,486 C336,548 306,588 258,588 C220,588 184,572 142,530 Z; base=_box(l=0,b=0,r=510,t=$slab); kick=_box(l=404,b=0,r=510,t=210)
3: part=path M42,610 C94,666 170,700 262,700 C396,700 484,628 484,520 C484,440 440,384 384,360 C456,336 512,280 512,196 C512,68 408,-10 262,-10 C164,-10 80,26 22,96 L120,170 C168,124 214,104 258,104 C312,104 346,140 346,196 C346,262 300,302 230,302 L176,302 L176,404 L226,404 C286,404 320,440 320,496 C320,552 292,588 248,588 C212,588 178,574 138,534 Z
4: let l=300 r=$(300+fat); post=_box(l=$l,b=0,r=$r,t=$cap); foot=_box(l=$(l-toe-14),b=0,r=$(r+toe+14),t=$slab); bar=_box(l=0,b=156,r=$(r+80),t=268); diag=path M0,170 L0,282 L240,$cap L$(l+40),$cap L$(l+40),170 Z; hole=cut path M156,268 L$l,268 L$l,500 Z
5: post=_box(l=54,b=320,r=196,t=$cap); top=_box(l=54,b=$(cap-116),r=476,t=$cap); bowl=path M150,404 C196,432 250,448 308,448 C434,448 516,360 516,224 C516,84 412,-10 262,-10 C164,-10 80,26 22,96 L120,170 C168,124 214,104 258,104 C314,104 350,148 350,214 C350,288 312,332 254,332 C226,332 204,328 182,318 L54,318 L54,404 Z
6: bowl=path M262,-10 C112,-10 0,92 0,262 C0,482 150,692 396,704 L440,590 C318,574 222,476 204,418 C236,440 274,450 312,450 C438,450 520,360 520,226 C520,88 412,-10 262,-10 Z; eye=_egg(l=$(fat+4),b=98,r=$(520-fat-4),t=342,e=$(lean*.6)) cut
7: top=_box(l=0,b=$(cap-116),r=500,t=$cap); flick=_box(l=0,b=$(cap-220),r=106,t=$cap); leg=path M482,$cap L482,574 C370,400 296,220 288,20 L118,20 C128,220 196,430 330,620 Z; foot=_box(l=50,b=0,r=352,t=$slab)
8: up=_egg(l=30,b=322,r=486,t=$(cap+ov)); low=_egg(l=0,b=$(-ov),r=516,t=406); e1=_egg(l=$(fat+24),b=434,r=$(492-fat),t=600,e=$(lean*.5)) cut; e2=_egg(l=$(fat+6),b=94,r=$(510-fat),t=318,e=$(lean*.6)) cut
9: 6 rot
&: up=_egg(l=66,b=330,r=426,t=$(cap+ov)); low=_egg(l=0,b=0,r=450,t=420); diag=path M150,430 L340,430 L668,0 L450,0 Z; e1=_egg(l=198,b=452,r=298,t=602,e=8) cut; e2=cut path M162,212 C162,146 206,104 268,104 C306,104 338,114 362,132 L232,300 C188,286 162,256 162,212 Z; arm=path M400,110 L500,40 L626,300 L490,300 Z; hand=_box(l=440,b=248,r=690,t=356); foot=_box(l=225,b=0,r=722,t=$slab)
Æ: let l=404 a=$(404+cs) w=$(404+cs+330); left=path M50,40 L$(50+cs-34),40 L$(l+20),560 L$(l+20),$cap L$(l-66),$cap Z; f1=_box(l=0,b=0,r=$(50+cs+20),t=$cl); post=_box(l=$l,b=0,r=$a,t=$cap); f2=_box(l=$(l-toe),b=0,r=$w,t=$cl); top=_box(l=$(l-60),b=$(cap-cl),r=$(w-14),t=$cap); bar=_box(l=190,b=190,r=$(l+20),t=282); arm=_box(l=$a,b=$(mid+4),r=$(a+180),t=$(mid+104)); t1=_box(l=$(w-122),b=$(cap-226),r=$(w-14),t=$cap); t2=_box(l=$(w-108),b=0,r=$w,t=232); t3=_box(l=$(a+106),b=$(mid-34),r=$(a+200),t=$(mid+146))
æ: a; -foot; -base; -post; two=e +268,0
Œ: let l=400 a=$(400+cs) w=$(400+cs+330); bowl=path M330,0 C126,0 0,140 0,$(cap/2) C0,$(cap-140) 126,$cap 330,$cap L$(l+20),$cap L$(l+20),0 Z; post=_box(l=$l,b=0,r=$a,t=$cap); f2=_box(l=$l,b=0,r=$w,t=$cl); top=_box(l=$l,b=$(cap-cl),r=$(w-14),t=$cap); arm=_box(l=$a,b=$(mid+4),r=$(a+180),t=$(mid+104)); t1=_box(l=$(w-122),b=$(cap-226),r=$(w-14),t=$cap); t2=_box(l=$(w-108),b=0,r=$w,t=232); t3=_box(l=$(a+106),b=$(mid-34),r=$(a+200),t=$(mid+146)); eye=_egg(l=$(cs+2),b=108,r=$(l+6),t=$(cap-108),k=.62,e=$lean) cut
œ: o; two=e +330,0
ß: part=path M58,0 L58,446 C58,620 156,$(asc+ov) 300,$(asc+ov) C440,$(asc+ov) 522,648 522,552 C522,486 482,436 422,408 C514,376 572,304 572,204 C572,76 456,-10 350,-10 C322,-10 296,-6 268,4 L268,104 L316,104 C374,104 410,144 410,204 C410,276 360,330 312,330 L260,330 L260,432 L312,432 C338,432 364,480 364,534 C364,582 338,604 288,604 C228,604 216,560 216,490 L216,0 Z; foot=_box(l=0,b=0,r=100,t=$slab)
Ð: D; bar=_box(l=-44,b=$(mid-16),r=150,t=$(mid+84))
ð: bowl=_egg(l=0,b=$(-ov),r=488,t=430); up=path M488,226 C488,460 372,650 120,716 L68,612 C214,564 290,500 326,400 Z; bar=path M206,486 L170,570 L436,700 L474,614 Z; eye=_egg(l=$(fat-6),b=94,r=$(494-fat),t=336,e=$(lean*.7)) cut
Þ: let a=$(toe+cs) r=$(toe+cs+300); stem=_up(w=$cs,i=0); bowl=path M$(a-20),130 L$(a-20),560 L$(a+100),560 C$(a+222),560 $r,476 $r,345 C$r,214 $(a+222),130 $(a+100),130 Z; eye=_egg(l=$(a-4),b=232,r=$(r-cs+10),t=458,k=.58,e=$(lean*.5)) cut
þ: p; -post; -head; post=_box(l=$toe,b=$desc,r=$(toe+fat),t=$cap); head=_box(l=0,b=$(cap-slab),r=$(toe+40),t=$cap)
_macron: bar=_box(l=-140,b=0,r=140,t=92)
_acute: part=path M16,0 L106,118 L30,176 L-60,58 Z
_grave: part=path M-16,0 L-106,118 L-30,176 L60,58 Z
_hat: part=path M0,168 L-120,68 L-64,0 L0,53 L64,0 L120,68 Z
_caron: part=path M0,0 L-120,100 L-64,168 L0,115 L64,168 L120,100 Z
_tilde: part=path M-184,-4 L-176,42 C-166,100 -128,138 -74,138 C-16,138 18,92 58,92 C80,92 88,112 92,142 L184,142 L176,96 C166,38 128,0 74,0 C16,0 -18,46 -58,46 C-80,46 -88,26 -92,-4 Z
_dots: one=_egg(l=-162,b=0,r=-22,t=134); two=_egg(l=22,b=0,r=162,t=134)
_dotabove: one=_egg(l=-74,b=0,r=74,t=142)
_ring: one=_egg(l=-112,b=0,r=112,t=210); hole=_egg(l=-40,b=68,r=40,t=142) cut
_breve: part=path M-152,186 L-152,124 C-152,48 -88,0 0,0 C88,0 152,48 152,124 L152,186 L50,186 L50,136 C50,108 32,92 0,92 C-32,92 -50,108 -50,136 L-50,186 Z
_doubleacute: one=_acute -96,0; two=_acute +92,0
_cedilla: part=path M76,40 L76,-70 C76,-156 20,-210 -66,-210 L-134,-210 L-134,-110 L-82,-110 C-50,-110 -32,-94 -32,-62 L-32,40 Z
_ogonek: part=path M-30,30 L110,30 C54,-14 26,-52 26,-84 C26,-108 40,-120 62,-120 C80,-120 98,-114 114,-104 L136,-178 C106,-198 68,-208 30,-208 C-50,-208 -92,-166 -92,-108 C-92,-56 -66,-10 -30,30 Z
_spot: dot=_egg(l=0,b=-8,r=174,t=160)
_tick: head=_egg(l=0,b=-8,r=174,t=160); tail=path M174,76 C174,24 150,-70 44,-140 L-14,-66 C30,-38 54,-8 56,40 L87,76 Z
_dash: params w=300; bar=_box(l=0,b=$(x/2-52),r=$w,t=$(x/2+56))
U+002E: a=_spot
U+002C: a=_tick
U+003A: a=_spot; b=_spot +0,310
U+003B: a=_tick; b=_spot +0,310
U+2026: a=_spot; b=_spot +236,0; c=_spot +472,0
U+00B7: a=_spot +0,180
U+2022: a=_egg(l=0,b=140,r=250,t=384)
U+2019: a=_tick +0,540
_lq: a=_tick rot +0,540
U+2018: a=_lq
U+201C: a=_lq; b=_lq +224,0
U+201D: a=_tick +0,540; b=_tick +224,540
U+201A: a=_tick
U+201E: a=_tick; b=_tick +224,0
U+0027: a=path M0,$asc L156,$asc L128,430 L28,430 Z
U+0022: a=path M0,$asc L156,$asc L128,430 L28,430 Z; b=path M212,$asc L368,$asc L340,430 L240,430 Z
_bang: a=path M0,$asc L186,$asc L150,216 L36,216 Z; b=_spot +6,0
U+00A1: a=_bang rot +0,-200
_ask: part=path M22,614 C74,674 152,$(asc+10) 246,$(asc+10) C378,$(asc+10) 466,632 466,520 C466,410 318,386 318,270 L318,216 L164,216 L164,284 C164,388 304,404 304,508 C304,554 280,596 232,596 C202,596 160,580 118,540 Z; dot=_spot +154,0
U+00BF: a=_ask rot +0,-200
U+002D: a=_dash(w=280)
U+2013: a=_dash(w=460)
U+2014: a=_dash(w=800)
_: a=_box(l=0,b=-170,r=520,t=-66)
_paren: part=path M150,-150 C54,-30 0,116 0,284 C0,452 54,598 150,718 L268,652 C190,540 150,418 150,284 C150,150 190,28 268,-84 Z
U+0029: a=_paren fx
_brk: a=_box(l=0,b=-140,r=140,t=710); b=_box(l=0,b=608,r=262,t=710); c=_box(l=0,b=-140,r=262,t=-38)
U+005D: a=_brk fx
_sl: a=path M0,-130 L136,-130 L400,720 L264,720 Z
U+005C: a=_sl fx
U+007C: a=_box(l=0,b=-190,r=116,t=740)
_plusbar: a=_box(l=0,b=$(cap/2-54),r=460,t=$(cap/2+54))
U+002B: a=_plusbar; b=_box(l=172,b=$(cap/2-230),r=288,t=$(cap/2+230))
U+2212: a=_plusbar
U+003D: a=_plusbar +0,98; b=_plusbar +0,-98
U+00F7: a=_plusbar; b=_egg(l=154,b=$(cap/2+92),r=306,t=$(cap/2+240)); c=_egg(l=154,b=$(cap/2-240),r=306,t=$(cap/2-92))
U+00D7: a=path M0,$(cap/2-120) L82,$(cap/2-202) L404,$(cap/2+120) L322,$(cap/2+202) Z; b=path M404,$(cap/2-120) L322,$(cap/2-202) L0,$(cap/2+120) L82,$(cap/2+202) Z
U+002A: a=_box(l=-54,b=-178,r=54,t=178) +200,520; b=path M20,396 L74,302 L380,478 L326,572 Z +0,85; c=path M380,481 L326,387 L20,557 L74,651 Z
U+0024: S; up=_box(l=214,b=620,r=336,t=796); down=_box(l=196,b=-106,r=318,t=60)
U+00A2: c; up=_box(l=186,b=430,r=300,t=608); down=_box(l=186,b=-108,r=300,t=40)
U+00A3: part=path M120,60 L120,470 C120,620 214,700 346,700 C432,700 508,664 566,604 L474,526 C438,558 402,572 362,572 C312,572 284,540 284,478 L284,60 Z; base=_box(l=0,b=0,r=548,t=$slab); kick=_box(l=444,b=0,r=548,t=208); bar=_box(l=0,b=278,r=440,t=378)
U+0025: a=_egg(l=0,b=344,r=310,t=700); b=_egg(l=430,b=-10,r=740,t=346); s=path M118,0 L238,0 L622,690 L502,690 Z; h1=_egg(l=108,b=442,r=202,t=602,e=8) cut; h2=_egg(l=538,b=88,r=632,t=248,e=8) cut
U+0040: ring=path M660,-122 C590,-146 520,-160 440,-160 C170,-160 0,20 0,265 C0,510 180,690 440,690 C710,690 880,520 880,290 C880,120 800,36 694,36 C610,36 556,76 546,150 L642,190 C642,150 660,130 694,130 C752,130 784,188 784,290 C784,470 650,596 440,596 C236,596 98,458 98,265 C98,70 236,-66 440,-66 C506,-66 566,-54 624,-32 Z; post=_box(l=546,b=140,r=642,t=468); o=_egg(l=206,b=66,r=616,t=478); h=_egg(l=318,b=160,r=510,t=384,e=8) cut
U+0021: a=_bang
U+003F: a=_ask
U+0028: a=_paren
U+005B: a=_brk
U+002F: a=_sl
_chev: part=path M116,66 L0,245 L116,424 L204,367 L125,245 L204,123 Z
U+2039: a=_chev
U+203A: a=_chev fx
U+00AB: a=_chev; b=_chev +208,0
U+00BB: a=_chev fx; b=_chev fx +208,0
U+0023: a=path M70,0 L186,0 L276,690 L160,690 Z; b=path M300,0 L416,0 L506,690 L390,690 Z; c=_box(l=0,b=170,r=530,t=268); d=_box(l=34,b=420,r=564,t=518)
_brace: part=path M330,720 L236,720 C140,720 96,672 96,580 L96,420 C96,374 62,342 14,342 L-54,342 L-54,228 L14,228 C62,228 96,196 96,150 L96,-10 C96,-102 140,-150 236,-150 L330,-150 L330,-48 L262,-48 C226,-48 214,-32 214,6 L214,160 C214,226 190,264 146,285 C190,306 214,344 214,410 L214,564 C214,602 226,618 262,618 L330,618 Z
U+007B: a=_brace
U+007D: a=_brace fx
`
