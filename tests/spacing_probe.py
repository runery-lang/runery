"""Read compiled outlines and shaped pair positions. Compare two spacings of one drawing."""
from pathlib import Path
import sys, json, hashlib
from fontTools.ttLib import TTFont
import uharfbuzz as hb
HERE = Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'scripts'))
from outlines import Contours

def difference(a,b,dx):
    if len(a)!=len(b): return float('inf')
    # After translation the compiler may choose a different first point on
    # a closed contour. Preserve winding, segment count, type and every handle.
    best=float('inf')
    for offset in range(len(b)):
        rotated=b[offset:]+b[:offset]
        if any(len(p)!=len(q) for p,q in zip(a,rotated)): continue
        current=max(max(abs(x+dx-u),abs(y-v)) for p,q in zip(a,rotated) for (x,y),(u,v) in zip(p,q))
        best=min(best,current)
    return best

def read(path):
    raw=path.read_bytes()
    tt=TTFont(path,checkChecksums=2)
    font=hb.Font(hb.Face(raw))
    gs=tt.getGlyphSet()
    assert tt['head'].unitsPerEm==1000
    font.scale=(1000,1000)
    def measure(s,kerning):
        buf=hb.Buffer()
        buf.add_str(s)
        buf.guess_segment_properties()
        hb.shape(font,buf,{'kern':kerning})
        return sum(g.x_advance for g in buf.glyph_positions)
    info={'sha256':hashlib.sha256(raw).hexdigest(),'wordSpace':measure(' ',True),
          'on':measure('The Old Gold Rush',True),'off':measure('The Old Gold Rush',False)}
    vectors={}
    for u,name in tt.getBestCmap().items():
        p=Contours(gs)
        gs[name].draw(p)
        # BasePen synthesizes a line on close when fixed-point rounding
        # separates the last point from the first. Compare both points on
        # their incident real segments, omitting only this microscopic close.
        for c in p.paths:
            if len(c[-1])==2 and max(abs(x-y) for x,y in zip(*c[-1])) < .001:
                c.pop()
        vectors[chr(u)]={'a':gs[name].width,'paths':p.paths}
    return info,vectors

def compare(oldpath,newpath):
    before,original=read(oldpath)
    after,current=read(newpath)
    assert original.keys()==current.keys()
    biggest=0
    shifted=0
    edges=0
    for k in original:
        a,b=original[k]['paths'],current[k]['paths']
        if not a and not b: continue
        assert len(a)==len(b),k
        first=lambda s:min(x for contour in s for curve in contour for x,y in curve)
        dx=round(first(b)-first(a))
        shifted+=dx!=0
        # Match islands independently while requiring the same translation.
        remaining=b[:]
        for contour in a:
            d,i=min((difference(contour,test,dx),i) for i,test in enumerate(remaining))
            assert d<.001,(k,d)
            biggest=max(biggest,d)
            edges+=len(contour)
            remaining.pop(i)
    return dict(before=before,after=after,characters=len(original),translated=shifted,
                segments=edges,maxPointDrift=biggest)

if __name__=='__main__':
    if sys.argv[1]=='--probe':
        import string
        path=Path(sys.argv[2])
        info,gs=read(path)
        abc=string.ascii_uppercase+string.ascii_lowercase
        font=hb.Font(hb.Face(path.read_bytes()))
        font.scale=(1000,1000)
        kern={}
        for l in abc:
            for r in abc:
                buf=hb.Buffer()
                buf.add_str(l+r)
                buf.guess_segment_properties()
                hb.shape(font,buf,{'kern':True,'liga':False,'clig':False})
                assert len(buf.glyph_positions)==2
                a,b=buf.glyph_positions
                kern[l+r]=a.x_advance+b.x_offset-a.x_offset-gs[l]['a']
        print(json.dumps({'info':info,'chars':abc,'glyphs':{k:gs[k] for k in abc},'kern':kern}))
        sys.exit()
    print(json.dumps(compare(Path(sys.argv[1]),Path(sys.argv[2]))))
