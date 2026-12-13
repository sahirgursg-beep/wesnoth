import re, glob, sys
U={}
for f in glob.glob('data/core/units/**/*.cfg',recursive=True):
    if '/anadolu/' in f: continue
    s=open(f,encoding='utf8').read()
    for m in re.finditer(r'\[unit_type\](.*?)\[/unit_type\]',s,re.S):
        b=m.group(1); i=re.search(r'^\s*id=(.+)$',b,re.M); a=re.search(r'^\s*advances_to=(.+)$',b,re.M); n=re.search(r'^\s*name=\s*_\s*"([^"]+)"',b,re.M); l=re.search(r'^\s*level=(\d+)',b,re.M)
        if i: U[i.group(1).strip()]={'adv':[x.strip() for x in a.group(1).split(',') if x.strip() not in('null','')] if a else [], 'name':n.group(1) if n else '', 'lvl':l.group(1) if l else '?', 'file':f}
def tree(fac):
    s=open(f'data/multiplayer/factions/{fac}-default.cfg').read()
    roots=[]
    for k in ('leader','recruit'):
        roots+= [x.strip() for x in re.search(rf'^\s*{k}=(.+)$',s,re.M).group(1).split(',')]
    seen=[];q=list(dict.fromkeys(roots))
    while q:
        u=q.pop(0)
        if u in seen or u not in U: continue
        seen.append(u); q+=U[u]['adv']
    return seen
if __name__=='__main__':
    for fac in sys.argv[1:]:
        t=tree(fac); print(fac,len(t)); print(' | '.join(f"{u}({U[u]['lvl']})" for u in t))
