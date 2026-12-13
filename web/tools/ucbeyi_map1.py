# Builds the map of "Malazgirt'in Ertesi" (Uc Beyi, scenario 1). Run from the repo root.
import random, math
W,H=30,22; random.seed(1071)
def nb(x,y):
    if x%2: return [(x,y-1),(x,y+1),(x-1,y-1),(x-1,y),(x+1,y-1),(x+1,y)]
    return [(x,y-1),(x,y+1),(x-1,y),(x-1,y+1),(x+1,y),(x+1,y+1)]
g={}
def noise(x,y,s): return math.sin(x*0.9+s)*math.cos(y*0.7-s)+math.sin((x+y)*0.45+s*2)*0.6
for x in range(0,W+2):
    for y in range(0,H+2):
        n=noise(x,y,1.3); t='Gd' if n>0.2 else 'Gs'
        if n<-1.0: t='Gg'
        m=noise(x,y,4.1)+ (5-y)*0.45
        if m>2.2: t='Md'
        elif m>1.2: t='Hhd'
        elif m>0.9 and random.random()<0.5: t='Hh'
        g[x,y]=t
# Lake Van in the south-east, sand shore
for x in range(0,W+2):
    for y in range(0,H+2):
        d=((x-23)/9.5)**2+((y-21.5)/4.2)**2
        if d<1: g[x,y]='Ww' if d>0.55 else 'Wo'
        elif d<1.35: g[x,y]='Ds'
# stream from the northern hills down to the lake
sx=15
for y in range(3,19):
    if g[sx,y] in('Ww','Wo'): break
    g[sx,y]='Wwf' if y in(9,10,14) else 'Ww'
    if y in(6,12,16): sx+=random.choice([-1,1])
    if y in(6,12,16): g[sx,y]='Ww'
# road between the two camps
x,y=25,9
while x>5:
    if g[x,y] not in('Ww','Wwf','Wo'): g[x,y]='Re'
    x-=1
    if x in(21,12,8): y+=1
    if x in(17,): y-=1
    if x==10: y+=0
# camps
g[25,9]='1 Ke'
for p in [(25,8),(26,9),(24,9),(25,10),(26,8)]: g[p]='Ce'
g[5,11]='2 Khr'
for p in [(5,10),(4,10),(6,10),(4,11),(6,11),(5,12)]: g[p]='Chr'
vill={(21,6):'Gs^Vct',(27,13):'Gs^Vct',(28,5):'Gs^Vct',(19,12):'Gs^Vh',(13,8):'Gs^Vh',(12,14):'Gg^Vh',(9,5):'Hh^Vhh',(8,16):'Gs^Vh',(17,17):'Gg^Vh',(3,7):'Gs^Vh',(3,15):'Gs^Vh',(23,3):'Hh^Vhh',(17,3):'Hh^Vhh',(9,10):'Gs^Vh',(11,19):'Gs^Vh'}
for p,t in vill.items(): g[p]=t
for p in [(10,13),(11,13),(10,14),(7,7),(7,8),(8,7),(19,15),(20,15),(2,12),(2,13),(13,18),(14,19)]:
    if g[p] in('Gs','Gd','Gg'): g[p]='Gs^Fds'
for p in [(22,10),(18,7),(6,14),(27,10)]:
    if g[p] in('Gs','Gd'): g[p]=g[p]+'^Es'
rows=[', '.join(g[x,y] for x in range(0,W+2)) for y in range(0,H+2)]
open('data/campaigns/Uc_Beyi/maps/01_Malazgirtin_Ertesi.map','w').write('\n'.join(rows)+'\n')
# ascii preview
sym={'Gd':'.','Gs':',','Gg':'"','Md':'^','Hhd':'n','Hh':'n','Ww':'~','Wo':'~','Wwf':'=','Ds':':','Re':'-','Ce':'c','Chr':'c'}
for y in range(0,H+2): print(''.join('1' if g[x,y].startswith('1') else '2' if g[x,y].startswith('2') else 'V' if '^V' in g[x,y] else 'f' if '^F' in g[x,y] else sym.get(g[x,y].split('^')[0],'?') for x in range(0,W+2)))
