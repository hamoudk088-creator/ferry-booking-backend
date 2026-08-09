const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'prisma', 'dev.db'));

// 1. Tabelle für echte, verfügbare Fahrpläne
db.prepare(`
  CREATE TABLE IF NOT EXISTS Timetables (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    routeKey TEXT NOT NULL,
    company TEXT NOT NULL,
    shipName TEXT NOT NULL,
    timeLabel TEXT NOT NULL,
    duration TEXT NOT NULL,
    basePrice INTEGER NOT NULL,
    vehiclePrice INTEGER NOT NULL,
    cabinPrice INTEGER NOT NULL
  )
`).run();

// 2. Tabelle für den Booking-Lock (Sitzplatz-Reservierungsschutz)
db.prepare(`
  CREATE TABLE IF NOT EXISTS BookingLocks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    timetableId INTEGER NOT NULL,
    seatOrCabinId TEXT NOT NULL,
    lockedUntil INTEGER NOT NULL,
    sessionToken TEXT NOT NULL,
    FOREIGN KEY(timetableId) REFERENCES Timetables(id)
  )
`).run();

// 3. Indizes für maximale Performance unter Last anlegen
db.prepare(`CREATE INDEX IF NOT EXISTS idx_route ON Timetables(routeKey)`).run();
db.prepare(`CREATE INDEX IF NOT EXISTS idx_locks ON BookingLocks(lockedUntil)`).run();

console.log("✅ Phase 1: Relationales Datenbankmodell erfolgreich initialisiert und indexiert.");
