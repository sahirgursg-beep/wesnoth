# Descriptions and portraits of the Anatolian units (used by web/tools/anadolu.py).

# one paragraph per people, for every unit that has no description of its own
PEOPLE = {
    'An_Bizans': "Doğu Roma'nın Anadolu'daki askeridir. Ordular tema denen eyaletlerden toplanır; köylü askerler, kalelerin akritasları, başkentten gelen zırhlı süvariler ve kitap ehli bilginler aynı sancak altında savaşır. Malazgirt'ten sonra dağılan bu ordu, şimdi sınırı geri almak için yeniden toparlanıyor.",
    'An_Selcuklu': "Bozkırdan Anadolu'ya inen Türkmen boylarının ve Selçuklu beylerinin askeridir. Obalar sürüleriyle birlikte yürür; atlı okçular önden gider, yayalar ve otacılar obayı korur. Çevik ve hızlıdırlar; açık arazide ve gündüz savaşmayı severler.",
    'An_Beylik': "Uçlarda kurulan küçük beyliklerin leventleri ile dağların derinlerinde yaşayan Dağ Halkı'nın ortak ordusudur. Dağ Halkı demir döker, tünel kazar, taş kadar sağlam durur; beyliklerin efeleri ve avcıları ise engebede ve gece baskınlarında ustadır.",
    'An_Peri': "Ormanların, pınarların ve peri bacalarının eski sahibi olan perilerdir. İnsanlardan uzak dururlar ama ocaklarına saygı gösterene yardım ederler. Okları şaşmaz, büyüleri iyileştirir ve bağlar; ormanda onları yenmek neredeyse imkânsızdır.",
    'An_Dev': "Dağların devleri, tek gözlü tepegözler ve onlarla birlikte yağmaya inen kurt binicileridir. Kalabalık, ucuz ve öfkelidirler. Gece güçlenir, gündüzün ışığından hoşlanmazlar; tepegözlerin yaraları kendiliğinden kapanır.",
    'An_Evren': "Dağ tepelerindeki volkan ağızlarında yaşayan kanatlı ateş evrenleri ile onlara hizmet eden keler kâhinleridir. Evrenler göğe yükselir, ağızlarından ateş saçar; güçlü ve hızlıdırlar ama oka, mızrağa ve soğuğa karşı zayıftırlar.",
    'An_Albiz': "Mezarından kalkan hortlaklar, karabasanlar, gulyabaniler ve onları kaldıran kara büyücülerdir. Anadolu'nun yıkık şehirlerinde, mağaralarında ve terk edilmiş dehlizlerinde yatarlar. Gece çok güçlüdürler; kılıç ve ok onlara az işler, ateşten ve nurdan korkarlar.",
    'An_Sahmeran': "Yeraltı ülkesinin kraliçesi Şahmeran'ın yılan soyluları, kelerleri ve su yılanlarıdır. Irmakların, göllerin ve bataklıkların sahibidirler. Dost olana yeraltının kapısını açar, ihanet edeni unutmazlar.",
}

# units with a description of their own: (people tag, Wesnoth unit id) -> text
UNIT = {
    ('An_Bizans','Spearman'): "Skutatoslar Bizans piyadesinin belkemiğidir. Büyük yuvarlak kalkanları ve uzun mızraklarıyla sıkı saf tutarlar; üstlerine atılan atlıyı ilk vuran onlardır.",
    ('An_Bizans','Bowman'): "Toksotesler kalın kapitone hırkalarıyla saflarının arkasından ok yağdırır. Yakına gelen düşmana kısa kılıçlarını çekerler ama asıl işleri uzaktan vurmaktır.",
    ('An_Bizans','Cavalryman'): "Trapezitler sınırın hafif atlı gözcüleridir. Düşman topraklarına sızar, köyleri yoklar, akıncıları kovalar. Zırhları hafif, atları hızlıdır.",
    ('An_Bizans','Fencer'): "Akritaslar sınırda doğup sınırda ölen kale bekçileridir. Zırh giymez, çevik kılıçlarıyla düşmanın arasından sıyrılırlar; dağ yollarını ve geçitleri herkesten iyi bilirler.",
    ('An_Bizans','Heavy Infantryman'): "Ağır piyadeler baştan aşağı demire bürünmüş, ağır topuzlu askerlerdir. Yavaş yürürler ama durdukları yerden sökülmezler; kılıç ve ok onlara pek işlemez.",
    ('An_Bizans','Horseman'): "Kaballariosların uzun mızraklı hücumu Bizans'ın en korkulan silahıdır. Lamel zırhlı süvariler düz arazide önlerine çıkanı ezer, ama mızrakçılara ve dağa karşı dikkatli olmalıdırlar.",
    ('An_Bizans','Mage'): "Bilginler eski kitapların, yıldızların ve ateşin sırlarını bilir. Ellerinde yaktıkları ışığı düşmana savurur; zırhları yoktur, saflarının arkasında korunmaları gerekir.",
    ('An_Bizans','Lieutenant'): "Komesler bir temanın birliklerini yöneten subaylardır. Kendi kılıçlarıyla da savaşırlar ama asıl güçleri yanlarındaki askerlere cesaret vermeleridir.",
    ('An_Bizans','General'): "Strategoslar bir temanın tüm ordusunu yönetir. Çok savaş görmüş, çok yara almış komutanlardır; yanlarındaki birlikler onları görünce daha sıkı vurur.",
    ('An_Bizans','Duelist'): "Usta akritaslar yıllarını sınırda geçirmiş, sayısız akını püskürtmüş kılıç ustalarıdır. Hem kılıçla hem kısa okla düşmanı oyalar, kuşatılmadan sıyrılırlar.",
    ('An_Selcuklu','Dune Rover'): "Türkmen yayaları obanın genç erkekleridir. Kısa yaylarıyla uzaktan vurur, dağda ve kumda yorulmadan yürürler. Ucuz ve dayanıklıdırlar.",
    ('An_Selcuklu','Dune Soldier'): "Azaplar Selçuklu yaya askeridir. Sivri miğferleri, zincir zırhları ve yuvarlak kalkanlarıyla obanın önünde saf tutar, kılıçla ve mızrakla dövüşürler.",
    ('An_Selcuklu','Dune Skirmisher'): "Çarpışmacılar düşman saflarının arasına dalan, onları bölen hafif yiğitlerdir. Zırh giymezler; uzun hançerleriyle hızlı vurur, kuşatılmadan çekilirler.",
    ('An_Selcuklu','Dune Rider'): "Akıncılar bozkır atlarıyla düşman topraklarına akın eden hafif süvarilerdir. Köyleri bir günde alır, yaralı düşmanı kovalar; ama saf tutmaya uygun değillerdir.",
    ('An_Selcuklu','Dune Herbalist'): "Otacılar obanın şifacılarıdır. Dağlardan topladıkları otlarla yaraları sarar, hastaları iyileştirir. Savaşta ön safın hemen arkasında dururlar.",
    ('An_Selcuklu','Dune Burner'): "Neftçiler toprak testilere doldurdukları neft ateşini düşmana fırlatır. Ateş özellikle albızlara ve ağaç halklarına karşı korkunçtur; neftçiler bu yüzden yüzlerini sarar, kalın deri önlük giyerler.",
    ('An_Selcuklu','Dune Captain'): "Subaşılar bir boyun askerini yöneten beylerdir. Kendi kılıçlarıyla en önde savaşır, obanın göçünü ve savaşını aynı anda yönetirler.",
}

# portraits: (people tag, Wesnoth unit id) -> (portrait, female portrait or None)
P = 'portraits/anadolu/'
PORTRAIT = {
    ('An_Bizans','Spearman'): (P+'skutatos.webp', None),
    ('An_Bizans','Bowman'): (P+'toksotes.webp', None),
    ('An_Bizans','Cavalryman'): (P+'trapezites.webp', None),
    ('An_Bizans','Fencer'): (P+'akritas.webp', None),
    ('An_Bizans','Heavy Infantryman'): (P+'agirpiyade.webp', None),
    ('An_Bizans','Horseman'): (P+'kaballarios.webp', None),
    ('An_Bizans','Mage'): (P+'bilgin.webp', P+'bilgin+female.webp'),
    ('An_Bizans','Lieutenant'): (P+'komes.webp', None),
    ('An_Bizans','General'): (P+'melas.webp', None),
    ('An_Bizans','Duelist'): (P+'andronikos.webp', None),
    ('An_Selcuklu','Dune Rover'): (P+'turkmen.webp', None),
    ('An_Selcuklu','Dune Soldier'): (P+'azap.webp', None),
    ('An_Selcuklu','Dune Skirmisher'): (P+'carpismaci.webp', None),
    ('An_Selcuklu','Dune Rider'): (P+'akinci.webp', None),
    ('An_Selcuklu','Dune Herbalist'): (P+'otaci.webp', None),
    ('An_Selcuklu','Dune Burner'): (P+'neftci.webp', None),
    ('An_Selcuklu','Dune Captain'): (P+'sungur.webp', None),
}
