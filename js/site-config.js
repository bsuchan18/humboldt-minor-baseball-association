/* Humboldt Minor Baseball Association (HMBA) website configuration.
 * No passwords or private player information belong in this public file.
 * Update seasonal dates, diamond status, bulletins, Facebook photo stories,
 * or TeamLinkt widget URLs here, then redeploy.
 */
const HMBA_CONFIG = {
  season: 2026,
  links: {
    registration: 'https://app.teamlinkt.com/register/find/humboldtbaseball',
    schedule: 'https://humboldtminorbaseball.com/humboldtbaseball/Schedule',
    standings: 'https://humboldtminorbaseball.com/humboldtbaseball/Scores',
    locations: 'https://humboldtminorbaseball.com/humboldtbaseball/Locations',
    contact: 'https://humboldtminorbaseball.com/humboldtbaseball/ContactUs',
    app: 'https://teamlinkt.com/sports-management-software/team-app',
    facebook: 'https://www.facebook.com/HumboldtMinorBaseball',
    hatProduct: 'https://richardsonsports.com/product/pts20-pulse-r-flex-hat',
    baseballSask: 'https://www.baseballsask.ca/',
    batRules: 'https://www.baseballsask.ca/about/bat-rules',
    baseballCanada: 'https://www.baseball.ca/',
    kidsport: 'https://kidsportcanada.ca/saskatchewan/'
  },

  // Paste only actual HTTPS src URLs from TeamLinkt's generated embed code.
  // Empty URLs display clean links to the TeamLinkt portal instead of fictional games.
  teamlinktWidgets: {
    scheduleUrl: '',
    standingsUrl: '',
    registrationUrl: ''
  },

  fieldStatus: {
    state: 'UNPOSTED', // OPEN, CAUTION, CLOSED, or UNPOSTED
    message: 'Check with your coach before heading out.',
    updatedAt: '' // ISO timestamp with Z or offset (e.g. '2026-05-14T15:30:00-06:00'). Expires after 24 hours.
  },

  // Optional manually maintained items: { title, detail, date: 'YYYY-MM-DD' }
  tonightGames: [],

  bulletins: [
    {
      category: 'REGISTRATION · RALLY CAP – 13U',
      title: 'The next inning starts here.',
      text: 'Find HMBA Rally Cap, 11U and 13U registration forms, program details and fees in TeamLinkt.',
      link: 'registration',
      action: 'Check HMBA registration'
    },
    {
      category: '15U & 18U PATHWAY',
      title: 'Regional play with East Central Baseball.',
      text: '15U and 18U baseball for Humboldt-area players is operated by East Central Baseball Association (ECBA).',
      link: 'contact',
      action: 'Ask HMBA for ECBA contact info'
    }
  ],

  // Published Baseball Sask 2026 divisional age chart. Reconfirm before advancing the season.
  // HMBA operates Rally Cap, 11U and 13U; East Central Baseball Association (ECBA) operates 15U and 18U.
  divisions: [
    {
      id: 'rally',
      name: 'Rally Cap',
      minYear: 2018,
      maxYear: null,
      years: '2018 or later',
      operator: 'HMBA',
      operatorLabel: 'Humboldt Minor Baseball',
      focus: 'First skills. First friendships.',
      description: 'A welcoming introduction to throwing, catching, hitting and being part of a team. Operated locally by Humboldt Minor Baseball Association (HMBA).'
    },
    {
      id: '11u',
      name: '11U Dodgers',
      minYear: 2015,
      maxYear: 2017,
      years: '2015–2017',
      operator: 'HMBA',
      operatorLabel: 'Humboldt Minor Baseball',
      focus: 'Build the fundamentals.',
      description: 'Develop the foundations of baseball and grow confidence on the diamond. Operated by Humboldt Minor Baseball Association (HMBA) with community and AA options.'
    },
    {
      id: '13u',
      name: '13U Dodgers',
      minYear: 2013,
      maxYear: 2014,
      years: '2013–2014',
      operator: 'HMBA',
      operatorLabel: 'Humboldt Minor Baseball',
      focus: 'Grow your game.',
      description: 'Keep developing pitching, base running, teamwork and game awareness. Operated by Humboldt Minor Baseball Association (HMBA).'
    },
    {
      id: '15u',
      name: '15U',
      minYear: 2011,
      maxYear: 2012,
      years: '2011–2012',
      operator: 'ECBA',
      operatorLabel: 'East Central Baseball Association',
      focus: 'Run by East Central Baseball.',
      description: '15U baseball for Humboldt-area players is operated regionally by East Central Baseball Association (ECBA), uniting neighbouring communities. Contact HMBA if you need help connecting with ECBA registration or tryout details.'
    },
    {
      id: '18u',
      name: '18U',
      minYear: 2008,
      maxYear: 2010,
      years: '2008–2010',
      operator: 'ECBA',
      operatorLabel: 'East Central Baseball Association',
      focus: 'Run by East Central Baseball.',
      description: '18U baseball for Humboldt-area players is operated regionally by East Central Baseball Association (ECBA). Contact HMBA for current ECBA contacts and regional registration direction.'
    }
  ],

  // Facebook & Community Photo Stories.
  // To add more photos from HMBA's Facebook page, save the image in assets/photos/
  // and append an entry here. Keep image paths relative under assets/photos/.
  stories: [
    {
      eyebrow: 'NEXT UP / DODGER NATION',
      title: 'Who brought the team together?',
      summary: 'Maybe it was the player who made a new teammate feel welcome or the one who kept the dugout cheering through a tough inning. Tell us who you noticed and what they did.',
      image: 'assets/photos/dodgers-huddle.jpg',
      alt: 'Humboldt Dodgers players and coaches put their hands together in a team huddle.',
      width: 1600,
      height: 1230,
      actionLabel: 'Suggest a player story',
      actionUrlKey: 'contact',
      creditLabel: 'Source · Humboldt Minor Baseball Facebook · July 17, 2025',
      creditUrl: 'https://www.facebook.com/photo.php?fbid=1275730994561419'
    },
    {
      eyebrow: 'THE DODGER ARCHIVE / 2024',
      title: 'Humboldt’s 11U provincial champs',
      summary: 'The Dodgers won the 2024 11U AA Tier 1 provincial championship in Prince Albert. For the team photo, the players set the trophy on the grass and jumped.',
      image: 'assets/photos/11u-champions.jpg',
      alt: 'Humboldt’s 11U Dodgers jump together behind their provincial championship trophy on the diamond.',
      width: 2048,
      height: 1537,
      actionLabel: 'See the Baseball Sask results',
      actionUrl: 'https://www.baseballsask.ca/assets/2024-annual-report-official.pdf#page=18',
      creditLabel: 'Source · Humboldt Minor Baseball Facebook · July 21, 2024',
      creditUrl: 'https://www.facebook.com/photo.php?fbid=984399223694599'
    }
  ],

  // Official team headwear standard referenced in parent equipment FAQ & Clubhouse.
  headwear: {
    eyebrow: 'TEAM CAP STANDARD',
    model: 'Richardson PTS20 Pulse R-Flex',
    summary: 'HMBA typically orders the Richardson PTS20 Pulse R-Flex cap for team headwear. Confirm sizing and order windows with your team manager or HMBA before purchasing.',
    url: 'https://richardsonsports.com/product/pts20-pulse-r-flex-hat',
    specs: [
      { label: 'PROFILE', value: 'Mid-Pro structured 6-panel' },
      { label: 'FABRIC', value: 'Pulse poly-stretch (98% poly / 2% spandex · R-ACTIVE)' },
      { label: 'VISOR & BAND', value: 'U-Form shapeable bill · Stay-Dri sweatband' },
      { label: 'FIT & SIZES', value: 'R-Flex stretch fit · Youth (6 3/8–6 5/8), XS/S, S/M, L/XL' }
    ]
  },

  parks: [
    {
      number: '01',
      name: 'Centennial Park',
      label: 'DIAMOND 5',
      location: 'Centennial Park, Humboldt, Saskatchewan',
      detail: 'Flagship Humboldt ballpark listed in our TeamLinkt locations directory.'
    },
    {
      number: '02',
      name: 'Bill Brecht Memorial Park',
      label: 'NORTH & SOUTH DIAMONDS',
      location: 'Bill Brecht Memorial Park, Humboldt, Saskatchewan',
      detail: 'North and south diamonds. Check your TeamLinkt schedule for the assigned field.'
    },
    {
      number: '03',
      name: 'HCI Green Space',
      label: 'RALLY CAP FIELDS',
      location: 'Humboldt Collegiate Institute, Humboldt, Saskatchewan',
      detail: 'Grass fields near HCI for Rally Cap skill stations. Confirm your meeting spot with your coach.'
    }
  ],

  // Optional verified local supporters: { name, url, logo } using local assets/ paths.
  sponsors: []
};

if (typeof window !== 'undefined') {
  window.HMBA_CONFIG = HMBA_CONFIG;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = HMBA_CONFIG;
}
