// test-booking.js
const http = require('http');

// Die Test-Daten für das Fährticket nach Algerien
const data = JSON.stringify({
  routeId: 4,
  departureDate: "2026-09-15",
  contactEmail: "kunde-algerien@example.com",
  contactPhone: "+491701234567",
  passengers: [
    {
      firstName: "Mohamed",
      lastName: "Ali",
      gender: "M",
      passportNumber: "N01234567",
      nationality: "Algerian",
      birthDate: "1990-05-12"
    }
  ],
  vehicle: {
    type: "Car",
    licensePlate: "12345-120-16"
  }
});

// Die Einstellungen für die Server-Anfrage
const options = {
  hostname: 'localhost',
  port: 5000,
  path: '/api/bookings/create',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': data.length
  }
};

// Anfrage abschicken
const req = http.request(options, (res) => {
  let responseData = '';
  
  res.on('data', (chunk) => {
    responseData += chunk;
  });

  res.on('end', () => {
    console.log("\n🚀 === ANTWORT VOM FÄHR-SERVER ===");
    // Macht die JSON-Antwort schön lesbar im Terminal
    console.log(JSON.stringify(JSON.parse(responseData), null, 2));
    console.log("===================================\n");
  });
});

req.on('error', (error) => {
  console.error("Fehler beim Testen:", error.message);
});

req.write(data);
req.end();
