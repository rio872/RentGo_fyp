const Driver = require("../models/Driver");
const { isDatabaseConnected } = require("../db");

function createPhotoDataUri(name, accentColor) {
  const initials = String(name || "")
    .split(" ")
    .map((part) => part.trim()[0] || "")
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 320 320">
      <defs>
        <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${accentColor}" />
          <stop offset="100%" stop-color="#111827" />
        </linearGradient>
      </defs>
      <rect width="320" height="320" rx="48" fill="url(#g)" />
      <circle cx="160" cy="124" r="56" fill="#ffffff" fill-opacity="0.22" />
      <path d="M76 270c15-46 48-70 84-70s69 24 84 70" fill="#ffffff" fill-opacity="0.22" />
      <text x="160" y="176" text-anchor="middle" font-size="72" font-family="Arial, sans-serif" font-weight="700" fill="#ffffff">${initials}</text>
    </svg>
  `;

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

const SAMPLE_DRIVERS = [
  {
    name: "Arjun Thapa",
    age: 32,
    experience: 8,
    language: ["English", "Nepali", "Hindi"],
    rating: 4.9,
    extraCharge: 1800,
    availabilityStatus: "available",
    bio: "Calm long-route specialist with strong highway and city driving experience.",
    photoUrl: createPhotoDataUri("Arjun Thapa", "#0f766e"),
  },
  {
    name: "Sanjay Gurung",
    age: 29,
    experience: 6,
    language: ["English", "Nepali"],
    rating: 4.8,
    extraCharge: 1600,
    availabilityStatus: "available",
    bio: "Popular for punctual pickups, smooth rides, and friendly local guidance.",
    photoUrl: createPhotoDataUri("Sanjay Gurung", "#2563eb"),
  },
  {
    name: "Bikash Rai",
    age: 35,
    experience: 10,
    language: ["Nepali", "Hindi", "Bhojpuri"],
    rating: 4.7,
    extraCharge: 1900,
    availabilityStatus: "available",
    bio: "Experienced mountain-route driver known for safe handling in all weather.",
    photoUrl: createPhotoDataUri("Bikash Rai", "#9333ea"),
  },
  {
    name: "Nima Sherpa",
    age: 31,
    experience: 7,
    language: ["English", "Nepali", "Tibetan"],
    rating: 4.9,
    extraCharge: 1750,
    availabilityStatus: "available",
    bio: "Comfort-focused professional with excellent tourist and airport transfer experience.",
    photoUrl: createPhotoDataUri("Nima Sherpa", "#ea580c"),
  },
  {
    name: "Ramesh Karki",
    age: 38,
    experience: 12,
    language: ["English", "Nepali", "Hindi"],
    rating: 4.8,
    extraCharge: 2000,
    availabilityStatus: "available",
    bio: "Senior chauffeur with premium service etiquette and strong safety record.",
    photoUrl: createPhotoDataUri("Ramesh Karki", "#be123c"),
  },
];

async function ensureSampleDrivers() {
  if (!isDatabaseConnected()) {
    return;
  }

  for (const driver of SAMPLE_DRIVERS) {
    const exists = await Driver.findOne({ name: driver.name });

    if (!exists) {
      await Driver.create(driver);
    }
  }
}

module.exports = {
  ensureSampleDrivers,
};
