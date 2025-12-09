const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(bodyParser.json({ limit: '50mb' }));
app.use(bodyParser.urlencoded({ extended: true, limit: '50mb' }));
app.use(express.static(path.join(__dirname, '../public')));

// View Engine (optional, using static html heavily as per prompt context, but ejs is good for dynamic)
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Import Firebase Admin
const { admin, db } = require('./firebaseAdmin');

// Routes (Placeholders)
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '../public/index.html'));
});

// API Routes
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date() });
});

// 1. Export Excel
const ExcelJS = require('exceljs');
app.get('/api/export-excel/:eventId', async (req, res) => {
    try {
        const { eventId } = req.params;
        const registrationsRef = db.collection('registrations').where('eventId', '==', eventId);
        const snapshot = await registrationsRef.get();

        const workbook = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet('Registrations');

        worksheet.columns = [
            { header: 'Name', key: 'name', width: 20 },
            { header: 'Student ID', key: 'studentId', width: 15 },
            { header: 'Year', key: 'year', width: 10 },
            { header: 'Department', key: 'department', width: 10 },
            { header: 'Contact', key: 'contact', width: 15 },
            { header: 'Email', key: 'userEmail', width: 25 },
            { header: 'File Name', key: 'fileName', width: 20 },
            { header: 'Team Members', key: 'teamMembers', width: 40 },
            { header: 'Registered At', key: 'registeredAt', width: 20 }
        ];

        snapshot.forEach(doc => {
            const data = doc.data();
            let teamStr = '';
            if (data.teamMembers && Array.isArray(data.teamMembers)) {
                teamStr = data.teamMembers.map(m => `${m.name} (${m.studentId})`).join(', ');
            }

            worksheet.addRow({
                ...data,
                teamMembers: teamStr,
                registeredAt: data.registeredAt ? data.registeredAt.toDate().toLocaleString() : ''
            });
        });

        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename=registrations_${eventId}.xlsx`);

        await workbook.xlsx.write(res);
        res.end();

    } catch (error) {
        console.error("Export Error:", error);
        res.status(500).send("Error exporting data");
    }
});

// 2. Export ZIP (Attachments)
const archiver = require('archiver');
app.get('/api/export-zip/:eventId', async (req, res) => {
    try {
        const { eventId } = req.params;
        const registrationsRef = db.collection('registrations').where('eventId', '==', eventId);
        const snapshot = await registrationsRef.get();

        const archive = archiver('zip', { zlib: { level: 9 } });

        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Disposition', `attachment; filename=attachments_${eventId}.zip`);

        archive.pipe(res);

        // In a real scenario with Storage, we would download files and pipe them
        // Here we will create a dummy text file for each "uploaded" file
        let fileCount = 0;
        snapshot.forEach(doc => {
            const data = doc.data();
            if (data.fileName) {
                archive.append(`This is a placeholder content for ${data.fileName}\nStudent: ${data.name} (${data.studentId})`, { name: `${data.studentId}_${data.fileName}.txt` });
                fileCount++;
            }
        });

        if (fileCount === 0) {
            archive.append('No files were uploaded for this event.', { name: 'readme.txt' });
        }

        await archive.finalize();

    } catch (error) {
        console.error("Zip Error:", error);
        res.status(500).send("Error generating zip");
    }
});

// 3. Auto-Schedule Cron Job
// Runs every minute to check Start/End times
setInterval(async () => {
    console.log('[CRON] Checking Event Schedules...');
    try {
        const eventsRef = db.collection('events');
        const now = new Date().toISOString();
        const snapshot = await eventsRef.where('status', 'in', ['Upcoming', 'Ongoing']).get();

        const batch = db.batch();
        let updateCount = 0;

        snapshot.forEach(doc => {
            const event = doc.data();
            // Assuming dates are stored as ISO strings or parsed correctly
            // Note: input type="datetime-local" gives ISO-like string "YYYY-MM-DDTHH:MM"

            // Check Start
            if (event.status === 'Upcoming' && event.startTime <= now) {
                console.log(`[CRON] Starting Event: ${event.title}`);
                batch.update(doc.ref, { status: 'Ongoing' });
                updateCount++;
            }

            // Check End (Archive)
            if (event.status === 'Ongoing' && event.endTime <= now) {
                console.log(`[CRON] Ending Event: ${event.title}`);
                batch.update(doc.ref, { status: 'Completed' });
                updateCount++;
            }

            // Safety check for Upcoming skipping directly to Completed
            if (event.status === 'Upcoming' && event.endTime <= now) {
                console.log(`[CRON] Expiring Event: ${event.title}`);
                batch.update(doc.ref, { status: 'Completed' });
                updateCount++;
            }
        });

        if (updateCount > 0) {
            await batch.commit();
            console.log(`[CRON] Updated ${updateCount} events.`);
        }

    } catch (error) {
        console.error('[CRON] Error:', error);
    }
}, 60 * 1000); // Check every 60 seconds

// Helper: Sync Events to Excel
async function syncEventsToExcel() {
    console.log('[EXCEL] Syncing events to Excel...');
    const fs = require('fs');
    try {
        const snapshot = await db.collection('events').get();
        const events = [];
        snapshot.forEach(doc => events.push({ id: doc.id, ...doc.data() }));

        const workbook = new ExcelJS.Workbook();

        const columns = [
            { header: 'Event ID', key: 'eventId', width: 20 },
            { header: 'Event Name', key: 'title', width: 30 },
            { header: 'Year', key: 'collegeYear', width: 15 },
            { header: 'Department', key: 'department', width: 15 },
            { header: 'Type', key: 'eventType', width: 20 },
            { header: 'Date', key: 'startTime', width: 20 },
            { header: 'Venue', key: 'venue', width: 20 },
            { header: 'Organizer', key: 'organizerName', width: 20 },
            { header: 'Contact', key: 'contact', width: 20 },
            { header: 'Status', key: 'status', width: 15 },
            { header: 'Registrations', key: 'registrationsCount', width: 15 },
            { header: 'Instructions', key: 'regInstructions', width: 30 }
        ];

        // 1. All Events
        const sheetAll = workbook.addWorksheet('All_Events');
        sheetAll.columns = columns;

        // Helper row mapper
        const mapRow = (e) => ({
            eventId: e.id,
            title: e.title,
            collegeYear: e.collegeYear || 'All',
            department: e.department || 'All',
            eventType: e.eventType || 'General',
            startTime: e.startTime ? new Date(e.startTime).toLocaleString() : '',
            venue: e.venue,
            organizerName: e.organizerName || '',
            contact: e.contact,
            status: e.status,
            registrationsCount: e.registrationsCount || 0,
            regInstructions: e.regInstructions || ''
        });

        events.forEach(e => sheetAll.addRow(mapRow(e)));

        // 2. By Year
        const sheetYear = workbook.addWorksheet('By_Year');
        sheetYear.columns = columns;
        [...events].sort((a, b) => (a.collegeYear || '').localeCompare(b.collegeYear || ''))
            .forEach(e => sheetYear.addRow(mapRow(e)));

        // 3. By Department
        const sheetDept = workbook.addWorksheet('By_Department');
        sheetDept.columns = columns;
        [...events].sort((a, b) => (a.department || '').localeCompare(b.department || ''))
            .forEach(e => sheetDept.addRow(mapRow(e)));

        // 4. By Type
        const sheetType = workbook.addWorksheet('By_Type');
        sheetType.columns = columns;
        [...events].sort((a, b) => (a.eventType || '').localeCompare(b.eventType || ''))
            .forEach(e => sheetType.addRow(mapRow(e)));

        const fileName = path.join(__dirname, '../events.xlsx');
        await workbook.xlsx.writeFile(fileName);
        console.log(`[EXCEL] Saved to ${fileName}`);

        // Backup functionality removed as per user request


    } catch (error) {
        console.error("[EXCEL] Error:", error);
    }
}

// 4. Create Event Endpoint (Admin - Bypass Rules)
app.post('/api/create-event', async (req, res) => {
    try {
        const eventData = req.body;
        if (!eventData.title || !eventData.startTime) {
            return res.status(400).json({ error: "Missing required fields" });
        }

        await db.collection('events').add({
            ...eventData,
            createdAt: admin.firestore.FieldValue.serverTimestamp()
        });

        syncEventsToExcel(); // Fire and forget
        res.json({ success: true, message: "Event created successfully" });
    } catch (error) {
        console.error("Create Event API Error:", error);
        res.status(500).json({ error: error.message });
    }
});

// 5. Delete Event Endpoint
app.delete('/api/delete-event/:eventId', async (req, res) => {
    try {
        const { eventId } = req.params;
        await db.collection('events').doc(eventId).delete();

        syncEventsToExcel();
        res.json({ success: true, message: "Event deleted successfully" });
    } catch (error) {
        console.error("Delete Event API Error:", error);
        res.status(500).json({ error: error.message });
    }
});

// 6. Update Event Endpoint
app.put('/api/update-event/:eventId', async (req, res) => {
    try {
        const { eventId } = req.params;
        const eventData = req.body;

        await db.collection('events').doc(eventId).update({
            ...eventData,
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });

        syncEventsToExcel();
        res.json({ success: true, message: "Event updated successfully" });
    } catch (error) {
        console.error("Update Event API Error:", error);
        res.status(500).json({ error: error.message });
    }
});

// 7. Get All Events (Public Access via Server)
app.get('/api/get-events', async (req, res) => {
    try {
        const snapshot = await db.collection('events').orderBy('startTime', 'asc').get();
        const events = [];
        snapshot.forEach(doc => {
            events.push({ id: doc.id, ...doc.data() });
        });
        res.set('Cache-Control', 'no-store');
        res.json(events); // Return array of events
    } catch (error) {
        console.error("Get Events API Error:", error);
        res.status(500).json({ error: error.message });
    }
});

// 8. Register Event Endpoint (Public Access)
app.post('/api/register', async (req, res) => {
    try {
        const { eventId, name, studentId, year, department, contact, fileName, fileUrl, teamMembers } = req.body;

        if (!eventId || !name || !studentId) {
            return res.status(400).json({ error: "Missing required fields" });
        }

        // Transaction to ensure atomicity and check limits
        await db.runTransaction(async (t) => {
            const eventRef = db.collection('events').doc(eventId);
            const eventDoc = await t.get(eventRef);

            if (!eventDoc.exists) {
                throw new Error("Event does not exist");
            }

            const eventData = eventDoc.data();
            const currentCount = eventData.registrationsCount || 0;
            const limit = eventData.registrationLimit || 0;

            // Check Limit
            if (limit > 0 && currentCount >= limit) {
                throw new Error("Event is full. Registration limit reached.");
            }

            // Create Registration
            const newRegRef = db.collection('registrations').doc();
            t.set(newRegRef, {
                eventId,
                name,
                studentId,
                year: year || '',
                department,
                contact,
                fileName: fileName || null,
                fileUrl: fileUrl || null,
                teamMembers: teamMembers || [],
                registeredAt: admin.firestore.FieldValue.serverTimestamp(),
            });

            // Increment Counter
            t.update(eventRef, {
                registrationsCount: currentCount + 1
            });
        });

        res.json({ success: true, message: "Registration successful" });

    } catch (error) {
        console.error("Registration API Error:", error);
        res.status(500).json({ error: error.message });
    }
});

// Start Server
app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});
