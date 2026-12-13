# Builds the maps of Uc Beyi scenarios 4 (Peri Bacalari), 5 (Akritasin Kalesi) and 6 (Yurt). Run from the repo root.
import random, math
def nb(x,y):
    if x%2: return [(x,y-1),(x,y+1),(x-1,y-1),(x-1,y),(x+1,y-1),(x+1,y)]
    return [(x,y-1),(x,y+1),(x-1,y),(x-1,y+1),(x+1,y),(x+1,y+1)]
def save(name,g,W,H):
    rows=[', '.join(g[x,y] for x in range(0,W+2)) for y in range(0,H+2)]
    open('data/campaigns/Uc_Beyi/maps/'+name,'w').write('\n'.join(rows)+'\n')
    sym={'G':'.','M':'^','H':'n','W':'~','D':':','R':'-','C':'c','K':'k','U':'u','S':'s','A':'*'}
    for y in range(0,H+2): print(''.join(g[x,y][0] if g[x,y][0] in '1234' else 'V' if '^V' in g[x,y] else 'B' if '^B' in g[x,y] else 'f' if '^F' in g[x,y] else '=' if g[x,y]=='Wwf' else sym.get(g[x,y][0],'?') for x in range(0,W+2)))
    print()
def castle(g,k,keep,wall,n=6,skip=('Rr','Re','Rb')):
    g[k]=keep
    for p in nb(*k)[:n]:
        if g.get(p) not in skip: g[p]=wall

# ---------- 4: Peri Bacalari ----------
random.seed(1074); W,H=28,20; g={}
for x in range(0,W+2):
    for y in range(0,H+2):
        n=math.sin(x*0.7+2)*math.cos(y*0.8+1)+math.sin((x+2*y)*0.35)*0.8
        dc=math.hypot((x-14)/1.2,(y-10))
        if dc<3.2: t=random.choice(['Dd','Gd','Dd'])
        elif n>0.75: t='Md'
        elif n>0.25: t=random.choice(['Hd','Hhd'])
        elif n>-0.5: t='Dd'
        else: t=random.choice(['Gd','Dd','Hhd'])
        g[x,y]=t
# four sand valleys leading into the camp
for i in range(1,14):
    for (dx,dy) in [(-1,-0.55),(1,-0.5),(-1,0.6),(1,0.55)]:
        p=(round(14+dx*i),round(10+dy*i))
        if 0<=p[0]<=W+1 and 0<=p[1]<=H+1: g[p]='Dd'
castle(g,(14,10),'1 Ke','Ce')
castle(g,(4,4),'2 Khr','Chr')
for p in [(25,17),(25,16),(24,17),(26,17)]: g[p]='Chr'
vill={(11,8):'Hhd^Vhh',(17,8):'Hhd^Vhh',(11,13):'Hhd^Vhh',(18,12):'Hhd^Vhh',(14,6):'Dd^Vda',(14,14):'Dd^Vda',(8,10):'Dd^Vda',(20,10):'Dd^Vda',(7,5):'Hhd^Vhh',(22,15):'Hhd^Vhh',(22,4):'Dd^Vdt',(6,16):'Dd^Vdt',(2,10):'Hhd^Vhh',(26,9):'Hhd^Vhh'}
for p,t in vill.items(): g[p]=t
save('04_Peri_Bacalari.map',g,W,H)

# ---------- 5: Akritasin Kalesi ----------
random.seed(1075); W,H=30,22; g={}
fx,fy=10,10
for x in range(0,W+2):
    for y in range(0,H+2):
        n=math.sin(x*0.6)*math.cos(y*0.7+2)+math.sin((x-y)*0.5+1)*0.6
        t='Gg' if n>0.2 else 'Gs' if n>-0.7 else 'Gll'
        df=math.hypot(x-fx,y-fy)
        if df<5.5: t='Hh' if random.random()<0.8 else 'Gs'
        if x<3 or y<2: t=random.choice(['Mm','Hh'])
        if n>0.95 and df>7: t='Gs^Fds'
        g[x,y]=t
ring1=nb(fx,fy); ring2=set(q for p in ring1 for q in nb(*p))-set(ring1)-{(fx,fy)}
for p in ring2: g[p]='Ch'
for p in ring1: g[p]='Ch'
g[fx,fy]='2 Kh'
# two gates: east and south-east; a road from the gate to the player's camp
for p in [(fx+2,fy),(fx+2,fy+1)]: g[p]='Rr'
x,y=fx+3,fy
while x<25:
    g[x,y]='Rr'; x+=1
    if x in(15,18,21,23): y+=1
    if x==25: break
castle(g,(25,15),'1 Ke','Ce',5)
vill={(16,5):'Gs^Vh',(21,3):'Gs^Vh',(27,6):'Gs^Vh',(20,9):'Gg^Vh',(28,12):'Gs^Vct',(22,18):'Gs^Vct',(16,17):'Gg^Vh',(11,18):'Gs^Vh',(5,17):'Hh^Vhh',(4,7):'Hh^Vhh',(8,3):'Hh^Vhh',(14,13):'Hh^Vhh',(27,19):'Gs^Vh'}
for p,t in vill.items(): g[p]=t
for p in [(18,6),(19,6),(18,7),(24,9),(25,9),(19,14),(20,14),(13,19),(14,19),(26,3),(7,20),(8,20)]:
    if g[p][0]=='G' and '^' not in g[p]: g[p]='Gs^Fds'
save('05_Akritasin_Kalesi.map',g,W,H)

# ---------- 6: Yurt ----------
random.seed(1080); W,H=34,24; g={}
r=lambda y: 5+1.5*math.sin(y/4.0)
for x in range(0,W+2):
    for y in range(0,H+2):
        n=math.sin(x*0.5+1)*math.cos(y*0.6)+math.sin((x+y)*0.4+2)*0.7
        t='Gg' if n>0.1 else 'Gs' if n>-0.8 else 'Gll'
        if n>1.0: t='Gs^Fds'
        if x>30 and (y<5 or y>20): t='Hh'
        if y<2 and 12<x<28: t='Hh'
        d=abs(x-r(y))
        if d<1.5: t='Wwf' if y in(6,) else 'Ww'
        elif d<2.2 and random.random()<0.4: t='Ss'
        g[x,y]=t
py=18; px=round(r(py))
for x in range(px-3,px+4):
    for y in range(py-2,py+3):
        if ((x-px)/3.0)**2+((y-py)/2.2)**2<1: g[x,y]='Ww'
castle(g,(px,py),'4 Khw','Chw')
castle(g,(11,12),'2 Kh','Ch')
for p in [(13,11),(13,12),(13,13),(12,10),(12,14)]: g[p]='Ch'
castle(g,(21,4),'3 Khr','Chr',5)
castle(g,(28,14),'1 Ke','Ce',5)
x,y=27,14
while x>13:
    if g[x,y] not in('Ce','Ch'): g[x,y]='Rr'
    x-=1
    if x in(24,19): y-=1
    if x in(16,): y+=0
for yy in range(5,12): 
    if g[21,yy] not in('Chr',): g[21,yy]='Rr'
vill={(30,9):'Gs^Vct',(31,17):'Gs^Vct',(26,19):'Gs^Vct',(25,8):'Gs^Vh',(22,16):'Gg^Vh',(18,20):'Gs^Vh',(17,9):'Gg^Vh',(16,15):'Gs^Vh',(26,3):'Hh^Vhh',(16,3):'Hh^Vhh',(12,6):'Gs^Vh',(10,17):'Gs^Vh',(13,21):'Gs^Vh',(8,9):'Gs^Vh',(2,4):'Gs^Vh',(2,14):'Gs^Vh',(22,22):'Gs^Vh',(29,22):'Hh^Vhh'}
for p,t in vill.items(): g[p]=t
save('06_Yurt.map',g,W,H)
print('pool6',px,py)
# named Byzantine leaders are male (gender=male in the scenarios)
