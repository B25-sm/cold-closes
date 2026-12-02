import type { GenerateRequest, OfferProfile } from "../src/lib/schemas.ts";

/** Test-only offer. The proof here is the ONLY proof openers may cite. */
export const TEST_OFFER: OfferProfile = {
  name: "Raj Kumar",
  business: "Reelwise Studio",
  languages: "English, Hinglish",
  what_i_sell: "Done-for-you Instagram Reels and WhatsApp enquiry funnels for local businesses",
  icp_industry: "Local service and F&B businesses",
  icp_size: "1-3 locations, under 15 staff",
  icp_location: "India (metro and tier-2 cities)",
  icp_decision_maker: "Owner or founder",
  dream_outcome: "A steady flow of new customer enquiries on WhatsApp every week",
  time_to_result: "First enquiries within 14 days",
  proof: "Took a Pune bakery from 4 to 31 WhatsApp enquiries a week in 6 weeks.",
  guarantee: "If you get no new enquiries in 30 days, you don't pay for month two.",
  price_range: "Rs 15,000 to 40,000 per month",
  big_fast_values: ["Free 10-minute audit video of your Instagram", "Free 3 Reel hook ideas written for your business"],
  calendar_link: "https://cal.example.com/raj",
  saad_vp: "I do Instagram Reels and WhatsApp follow-up through a done-for-you system to get local businesses new enquiries every week.",
  hormozi_vp: "I help local business owners get 20+ weekly enquiries in 6 weeks without doing the content themselves, like I did for a Pune bakery.",
};

export interface Fixture {
  id: string;
  title: string;
  channel: GenerateRequest["channel"];
  language: string;
  /** Words/phrases from the input; the first sentence of every opener must contain at least one. */
  keywords: string[];
  text: string;
}

export const FIXTURES: Fixture[] = [
  {
    id: "cafe-instagram",
    title: "Cafe, Instagram",
    channel: "Instagram DM",
    language: "English",
    keywords: ["Brew Bench", "cold brew", "Indiranagar", "Reel", "reels", "bench", "4.6", "Chikmagalur", "single-origin", "Meera", "roast", "800"],
    text: `Instagram profile: @brewbench.blr
Name: The Brew Bench | Specialty Coffee
Bio: Small-batch roasts in Indiranagar, Bengaluru. Cold brew on tap. Open 8am-10pm. Order on Swiggy.
Posts: 187 | Followers: 2,340 | Following: 412
Recent captions:
- "New single-origin from Chikmagalur just landed. Ask us for a free taste." (posted 3 weeks ago, 41 likes)
- "Weekend cold brew tonic is back!" (posted 5 weeks ago, 63 likes, a 9-second Reel)
- "Thank you for 4.6 stars on Google, 800+ reviews!" (posted 2 months ago)
Highlights: Menu, Roastery, Reviews. No WhatsApp number or booking link in bio.
Notes: owner seems to be Meera (tagged in the roastery highlight). One Reel in the last 2 months.`,
  },
  {
    id: "dental-google",
    title: "Dental clinic, Google listing",
    channel: "WhatsApp",
    language: "Hinglish",
    keywords: ["Smile", "Dr. Kapoor", "Dr Kapoor", "Jaipur", "clinic", "4.8", "Malviya", "braces", "orthodont", "reviews", "WhatsApp"],
    text: `Google Business listing
Smile Craft Dental Clinic, Malviya Nagar, Jaipur
Rating: 4.8 (312 reviews). Dentist, Orthodontist.
Hours: Mon-Sat 10am-8pm. Phone: +91 98290 11223
Website: none listed.
Recent reviews: "Dr. Kapoor explained everything about my braces, very patient." (2 weeks ago) / "Had to call 4 times to get an appointment, but the treatment was great." (1 month ago) / "Clinic is clean, wish they replied on WhatsApp faster." (1 month ago)
Photos: 14, mostly interior, 2 before/after smile photos.
Owner replies to reviews: rarely.`,
  },
  {
    id: "clothing-instagram",
    title: "Clothing brand, Instagram",
    channel: "Instagram DM",
    language: "English",
    keywords: ["Threadbare", "Threadline", "linen", "Kolkata", "sale", "drop", "handloom", "Reel", "reels", "Shyamal", "weav", "loom", "monsoon", "4,100"],
    text: `Instagram profile: @threadline.kolkata
Name: Threadline | Handloom Linen Wear
Bio: Handloom linen shirts and kurtas, made in Kolkata. New drop every month. Free shipping above Rs 1999. DM to order.
Posts: 342 | Followers: 8,910
Recent captions:
- "Monsoon Linen drop is live. 12 pieces only." (4 days ago, 212 likes, 2 comments)
- "Behind the loom: our weaver Shyamal da at work" (2 weeks ago, Reel, 4,100 views)
- "Last chance, 20% off ends tonight" (3 weeks ago)
Comments on the latest post: three people asking "price?" and "size chart?" with no reply visible.
Link in bio: Shopify store. Orders mainly by DM.`,
  },
  {
    id: "broker-linkedin",
    title: "Real-estate broker, LinkedIn",
    channel: "LinkedIn",
    language: "English",
    keywords: ["Anita", "Hinjewadi", "Pune", "RERA", "broker", "listing", "1BHK", "2BHK", "Baner", "property"],
    text: `LinkedIn profile
Name: Anita Deshmukh
Headline: Independent Real Estate Advisor | Hinjewadi, Baner, Wakad | RERA-registered
Location: Pune, Maharashtra. 500+ connections. 1,204 followers.
About: "10 years helping families buy 1BHK and 2BHK homes in West Pune. I answer every query personally."
Recent posts: "Just listed: 2BHK in Baner, 78 lakh, possession Dec." (1 week ago, 9 reactions) / "Home loan tips for first-time buyers" (3 weeks ago, 31 reactions, 6 comments) / Nothing posted in the 6 weeks before that.
Featured: a PDF brochure. No video content. Contact info: anita.deshmukh.homes@example.com`,
  },
  {
    id: "gym-instagram",
    title: "Gym, Instagram",
    channel: "WhatsApp",
    language: "Hinglish",
    keywords: ["Iron", "Forge", "Ludhiana", "gym", "transformation", "90-day", "Coach", "trial", "members"],
    text: `Instagram profile: @ironforge.ludhiana
Name: Iron Forge Fitness | Ludhiana
Bio: Strength and fat-loss gym. 90-day transformation program. Coach Harpreet (ex-state powerlifter). Free trial class, call to book: 98765 43210
Posts: 96 | Followers: 5,120
Recent captions:
- "Member Simran: -8 kg in 90 days. Consistency wins!" (1 week ago, 140 likes)
- "Sunday free trial class, only 10 slots" (2 weeks ago)
- "New batch starts Monday 6am" (4 weeks ago)
No Reels posted in the last month; mostly static photos. Highlights: Results, Trainers, Fees (fees visible).
Phone number visible in bio.`,
  },
];

export function toRequest(f: Fixture, over: Partial<GenerateRequest> = {}): GenerateRequest {
  return {
    offer: TEST_OFFER,
    prospect_text: f.text,
    channel: f.channel,
    language: f.language,
    goal: "permission",
    quality: "fast",
    images: [],
    winners: [],
    ...over,
  };
}
