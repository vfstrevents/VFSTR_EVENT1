const admin = require('firebase-admin');
const dotenv = require('dotenv');

dotenv.config();

let db;

try {
    // Check if service account is provided via env or file
    // For this environment, we might not have it, so we'll wrap in try-catch
    const serviceAccount = process.env.FIREBASE_SERVICE_ACCOUNT
        ? JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)
        : require('../config.js'); // User needs to place this file

    admin.initializeApp({
        credential: admin.credential.cert(serviceAccount)
    });

    db = admin.firestore();
    console.log("Firebase Admin Initialized Successfully");

} catch (error) {
    console.warn("WARNING: Firebase Admin could not be initialized. Missing credentials.");
    console.warn("Ensure 'config.js' is in the root or FIREBASE_SERVICE_ACCOUNT env var is set.");
    console.error(error.message);

    // Mock DB for development/demo purposes if real DB fails
    db = {
        collection: (name) => ({
            add: async (data) => console.log(`[MOCK DB] Added to ${name}:`, data),
            get: async () => ({ docs: [] }),
            doc: (id) => ({
                set: async (data) => console.log(`[MOCK DB] Set doc ${id}:`, data),
                get: async () => ({ exists: false }),
                update: async (data) => console.log(`[MOCK DB] Update doc ${id}:`, data)
            })
        })
    };
}

module.exports = { admin, db };
