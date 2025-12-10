const admin = require('firebase-admin');


let db;

try {
    // Check if service account is provided via env or file
    // For this environment, we might not have it, so we'll wrap in try-catch
    const serviceAccount = require('../config/serviceAccountKey.json');

    // Fix private key formatting (replace literal \n with actual newlines)
    if (serviceAccount.private_key) {
        serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, '\n');
    }

    admin.initializeApp({
        credential: admin.credential.cert(serviceAccount)
    });

    db = admin.firestore();
    console.log("Firebase Admin Initialized Successfully");

} catch (error) {
    console.warn("WARNING: Firebase Admin could not be initialized. Missing credentials.");
    console.warn("Ensure 'config/serviceAccountKey.json' exists and is valid.");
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
