// Offizielle Flotten- und Fahrplandatenbank für das Mittelmeer 2026
const REAL_TIMETABLE = {
  "MARSEILLE 🇫🇷 ➔ ALGIERS (ALGIER) 🇩🇿": [
    {
      id: 101,
      company: "🔴 CORSICA LINEA",
      time: "18:00 - 14:00",
      duration: "20 Stunden",
      durationMin: 1200,
      shipName: "Mediterranean Star",
      rating: "4.8",
      priceFactor: 1.0,
      seatsLeft: 4,
      basePrice: 90,
      vehiclePrice: 90,
      cabinPrice: 120,
      features: ["WiFi", "Pool-Deck", "Restaurant"]
    }
  ]
};

// Unzerstörbarer CommonJS Export für Node.js
module.exports = { REAL_TIMETABLE };
