import re, sys
import os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from tree import U, tree
# Anatolian names for every unit of each people. Arms and pictures are inherited for now.
FACTIONS={
 'bizans':('loyalists','An_Bizans','Bizans','Doğu Roma\'nın ağır piyadeleri, katafraktları ve bilginleri. Düzenli, zırhlı ve disiplinli bir ordu; gündüz güçlüdür.',{
  'Lieutenant':'Komes','General':'Strategos','Grand Marshal':'Domestikos',
  'Spearman':'Skutatos','Swordsman':'Spatharios','Royal Guard':'Varang Muhafızı','Pikeman':'Kontaratos','Halberdier':'Baltalı Muhafız','Javelineer':'Akontistes',
  'Heavy Infantryman':'Ağır Piyade','Shock Trooper':'Gürzcü','Iron Mauler':'Demir Yumruk',
  'Bowman':'Toksotes','Longbowman':'Uzun Yaycı','Master Bowman':'Usta Yaycı',
  'Fencer':'Akritas','Duelist':'Sınır Beyi','Master at Arms':'Silah Ustası',
  'Cavalryman':'Trapezites','Dragoon':'Kursores','Cavalier':'Tagma Süvarisi',
  'Horseman':'Kaballarios','Knight':'Katafrakt','Lancer':'Mızraklı Süvari','Paladin':'Aziz Süvari','Grand Knight':'Klibanarios',
  'Mage':'Bilgin','White Mage':'Keşiş','Mage of Light':'Aziz','Red Mage':'Simyacı','Arch Mage':'Başbilgin','Great Mage':'Ulu Bilgin','Silver Mage':'Yıldızbilimci',
  'Merman Fighter':'Kıyı Dalgıcı','Merman Warrior':'Deniz Savaşçısı','Merman Triton':'Deniz Yiğidi','Merman Hoplite':'Deniz Muhafızı'}),
 'selcuklu':('dunefolk','An_Selcuklu','Selçuklular','Bozkırdan gelen atlı okçular, gulamlar, akıncılar ve dervişler. Hızlı ve çevik bir ordu; açık arazide ve atlı savaşta üstündür.',{
  'Dune Rover':'Türkmen Yayası','Dune Explorer':'İz Sürücü','Dune Wayfarer':'Uç Beyi',
  'Dune Soldier':'Azap','Dune Swordsman':'Kılıç Eri','Dune Blademaster':'Kılıç Ustası','Dune Spearguard':'Mızraklı Nöker','Dune Spearmaster':'Sancak Muhafızı','Dune Captain':'Subaşı','Dune Warmaster':'Emir',
  'Dune Skirmisher':'Çarpışmacı','Dune Strider':'Yörük Eri','Dune Harrier':'Baskıncı',
  'Dune Rider':'Akıncı','Dune Raider':'Yağmacı Akıncı','Dune Marauder':'Akıncı Beyi','Dune Horse Archer':'Atlı Okçu','Dune Windbolt':'Yel Okçusu',
  'Dune Sunderer':'Gulam','Dune Cataphract':'Has Gulam','Dune Falconer':'Doğancı','Dune Sky Hunter':'Başdoğancı',
  'Dune Herbalist':'Otacı','Dune Apothecary':'Hekim','Dune Luminary':'Derviş',
  'Dune Burner':'Neftçi','Dune Scorcher':'Ateş Eri','Dune Firetrooper':'Ateş Ustası','Dune Alchemist':'Kimyager',
  'Naga Dirkfang':'Yılan Eri','Naga Ophidian':'Yılan Savaşçı','Naga Ringcaster':'Çakram Atan','Naga Sicarius':'Yılan Hançercisi','Naga Zephyr':'Yel Yılanı'}),
 'beylik':('knalgans','An_Beylik','Beylikler ve Dağ Halkı','Dağların demirci ustaları ile uç boylarının leventleri, efeleri ve avcıları. Dağda ve engebede çok sağlamdır; anka binicileri gökten gözler.',{
  'Dwarvish Fighter':'Dağlı Baltacı','Dwarvish Steelclad':'Demir Donlu','Dwarvish Lord':'Dağ Beyi',
  'Dwarvish Thunderer':'Gök Gürleten','Dwarvish Thunderguard':'Gürleyen Muhafız','Dwarvish Dragonguard':'Ejder Namlu',
  'Dwarvish Guardsman':'Kalkanlı','Dwarvish Stalwart':'Yılmaz Kalkan','Dwarvish Sentinel':'Kale Bekçisi',
  'Dwarvish Ulfserker':'Deli','Dwarvish Berserker':'Deliler Başı',
  'Thief':'Yankesici','Rogue':'Kesici','Assassin':'Fedai','Poacher':'Avcı','Trapper':'Tuzakçı','Huntsman':'Usta Avcı','Ranger':'Korucu',
  'Footpad':'Levent','Outlaw':'Eşkıya','Fugitive':'Efe','Gryphon Rider':'Anka Binicisi','Gryphon Master':'Anka Ustası'}),
 'peri':('rebels','An_Peri','Periler ve Orman Halkı','Ormanın perileri, okçuları ve ulu ağaçları. Ormanda eşsizdir; gece gündüz fark etmez.',{
  'Elvish Fighter':'Orman Eri','Elvish Captain':'Orman Çeribaşı','Elvish Marshal':'Orman Beyi','Elvish Hero':'Orman Yiğidi','Elvish Champion':'Orman Alpı',
  'Elvish Archer':'Peri Okçusu','Elvish Ranger':'İz Süren','Elvish Avenger':'Öç Alan','Elvish Marksman':'Keskin Nişancı','Elvish Sharpshooter':'Usta Nişancı',
  'Elvish Shaman':'Peri Kızı','Elvish Druid':'Otacı Peri','Elvish Shyde':'Su Perisi','Elvish Sylph':'Peri Hatun','Elvish Sorceress':'Büyücü Peri','Elvish Enchantress':'Efsuncu Peri',
  'Elvish Scout':'Peri Atlısı','Elvish Rider':'Yel Atlısı','Elvish Outrider':'Rüzgâr Süvarisi',
  'Wose':'Ağaç Ata','Elder Wose':'Ulu Ağaç','Ancient Wose':'Kadim Çınar',
  'Mage':'Bilge','White Mage':'Ak Bilge','Mage of Light':'Nur Bilgesi','Red Mage':'Al Bilge','Arch Mage':'Ulu Bilge','Great Mage':'Koca Bilge','Silver Mage':'Gümüş Bilge',
  'Merman Hunter':'Su Avcısı','Merman Spearman':'Su Mızrakçısı','Merman Javelineer':'Zıpkıncı','Merman Netcaster':'Ağ Atan','Merman Entangler':'Ağ Ustası'}),
 'dev':('northerners','An_Dev','Devler ve Tepegözler','Dağ devleri, tepegözler ve kurt binicileri. Kalabalık ve ucuzdur; gece güçlenir, tepegözler yaralarını kendiliğinden sarar.',{
  'Orcish Grunt':'Dev Eri','Orcish Warrior':'Dev Savaşçı','Orcish Warlord':'Dev Beyi',
  'Troll Whelp':'Tepegöz Yavrusu','Troll':'Tepegöz','Troll Warrior':'Koca Tepegöz','Troll Rocklobber':'Kaya Atan Tepegöz',
  'Wolf Rider':'Kurt Binicisi','Goblin Knight':'Bozkurt Binicisi','Goblin Pillager':'Yağmacı Kurt Binicisi','Direwolf Rider':'Ulu Kurt Binicisi',
  'Orcish Archer':'Dev Okçu','Orcish Crossbowman':'Dev Arbaletçi','Orcish Slurbow':'Dev Zemberekçi',
  'Orcish Assassin':'Zehirci','Orcish Slayer':'Kıyıcı','Orcish Nightblade':'Gece Bıçağı',
  'Goblin Spearman':'Cüce Mızrakçı','Goblin Impaler':'Cüce Kazıkçı','Goblin Rouser':'Cüce Davulcu',
  'Naga Fighter':'Yılan Eri','Naga Warrior':'Yılan Savaşçı','Naga Myrmidon':'Yılan Yiğidi'}),
 'evren':('drakes','An_Evren','Evrenler','Kanatlı ateş evrenleri ve onlara hizmet eden kertenkele kâhinler. Güçlü, hızlı ve uçucudur ama oka ve soğuğa karşı zayıftır.',{
  'Drake Burner':'Yalım Evren','Fire Drake':'Ateş Evreni','Inferno Drake':'Cehennem Evreni','Drake Flare':'Kor Evren','Drake Flameheart':'Ateş Yürekli',
  'Drake Clasher':'Pullu Çarpışan','Drake Arbiter':'Töre Bekçisi','Drake Warden':'Ulu Bekçi','Drake Thrasher':'Ezen Evren','Drake Enforcer':'Kıran Evren',
  'Drake Glider':'Süzülen Evren','Sky Drake':'Gök Evreni','Hurricane Drake':'Kasırga Evreni',
  'Drake Fighter':'Evren Eri','Drake Warrior':'Evren Savaşçı','Drake Blademaster':'Evren Kılıç Ustası',
  'Saurian Skirmisher':'Keler Çarpışmacı','Saurian Ambusher':'Keler Pusucu','Saurian Flanker':'Keler Baskıncı',
  'Saurian Augur':'Keler Falcı','Saurian Oracle':'Keler Kâhin','Saurian Soothsayer':'Keler Bakıcı','Saurian Prophet':'Keler Ulu Kâhin','Saurian Seer':'Keler Görücü'}),
 'albiz':('undead','An_Albiz','Albızlar ve Hortlaklar','Mezarından kalkan hortlaklar, gulyabaniler, karabasanlar ve onları kaldıran kara büyücüler. Gece çok güçlüdür; kılıca ve oka dayanır, ateşten ve nurdan korkar.',{
  'Dark Adept':'Kara Çömez','Dark Sorcerer':'Kara Büyücü','Necromancer':'Ölü Çağıran','Lich':'Kara Evliya',
  'Skeleton':'İskelet','Revenant':'Hortlak','Draug':'Koca Hortlak','Deathblade':'Ölüm Bıçağı',
  'Skeleton Archer':'İskelet Okçu','Bone Shooter':'Kemik Atan','Banebow':'Uğursuz Yay',
  'Walking Corpse':'Yürüyen Ölü','Soulless':'Cansız',
  'Ghost':'Hayalet','Wraith':'Karabasan','Spectre':'Ulu Karabasan','Shadow':'Gölge','Nightgaunt':'Karakoncolos',
  'Vampire Bat':'Kan Yarasası','Blood Bat':'Kızıl Yarasa','Dread Bat':'Korku Yarasası',
  'Ghoul':'Gulyabani','Necrophage':'Leş Yiyen','Ghast':'Obur'}),
}
ART={('An_Bizans','Spearman'):('units/human-loyalists/spearman','units/anadolu/bizans/skutatos'),
 ('An_Bizans','Bowman'):('units/human-loyalists/bowman','units/anadolu/bizans/toksotes'),
 ('An_Bizans','Cavalryman'):('units/human-loyalists/cavalryman/cavalryman','units/anadolu/bizans/trapezites'),
 ('An_Bizans','Fencer'):('units/human-loyalists/fencer','units/anadolu/bizans/akritas'),
 ('An_Bizans','Heavy Infantryman'):('units/human-loyalists/heavyinfantry','units/anadolu/bizans/agirpiyade'),
 ('An_Bizans','Horseman'):('units/human-loyalists/horseman/horseman','units/anadolu/bizans/kaballarios'),
 ('An_Bizans','Mage'):('units/human-magi/mage','units/anadolu/bizans/bilgin'),
 ('An_Selcuklu','Dune Rover'):('units/dunefolk/rover/rover','units/anadolu/selcuklu/turkmen'),
 ('An_Selcuklu','Dune Soldier'):('units/dunefolk/soldier/soldier','units/anadolu/selcuklu/azap'),
 ('An_Selcuklu','Dune Skirmisher'):('units/dunefolk/skirmisher/skirmisher','units/anadolu/selcuklu/carpismaci'),
 ('An_Selcuklu','Dune Rider'):('units/dunefolk/rider/rider','units/anadolu/selcuklu/akinci'),
 ('An_Selcuklu','Dune Herbalist'):('units/dunefolk/herbalist/herbalist','units/anadolu/selcuklu/otaci'),
 ('An_Selcuklu','Dune Burner'):('units/dunefolk/burner/burner','units/anadolu/selcuklu/neftci')}
def uid(tag,orig): return tag+' '+orig
from anadolu_lore import PEOPLE, UNIT, PORTRAIT

def wml_str(text):
    return '"' + text.replace('"', '""') + '"'

def drop_top_description(b):
    # remove the unit's own (top-level, 4-space indented) description, which may span lines and use +
    m = re.search(r'^    description\s*=', b, re.M)
    if not m: return b
    i = m.end()
    while True:
        while b[i] in ' \t\n': i += 1
        if b[i] == '_': i += 1
        while b[i] in ' \t': i += 1
        assert b[i] == '"', b[m.start():m.start()+80]
        i += 1
        while True:
            if b[i] == '"' and b[i+1:i+2] == '"': i += 2; continue
            if b[i] == '"': i += 1; break
            i += 1
        j = i
        while b[j] in ' \t\n': j += 1
        if b[j] == '+': i = j + 1; continue
        break
    return b[:m.start()] + b[i:].lstrip(' \t').lstrip('\n')

def extras(tag,u):
    desc = UNIT.get((tag,u), PEOPLE[tag])
    lines = f'    description= {wml_str(desc)}\n'
    if (tag,u) in PORTRAIT: lines += f'    profile="{PORTRAIT[(tag,u)][0]}"\n'
    return lines

def emit(tag,u,name):
    adv=','.join(uid(tag,a) for a in U[u]['adv']) or 'null'
    if (tag,u) not in ART:
        return f'[unit_type]\n    [base_unit]\n        id={u}\n    [/base_unit]\n    id={uid(tag,u)}\n    name= "{name}"\n    advances_to={adv}\n{extras(tag,u)}[/unit_type]\n'
    # own art: the unit's whole definition is copied so that every animation points at the new frames
    old,new=ART[(tag,u)]; t=open(U[u]['file'],encoding='utf8').read()
    pm=re.search(r'#define PATH_TEMP\s*\n?\s*(\S+?)\s*#enddef',t)
    if pm: t=t.replace('{PATH_TEMP}',pm.group(1))
    b=re.search(r'\[unit_type\].*?\n\[/unit_type\]',t,re.S).group(0)
    b=re.sub(r'^(\s*)id=.*$',lambda m: f'{m.group(1)}id={uid(tag,u)}',b,count=1,flags=re.M)
    b=re.sub(r'^(\s*)name=.*$',lambda m: f'{m.group(1)}name= "{name}"',b,count=1,flags=re.M)
    b=re.sub(r'^(\s*)advances_to=.*$',lambda m: f'{m.group(1)}advances_to={adv}',b,count=1,flags=re.M)
    b=re.sub(r'^(\s*)name=.*female\^.*$',lambda m: f'{m.group(1)}name= "{name}"',b,flags=re.M)
    b=drop_top_description(b)
    if (tag,u) in PORTRAIT:
        male,female=PORTRAIT[(tag,u)]
        b=re.sub(r'^(\s*)profile=.*$',lambda m: m.group(1)+'profile="'+(female if female and '+female' in m.group(0) else male)+'"',b,flags=re.M)
        b=re.sub(r'^    profile=.*\n','',b,flags=re.M)
    b=b[:b.rindex('[/unit_type]')]+extras(tag,u)+'[/unit_type]'
    head=''.join(l+'\n' for l in t.split('[unit_type]')[0].splitlines() if l.startswith('#textdomain'))
    return head+b.replace(old,new)+'\n#textdomain wesnoth-anadolu\n'
out=['#textdomain wesnoth-anadolu\n# Anatolian peoples. Each unit inherits its arms and pictures from a Wesnoth unit for now;\n# names, peoples and (later) their own art are ours. Generated by web/tools/anadolu.py\n']
fac=[]
CUSTOM={'sahmeran':('An_Sahmeran','Şahmeran\'ın Halkı','Yeraltı ülkesinin yılan soylu savaşçıları, kelerleri ve su yılanları. Suda ve bataklıkta çok çeviktir; zehir ve büyü kullanır.','units/nagas/fighter.png',
  ['Naga Warrior','Naga Ophidian','Naga Ringcaster','Naga Shield Guard','Saurian Oracle'],['Naga Fighter','Naga Dirkfang','Naga Guard','Saurian Skirmisher','Saurian Spearthrower','Saurian Augur','Water Serpent'],'fighter,fighter,archer,mixed fighter,scout,healer',{
  'Naga Fighter':'Yılan Eri','Naga Warrior':'Yılan Savaşçı','Naga Myrmidon':'Yılan Yiğidi','Naga Dirkfang':'Hançer Diş','Naga Ophidian':'Yılan Kılıççı','Naga Ringcaster':'Çakram Atan','Naga Sicarius':'Yılan Hançercisi','Naga Zephyr':'Yel Yılanı',
  'Naga Guard':'Yılan Bekçi','Saurian Spearthrower':'Keler Mızrak Atan','Saurian Javelineer':'Keler Kargıcı','Naga Shield Guard':'Kalkanlı Yılan','Naga High Guard':'Şahmeran Muhafızı',
  'Saurian Skirmisher':'Keler Çarpışmacı','Saurian Ambusher':'Keler Pusucu','Saurian Flanker':'Keler Baskıncı','Saurian Augur':'Keler Falcı','Saurian Oracle':'Keler Kâhin','Saurian Soothsayer':'Keler Bakıcı','Saurian Prophet':'Keler Ulu Kâhin','Saurian Seer':'Keler Görücü',
  'Water Serpent':'Su Yılanı','Sea Serpent':'Deniz Ejderi'})}
def walk(roots):
    seen=[];q=list(roots)
    while q:
        u=q.pop(0)
        if u in seen: continue
        assert u in U, u
        seen.append(u); q+=U[u]['adv']
    return seen
for key,(tag,title,desc,img,leaders,recruits,pat,names) in CUSTOM.items():
    t=walk(leaders+recruits); missing=[u for u in t if u not in names]; assert not missing, missing
    for u in t:
        out.append(emit(tag,u,names[u]))
    j=lambda l: ','.join(uid(tag,x) for x in l)
    fac.append(f'    [multiplayer_side]\n        id={tag}\n        name= "{title}"\n        image={img}\n        type=random\n        leader={j(leaders)}\n        random_leader={j(leaders)}\n        recruit={j(recruits)}\n        description="{desc}"\n        [ai]\n            recruitment_pattern={pat}\n        [/ai]\n    [/multiplayer_side]\n')
for key,(base,tag,title,desc,names) in FACTIONS.items():
    t=tree(base); missing=[u for u in t if u not in names]
    assert not missing, missing
    for u in t:
        out.append(emit(tag,u,names[u]))
    s=open(f'data/multiplayer/factions/{base}-default.cfg',encoding='utf8').read()
    g=lambda k: ','.join(uid(tag,x.strip()) for x in (re.search(rf'^\s*{k}=(.+)$',s,re.M) or re.search(r'^\s*leader=(.+)$',s,re.M)).group(1).split(','))
    img=re.search(r'^\s*image=(.+)$',s,re.M).group(1); pat=re.search(r'recruitment_pattern=(.+)',s).group(1)
    fac.append(f'    [multiplayer_side]\n        id={tag}\n        name= "{title}"\n        image={img}\n        type=random\n        leader={g("leader")}\n        random_leader={g("random_leader")}\n        recruit={g("recruit")}\n        description="{desc}"\n        [ai]\n            recruitment_pattern={pat}\n        [/ai]\n    [/multiplayer_side]\n')
open('data/core/units/anadolu/anadolu.cfg','w',encoding='utf8').write('\n'.join(out))
open('data/multiplayer/eras_anadolu.cfg','w',encoding='utf8').write('#textdomain wesnoth-anadolu\n[era]\n    id=era_anadolu\n    name= "Anadolu"\n    description= "Masalsı Orta Çağ Anadolu\'su: Bizans, Selçuklular, Beylikler ve Dağ Halkı, Periler, Devler ve Tepegözler, Evrenler, Albızlar ve Şahmeran\'ın Halkı."\n    type=hybrid\n    [multiplayer_side]\n        id=Random\n        name= _"Random"\n        image="units/random-dice.png"\n        random_faction=yes\n    [/multiplayer_side]\n'+''.join(fac)+'[/era]\n')
print(len(out)-1,'units')
