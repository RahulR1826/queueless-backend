import fs from 'fs/promises';
import path from 'path';

const DB_FILE = path.join(process.cwd(), 'database.json');

const defaultData = {
  services: [
    { id: 's1', name: 'Doctor Consultation', counters: 3, avgTime: 15, active: true },
    { id: 's2', name: 'Certificate Issuance', counters: 2, avgTime: 10, active: true },
    { id: 's3', name: 'Lab Tests', counters: 2, avgTime: 8, active: true },
    { id: 's4', name: 'Pharmacy', counters: 4, avgTime: 5, active: true }
  ],
  users: [
    { id: 'u1', name: 'Admin User', email: 'admin@test.com', password: 'password', role: 'admin' },
    { id: 'u2', name: 'Staff User', email: 'staff@test.com', password: 'password', role: 'staff' },
    { id: 'u3', name: 'Normal User', email: 'user@test.com', password: 'password', role: 'user' }
  ],
  tokens: []
};

export const initDB = async () => {
  try {
    await fs.access(DB_FILE);
  } catch {
    await fs.writeFile(DB_FILE, JSON.stringify(defaultData, null, 2));
    console.log('🌱 Created local JSON database');
  }
};

export const readDB = async () => {
  const data = await fs.readFile(DB_FILE, 'utf8');
  return JSON.parse(data);
};

export const writeDB = async (data) => {
  await fs.writeFile(DB_FILE, JSON.stringify(data, null, 2));
};
