# Builds the maps of Uc Beyi scenarios 2 (Tepegoz Gecidi) and 3 (Kizilirmak). Run from the repo root.
import random, math
def nb(x,y):
    if x%2: return [(x,y-1),(x,y+1),(x-1,y-1),(x-1,y),(x+1,y-1),(x+1,y)]
    return [(x,y-1),(x,y+1),(x-1,y),(x-1,y+1),(x+1,y),(x+1,y+1)]
def save(name,g,W,H):
    rows=[', '.join(g[x,y] for x in range(0,W+2)) for y in range(0,H+2)]
    open('data/campaigns/Uc_Beyi/maps/'+name,'w').write('\n'.join(rows)+'\n')
    sym={'Gd':'.','Gs':',','Gg':'"','Md':'^','Ms':'^','Mm':'^','Hhd':'n','Hh':'n','Ha':'n','Ww':'~','Wo':'~','Wwf':'=','Ds':':','Re':'-','Rb':'-','Rr':'-','Ce':'c','Chr':'c','Ch':'c','Cud':'c','Chw':'c','Uu':'u','Ss':'s','Aa':'*'}
    for y in range(0,H+2): print(''.join(g[x,y][0] if g[x,y][0] in '123' else 'V' if '^V' in g[x,y] else 'B' if '^B' in g[x,y] else 'f' if '^F' in g[x,y] else 'X' if '^X' in g[x,y] else sym.get(g[x,y].split('^')[0],'?') for x in range(0,W+2)))
    print()

# ---------- 2: Tepegoz Gecidi ----------
random.seed(1072); W,H=34,18; g={}
c=lambda x: 9+3*math.sin(x/4.5)
for x in range(0,W+2):
    for y in range(0,H+2):
        d=abs(y-c(x)); west=x<18
        if d<0.6: t='Rb'
        elif d<1.7: t=random.choice(['Hhd','Gd','Gd','Gs'])
        elif d<3.2: t=random.choice(['Ha','Hh']) if west else random.choice(['Hh','Hhd'])
        elif d<5.2: t='Ms' if west else 'Md'
        else: t='Mm^Xm'
        g[x,y]=t
# meadow at the eastern mouth of the pass
for x in range(27,W+2):
    for y in range(0,H+2):
        if abs(y-c(x))<4.3 and g[x,y]!='Rb': g[x,y]=random.choice(['Gs','Gs','Gd','Gg'])
g[31,round(c(31))-1]='1 Ke'; k=(31,round(c(31))-1)
for p in nb(*k)[:5]:
    if g[p]!='Rb': g[p]='Ce'
# the lair: a cave mouth north of the road
lx,ly=11,round(c(11))-3
for x in range(lx-3,lx+4):
    for y in range(ly-2,ly+3):
        if ((x-lx)/3.2)**2+((y-ly)/2.3)**2<1: g[x,y]='Uu'
g[lx,ly]='2 Kud'
for p in nb(lx,ly): g[p]='Cud'
for x in range(lx-1,lx+2): 
    for y in range(ly+2,round(c(x))): 
        if g[x,y] not in('Cud','Uu'): g[x,y]='Hh'
vill={(29,round(c(29))+2):'Gs^Vct',(33,round(c(33))-3):'Gs^Vct',(24,round(c(24))-2):'Hh^Vhh',(22,round(c(22))+2):'Hh^Vhh',(18,round(c(18))+2):'Hh^Vhh',(16,round(c(16))-2):'Hh^Vo',(13,round(c(13))+2):'Ha^Vo',(8,round(c(8))+2):'Ha^Vo',(8,ly):'Uu^Vud',(5,round(c(5))-2):'Ha^Vhha' ,(3,round(c(3))+2):'Hh^Vhh'}
for p,t in vill.items(): g[p]=t
save('02_Tepegoz_Gecidi.map',g,W,H)
print('lair',lx,ly,'keep1',k,'exit y',round(c(1)),round(c(2)))

# ---------- 3: Kizilirmak ----------
random.seed(1073); W,H=32,22; g={}
r=lambda y: 16+2*math.sin(y/3.5)
for x in range(0,W+2):
    for y in range(0,H+2):
        n=math.sin(x*0.8+1)*math.cos(y*0.6)+math.sin((x-y)*0.4)*0.7
        t='Gg' if n>0.3 else 'Gs' if n>-0.6 else 'Gd'
        if (x<5 or x>28) and (y<4 or y>19): t='Hh'
        d=abs(x-r(y))
        if d<1.6: t='Wwf' if y in(4,20) else 'Ww'
        elif d<2.4 and random.random()<0.45: t='Ss'
        g[x,y]=t
# the pool of the serpent folk, south of the bridge
py=15; px=round(r(py))
for x in range(px-4,px+5):
    for y in range(py-3,py+4):
        dd=((x-px)/3.6)**2+((y-py)/2.6)**2
        if dd<1: g[x,y]='Ww'
        elif dd<1.5 and g[x,y] not in('Ww','Wwf'): g[x,y]='Ss'
g[px,py]='3 Khw'
for p in nb(px,py): g[p]='Chw'
# the stone bridge and the roads to it
bridge=[(15,11),(16,10),(17,10),(18,9)]
for p in bridge: g[p]='Ww^Bsb/'
for x in range(19,28): g[x,9 if x<23 else 10]='Rr'
g[23,9]='Rr'
for x in range(6,15): g[x,11 if x>9 else 10]='Rr'
g[27,11]='1 Ke'
for p in nb(27,11)[:5]:
    if g[p]!='Rr': g[p]='Ce'
g[6,9]='2 Kh'
for p in nb(6,9): 
    if g[p]!='Rr': g[p]='Ch'
for p in [(13,10),(13,12),(14,12)]: g[p]='Ch'   # bridgehead
vill={(24,5):'Gs^Vh',(29,7):'Gs^Vct',(30,14):'Gs^Vct',(23,13):'Gg^Vh',(25,18):'Gs^Vh',(21,20):'Gs^Vh',(21,3):'Gs^Vh',(11,3):'Gs^Vh',(10,7):'Gg^Vh',(4,5):'Hh^Vhh',(3,13):'Gs^Vh',(9,15):'Gg^Vh',(11,19):'Gs^Vh',(5,19):'Hh^Vhh',(px-3,py+1):'Ss^Vhs',(px+3,py-1):'Ss^Vhs'}
for p,t in vill.items(): g[p]=t
for p in [(22,6),(23,6),(22,7),(26,15),(27,15),(26,16),(8,12),(8,13),(7,13),(10,17),(4,16),(12,5),(13,5),(28,3)]:
    if g[p] in('Gs','Gd','Gg'): g[p]='Gs^Fds'
save('03_Kizilirmak.map',g,W,H)
print('pool',px,py)
