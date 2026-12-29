// Sample requests so judges and users can try BriefReady instantly.
// All are invented examples, written for this project.

export interface Sample {
  id: string;
  label: string;
  text: string;
}

export const SAMPLES: Sample[] = [
  {
    id: "vague",
    label: "The classic vague one",
    text: "Build a modern website quickly.",
  },
  {
    id: "bakery",
    label: "Bakery (fairly detailed)",
    text:
      "Hi! I run a small bakery in Pune called Sweet Crumbs. We need a website with a home page, menu, about us and contact page. " +
      "Customers should be able to place cake orders online and pay with UPI. We'll send you the photos and menu text. " +
      "Budget is around ₹25,000. It must be live before 10 February because of Valentine's Day orders. " +
      "Make it look clean and modern, something like a nice café site. It should work on mobile.",
  },
  {
    id: "startup",
    label: "Startup (hedged)",
    text:
      "We're a fintech startup and want a simple landing page with a waitlist ASAP. It should look premium. " +
      "Maybe a few more pages later. Our designer might share a Figma, not sure yet. " +
      "We already have a domain. Unlimited revisions would be great.",
  },
  {
    id: "trap",
    label: "Trap: tempts an AI to guess",
    text:
      "Need a website like Amazon but simple. Standard features, the usual pages, you know what I mean. " +
      "Cheap and fast please. Content we will figure out later.",
  },
];
