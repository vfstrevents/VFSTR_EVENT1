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
// Global Firebase Services
let auth = null;
let db = null;

// DOM Elements
const loginBtn = document.getElementById('loginBtn');
const logoutBtn = document.getElementById('logoutBtn');
const adminBtn = document.getElementById('adminBtn');

// Simple Admin Check (In production, use Custom Claims)
const ADMIN_EMAILS = ['admin@vfstr.edu.in', 'testadmin@example.com', '25132008@vfstr.edu.in'];

// Initialize Firebase
try {
    if (typeof firebase !== 'undefined') {
        firebase.initializeApp(firebaseConfig);
        console.log("Firebase Client Initialized");

        auth = firebase.auth();
        db = firebase.firestore();

        // Auth State Listener - Only handles UI state (Buttons)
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
            } else {
                console.log("User is signed out");
                if (loginBtn) loginBtn.classList.remove('hidden');
                if (logoutBtn) logoutBtn.classList.add('hidden');
                if (adminBtn) adminBtn.classList.add('hidden');
            }
        });

        // Logout Function
        if (logoutBtn) {
            logoutBtn.addEventListener('click', () => {
                if (auth) {
                    auth.signOut().then(() => {
                        window.location.href = 'index.html';
                    });
                }
            });
        }
    } else {
        console.error("Firebase SDK not loaded.");
    }
} catch (e) {
    console.error("Firebase init error:", e);
    console.warn("Please check your network connection or script imports.");
}

// Auto-update Footer Year
const yearSpan = document.getElementById('currentYear');
if (yearSpan) {
    yearSpan.textContent = new Date().getFullYear();
}

// Load Events Immediately (Don't wait for Auth)
document.addEventListener('DOMContentLoaded', () => {
    loadEvents().then(() => {
        checkDeepLink();
    });
});

// Login Page Logic
const loginForm = document.getElementById('loginForm');
if (loginForm) {
    loginForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;
        const errorMsg = document.getElementById('errorMessage');

        if (!auth) {
            errorMsg.textContent = "Firebase not initialized. Cannot login.";
            errorMsg.style.display = 'block';
            return;
        }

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
        if (!auth) {
            alert("Firebase not initialized.");
            return;
        }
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
            externalLink: document.getElementById('eventExtLink').value, // Capture external link
            imageUrl: window.uploadedImageBase64 || document.getElementById('eventImage').value || `https://placehold.co/600x400?text=${encodeURIComponent(document.getElementById('eventTitle').value || 'Event')}`,
            registrationType: document.getElementById('regType').value,
            registrationLimit: parseInt(document.getElementById('regLimit').value) || 0,
            teamSizeLimit: parseInt(document.getElementById('teamSizeLimit').value) || 0,
            formConfig: {
                askDept: document.getElementById('askDept').checked,
                askContact: document.getElementById('askContact').checked,
                askFile: document.getElementById('askFile').checked
            },
            studentCoordinator: {
                name: document.getElementById('studentCoordinatorName').value,
                contact: document.getElementById('studentCoordinatorContact').value
            },
            displayOptions: {
                showRegisterBtn: document.getElementById('showRegisterBtn').checked,
                showCoordinator: document.getElementById('showCoordinator').checked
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
// let activeTab = 'upcoming'; // Tabs removed

function loadEvents() {
    // Show skeleton
    if (eventsGrid) {
        renderSkeletons();
    } else {
        showLoading("Loading Events...");
    }

    const isAdminPage = !!eventsTableBody;
    const isArchivePage = !!archiveTableBody;

    return fetch('/api/get-events?t=' + Date.now())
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

                // Assign calculated status back to event object for easier filtering later
                event.displayStatus = displayStatus;

                // ADMIN VIEW (Active Events)
                if (eventsTableBody && displayStatus !== 'Completed') {
                    activeCount++;
                    const row = `
                    <tr>
                        <td data-label="Event Title">${event.title}</td>
                        <td data-label="Date">${new Date(event.startTime).toLocaleString()}</td>
                        <td data-label="Status"><span class="status-badge status-${displayStatus.toLowerCase()}">${displayStatus}</span></td>
                        <td data-label="Registrants">${event.registrationsCount || 0}${event.registrationLimit ? ` / ${event.registrationLimit}` : ''}</td>
                        <td data-label="Actions">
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
                        <td data-label="Title">${event.title}</td>
                        <td data-label="Completed Date">${new Date(event.endTime).toLocaleDateString()}</td>
                        <td data-label="Total Students">${event.registrationsCount || 0}</td>
                        <td data-label="Export">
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
                // setupTabs(); // Tabs removed
                setupFilters();
                renderPublicEvents(window.allRawEvents);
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
                eventsGrid.innerHTML = `<div style="color:red; text-align:center;">Error loading events: ${error.message}</div>`;
            }
            if (eventsTableBody) eventsTableBody.innerHTML = `<tr><td colspan="5" style="color:red; text-align:center;">Error loading events: ${error.message}</td></tr>`;
            hideLoading();
        });
}

// function setupTabs() { ... } // Removed

function renderPublicEvents(events) {
    const upcomingContainer = document.getElementById('events-grid');
    const ongoingContainer = document.getElementById('ongoing-events-grid');
    const ongoingSection = document.getElementById('ongoing-section');
    const upcomingSection = document.getElementById('upcoming-section');

    if (!upcomingContainer) return;

    upcomingContainer.innerHTML = '';
    if (ongoingContainer) ongoingContainer.innerHTML = '';

    // Filter values
    const fDept = document.getElementById('filterDept') ? document.getElementById('filterDept').value : 'ALL';
    const fYear = document.getElementById('filterYear') ? document.getElementById('filterYear').value : 'All Years';
    const fType = document.getElementById('filterType') ? document.getElementById('filterType').value : 'All Types';

    let hasUpcoming = false;
    let hasOngoing = false;
    let matchCount = 0;

    events.forEach(event => {
        const now = new Date();
        const start = new Date(event.startTime);
        const end = new Date(event.endTime);
        const deadline = new Date(event.registrationDeadline);

        // Calculate display status if not already set
        let displayStatus = event.displayStatus;
        if (!displayStatus) {
            if (now > end) displayStatus = 'Completed';
            else if (now > start) displayStatus = 'Ongoing';
            else displayStatus = 'Upcoming';
        }

        if (displayStatus === 'Completed') return;

        // DROPDOWN FILTERS
        if (fDept !== 'ALL' && event.department !== 'ALL' && event.department !== fDept) return;
        if (fYear !== 'All Years' && event.collegeYear !== 'All Years' && event.collegeYear !== fYear) return;
        if (fType !== 'All Types' && event.eventType !== fType) return;


        const canRegister = now < deadline && (!event.registrationLimit || (event.registrationsCount || 0) < event.registrationLimit);
        let statusIcon = '';
        let badgeClass = 'status-badge';

        if (displayStatus === 'Upcoming') {
            statusIcon = '<i class="fa-regular fa-calendar"></i>';
            badgeClass += ' status-upcoming';
        } else if (displayStatus === 'Ongoing') {
            statusIcon = '<i class="fa-solid fa-circle-play"></i>';
            badgeClass += ' status-ongoing badge-pulse';
        }

        const card = `
        <div class="event-card">
             <div class="event-image">
                 <img src="${getEventImage(event)}" alt="${event.title}" loading="lazy">
                 <span class="${badgeClass}">
                    ${statusIcon} ${displayStatus}
                 </span>
                 <button onclick="shareEvent('${event.id}', '${event.title.replace(/'/g, "\\'")}')" class="btn-share-overlay" title="Share Event">
                    <i class="fa-solid fa-share-nodes"></i>
                 </button>
            </div>
            <div class="event-details">
                <div class="event-date">
                    ${new Date(event.startTime).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} • ${event.endTime ? new Date(event.endTime).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : ''}
                </div>
                <h3 class="event-title">${event.title}</h3>
                <p class="event-meta"><i class="fa-solid fa-location-dot"></i> ${event.venue}</p>
                <p class="event-meta"><i class="fa-solid fa-graduation-cap"></i> ${event.department || 'All'} | ${event.collegeYear || 'All'}</p>
                ${(displayStatus !== 'Upcoming')
                ? `<p class="event-meta important"><i class="fa-regular fa-clock"></i> Reg Ends: ${new Date(event.registrationDeadline).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} ${new Date(event.registrationDeadline).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</p>`
                : ''}
                ${(event.displayOptions?.showCoordinator && event.studentCoordinator?.name)
                ? `<p class="event-meta"><i class="fa-solid fa-user-graduate"></i> ${event.studentCoordinator.name} ${event.studentCoordinator.contact ? `| ${event.studentCoordinator.contact}` : ''}</p>`
                : ''}
                
                <div class="card-actions">
                    <button onclick="openDetailsModal('${event.id}')" class="btn btn-outline btn-card-action">View Details</button>
                    ${(event.displayOptions && event.displayOptions.showRegisterBtn === false)
                ? ''
                : (displayStatus === 'Upcoming')
                    ? '' /* Don't show Register Now for upcoming events */
                    : (event.externalLink && event.externalLink.trim() !== '')
                        ? `<button onclick="window.open('${event.externalLink}', '_blank')" class="btn btn-primary btn-card-action">Register Now <i class="fas fa-external-link-alt" style="margin-left:5px; font-size:0.8em;"></i></button>`
                        : (canRegister
                            ? `<button onclick="openRegisterModal('${event.id}', '${event.title.replace(/'/g, "\\'")}')" class="btn btn-primary btn-card-action">Register Now</button>`
                            : (event.registrationLimit > 0 && (event.registrationsCount || 0) >= event.registrationLimit)
                                ? `<button class="btn btn-secondary btn-card-action" disabled style="opacity: 0.6;">Full</button>`
                                : `<button class="btn btn-secondary btn-card-action" disabled style="opacity: 0.6;">Closed</button>`
                        )
            }
                </div>
            </div>
        </div>
    `;

        if (displayStatus === 'Ongoing' && ongoingContainer) {
            ongoingContainer.innerHTML += card;
            hasOngoing = true;
        } else {
            upcomingContainer.innerHTML += card;
            hasUpcoming = true;
        }
        matchCount++;
    });

    // Handle Ongoing Section Visibility
    if (ongoingSection) {
        if (!hasOngoing) {
            ongoingSection.style.display = 'none';
        } else {
            ongoingSection.style.display = 'block';
        }
    }

    // Handle Upcoming Section Visibility (ensure it's shown)
    if (upcomingSection) {
        upcomingSection.style.display = 'block';
    }

    // Handle Empty States
    if (!hasUpcoming && !hasOngoing) {
        // No events at all match filters
        upcomingContainer.innerHTML = `
            <div class="empty-state">
                <div class="empty-icon-box">
                    <i class="fa-solid fa-magnifying-glass-location"></i>
                </div>
                <h3>No Events Found</h3>
                <p>We couldn't find any events matching your selected filters.</p>
                <div class="empty-actions">
                    <button onclick="resetFilters()" class="btn btn-primary">
                        <i class="fa-solid fa-rotate-right"></i> Clear Filters
                    </button>
                    <!-- Optional: Add a 'View All' or 'Go Home' if appropriate -->
                </div>
            </div>
        `;
    } else if (!hasUpcoming && hasOngoing) {
        // We have ongoing events but no upcoming ones
        upcomingContainer.innerHTML = `
            <div class="empty-state minimal">
                <div class="empty-icon-box small">
                    <i class="fa-regular fa-calendar"></i>
                </div>
                <p>No upcoming events matching these filters.</p>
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
    const ongoingContainer = document.getElementById('ongoing-events-grid');

    const skeletonHTML = `
            <div class="skeleton-card">
                <div class="skeleton-image skeleton"></div>
                <div class="event-details">
                    <div class="skeleton-date skeleton"></div>
                    <div class="skeleton-title skeleton"></div>
                    <div class="skeleton-meta skeleton"></div>
                    <div class="skeleton-meta skeleton" style="width: 60%;"></div>
                    
                    <div class="card-actions" style="margin-top: auto; padding-top: 1rem;">
                        <div class="skeleton-btn skeleton"></div>
                        <div class="skeleton-btn skeleton"></div>
                    </div>
                </div>
            </div>
    `;

    if (upcomingContainer) {
        const upcomingSection = document.getElementById('upcoming-section');
        if (upcomingSection) upcomingSection.style.display = 'block';

        upcomingContainer.innerHTML = '';
        for (let i = 0; i < 3; i++) upcomingContainer.innerHTML += skeletonHTML;
    }

    if (ongoingContainer) {
        const ongoingSection = document.getElementById('ongoing-section');
        if (ongoingSection) ongoingSection.style.display = 'block'; // Show section while loading

        ongoingContainer.innerHTML = '';
        for (let i = 0; i < 3; i++) ongoingContainer.innerHTML += skeletonHTML;
    }
}


function showLoading(message) {
    const loader = document.getElementById('loadingScreen');
    if (loader) {
        loader.classList.remove('fade-out');
        const msgEl = document.getElementById('loadingText');
        if (msgEl) msgEl.textContent = message || "Loading...";
    }
}

function hideLoading() {
    const loader = document.getElementById('loadingScreen');
    if (loader) {
        loader.classList.add('fade-out');
        // No need to set display:none with visibility:hidden in CSS, 
        // but can do it for safety after transition
        setTimeout(() => {
            // Optional: loader.style.display = 'none'; 
            // Keeping it in DOM but hidden is fine for this CSS implementation
        }, 500);
    }
}


// 5. Deep Link Handler
function checkDeepLink() {
    const urlParams = new URLSearchParams(window.location.search);
    const eventId = urlParams.get('event');

    if (eventId) {
        console.log("[DeepLink] Link found for event ID:", eventId);
        // Small delay to ensure any initial rendering is complete
        setTimeout(() => {
            if (window.allEventsMap && window.allEventsMap[eventId]) {
                console.log("[DeepLink] Event found in data. Opening modal.");
                openDetailsModal(eventId);
            } else {
                console.warn("[DeepLink] Event ID found in URL but not in loaded event data:", eventId);
                // If event not found, we might want to fetch it individually if the list was paginated (not the case here yet)
            }
        }, 300);
    }
}

// 4. Share Event Logic
window.shareEvent = function (eventId, title) {
    const url = window.location.origin + '?event=' + eventId;
    const shareData = {
        title: 'VFSTR Event: ' + title,
        text: 'Check out this event at VFSTR!',
        url: url
    };

    if (navigator.share) {
        navigator.share(shareData)
            .then(() => console.log('Shared successfully'))
            .catch((err) => console.log('Error sharing:', err));
    } else {
        // Fallback to Clipboard
        navigator.clipboard.writeText(url).then(() => {
            // Simple toast notification
            const toast = document.createElement('div');
            toast.textContent = "Link copied to clipboard!";
            toast.style.position = 'fixed';
            toast.style.bottom = '20px';
            toast.style.left = '50%';
            toast.style.transform = 'translateX(-50%)';
            toast.style.background = '#333';
            toast.style.color = '#fff';
            toast.style.padding = '10px 20px';
            toast.style.borderRadius = '5px';
            toast.style.zIndex = '10000';
            toast.style.transition = 'opacity 0.5s';
            document.body.appendChild(toast);

            setTimeout(() => {
                toast.style.opacity = '0';
                setTimeout(() => toast.remove(), 500);
            }, 2000);
        }).catch(err => {
            console.error('Failed to copy: ', err);
            alert("Could not copy link. URL: " + url);
        });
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
// 3. Helper Functions - Safe Date Formatting
function safeFormatDate(dateString, options) {
    if (!dateString) return 'TBA';
    const date = new Date(dateString);
    return isNaN(date.getTime()) ? 'Invalid Date' : date.toLocaleDateString(undefined, options);
}

function safeFormatTime(dateString, options) {
    if (!dateString) return '';
    const date = new Date(dateString);
    return isNaN(date.getTime()) ? '' : date.toLocaleTimeString(undefined, options);
}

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
        toggleField('fieldFile', config.askFile, 'regFile');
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
        const start = event.startTime ? new Date(event.startTime) : new Date();
        const end = event.endTime ? new Date(event.endTime) : new Date(start.getTime() + 3600000);
        let displayStatus = event.status || 'Upcoming';

        if (event.endTime && now > end) displayStatus = 'Completed';
        else if (event.startTime && now > start) displayStatus = 'Ongoing';

        const imageUrl = getEventImage(event);
        const isPlaceholder = imageUrl.includes('placehold.co') || imageUrl.includes('via.placeholder.com');
        const formattedDate = safeFormatDate(event.startTime, { weekday: 'short', month: 'short', day: 'numeric' });
        const formattedTimeStart = safeFormatTime(event.startTime, { hour: '2-digit', minute: '2-digit' });
        const formattedTimeEnd = safeFormatTime(event.endTime, { hour: '2-digit', minute: '2-digit' });
        const regCount = event.registrationsCount || 0;
        const regLimit = event.registrationLimit || 0;
        const spotsLeft = regLimit > 0 ? (regLimit - regCount) : null;
        const isFull = regLimit > 0 && regCount >= regLimit;

        const getButtonHtml = () => {
            if (displayStatus === 'Completed') return '<button class="btn btn-secondary btn-block" disabled style="opacity:0.7;">Event Completed</button>';
            if (event.displayOptions && event.displayOptions.showRegisterBtn === false) return '';
            const nowTime = new Date();
            const regDeadline = event.registrationDeadline ? new Date(event.registrationDeadline) : new Date(nowTime.getTime() + 86400000);
            if (event.externalLink && event.externalLink.trim() !== '') return `<button onclick="window.open('${event.externalLink}', '_blank')" class="btn btn-primary btn-block">Register Now <i class="fas fa-external-link-alt"></i></button>`;
            if (nowTime > regDeadline) return '<button class="btn btn-secondary btn-block" disabled>Registration Closed</button>';
            if (isFull) return '<button class="btn btn-secondary btn-block" disabled>Registrations Full</button>';
            return `<button onclick="closeDetailsModal(); openRegisterModal('${event.id}', '${event.title.replace(/'/g, "\\'")}')" class="btn btn-primary btn-block">Register Now</button>`;
        };

        const heroHtml = `
            <div class="details-hero ${isPlaceholder ? 'gradient-hero' : ''}">
                ${!isPlaceholder ? `<img src="${imageUrl}" alt="${event.title}">` : ''}
                <div class="hero-overlay"></div>
                <div class="hero-content">
                    ${!isPlaceholder ? `<h1 class="details-title-large">${event.title}</h1><p class="details-subtitle"><i class="fa-solid fa-location-dot"></i> ${event.venue || 'TBA'}</p>` : `<h1 class="details-title-large">${event.title}</h1>`}
                </div>
                <div class="hero-badge-container"><span class="status-badge-lg status-${displayStatus.toLowerCase()}">${displayStatus}</span></div>
            </div>`;

        const bodyHtml = `
            <div class="details-layout">
                <div class="details-main">
                    <div class="details-section">
                        <h3 class="section-title"><i class="fa-solid fa-align-left"></i> About Event</h3>
                        <div class="description-text">${event.description || 'No description available for this event.'}</div>
                    </div>
                    ${event.regInstructions ? `<div class="details-section"><h3 class="section-title"><i class="fa-solid fa-circle-info"></i> Instructions</h3><div class="description-text" style="font-size:0.95rem;">${event.regInstructions}</div></div>` : ''}
                    <div class="details-section">
                         <h3 class="section-title"><i class="fa-solid fa-user-tie"></i> Organizer</h3>
                         <div class="organizer-card">
                             <div class="organizer-row">
                                 <div class="org-avatar">${(event.organizerName || 'V').charAt(0).toUpperCase()}</div>
                                 <div class="info-text"><span>${event.organizerName || 'VFSTR'}</span><small>Faculty: ${event.contact || 'N/A'}</small></div>
                             </div>
                             ${event.studentCoordinator?.name ? `<div class="organizer-row" style="margin-top:1rem; padding-top:1rem; border-top:1px solid #eee;"><div class="org-avatar" style="background:var(--secondary-color)"><i class="fa-solid fa-user-graduate"></i></div><div class="info-text"><span>${event.studentCoordinator.name}</span><small>Coordinator ${event.studentCoordinator.contact ? '| ' + event.studentCoordinator.contact : ''}</small></div></div>` : ''}
                         </div>
                    </div>
                </div>
                <div class="details-sidebar">
                    <div class="info-card">
                        <div class="info-item-row"><div class="info-icon-box"><i class="fa-regular fa-calendar"></i></div><div class="info-text"><label>Date & Time</label><span>${formattedDate}</span><small>${formattedTimeStart} - ${formattedTimeEnd}</small></div></div>
                        <div class="info-item-row"><div class="info-icon-box"><i class="fa-solid fa-location-dot"></i></div><div class="info-text"><label>Venue</label><span>${event.venue || 'TBA'}</span></div></div>
                        <div class="info-item-row"><div class="info-icon-box"><i class="fa-solid fa-users"></i></div><div class="info-text"><label>Eligibility</label><span>${event.collegeYear}</span><small>${event.department} Dept</small></div></div>
                        <div class="info-item-row"><div class="info-icon-box"><i class="fa-solid fa-ticket"></i></div><div class="info-text"><label>Registration</label><span>${event.registrationType}</span><small>${regLimit > 0 ? `${regCount} / ${regLimit} Registered` : 'Open Registration'}</small></div></div>
                    </div>
                    <div class="action-area">
                        ${spotsLeft !== null && !isFull && displayStatus !== 'Completed' ? `<div class="registration-status"><i class="fa-solid fa-fire"></i> Only ${spotsLeft} spots left!</div>` : ''}
                        ${displayStatus === 'Completed' ? `<div class="registration-status closed">Event Ended</div>` : ''}
                        ${!isFull && displayStatus !== 'Completed' ? getButtonHtml() : (isFull ? `<div class="registration-status closed">Registrations Full</div>` : '')}
                    </div>
                </div>
            </div>`;

        content.innerHTML = heroHtml + bodyHtml;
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
    document.getElementById('eventExtLink').value = event.externalLink || ''; // Populate external link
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
// 4. Registration Submission Flow
const registerForm = document.getElementById('registerForm');

window.showPreview = function () {
    if (!registerForm.checkValidity()) {
        registerForm.reportValidity();
        return;
    }

    const eventId = document.getElementById('modalEventId').value;
    const event = window.allEventsMap[eventId];

    // Collect Data for Preview
    const name = document.getElementById('regName').value;
    const id = document.getElementById('regId').value;
    const year = document.getElementById('regYear').value;
    const dept = document.getElementById('regDept').value;
    const contact = document.getElementById('regContact').value;
    const fileInput = document.getElementById('regFile');
    const fileName = fileInput.files.length > 0 ? fileInput.files[0].name : 'No file selected';

    let html = `
        <div style="background: #f8f9fa; padding: 15px; border-radius: 8px; font-size: 0.95rem;">
            <p><strong>Event:</strong> ${event ? event.title : 'Unknown'}</p>
            <hr style="margin: 10px 0; border: 0; border-top: 1px solid #ddd;">
            <p><strong>Name:</strong> ${name}</p>
            <p><strong>Student ID:</strong> ${id}</p>
            <p><strong>Year:</strong> ${year}</p>
    `;

    if (dept) html += `<p><strong>Department:</strong> ${dept}</p>`;
    if (contact) html += `<p><strong>Contact:</strong> ${contact}</p>`;
    if (fileInput.offsetParent !== null) { // Check if visible
        html += `<p><strong>Document:</strong> ${fileName}</p>`;
    }

    // Team Members
    const memberEntries = document.querySelectorAll('.team-member-entry');
    if (memberEntries.length > 0) {
        html += `<hr style="margin: 10px 0; border: 0; border-top: 1px solid #ddd;"><strong>Team Members:</strong><ul style="padding-left: 20px; margin-top: 5px;">`;
        memberEntries.forEach(entry => {
            const mName = entry.querySelector('.member-name').value;
            const mId = entry.querySelector('.member-id').value;
            if (mName && mId) {
                html += `<li>${mName} (${mId})</li>`;
            }
        });
        html += `</ul>`;
    }

    html += `</div>`;

    document.getElementById('previewData').innerHTML = html;

    // Switch Modals
    document.getElementById('registerModal').classList.add('hidden');
    document.getElementById('previewModal').classList.remove('hidden');
}

window.closePreviewModal = function () {
    document.getElementById('previewModal').classList.add('hidden');
    document.getElementById('registerModal').classList.remove('hidden');
}

window.submitRegistration = function () {
    const eventId = document.getElementById('modalEventId').value;
    showLoading("Registering...");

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

    // Handle File Upload (Mock implementation)
    const fileInput = document.getElementById('regFile');
    if (fileInput.files.length > 0) {
        if (fileInput.files[0].size > 10 * 1024 * 1024) {
            alert("File size exceeds 10MB limit.");
            hideLoading();
            return;
        }
        regData.fileName = fileInput.files[0].name;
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
                // Success Handling
                hideLoading();
                document.getElementById('previewModal').classList.add('hidden');
                document.getElementById('successModal').classList.remove('hidden');

                // Clear Form
                registerForm.reset();
                document.getElementById('teamMembersList').innerHTML = ''; // Clear members

                // Refresh Events
                loadEvents();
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
}

window.closeSuccessModal = function () {
    document.getElementById('successModal').classList.add('hidden');
}
