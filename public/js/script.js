// Firebase Configuration
// REPLACE these with your actual Firebase Project credentials
const firebaseConfig = {
    apiKey: "AIzaSyD-Hah9J1BPhmNRoUrUddZJ_5yeOBdo524",
    authDomain: "vfstr-events.firebaseapp.com",
    projectId: "vfstr-events",
    storageBucket: "vfstr-events.firebasestorage.app",
    messagingSenderId: "173858359694",
    appId: "1:173858359694:web:9c99213978e072a213fcdf",
    measurementId: "G-679M25M5LD"
};

// Initialize Firebase
try {
    firebase.initializeApp(firebaseConfig);
    console.log("Firebase Client Initialized");
} catch (e) {
    console.error("Firebase init error:", e);
    console.warn("Please update js/script.js with your Firebase Config keys.");
}

// Auto-update Footer Year
const yearSpan = document.getElementById('currentYear');
if (yearSpan) {
    yearSpan.textContent = new Date().getFullYear();
}

const auth = firebase.auth();
const db = firebase.firestore();

// DOM Elements
const loginBtn = document.getElementById('loginBtn');
const logoutBtn = document.getElementById('logoutBtn');
const adminBtn = document.getElementById('adminBtn');

// Simple Admin Check (In production, use Custom Claims)
const ADMIN_EMAILS = ['admin@vfstr.edu.in', 'testadmin@example.com', '25132008@vfstr.edu.in'];

// Auth State Listener
auth.onAuthStateChanged(user => {
    if (user) {
        console.log("User is signed in:", user.email);
        if (loginBtn) loginBtn.classList.add('hidden');
        if (logoutBtn) logoutBtn.classList.remove('hidden');

        if (ADMIN_EMAILS.includes(user.email)) {
            if (adminBtn) adminBtn.classList.remove('hidden');
        } else {
            if (adminBtn) adminBtn.classList.add('hidden');
        }

        loadEvents(); // Reload data with user context
    } else {
        console.log("User is signed out");
        if (loginBtn) loginBtn.classList.remove('hidden');
        if (logoutBtn) logoutBtn.classList.add('hidden');
        if (adminBtn) adminBtn.classList.add('hidden');

        loadEvents(); // Reload data (public view)
    }
});

// Logout Function
if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
        auth.signOut().then(() => {
            window.location.href = 'index.html';
        });
    });
}

// Login Page Logic
const loginForm = document.getElementById('loginForm');
if (loginForm) {
    loginForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;
        const errorMsg = document.getElementById('errorMessage');

        auth.signInWithEmailAndPassword(email, password)
            .then((userCredential) => {
                // Signed in
                window.location.href = 'index.html';
            })
            .catch((error) => {
                console.error(error);
                errorMsg.textContent = "Login Failed: " + error.message;
                errorMsg.style.display = 'block';
            });
    });
}

const googleBtn = document.getElementById('googleLogin');
if (googleBtn) {
    googleBtn.addEventListener('click', () => {
        const provider = new firebase.auth.GoogleAuthProvider();
        auth.signInWithPopup(provider)
            .then((result) => {
                window.location.href = 'index.html';
            }).catch((error) => {
                console.error(error);
                const errorMsg = document.getElementById('errorMessage');
                if (errorMsg) {
                    errorMsg.textContent = error.message;
                    errorMsg.style.display = 'block';
                }
            });
    });
}

// ==========================================
// EVENT MANAGEMENT LOGIC
// ==========================================


// ==========================================
// EVENT MANAGEMENT LOGIC
// ==========================================

const createEventForm = document.getElementById('createEventForm');
const eventsGrid = document.getElementById('events-grid');
const eventsTableBody = document.getElementById('eventsTableBody');
const archiveTableBody = document.getElementById('archiveTableBody');

// State for Edit Mode
let isEditMode = false;
let editingEventId = null;

// Global Event Map for easy access
window.allEventsMap = {};
window.uploadedImageBase64 = null;

// 1. Create or Update Event (Admin)
if (createEventForm) {
    // Dynamic Toggles
    const regTypeSelect = document.getElementById('regType');
    const teamLimitDiv = document.getElementById('teamLimitContainer');

    if (regTypeSelect && teamLimitDiv) {
        regTypeSelect.addEventListener('change', () => {
            teamLimitDiv.style.display = (regTypeSelect.value === 'Team') ? 'block' : 'none';
        });
    }

    // Image Preview & File Upload Logic
    const eventImageInput = document.getElementById('eventImage');
    const eventImageFile = document.getElementById('eventImageFile');
    const imagePreview = document.getElementById('imagePreview');
    // uploadedImageBase64 is now global


    if (eventImageInput && imagePreview) {
        eventImageInput.addEventListener('input', () => {
            const url = eventImageInput.value;
            if (imagePreview) {
                imagePreview.src = url;
                imagePreview.style.display = 'block';
                window.uploadedImageBase64 = null; // Clear file upload if URL is typed
                if (eventImageFile) eventImageFile.value = '';
            } else {
                imagePreview.style.display = 'none';
            }
        });
    }

    if (eventImageFile && imagePreview) {
        eventImageFile.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file) {
                // 10MB Limit
                if (file.size > 10 * 1024 * 1024) {
                    alert("File size exceeds 10MB limit.");
                    eventImageFile.value = '';
                    return;
                }
                const reader = new FileReader();
                reader.onload = (e) => {
                    window.uploadedImageBase64 = e.target.result;
                    imagePreview.src = window.uploadedImageBase64;
                    imagePreview.style.display = 'block';
                    if (eventImageInput) eventImageInput.value = ''; // Clear URL input
                };
                reader.readAsDataURL(file);
            }
        });
    }

    createEventForm.addEventListener('submit', (e) => {
        e.preventDefault();
        showLoading(isEditMode ? "Updating Event..." : "Creating Event..."); // Show loading screen


        const eventData = {
            title: document.getElementById('eventTitle').value,
            description: document.getElementById('eventDesc').value,
            venue: document.getElementById('eventVenue').value,
            contact: document.getElementById('eventContact').value,
            organizerName: document.getElementById('organizerName').value,
            eventType: document.getElementById('eventType').value,
            collegeYear: document.getElementById('collegeYear').value,
            department: document.getElementById('department').value,
            startTime: document.getElementById('eventStart').value,
            endTime: document.getElementById('eventEnd').value,
            registrationDeadline: document.getElementById('regDeadline').value,
            regInstructions: document.getElementById('regInstructions').value,
            imageUrl: window.uploadedImageBase64 || document.getElementById('eventImage').value || `https://placehold.co/600x400?text=${encodeURIComponent(document.getElementById('eventTitle').value || 'Event')}`,
            registrationType: document.getElementById('regType').value,
            registrationLimit: parseInt(document.getElementById('regLimit').value) || 0,
            teamSizeLimit: parseInt(document.getElementById('teamSizeLimit').value) || 0,
            formConfig: {
                askDept: document.getElementById('askDept').checked,
                askContact: document.getElementById('askContact').checked,
                askFile: document.getElementById('askFile').checked
            }
        };

        if (!isEditMode) {
            // CREATE MODE
            eventData.status = 'Upcoming';
            eventData.registrationsCount = 0;

            fetch('/api/create-event', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(eventData)
            })
                .then(handleResponse)
                .catch(handleError);
        } else {
            // UPDATE MODE
            fetch(`/api/update-event/${editingEventId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(eventData)
            })
                .then(handleResponse)
                .catch(handleError);
        }

        async function handleResponse(response) {
            let data;
            const contentType = response.headers.get("content-type");
            if (contentType && contentType.indexOf("application/json") !== -1) {
                data = await response.json();
            } else {
                // If not JSON (e.g. 413 Payload Too Large HTML), read as text
                const text = await response.text();
                data = { success: false, error: response.status + " " + response.statusText + "\n" + text.substring(0, 100) };
            }

            const msg = document.getElementById('createMsg');
            if (response.ok && data.success) {
                if (msg) {
                    msg.textContent = isEditMode ? "Event Updated Successfully!" : "Event Created Successfully!";
                    msg.style.color = "green";
                }
                createEventForm.reset();
                if (imagePreview) {
                    imagePreview.src = '';
                    imagePreview.style.display = 'none';
                }
                window.uploadedImageBase64 = null;
                resetEditMode();
                loadEvents(); // Reload Admin Table (handles hideLoading internally)
            } else {
                if (msg) {
                    msg.textContent = "Error: " + (data.error || data.message || "Unknown error");
                    msg.style.color = "red";
                }
                hideLoading(); // Hide manually if no reload
            }
            // Clear message after 3 seconds
            setTimeout(() => { if (msg) msg.textContent = ''; }, 5000);
        }

        function handleError(error) {
            console.error("Error:", error);
            const msg = document.getElementById('createMsg');
            if (msg) {
                msg.textContent = "Error: " + error.message;
                msg.style.color = "red";
            }
            hideLoading();
        }
    });
}

function resetEditMode() {
    isEditMode = false;
    editingEventId = null;
    const btn = createEventForm.querySelector('button[type="submit"]');
    if (btn) btn.textContent = "Create Event";
    // Optional: Scroll to top of form or dashboard
}


// 2. Load Events (Public & Admin)
function loadEvents() {
    // Show skeleton if it's the public grid
    if (eventsGrid) {
        renderSkeletons();
    } else {
        showLoading("Loading Events...");
    }

    const isAdminPage = !!eventsTableBody;
    const isArchivePage = !!archiveTableBody;

    fetch('/api/get-events?t=' + Date.now())
        .then(response => {
            if (!response.ok) throw new Error("Failed to fetch events: " + response.statusText);
            return response.json();
        })
        .then(eventsData => {

            // Store globally for filtering
            window.allRawEvents = eventsData;
            window.allEventsMap = {};

            if (eventsTableBody) eventsTableBody.innerHTML = '';
            if (archiveTableBody) archiveTableBody.innerHTML = '';

            let activeCount = 0;
            let archivedCount = 0;

            eventsData.forEach((event) => {
                const eventId = event.id;
                window.allEventsMap[eventId] = event;

                const now = new Date();
                const start = new Date(event.startTime);
                const end = new Date(event.endTime);

                let displayStatus = event.status || 'Upcoming';
                if (now > end) displayStatus = 'Completed';
                else if (now > start) displayStatus = 'Ongoing';

                // ADMIN VIEW (Active Events)
                if (eventsTableBody && displayStatus !== 'Completed') {
                    activeCount++;
                    const row = `
                    <tr>
                        <td>${event.title}</td>
                        <td>${new Date(event.startTime).toLocaleString()}</td>
                        <td><span class="status-badge status-${displayStatus.toLowerCase()}">${displayStatus}</span></td>
                        <td>${event.registrationsCount || 0}${event.registrationLimit ? ` / ${event.registrationLimit}` : ''}</td>
                        <td>
                            <button onclick="editEvent('${eventId}')" class="btn btn-sm btn-primary" style="margin-right: 5px;">Edit</button>
                            <button onclick="downloadExcel('${eventId}')" class="btn btn-sm btn-outline" style="margin-right: 5px;">Excel</button>
                            <button onclick="deleteEvent('${eventId}')" class="btn btn-sm btn-secondary" style="background: #e74c3c; color: white; border:none;">Delete</button>
                        </td>
                    </tr>
                `;
                    eventsTableBody.innerHTML += row;
                }

                // ARCHIVE VIEW
                if (archiveTableBody && displayStatus === 'Completed') {
                    archivedCount++;
                    const row = `
                    <tr>
                        <td>${event.title}</td>
                        <td>${new Date(event.endTime).toLocaleDateString()}</td>
                        <td>${event.registrationsCount || 0}</td>
                        <td>
                            <button onclick="downloadExcel('${eventId}')" class="btn btn-primary btn-sm">Download Data</button>
                            <button onclick="downloadZip('${eventId}')" class="btn btn-secondary btn-sm">Download ZIP</button>
                        </td>
                    </tr>
                `;
                    archiveTableBody.innerHTML += row;
                }
            });

            // Render Public Grid (Initial)
            if (eventsGrid) {
                renderPublicEvents(window.allRawEvents);
                setupFilters();
            }

            // Stats & Empty States (Admin)
            if (document.getElementById('activeEventsCount')) document.getElementById('activeEventsCount').textContent = activeCount;
            if (document.getElementById('archivedEventsCount')) document.getElementById('archivedEventsCount').textContent = archivedCount;

            let totalRegistrations = 0;
            Object.values(window.allEventsMap).forEach(e => totalRegistrations += (e.registrationsCount || 0));
            if (document.getElementById('totalRegistrationsCount')) document.getElementById('totalRegistrationsCount').textContent = totalRegistrations;

            if (eventsTableBody && activeCount === 0) {
                eventsTableBody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding: 2rem; color: #666;">No active events found. Click "Create New Event" to add one.</td></tr>`;
            }
            if (archiveTableBody && archivedCount === 0) {
                archiveTableBody.innerHTML = `<tr><td colspan="4" style="text-align:center; padding: 2rem; color: #666;">No archived events found.</td></tr>`;
            }

            hideLoading();

        }).catch((error) => {
            console.log("Error loading events: ", error);
            if (eventsGrid) {
                const ongoing = document.getElementById('ongoing-events-container');
                if (ongoing) ongoing.innerHTML = `<div style="color:red; text-align:center; padding:1rem;">Error loading events.</div>`;
                eventsGrid.innerHTML = `<div style="color:red; text-align:center;">Error loading events: ${error.message}</div>`;
            }
            if (eventsTableBody) eventsTableBody.innerHTML = `<tr><td colspan="5" style="color:red; text-align:center;">Error loading events: ${error.message}</td></tr>`;
            hideLoading();
        });
}

function renderPublicEvents(events) {
    const ongoingContainer = document.getElementById('ongoing-events-container');
    const upcomingContainer = document.getElementById('events-grid');

    if (!ongoingContainer || !upcomingContainer) return;

    ongoingContainer.innerHTML = '';
    upcomingContainer.innerHTML = '';

    // Filter values
    const fDept = document.getElementById('filterDept') ? document.getElementById('filterDept').value : 'ALL';
    const fYear = document.getElementById('filterYear') ? document.getElementById('filterYear').value : 'All Years';
    const fType = document.getElementById('filterType') ? document.getElementById('filterType').value : 'All Types';

    let hasUpcoming = false;
    let hasOngoing = false;

    events.forEach(event => {
        const now = new Date();
        const start = new Date(event.startTime);
        const end = new Date(event.endTime);
        const deadline = new Date(event.registrationDeadline);

        let displayStatus = event.status || 'Upcoming';
        if (now > end) displayStatus = 'Completed';
        else if (now > start) displayStatus = 'Ongoing';

        if (displayStatus === 'Completed') return;

        // Filtering Logic
        if (fDept !== 'ALL' && event.department !== 'ALL' && event.department !== fDept) return;
        if (fYear !== 'All Years' && event.collegeYear !== 'All Years' && event.collegeYear !== fYear) return;
        if (fType !== 'All Types' && event.eventType !== fType) return;


        const canRegister = now < deadline && (!event.registrationLimit || (event.registrationsCount || 0) < event.registrationLimit);
        let statusIcon = '';
        let badgeClass = 'status-badge';

        if (displayStatus === 'Upcoming') {
            statusIcon = '📅 ';
            badgeClass += ' status-upcoming';
        } else if (displayStatus === 'Ongoing') {
            statusIcon = '🔴 ';
            badgeClass += ' status-ongoing badge-pulse';
        }

        const card = `
        <div class="event-card">
            <div class="event-image" style="background-image: url('${getEventImage(event)}')">
                 <span class="${badgeClass}" style="position:absolute; top:12px; right:12px;">
                    ${statusIcon} ${displayStatus}
                 </span>
            </div>
            <div class="event-details">
                <div class="event-date">${new Date(event.startTime).toLocaleDateString()} • ${event.eventType || 'General'}</div>
                <h3 class="event-title">${event.title}</h3>
                <p class="event-meta">📍 ${event.venue}</p>
                <p class="event-meta">🎓 ${event.department || 'All'} | ${event.collegeYear || 'All'}</p>
                
                <div class="card-actions" style="margin-top:auto">
                    <button onclick="openDetailsModal('${event.id}')" class="btn btn-outline" style="border-radius:20px;">View Details</button>
                    ${canRegister
                ? `<button onclick="openRegisterModal('${event.id}', '${event.title.replace(/'/g, "\\'")}')" class="btn btn-primary" style="border-radius:20px;">Register</button>`
                : (event.registrationLimit > 0 && (event.registrationsCount || 0) >= event.registrationLimit)
                    ? `<button class="btn btn-secondary" disabled style="opacity: 0.6; border-radius:20px;">Full</button>`
                    : `<button class="btn btn-secondary" disabled style="opacity: 0.6; border-radius:20px;">Closed</button>`
            }
                </div>
            </div>
        </div>
    `;

        if (displayStatus === 'Ongoing') {
            ongoingContainer.innerHTML += card;
            hasOngoing = true;
        } else {
            upcomingContainer.innerHTML += card;
            hasUpcoming = true;
        }
    });

    if (!hasOngoing) {
        ongoingContainer.innerHTML = `<div class="loading-state" style="grid-column: 1 / -1; padding: 1rem; color: #888; font-style: italic;">No ongoing events happening right now.</div>`;
    }

    if (!hasUpcoming) {
        upcomingContainer.innerHTML = `
            <div class="empty-state" style="grid-column: 1 / -1; padding: 2rem;">
                <div class="empty-icon" style="font-size: 3rem; margin-bottom: 1rem;">🔍</div>
                <h3>No Matching Events Found</h3>
                <p>We couldn't find any upcoming events matching your filters.</p>
                <button onclick="resetFilters()" class="btn btn-primary btn-sm" style="margin-top: 1rem;">Clear Filters</button>
            </div>
        `;
    }
}

function setupFilters() {
    ['filterDept', 'filterYear', 'filterType'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.onchange = () => {
                // Show skeleton immediately
                renderSkeletons();
                // Simulate network/search delay
                setTimeout(() => {
                    renderPublicEvents(window.allRawEvents || []);
                }, 500);
            };
        }
    });
}

function resetFilters() {
    const ids = ['filterDept', 'filterYear', 'filterType'];
    const defaults = {
        'filterDept': 'ALL',
        'filterYear': 'All Years',
        'filterType': 'All Types'
    };

    ids.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = defaults[id];
    });

    renderSkeletons();
    setTimeout(() => {
        renderPublicEvents(window.allRawEvents || []);
    }, 500);
}

function renderSkeletons() {
    const upcomingContainer = document.getElementById('events-grid');
    const ongoingContainer = document.getElementById('ongoing-events-container');

    const skeletonHTML = `
            <div class="skeleton-card">
                <div class="skeleton skeleton-image"></div>
                <div class="skeleton-content">
                    <div class="skeleton skeleton-date"></div>
                    <div class="skeleton skeleton-title"></div>
                    <div class="skeleton skeleton-meta"></div>
                    <div class="skeleton skeleton-meta" style="width: 70%;"></div>
                    
                    <div class="skeleton-actions">
                        <div class="skeleton skeleton-btn"></div>
                        <div class="skeleton skeleton-btn"></div>
                    </div>
                </div>
            </div>
    `;

    if (upcomingContainer) {
        upcomingContainer.innerHTML = '';
        for (let i = 0; i < 6; i++) upcomingContainer.innerHTML += skeletonHTML;
    }

    if (ongoingContainer) {
        ongoingContainer.innerHTML = '';
        // Just show 1 skeleton for ongoing or keep it empty until loaded? 
        // Let's show 1 to indicate checking.
        ongoingContainer.innerHTML += skeletonHTML;
    }
}

function showLoading(message) {
    const loader = document.getElementById('loadingScreen');
    if (loader) {
        loader.classList.remove('fade-out');
        loader.style.display = 'flex';
        const msgEl = document.getElementById('loadingText');
        if (msgEl) msgEl.textContent = message || "Loading...";
    }
}

function hideLoading() {
    const loader = document.getElementById('loadingScreen');
    if (loader) {
        loader.classList.add('fade-out');
        // Wait for transition to finish before hiding display
        setTimeout(() => {
            if (loader.classList.contains('fade-out')) {
                loader.style.display = 'none';
            }
        }, 500);
    }
}

function getEventImage(event) {
    if (event.imageUrl && event.imageUrl !== 'https://via.placeholder.com/400x200?text=Event' && event.imageUrl.trim() !== '') {
        return event.imageUrl;
    }
    // Dynamic placeholder with event title
    const text = encodeURIComponent(event.title || 'Event');
    return `https://placehold.co/600x400?text=${text}`;
}

// 3. Helper Functions
window.openRegisterModal = function (eventId, title) {
    const event = window.allEventsMap[eventId];
    if (!event) return;

    const modal = document.getElementById('registerModal');
    const modalTitle = document.getElementById('modalEventTitle');
    const modalEventId = document.getElementById('modalEventId');

    if (modal) {
        modalTitle.textContent = "Register for " + title;
        modalEventId.value = eventId;

        // Show Organizer Details
        const orgDetails = document.getElementById('modalOrganizerDetails');
        if (orgDetails) {
            const orgName = event.organizerName || 'VFSTR';
            const orgContact = event.contact || 'N/A';
            orgDetails.innerHTML = `<strong>Organizer:</strong> ${orgName} &nbsp;|&nbsp; <strong>Contact:</strong> ${orgContact}`;
        }

        // Show Instructions
        const msgBox = document.getElementById('modalInstructions');
        if (msgBox) {
            if (event.regInstructions && event.regInstructions.trim() !== '') {
                msgBox.textContent = event.regInstructions;
                msgBox.style.display = 'block';
            } else {
                msgBox.style.display = 'none';
            }
        }

        // Restrict Department Options based on Event
        const regDeptSelect = document.getElementById('regDept');
        if (regDeptSelect) {
            const allDepts = ['CSE', 'ECE', 'EEE', 'MECH', 'CIVIL', 'IT', 'BIOTECH'];

            // Clear and Reset
            regDeptSelect.innerHTML = '<option value="">Select Department</option>';

            if (event.department && event.department !== 'ALL') {
                // Event is restricted to one department
                const opt = document.createElement('option');
                opt.value = event.department;
                opt.textContent = event.department;
                opt.selected = true;
                regDeptSelect.appendChild(opt);
            } else {
                // Event is open to ALL
                allDepts.forEach(dept => {
                    const opt = document.createElement('option');
                    opt.value = dept;
                    opt.textContent = dept;
                    regDeptSelect.appendChild(opt);
                });
            }
        }

        // Team Registration Logic
        const teamContainer = document.getElementById('teamMembersContainer');
        const teamList = document.getElementById('teamMembersList');

        // Dynamic Field Config
        const toggleField = (id, show, requiredId) => {
            const el = document.getElementById(id);
            if (el) {
                el.style.display = show ? 'block' : 'none';
                if (requiredId) {
                    const reqEl = document.getElementById(requiredId);
                    if (reqEl) {
                        if (show) reqEl.setAttribute('required', 'required');
                        else reqEl.removeAttribute('required');
                    }
                }
            }
        };

        const config = event.formConfig || { askDept: true, askContact: true, askFile: true }; // Default behavior
        toggleField('fieldDept', config.askDept, 'regDept');
        toggleField('fieldContact', config.askContact, 'regContact');
        toggleField('fieldFile', config.askFile, null);

        if (teamContainer && teamList) {
            teamList.innerHTML = ''; // Clear previous
            if (event.registrationType === 'Team') {
                teamContainer.classList.remove('hidden');
                // Update label to indicate max size
                const label = teamContainer.querySelector('.team-label');
                if (label && event.teamSizeLimit) label.textContent = `Team Members (Max ${event.teamSizeLimit - 1} additional)`;
            } else {
                teamContainer.classList.add('hidden');
            }
        }

        modal.classList.remove('hidden');
    }
}

// Add Member Button Listener
const addMemberBtn = document.getElementById('addMemberBtn');
if (addMemberBtn) {
    addMemberBtn.addEventListener('click', () => {
        addTeamMemberInput();
    });
}

function addTeamMemberInput() {
    const list = document.getElementById('teamMembersList');
    if (!list) return;

    // Check Limit
    const modalEventId = document.getElementById('modalEventId').value;
    const event = window.allEventsMap[modalEventId];
    if (event && event.teamSizeLimit) {
        const currentCount = list.getElementsByClassName('team-member-entry').length;
        // The user + members = total size. So members count should be < limit - 1
        if (currentCount >= (event.teamSizeLimit - 1)) {
            alert(`Maximum team size is ${event.teamSizeLimit} (You + ${event.teamSizeLimit - 1} members).`);
            return;
        }
    }

    const div = document.createElement('div');
    div.className = 'team-member-entry';
    div.innerHTML = `
        <div class="team-member-row">
            <input type="text" class="form-input-modal member-name" placeholder="Name" required>
            <input type="text" class="form-input-modal member-id" placeholder="ID" required>
            <button type="button" class="btn-remove-member" onclick="this.closest('.team-member-entry').remove()" title="Remove">&times;</button>
        </div>
    `;
    list.appendChild(div);
}

window.closeModal = function () {
    const modal = document.getElementById('registerModal');
    if (modal) modal.classList.add('hidden');
}

// Details Modal
window.openDetailsModal = function (eventId) {
    const event = window.allEventsMap[eventId];
    if (!event) return;

    const modal = document.getElementById('detailsModal');
    const content = document.getElementById('detailsContent');

    if (modal && content) {
        // Calculate Status
        const now = new Date();
        const start = new Date(event.startTime);
        const end = new Date(event.endTime);
        let displayStatus = event.status || 'Upcoming';
        if (now > end) displayStatus = 'Completed';
        else if (now > start) displayStatus = 'Ongoing';

        content.innerHTML = `
            <div class="details-header">
                <img src="${getEventImage(event)}" alt="${event.title}" class="details-image">
                <span class="status-badge-lg status-${displayStatus.toLowerCase()}">${displayStatus}</span>
            </div>
            
            <div class="details-body">
                <h2 class="details-title">${event.title}</h2>
                <p class="details-organizer">Organized by <strong>${event.organizerName || 'VFSTR'}</strong></p>
                
                <div class="details-grid">
                    <div class="details-item">
                        <span class="details-label">Type</span>
                        <span class="details-value">${event.eventType || 'General'}</span>
                    </div>
                    <div class="details-item">
                        <span class="details-label">Date & Time</span>
                        <span class="details-value">${new Date(event.startTime).toLocaleString()}</span>
                    </div>
                    <div class="details-item">
                        <span class="details-label">Venue</span>
                        <span class="details-value">${event.venue}</span>
                    </div>
                    <div class="details-item">
                        <span class="details-label">Eligibility</span>
                        <span class="details-value">${event.department || 'All'} (${event.collegeYear || 'All Years'})</span>
                    </div>
                    <div class="details-item">
                        <span class="details-label">Registration Type</span>
                        <span class="details-value">${event.registrationType === 'Team' ? 'Team (Max ' + event.teamSizeLimit + ')' : 'Individual'}</span>
                    </div>
                     <div class="details-item">
                        <span class="details-label">Reg. Deadline</span>
                        <span class="details-value">${new Date(event.registrationDeadline).toLocaleDateString()}</span>
                    </div>
                     <div class="details-item">
                        <span class="details-label">Contact</span>
                        <span class="details-value">${event.contact}</span>
                    </div>
                </div>

                <div class="details-description-section">
                    <h3>About the Event</h3>
                    <div class="details-description">${event.description}</div>
                </div>

                 <div class="details-actions">
                     ${(now < new Date(event.registrationDeadline) && (!event.registrationLimit || (event.registrationsCount || 0) < event.registrationLimit))
                ? `<button onclick="closeDetailsModal(); openRegisterModal('${event.id}', '${event.title.replace(/'/g, "\\'")}')" class="btn btn-primary btn-block">Register Now</button>`
                : `<button class="btn btn-secondary btn-block" disabled>Registration Closed</button>`
            }
                </div>
            </div>
        `;
        modal.classList.remove('hidden');
    }
}

window.closeDetailsModal = function () {
    const modal = document.getElementById('detailsModal');
    if (modal) modal.classList.add('hidden');
}

// Admin Helpers
window.deleteEvent = function (eventId) {
    if (confirm('Are you sure you want to delete this event? This action cannot be undone.')) {
        showLoading("Deleting Event...");
        fetch(`/api/delete-event/${eventId}`, { method: 'DELETE' })
            .then(res => res.json())
            .then(data => {
                if (data.success) {
                    alert('Event Deleted Successfully');
                    loadEvents();
                } else {
                    alert('Error: ' + data.error);
                    hideLoading();
                }
            })
            .catch(err => {
                alert('Error: ' + err.message);
                hideLoading();
            });
    }
}

window.editEvent = function (eventId) {
    const event = window.allEventsMap[eventId];
    if (!event) return;

    // Switch to Edit Mode
    isEditMode = true;
    editingEventId = eventId;

    // Populate Form
    document.getElementById('eventTitle').value = event.title;
    document.getElementById('eventDesc').value = event.description;
    document.getElementById('eventVenue').value = event.venue;
    document.getElementById('eventContact').value = event.contact;
    document.getElementById('organizerName').value = event.organizerName || '';
    document.getElementById('eventType').value = event.eventType || 'Other';
    document.getElementById('collegeYear').value = event.collegeYear || 'All Years';
    document.getElementById('department').value = event.department || 'ALL';
    document.getElementById('eventStart').value = event.startTime; // Might need formatting if not ISO
    document.getElementById('eventEnd').value = event.endTime;
    document.getElementById('regDeadline').value = event.registrationDeadline;
    document.getElementById('regInstructions').value = event.regInstructions || '';
    document.getElementById('eventImage').value = event.imageUrl;

    // Update Preview in Edit Mode
    const preview = document.getElementById('imagePreview');
    if (preview) {
        document.getElementById('askContact').checked = event.formConfig.askContact;
        document.getElementById('askFile').checked = event.formConfig.askFile;
    }

    // UI Updates
    const teamDiv = document.getElementById('teamLimitContainer');
    if (teamDiv) teamDiv.style.display = (event.registrationType === 'Team') ? 'block' : 'none';

    // Update Button Text
    const btn = createEventForm.querySelector('button[type="submit"]');
    if (btn) btn.textContent = "Update Event";

    // Switch to Create Event Panel
    if (window.showPanel) {
        window.showPanel('create-event');
    }
}

window.downloadExcel = function (eventId) {
    showLoading("Generating Excel...");
    fetch(`/api/export-excel/${eventId}`)
        .then(response => {
            if (!response.ok) throw new Error("Download failed");
            return response.blob();
        })
        .then(blob => {
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `event-${eventId}.xlsx`;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            a.remove();
            hideLoading();
        })
        .catch(err => {
            console.error(err);
            alert("Error downloading Excel: " + err.message);
            hideLoading();
        });
}

window.downloadZip = function (eventId) {
    showLoading("Zipping Files...");
    fetch(`/api/export-zip/${eventId}`)
        .then(response => {
            if (!response.ok) throw new Error("Download failed");
            return response.blob();
        })
        .then(blob => {
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `event-${eventId}-files.zip`;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            a.remove();
            hideLoading();
        })
        .catch(err => {
            console.error(err);
            alert("Error downloading ZIP: " + err.message);
            hideLoading();
        });
}

// 4. Registration Submission (unchanged start)
const registerForm = document.getElementById('registerForm');
if (registerForm) {
    registerForm.addEventListener('submit', (e) => {
        e.preventDefault();

        const eventId = document.getElementById('modalEventId').value;
        showLoading();

        // Collect Data
        const regData = {
            eventId: eventId,
            name: document.getElementById('regName').value,
            studentId: document.getElementById('regId').value,
            year: document.getElementById('regYear').value,
            department: document.getElementById('regDept').value,
            contact: document.getElementById('regContact').value,
            teamMembers: []
        };

        // Collect Team Members
        const memberEntries = document.querySelectorAll('.team-member-entry');
        memberEntries.forEach(entry => {
            const mName = entry.querySelector('.member-name').value;
            const mId = entry.querySelector('.member-id').value;
            if (mName && mId) {
                regData.teamMembers.push({ name: mName, studentId: mId });
            }
        });

        // Handle File Upload (Mock implementation as we don't have Storage setup)
        const fileInput = document.getElementById('regFile');
        if (fileInput.files.length > 0) {
            if (fileInput.files[0].size > 10 * 1024 * 1024) {
                alert("File size exceeds 10MB limit.");
                hideLoading();
                return;
            }
            regData.fileName = fileInput.files[0].name;
            // Simulated URL
            regData.fileUrl = "https://storage.googleapis.com/demo/" + fileInput.files[0].name;
        }

        // Use Server API for Registration
        fetch('/api/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(regData)
        })
            .then(response => response.json())
            .then(data => {
                if (data.success) {
                    alert("Registration Successful!");
                    closeModal();
                    registerForm.reset();
                    loadEvents(); // Refresh UI to show updated count
                } else {
                    alert("Registration Failed: " + data.error);
                    hideLoading();
                }
            })
            .catch((error) => {
                console.error("Error registering: ", error);
                alert("Registration Failed: " + error.message);
                hideLoading();
            });
    });
}
