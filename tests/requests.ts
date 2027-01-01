// Invented client requests with the expected reading of each decision.
// The expected answers were written BEFORE running the rules. One was changed
// afterwards ("need app" is now Unclear, the safer reading).
// When a reading is debatable, the expected answer is Unclear: the safe one.

import type { DecisionId } from "@/lib/decisionMap";
import type { Label } from "@/lib/types";

export interface Case {
  name: string;
  text: string;
  expected: Partial<Record<DecisionId, Label>>;
  /** Text the brief must show for a decision. */
  briefHas?: Partial<Record<DecisionId, RegExp>>;
  /** Text the brief must never show for a decision. */
  briefLacks?: Partial<Record<DecisionId, RegExp>>;
}

const C = "Confirmed" as const;
const U = "Unclear" as const;
const M = "Missing" as const;

export const CASES: Case[] = [
  {
    name: "dental clinic: clear and complete",
    text:
      "Hello, I own a dental clinic in Coimbatore. We need a 5 page website: Home, About, Treatments, Gallery and Contact. " +
      "Patients should be able to book appointments online. We will provide all the photos and text. Our budget is ₹40,000. " +
      "Please finish it by 15 March 2027. It must work on phones. Two rounds of revisions are enough.",
    expected: {
      project_type: C, purpose: C, pages: C, features: C, content: C, budget: C, deadline: C, acceptance: C, revisions: C,
      platform: M, style: M, domain_hosting: M, maintenance: M,
    },
    briefHas: { purpose: /dental clinic/, budget: /₹40,000/, deadline: /15 March 2027/ },
  },
  {
    name: "saree seller: rupee prices that are not a budget",
    text:
      "We sell handmade sarees priced from ₹2,500 to ₹15,000. We want an online store where customers can pay by UPI. " +
      "We ship across India for ₹99 and deliver within 5 days.",
    expected: { project_type: C, purpose: C, features: C, budget: M, deadline: M, pages: M, content: M },
    briefHas: { features: /payments/i },
  },
  {
    name: "photographer: a list of things not needed",
    text:
      "I need a portfolio website for my photography studio. No blog, no login and no online payments. " +
      "I don't need a contact form or a newsletter. No WordPress please.",
    expected: { project_type: C, purpose: C, features: M, platform: M, budget: M, deadline: M },
  },
  {
    name: "restaurant: 'menu' that is not a page, 'fast' that is not a deadline",
    text:
      "We run a South Indian restaurant in Madurai. Build us a website. The home page should have a drop-down menu and it should load fast. " +
      "Our dishes change every week so we want to update the menu ourselves.",
    expected: { project_type: C, purpose: C, pages: C, features: C, deadline: M, acceptance: U, budget: M },
    briefHas: { pages: /Home/, features: /admin|edit|update/i },
    briefLacks: { pages: /Menu/i },
  },
  {
    name: "coaching institute: speed words only",
    text:
      "I want a fast website for my coaching institute. Students should be able to sign up for classes. " +
      "The site must be quick to load even on a slow phone.",
    expected: { project_type: C, purpose: C, features: C, deadline: M, acceptance: U, budget: M, pages: M },
  },
  {
    name: "undecided client: everything hedged",
    text:
      "We might want a mobile app, or maybe a website, not decided yet. Budget could be ₹50,000 but it is not fixed. " +
      "Probably launch by 1 June. I think we would need login.",
    expected: { project_type: U, budget: U, deadline: U, features: U, pages: M, content: M },
  },
  {
    name: "shop owner: vague Indian English",
    text:
      "Sir, please make one nice website for my shop, cheap and best. Do it as early as possible. " +
      "Everything should be there like other shop websites.",
    expected: { project_type: C, style: U, budget: U, deadline: U, features: U, pages: M, content: M },
  },
  {
    name: "logistics company: clear and technical",
    text:
      "We are a logistics company in Chennai. Please build a web app in React using our existing hosting. " +
      "Drivers need to log in and upload delivery photos. Budget: Rs 2,50,000. Deadline: 30/04/2027. " +
      "Every screen must load within 3 seconds. One year of maintenance is included.",
    expected: {
      project_type: C, purpose: C, platform: C, features: C, budget: C, deadline: C, acceptance: C, maintenance: C,
      pages: M, content: M, revisions: M,
    },
    briefHas: { budget: /2,50,000/, deadline: /30\/04\/2027/, platform: /React/ },
  },
  {
    name: "gym: past charges, an advance and a product price",
    text:
      "I run a gym in Kochi. My last developer charged ₹20,000 and never finished the website. I can pay ₹5,000 as advance. " +
      "I need a new website that shows our membership plans at ₹1,500 per month.",
    expected: { project_type: C, purpose: C, budget: U, deadline: M },
  },
  {
    name: "consultant: 'not needed' written after the thing",
    text:
      "I need a website. A blog is not needed. Payment gateway not required for now. A contact form is a must. " +
      "We don't have a logo or photos. We have no domain yet.",
    expected: { project_type: C, features: C, content: U, domain_hosting: U, budget: M, deadline: M },
    briefHas: { features: /^Contact form$/ },
  },
  {
    name: "showroom: dates that are not the deadline",
    text:
      "Our company was founded on 12 March 1998. We open a new showroom on 5 May and need a website before that. " +
      "Show our products with prices.",
    expected: { project_type: C, deadline: U, budget: M },
  },
  {
    name: "school: lakh range and a month deadline",
    text:
      "We are a primary school in Nashik. We want a new website in Marathi and English with an admission enquiry form, photo gallery and notice board. " +
      "Budget is 1.5 to 2 lakh. It should go live before June 2027. We already have a domain and hosting. After launch we need monthly updates.",
    expected: {
      project_type: C, purpose: C, features: C, budget: C, deadline: C, domain_hosting: C, maintenance: C,
      pages: M, content: M, revisions: M,
    },
    briefHas: { budget: /1\.5 to 2 lakh/, deadline: /June 2027/, features: /languages/i },
  },
  {
    name: "redesign: what exists now is not what is wanted",
    text:
      "Our current website is on Wix and looks outdated. Please redesign it and keep the same pages. " +
      "Colours should be blue and white. We will send new photos. We are not in a hurry.",
    expected: { project_type: C, platform: U, pages: U, style: C, content: C, deadline: U, budget: M },
    briefHas: { style: /blue and white/ },
  },
  {
    name: "tiffin service: Hinglish",
    text:
      "Bhai ek website chahiye for my tiffin service in Indore. Menu daily change hota hai. " +
      "Budget 15k ke andar. Jaldi chahiye.",
    expected: { project_type: C, purpose: C, budget: C, deadline: U, pages: M, content: M },
    briefHas: { budget: /15k/ },
  },
  {
    name: "yoga studio: questions are not decisions",
    text:
      "Can you build a website for my yoga studio? How much for 5 pages? Is it possible within 2 weeks? " +
      "Do you also set up hosting?",
    expected: { project_type: C, purpose: C, pages: U, deadline: U, domain_hosting: U, budget: M },
  },

  // Written after the rules were fixed, to test them on requests they had never seen.
  {
    name: "curly apostrophes and Rs. with hedge",
    text:
      "Hi, we’re a catering company in Trichy. We’ll send the photos. We don’t need a blog. Budget is Rs. 60,000 maybe.",
    expected: { purpose: C, content: C, features: M, budget: U, project_type: M, deadline: M },
  },
  {
    name: "bullet list",
    text:
      "Need a website for my law firm.\nPages:\n- Home\n- Practice Areas\n- Our Team\n- Contact\nBudget: ₹35,000\nDeadline: 20 April\nLogo: we will send our logo",
    expected: { project_type: C, purpose: C, pages: C, budget: C, deadline: C, content: C, features: M },
    briefHas: { pages: /Practice Areas/ },
  },
  {
    name: "food delivery app",
    text:
      "Build an Android app for our restaurant. Customers should be able to order food online and track the delivery. Delivery fee is ₹30 per order. We want something like Swiggy but smaller. Must be ready before Diwali.",
    expected: { project_type: C, purpose: C, features: C, budget: M, deadline: U, pages: M },
  },
  {
    name: "NGO, donations",
    text:
      "We are an NGO that teaches children. We want a simple website where people can donate online. Donors usually give ₹500 to ₹1,000. We do not have much money, so please keep it affordable. No rush.",
    expected: { project_type: C, purpose: C, features: C, budget: U, deadline: U, style: U },
  },
  {
    name: "two platforms, or",
    text:
      "I want an online store on Shopify or WooCommerce for my jewellery brand. It should be ready in 6 weeks. I can spend up to ₹80,000. Cash on delivery and UPI both needed.",
    expected: { project_type: C, purpose: C, platform: U, deadline: C, budget: C, features: C },
  },
  {
    name: "photos date is not deadline",
    text:
      "Please make a landing page for our yoga retreat. We will send the text and images by 10 March. The page has to be live by 25 March. We have the domain already.",
    expected: { project_type: C, content: C, deadline: C, domain_hosting: C, budget: M },
    briefHas: { deadline: /25 March/ },
    briefLacks: { deadline: /10 March/ },
  },
  {
    name: "later phase",
    text:
      "We need a website with online booking for our salon. Payments can wait, we will add them in phase 2. Our competitor paid ₹90,000 for theirs. We want ours under ₹50,000.",
    expected: { project_type: C, features: C, budget: C, purpose: C },
    briefHas: { budget: /50,000/ },
    briefLacks: { budget: /90,000/, features: /payment/i },
  },
  {
    name: "existing app, migration",
    text:
      "Our old website runs on WordPress and we want to move to Next.js. It must work on tablets and phones. The website gets 20k visitors a month. Ongoing support for 6 months after launch please.",
    expected: { project_type: C, platform: C, acceptance: C, maintenance: C, budget: M, deadline: M },
    briefLacks: { platform: /WordPress/ },
  },
  {
    name: "wedding invite",
    text:
      "We are getting married on 14 February 2027 and want a small wedding website. Guests should see the schedule and RSVP. My cousin might design it. Two pages are enough.",
    expected: { project_type: C, deadline: U, pages: C, budget: M },
  },
  {
    name: "tuition, vague speed and price",
    text:
      "Need website urgently for tuition centre. Fees are ₹2000 per month per student. Parents should be able to check marks. Simple design with blue colour. No budget fixed yet.",
    expected: { project_type: C, purpose: C, deadline: U, features: C, budget: U },
  },
  {
    name: "refund policy content",
    text:
      "We sell phone covers. The online store should show our refund policy: refunds within 7 days, delivery in 3 days. We offer discounts up to ₹200. Homepage, shop and contact page please.",
    expected: { project_type: C, purpose: C, deadline: M, budget: M, pages: C },
  },
  {
    name: "tight one-liner",
    text:
      "Website chahiye, 5 pages, 10k budget, 1 month time, hosting included.",
    expected: { project_type: C, pages: C, budget: C, deadline: C },
  },
  {
    name: "hotel",
    text:
      "I manage a small hotel in Ooty. Rooms start at ₹2,200 a night. We need a website with room booking, a photo gallery and Google Maps. Budget is ₹60,000 to ₹75,000. Launch by 1st November.",
    expected: { project_type: C, purpose: C, features: C, budget: C, deadline: C, pages: M },
    briefHas: { budget: /60,000 to ₹75,000/ },
    briefLacks: { budget: /2,200/ },
  },
  {
    name: "no logo, wants one",
    text:
      "Need a landing page for my startup. I don’t have a logo, please design one. You can write the text. No idea about budget. Something sleek.",
    expected: { project_type: C, content: C, budget: U, style: U, deadline: M },
  },
  {
    name: "blog wanted, login not",
    text:
      "We need a website with a blog but no login. Users don't need to sign up. Newsletter is optional.",
    expected: { project_type: C, features: C, budget: M },
    briefLacks: { features: /login/i },
  },
  {
    name: "question about price",
    text:
      "What would a 6 page website cost? We are a travel agency. Do you accept payment in two parts?",
    expected: { purpose: C, pages: U, budget: M, deadline: M },
  },
  {
    name: "event date",
    text:
      "Our annual conference is on 12 December. We need an event website with registration and ticket payments. Tickets are ₹1,200. Please deliver the site two weeks before the event.",
    expected: { project_type: C, features: C, budget: M, deadline: U },
  },
  {
    name: "old budget raised",
    text:
      "Last year we spent ₹30,000 on a website that failed. This time we can invest ₹1 lakh. Quality matters more than speed. It should be fast to load and work on mobile.",
    expected: { project_type: C, budget: C, deadline: M, acceptance: C },
    briefLacks: { budget: /30,000/ },
  },
  {
    name: "freelance portfolio",
    text:
      "I am a freelance illustrator. I'd like a simple one page portfolio site using my own domain. I'll supply all images. Two rounds of changes. No deadline.",
    expected: { project_type: C, purpose: C, pages: C, content: C, revisions: C, deadline: U, budget: M },
  },
  {
    name: "messy chat",
    text:
      "hi bro need app for my gym.. members can book classes n pay online. budget max 1.2 lakhs. asap plz",
    expected: { project_type: U, purpose: C, features: C, budget: C, deadline: U },
  },
];
