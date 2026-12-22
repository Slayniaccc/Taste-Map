import re,glob,os,html
import sys
R=sys.argv[1]  # path to docs/reference/ in a copy of AniList's docs
def typ(td): return html.unescape(re.sub('<[^>]+>','',td)).strip()
def fields(md):
    out=[];cur=None
    for row in re.findall(r'<tr>(.*?)</tr>',md,re.S):
        tds=re.findall(r'<td([^>]*)>(.*?)</td>',row,re.S)
        if len(tds)<2: continue
        a,c=tds[0]; t=typ(tds[1][1])
        m=re.search(r'<strong>(\w+)</strong>',c)
        if m and 'align="right"' not in a: cur=[m[1],t,[]]; out.append(cur)
        elif 'align="right"' in a and cur: cur[2].append((typ(c),t))
    return out
sdl=[];names=set()
def name(md): return re.search(r'^### (\w+)',md,re.M)[1] if re.search(r'^### (\w+)',md,re.M) else re.search(r'title: (\w+)',md)[1]
def emit(kind,n,fs):
    names.add(n); b=[]
    for f,t,args in fs:
        s=f"  {f}"+(("("+", ".join(f"{x}: {y}" for x,y in args)+")") if args else "")+f": {t}"
        b.append(s)
    sdl.append(f"{kind} {n} {{\n"+"\n".join(b)+"\n}")
for p in glob.glob(R+'object/*.md'):
    md=open(p).read(); fs=fields(md)
    if fs: emit('type',name(md),fs)
q=open(R+'query.md').read(); emit('type','Query',fields(q))
for p in glob.glob(R+'enum/*.md'):
    md=open(p).read(); n=name(md); names.add(n)
    vs=re.findall(r'<td valign="top"><strong>(\w+)</strong>',md) or re.findall(r'<strong>(\w+)</strong>',md)
    sdl.append(f"enum {n} {{ {' '.join(v for v in vs if v!='DEPRECATED')} }}")
used=set(re.findall(r'\b([A-Z]\w+)\b','\n'.join(s for s in sdl if not s.startswith('enum'))))
for u in sorted(used-names-{'Int','Float','String','Boolean','ID'}): sdl.append(f"scalar {u}")
open('anilist/schema.graphql','w').write('\n'.join(sdl)); print(len(names),'types; as scalars:',sorted(used-names-{'Int','Float','String','Boolean','ID'}))
