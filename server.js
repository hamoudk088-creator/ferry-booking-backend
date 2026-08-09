require('dotenv').config(); // Secrets ausschließlich über .env Variablen laden
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs'); 
const crypto = require('crypto');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const helmet = require('helmet');
const Database = require('better-sqlite3');
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY || 'sk_test_mock_key_51P');

// 🔐 DATENBANK INSTANZ & SCHEMA-INJEKTION
const dbPath = path.join(__dirname, 'prisma', 'dev.db');
const db = new Database(dbPath);

const { initializeDatabaseSchema } = require('./bookingModel');
initializeDatabaseSchema(db); // Erzeugt die relationalen Tabellen beim Start

const app = express();

app.use(helmet());

// Weichenstellung für rohe Stripe-Webhook-Buffer
app.use((req, res, next) => {
  if (req.originalUrl === '/api/webhooks/stripe') {
    express.raw({ type: 'application/json' })(req, res, next);
  } else {
    express.json()(req, res, next);
  }
});

app.use(cors({ origin: '*', credentials: true }));

// 📝 ZENTRALE LOGGING-FUNKTION (SCHRITT 22: PRODUCTION LOGGING)
function logToSystem(level, message) {
  const timestamp = new Date().toISOString();
  const logLine = `[${timestamp}] [${level.toUpperCase()}] ${message}\n`;
  try {
    fs.appendFileSync(path.join(__dirname, 'combined.log'), logLine, 'utf8');
    if (level === 'error') {
      fs.appendFileSync(path.join(__dirname, 'error.log'), logLine, 'utf8');
    }
  } catch (err) {
    console.error("Logging failed:", err.message);
  }
}

// 💾 AUTOMATISIERTE DATENBANK-SICHERUNGS-ENGINE (SCHRITT 24: BACKUP CORE)
function runAutomatedDatabaseBackup() {
  const backupFolder = path.join(__dirname, 'backups');
  if (!fs.existsSync(backupFolder)) fs.mkdirSync(backupFolder, { recursive: true });

  const dateString = new Date().toISOString().replace(/T/, '_').replace(/\..+/, '').replace(/:/g, '-');
  const backupPath = path.join(backupFolder, `snapshot_${dateString}.db`);

  try {
    db.backup(backupPath)
      .then(() => logToSystem('info', `[BACKUP] Automated snapshot created: ${backupPath}`))
      .catch((err) => logToSystem('error', `Backup failed: ${err.message}`));
  } catch (err) {
    logToSystem('error', `Backup Engine crash: ${err.message}`);
  }
}

// Backup-Taktung (Alle 6 Stunden im Hintergrund-Thread)
setInterval(() => { runAutomatedDatabaseBackup(); }, 6 * 60 * 60 * 1000);

// INTEGRATIONS-FAHRPLAN-DATEN (SCHRITT 4)
const INTEGRATED_TIMETABLE = {
  "MARSEILLE 🇫🇷 ➔ ALGIERS (ALGIER) 🇩🇿": [
    { id: 101, company: "🔴 CORSICA LINEA", time: "18:00 - 14:00", duration: "20 Stunden", shipName: "Mediterranean Star", rating: "4.8", priceFactor: 1.0, seatsLeft: 4, basePrice: 90, vehiclePrice: 90, cabinPrice: 120, features: ["WiFi", "Restaurant"] }
  ]
};

// --- API: LIVE FAHRPLAN-SUCHE ---
app.post('/api/ferries/search', (req, res) => {
  const { routeKey } = req.body;
  const lookupKey = routeKey ? routeKey.toUpperCase() : "";
  const offers = INTEGRATED_TIMETABLE[lookupKey] || [];
  res.status(200).json({ success: true, offers });
});

// --- API: SERVERSEITIGER RESERVIERUNGS-LOCK & PREISKONTROLLE ---
app.post('/api/booking/lock-accommodation', (req, res) => {
  try {
    const { timetableId, cabinLabel, adults, children, vehicle, hasCabin, hasMeals, hasPet } = req.body;
    if (!timetableId) return res.status(400).json({ success: false, error: "Missing parameter." });

    // Unmanipulierbare Rechen-Wahrheit auf dem Server
    const total = (Number(adults) * 90) + (Number(children) * 45) + (vehicle !== 'None' ? 90 : 0) + (hasCabin ? 120 : 0) + (hasPet ? 25 : 0) + 35;

    if (hasCabin && cabinLabel) {
      db.prepare(`DELETE FROM BookingLocks WHERE lockedUntil < ?`).run(Date.now());
      const activeLock = db.prepare(`SELECT id FROM BookingLocks WHERE seatOrCabinId = ? AND lockedUntil > ?`).get(cabinLabel, Date.now());
      if (activeLock) return res.status(409).json({ success: false, error: "Seat already locked." });

      const insertLock = db.prepare(`INSERT INTO BookingLocks (timetableId, seatOrCabinId, lockedUntil, sessionToken) VALUES (?, ?, ?, ?)`);
      insertLock.run(timetableId, cabinLabel, Date.now() + 15 * 60 * 1000, crypto.randomBytes(16).toString('hex'));
    }

    res.status(200).json({ success: true, validatedPricing: { ticketCost: (Number(adults) * 90) + (Number(children) * 45), vehicleCost: vehicle !== 'None' ? 90 : 0, cabinCost: hasCabin ? 120 : 0, taxesAndFees: 35, totalCost: total } });
  } catch (error) { res.status(500).json({ success: false, error: error.message }); }
});

// --- API: CREATE PAYMENT INTENT (STRIPE APIS) ---
app.post('/api/booking/create-payment-intent', async (req, res) => {
  try {
    const { totalPrice, contactEmail, routeId, departureDate, vehicle, passengers, contactPhone } = req.body;
    
    if (!totalPrice || totalPrice <= 0) {
      return res.status(400).json({ success: false, error: "Invalid payment volume." });
    }

    const paymentIntent = await stripe.paymentIntents.create({
      amount: Math.round(totalPrice * 100),
      currency: 'eur',
      receipt_email: contactEmail,
      metadata: { 
        routeId: String(routeId), 
        departureDate, 
        contactPhone,
        vehicleType: vehicle?.type || "None", 
        licensePlate: vehicle?.licensePlate || "PIETON",
        passengersJson: JSON.stringify(passengers || [])
      },
      automatic_payment_methods: { enabled: true }
    });

    res.status(200).json({ 
      success: true, 
      clientSecret: paymentIntent.client_secret, 
      mockPnr: "BKG-" + Math.floor(100000 + Math.random() * 900000) 
    });
  } catch (error) { res.status(500).json({ success: false, error: error.message }); }
});

// --- API: ASYNCHRONER STRIPE WEBHOOK-HANDLER (TICKET-AUTOMATISIERUNG) ---
app.post('/api/webhooks/stripe', (req, res) => {
  const sig = req.headers['stripe-signature'];
  const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;
  let event;
  try {
    if (endpointSecret && sig) event = stripe.webhooks.constructEvent(req.body, sig, endpointSecret);
    else event = JSON.parse(req.body);
  } catch (err) { return res.status(400).send(`Error: ${err.message}`); }

  if (event.type === 'payment_intent.succeeded') {
    const intent = event.data.object;
    const meta = intent.metadata;
    const generatedReference = "BKG-" + Math.floor(100000 + Math.random() * 900000);

    try {
      // 1. Hauptbuchung relational anlegen
      const insertBooking = db.prepare(`
        INSERT INTO CoreBookings (bookingReference, status, totalPrice, contactEmail, contactPhone, routeId, departureDate, vehicleType, licensePlate, createdAt)
        VALUES (?, 'Confirmed', ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      insertBooking.run(
        generatedReference, intent.amount / 100, intent.receipt_email, meta.contactPhone, 
        Number(meta.routeId), meta.departureDate, meta.vehicleType, meta.licensePlate, Date.now()
      );

      // 2. Verschachtelte Passagiere relational verknüpfen
      const parsedPassengers = JSON.parse(meta.passengersJson);
      const insertPassenger = db.prepare(`
        INSERT INTO CorePassengers (bookingReference, firstName, lastName, gender, passportNumber, nationality, birthDate)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      for (let p of parsedPassengers) {
        insertPassenger.run(generatedReference, p.firstName, p.lastName, p.gender, p.passportNumber, p.nationality, p.birthDate);
      }

      logToSystem('info', `[WEBHOOK SUCCESS] Ticket ${generatedReference} fully model-conform processed and stored.`);
    } catch (dbErr) { logToSystem('error', `Webhook DB Error: ${dbErr.message}`); }
  }
  res.json({ received: true });
});

// Fallback Routen für Frontend-Kompatibilität
app.post('/api/auth/register', (req, res) => res.json({ success: true }));
app.post('/api/auth/profile', (req, res) => res.json({ success: true }));
app.post('/api/booking/retrieve', (req, res) => res.json({ success: true }));
app.post('/api/booking/recalculate', (req, res) => res.json({ success: true }));
app.post('/api/booking/modify-final', (req, res) => res.json({ success: true }));
app.post('/api/booking/cancel-request', (req, res) => res.json({ success: true }));

// Centrales Monitoring-Abfang-Gateway
app.use((err, req, res, next) => {
  logToSystem('error', `Unhandled Gateway Anomaly: ${err.message}`);
  res.status(500).json({ success: false, error: "Internal Server Infrastructure Error." });
});

// EXPRESS SERVER ACTIVATION
const PORT = 5000;
app.listen(PORT, () => {
  console.log(`🔒 PHASE 3: SCHEMATIC PAYMENT CORE OPERATIONAL (PORT ${PORT})`);
  runAutomatedDatabaseBackup(); // Startet initial das erste Backup
});
