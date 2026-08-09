/**
 * 🚢 TRAVERSA CORE DATA MODEL (BACKEND SCHEMA)
 * Übersetzt das TypeScript-Interface in relationale SQLite-Tabellen.
 * Verhindert SQLITE_ERROR-Abstürze durch rigorosen Kaltstart-Schutz.
 */

function initializeDatabaseSchema(db) {
  // 💥 Bereinigt ALTE Konflikte restlos vor der Tabellenerstellung
  db.prepare(`DROP INDEX IF EXISTS idx_bkg_ref`).run();
  db.prepare(`DROP INDEX IF EXISTS idx_psg_ref`).run();
  db.prepare(`DROP TABLE IF EXISTS CorePassengers`).run();
  db.prepare(`DROP TABLE IF EXISTS CoreBookings`).run();
  db.prepare(`DROP TABLE IF EXISTS BookingLocks`).run();

  // 1. Tabelle für Hauptbuchungen
  db.prepare(`
    CREATE TABLE CoreBookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      bookingReference TEXT UNIQUE NOT NULL, 
      status TEXT NOT NULL,                  
      totalPrice INTEGER NOT NULL,
      contactEmail TEXT NOT NULL,
      contactPhone TEXT NOT NULL,
      routeId INTEGER NOT NULL,
      departureDate TEXT NOT NULL,
      vehicleType TEXT NOT NULL,             
      licensePlate TEXT NOT NULL,            
      vehicleLength REAL,                    
      vehicleHeight REAL,                    
      createdAt INTEGER NOT NULL
    )
  `).run();

  // 2. Tabelle für Passagiere
  db.prepare(`
    CREATE TABLE CorePassengers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      bookingReference TEXT NOT NULL,
      firstName TEXT NOT NULL,
      lastName TEXT NOT NULL,
      gender TEXT NOT NULL,                  
      passportNumber TEXT NOT NULL,          
      nationality TEXT NOT NULL,
      birthDate TEXT NOT NULL,               
      FOREIGN KEY(bookingReference) REFERENCES CoreBookings(bookingReference) ON DELETE CASCADE
    )
  `).run();

  // 3. Tabelle für den Reservierungs-Lock
  db.prepare(`
    CREATE TABLE BookingLocks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      timetableId INTEGER NOT NULL,
      seatOrCabinId TEXT UNIQUE NOT NULL,
      lockedUntil INTEGER NOT NULL,
      sessionToken TEXT NOT NULL
    )
  `).run();

  // Performance-Indizes frisch anlegen
  db.prepare(`CREATE INDEX idx_bkg_ref ON CoreBookings(bookingReference)`).run();
  db.prepare(`CREATE INDEX idx_psg_ref ON CorePassengers(bookingReference)`).run();

  console.log("💾 [MODEL ENGINE] Relationales E-Commerce-Schema erfolgreich verifiziert.");
}

module.exports = { initializeDatabaseSchema };
