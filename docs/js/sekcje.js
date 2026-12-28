// Stałe sekcje w „Odkrywaj”. Numery słów kluczowych sprawdzone w TMDB 28.12.2026.
// Tytuły: [tytuł oryginalny, rok pierwszego odcinka].
export const SEKCJE = [
  {
    // TMDB ma dla seriali wspólny gatunek „Sci-Fi i fantasy”, więc fantasy wybierają słowa kluczowe:
    // fantasy, high fantasy, dark fantasy, urban fantasy, historical fantasy, sword and sorcery, magic, dragon.
    k: 'fantasy', nazwa: 'Seriale fantasy',
    gatunki: [10765], slowa: [293198, 211227, 177895, 298549, 298506, 234213, 2343, 12554],
  },
  {
    // lgbt, gay, lesbian, queer, transgender, gay romance, gay theme. Samo „lgbt” mają też seriale, w których to wątek poboczny.
    k: 'lgbt', nazwa: 'Seriale LGBTQ+',
    slowa: [158718, 363345, 264386, 250606, 290527, 240305, 258533],
    tytuly: [
      ['The L Word', 2004], ['The L Word: Generation Q', 2019], ['Queer as Folk', 1999], ['Queer as Folk', 2000], ['Pose', 2018],
      ['Heartstopper', 2022], ["It's a Sin", 2021], ['Looking', 2014], ['Gentleman Jack', 2019], ['Will & Grace', 1998],
      ['Sense8', 2015], ['Fellow Travelers', 2023], ['Young Royals', 2021], ['Special', 2019], ['Love, Victor', 2020],
      ['Please Like Me', 2013], ['Tales of the City', 2019], ['Uncoupled', 2022], ['Smiley', 2022], ['Transparent', 2014],
      ['Interview with the Vampire', 2022], ['Veneno', 2020], ['Vida', 2018], ['Królowa', 2022], ['Heated Rivalry', 2025],
      ['Boots', 2025], ['Élite', 2018], ['Euphoria', 2019], ['Cucumber', 2015], ['London Spy', 2015], ['A Very English Scandal', 2018], ['Feel Good', 2020],
    ],
  },
  {
    // Słowa kluczowe się tu nie sprawdzają: „nudity”, „sex” i „erotic” to w TMDB głównie anime i reality,
    // „male frontal nudity” nie ma ani jednego serialu, a „steamy” tylko trzy (wszystkie są niżej).
    // Lista jest więc ręczna: same seriale dla dorosłych, bez seriali o nastolatkach.
    k: 'nagosc', nazwa: 'Seriale z męską nagością',
    tytuly: [
      // Wymieniane w zestawieniach prasowych (Out, Advocate, MEL, Yahoo, Distractify).
      ['Oz', 1997], ['Spartacus', 2010], ['The Deuce', 2017], ['Minx', 2022], ['The White Lotus', 2021], ['Looking', 2014],
      ['Pam & Tommy', 2022], ['The Leftovers', 2014], ['Westworld', 2016], ['Game of Thrones', 2011], ['Girls', 2012],
      ['Industry', 2020], ['Sex/Life', 2021], ['P-Valley', 2020], ['Scenes from a Marriage', 2021], ['Watchmen', 2019],
      ['The Righteous Gemstones', 2019], ['The Great', 2020], ['Big Little Lies', 2017], ['And Just Like That...', 2021],
      ['Heated Rivalry', 2025], ['Off Campus', 2026], ['Laid Bare', 2026], ['El juego de las llaves', 2019], ['EastSiders', 2012],
      // Dopisane bez takiego potwierdzenia.
      ['Spartacus: Gods of the Arena', 2011], ['Spartacus: House of Ashur', 2025], ['Fellow Travelers', 2023], ['Outlander', 2014],
      ['Black Sails', 2014], ['Banshee', 2013], ['Rome', 2005], ['True Blood', 2008], ['Sense8', 2015], ['American Gods', 2017],
      ['Toy Boy', 2019], ['Hung', 2009], ['Supersex', 2024], ['Rivals', 2024], ['Mary & George', 2024], ['Those About to Die', 2024],
      ['Domina', 2021], ['Versailles', 2015], ['Vinyl', 2016], ['Halston', 2021], ['Carême', 2025], ['Chief of War', 2025],
      ['Obsession', 2023], ['56 Days', 2026], ["She's Gotta Have It", 2017], ["Dante's Cove", 2005], ['The Lair', 2007],
    ],
  },
];
