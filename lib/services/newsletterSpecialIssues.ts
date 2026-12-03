/**
 * Hand-built issues sent through the same path as the biweekly issue
 * (`sendWeeklyNewsletter({ special })`, script: `--weekly --special <key>`).
 * The key is the issue's `campaign`: its ledger kind and its utm_campaign tag.
 *
 * Pure: no DB, no env. Counts and picks below are a snapshot, read on the date
 * noted; refresh them before reusing an entry.
 */
import { ISSUE_01, type IssueData } from './newsletterIssue';
import { computeIssueNumber, formatDateLabel, withUtm } from './newsletterWeekly';

const SITE = 'https://musthavemods.com';
const WP = 'https://blog.musthavemods.com/wp-content/uploads';

/**
 * November 2026 — the "My Favorite Sims 4 CC Finds for November 2026" post
 * (/sims-4-cc-finds-for-november-2026/), seven of its picks linked to their
 * section of the post, the winter-cc collection (168 Sims 4 SFW mods), and the
 * four most-saved Sims 4 mods by favorites created 2026-11-01..30, as read from
 * the production DB on 2026-12-02 (17,710 verified non-NSFW in the catalog).
 * "Teen Pregnancy and Drama" and the rows whose thumbnail is off-host were
 * skipped. Replaces a Christmas issue: there was no 2026 Christmas list yet.
 * Copy speaks as MustHaveMods ("we", "our"); it never names a writer.
 */
function november2026(now: Date): IssueData {
  const campaign = 'november-2026';
  const u = (path: string) => withUtm(`${SITE}${path}`, campaign);
  const post = '/sims-4-cc-finds-for-november-2026/';
  const N = `${WP}/2026/11`;
  return {
    number: computeIssueNumber(now),
    dateLabel: formatDateLabel(now),
    subject: 'Our November CC finds are in',
    intro:
      "Our November CC list is up: new hair, a few very good dresses, cork wedges, a full nursery set and a gingerbread cottage that's ready for December. Here are the ones we'd grab first. Everything is free to download.",
    leadLabel: 'Our November finds',
    posts: [
      {
        title: 'My Favorite Sims 4 CC Finds for November 2026',
        url: u(post),
        blurb: 'Hair, clothes, makeup, shoes, furniture and whole houses, with some autumn and winter touches. Start here if you only open one link.',
        image: `${N}/Felister-Blog-Post-Images-2-6-768x512.png`,
        alt: 'Sims 4 CC finds for November 2026',
      },
      { title: "Baker's Gingerbread Cottage", url: u(`${post}#houses`), blurb: 'Two stories, a snow-covered roof and garlands. Base game, no CC needed.', image: `${N}/03-png-300x169.png`, alt: "Baker's Gingerbread Cottage", thumbHeight: 84 },
      { title: 'Avril Hairstyle', url: u(`${post}#hair`), blurb: 'Our top hair pick this month.', image: `${N}/tumblr_3f85e05a3094085377390af31cceec0b_a32c348a_540-300x225.jpg`, alt: 'Avril Hairstyle', thumbHeight: 113 },
      { title: 'Lavender Embroidered Ruffle Dress', url: u(`${post}#clothes`), blurb: 'Square neckline, puff sleeves and purple embroidery on the skirt.', image: `${N}/w-920h-690-3890367-300x225.jpg`, alt: 'Lavender Embroidered Ruffle Dress', thumbHeight: 113 },
      { title: 'Trouble in Paradise Blush', url: u(`${post}#makeup`), blurb: 'Bold color with little stars and stickers.', image: `${N}/w-920h-690-3890052-300x225.jpg`, alt: 'Trouble in Paradise Blush', thumbHeight: 113 },
      { title: 'Sakura Cork Wedges', url: u(`${post}#shoes`), blurb: 'Open-toe cork wedges with bows and a slingback strap.', image: `${N}/w-920h-690-3880900-300x225.jpg`, alt: 'Sakura Cork Wedges', thumbHeight: 113 },
      { title: 'Sweet Nursery', url: u(`${post}#furniture`), blurb: 'A 15-piece nursery: crib, armchair, high chair, toy chest and a teddy bear.', image: `${N}/sweet-nursery-pink-thumbnail-png-300x225.png`, alt: 'Sweet Nursery set', thumbHeight: 113 },
      { title: 'Vice Skyline Penthouse', url: u(`${post}#houses`), blurb: 'Two stories, terraces and a rooftop pool. Fully furnished, three bedrooms.', image: `${N}/w-920h-690-3890371-300x225.jpg`, alt: 'Vice Skyline Penthouse', thumbHeight: 113 },
    ],
    collection: {
      label: 'For the cold months',
      title: '168 Sims 4 winter CC finds in one place',
      blurb: 'Puffers, snow boots, earmuffs, ski suits and snowy loading screens. Every one says winter in its own title.',
      url: u('/games/sims-4/winter-cc/'),
      ctaLabel: 'Browse winter CC',
    },
    saved: [
      { name: 'Sims 4 3D Eyelashes Ver 5', url: u('/mods/cmim9obub00mzoxy7av4vowyr/'), image: `${WP}/2021/11/sims-4-3d-eyelashes-ver-5-150x150.jpg`, category: 'Makeup', saves: 51 },
      { name: 'Teen Space', url: u('/mods/cmim8wi8s00pcoxy8ltjr279a/'), image: `${SITE}/wp-content/uploads/2024/11/image-50-150x150.jpeg`, category: 'Furniture', saves: 51 },
      { name: 'Bohemian Knotless Braids', url: u('/mods/cmim92p5001suoxy8lryo5xrv/'), image: `${WP}/2025/01/1725239b-f77a-4efe-ac34-43b51f496ea6-150x150.jpg`, category: 'Hair', saves: 32 },
      { name: 'Neutral Skin Pack', url: u('/mods/cmim9fbe50050oxqwan0aotpy/'), image: `${WP}/2023/09/image-10-150x150.png`, category: 'Skin', saves: 32 },
    ],
    catalogCount: 17710,
    asks: [
      { ...ISSUE_01.asks[0], ctaUrl: u(new URL(ISSUE_01.asks[0].ctaUrl).pathname) },
      ISSUE_01.asks[1],
    ],
    signoff: 'Happy building. The MustHaveMods team',
  };
}

/** key = campaign. */
export const SPECIAL_ISSUES: Readonly<Record<string, (now: Date) => IssueData>> = {
  'november-2026': november2026,
};

export function specialIssue(key: string, now: Date = new Date()): { campaign: string; issue: IssueData } {
  const build = SPECIAL_ISSUES[key];
  if (!build) throw new Error(`unknown special issue "${key}" (known: ${Object.keys(SPECIAL_ISSUES).join(', ')})`);
  return { campaign: key, issue: build(now) };
}
