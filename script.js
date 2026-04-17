// simple auth system (mocked backend)
// (kept for reference or offline use; real authentication goes through the Express API)
const usersDB = {
    alice: { password: 'alice123', data: 'Alice\'s private dashboard info' },
    bob: { password: 'bob123', data: 'Bob\'s analytics and settings' }
};

// When running via VS Code Live Server, the frontend origin differs from the
// backend. Auto-detect a working backend origin and route all /api/* calls there.
async function resolveApiBase() {
    const cached = sessionStorage.getItem('apiBase');
    if (cached) return cached;

    const candidates = [
        // Works when the frontend is served by the backend (same origin)
        window.location.origin,
        // Common backend ports (backend auto-increments if busy)
        'http://localhost:3000',
        'http://localhost:3001',
        'http://localhost:3002',
        'http://localhost:3003',
        'http://127.0.0.1:3000',
        'http://127.0.0.1:3001',
        'http://127.0.0.1:3002',
        'http://127.0.0.1:3003'
    ];

    async function canReach(base) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 800);
        try {
            const r = await fetch(base + '/api/health', { signal: controller.signal });
            return r.ok;
        } catch {
            return false;
        } finally {
            clearTimeout(timer);
        }
    }

    for (const base of candidates) {
        if (!/^https?:\/\//i.test(base)) continue;
        if (await canReach(base)) {
            sessionStorage.setItem('apiBase', base);
            return base;
        }
    }

    return '';
}

function isFileProtocol() {
    return window.location.protocol === 'file:';
}

function sameOriginPath(pathname) {
    return `${window.location.origin}${pathname}`;
}

async function canFetch(url, timeoutMs = 2500) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const resp = await fetch(url, {
            method: 'GET',
            cache: 'no-store',
            signal: controller.signal
        });
        return resp.ok;
    } catch {
        return false;
    } finally {
        clearTimeout(timer);
    }
}

async function apiFetch(path, options) {
    const base = await resolveApiBase();
    const url = base ? (base + path) : path;
    return fetch(url, options);
}

async function loginUser(username, password) {
    try {
        const resp = await apiFetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });
        if (resp.ok) {
            sessionStorage.setItem('currentUser', username);
            return true;
        }
    } catch (e) {
        console.error('login error', e);
    }
    return false;
}

function getJsonSafe(resp) {
    return resp.json().catch(() => ({}));
}

// Format date/time in Indian format (DD/MM/YYYY HH:MM:SS)
function formatDateIndian(date) {
    const d = new Date(date);
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    const seconds = String(d.getSeconds()).padStart(2, '0');
    return `${day}/${month}/${year} ${hours}:${minutes}:${seconds}`;
}

// Format date only in Indian format (DD/MM/YYYY)
function formatDateOnlyIndian(date) {
    const d = new Date(date);
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
}

function ensureToastContainer() {
    let el = document.getElementById('toast-container');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'toast-container';
    el.className = 'toast-container';
    document.body.appendChild(el);
    return el;
}

function showToast(message, type = 'info', timeoutMs = 2500) {
    const text = String(message ?? '').trim();
    if (!text) return;
    const container = ensureToastContainer();
    const t = document.createElement('div');
    t.className = `toast toast-${type}`;
    t.textContent = text;
    container.appendChild(t);
    window.setTimeout(() => {
        t.remove();
        if (!container.childElementCount) container.remove();
    }, timeoutMs);
}

function setButtonBusy(buttonEl, busy, busyText) {
    if (!buttonEl) return;
    if (busy) {
        if (!buttonEl.dataset.originalText) {
            buttonEl.dataset.originalText = buttonEl.textContent || '';
        }
        buttonEl.disabled = true;
        buttonEl.classList.add('button-busy');
        if (busyText) buttonEl.textContent = busyText;
    } else {
        buttonEl.disabled = false;
        buttonEl.classList.remove('button-busy');
        if (buttonEl.dataset.originalText) {
            buttonEl.textContent = buttonEl.dataset.originalText;
        }
    }
}

function validateUsernameValue(raw) {
    const u = String(raw ?? '').trim();
    if (!u) return 'Username is required';
    if (u.length < 3) return 'Username must be at least 3 characters';
    if (u.length > 50) return 'Username is too long';
    return null;
}

function validatePasswordValue(raw) {
    const p = String(raw ?? '');
    if (!p) return 'Password is required';
    if (p.length < 6) return 'Password must be at least 6 characters';
    return null;
}

function setInputValidity(inputEl, valid) {
    if (!inputEl) return;
    inputEl.classList.toggle('input-invalid', valid === false);
    inputEl.classList.toggle('input-valid', valid === true);
}

function bindPasswordToggle(passwordInput, toggleButton) {
    if (!passwordInput || !toggleButton) return;
    const render = () => {
        toggleButton.textContent = passwordInput.type === 'text' ? 'Hide' : 'Show';
    };
    render();
    toggleButton.addEventListener('click', () => {
        passwordInput.type = passwordInput.type === 'password' ? 'text' : 'password';
        render();
        passwordInput.focus();
    });
}

function bindCapsLockWarning(passwordInput, warningEl) {
    if (!passwordInput || !warningEl) return;
    const update = (e) => {
        const on = !!(e?.getModifierState && e.getModifierState('CapsLock'));
        warningEl.classList.toggle('hidden', !on);
    };
    passwordInput.addEventListener('keydown', update);
    passwordInput.addEventListener('keyup', update);
    passwordInput.addEventListener('focus', (e) => update(e));
    passwordInput.addEventListener('blur', () => warningEl.classList.add('hidden'));
}

function scorePasswordStrength(password) {
    const p = String(password ?? '');
    if (!p) return { score: 0, label: '' };
    let score = 0;
    if (p.length >= 6) score += 1;
    if (p.length >= 10) score += 1;
    if (/[0-9]/.test(p)) score += 1;
    if (/[A-Z]/.test(p)) score += 1;
    if (/[^A-Za-z0-9]/.test(p)) score += 1;
    // compress to 0..4
    score = Math.min(4, Math.max(0, score));
    const labels = ['', 'Weak', 'Fair', 'Good', 'Strong'];
    return { score, label: labels[score] };
}

function logoutUser() {
    sessionStorage.removeItem('currentUser');
    window.location.href = 'login.html';
}

function getCurrentUser() {
    return sessionStorage.getItem('currentUser');
}

function requireAuth() {
    if (!getCurrentUser()) {
        window.location.href = 'login.html';
    }
}

// DOM Elements
const video = document.getElementById('video');
const canvas = document.getElementById('canvas');
const emotionName = document.getElementById('emotion-name');
const emotionConfidence = document.getElementById('emotion-confidence');
const emotionsList = document.getElementById('emotions-list');
const faceCount = document.getElementById('face-count');
const toggleBtn = document.getElementById('toggle-btn');
const loadingIndicator = document.getElementById('loading-indicator');
const modelStatusEl = document.getElementById('model-status');
const cameraStatusEl = document.getElementById('camera-status');
const cameraContainerEl = document.querySelector('.camera-container');
const emotionMainEl = document.querySelector('.emotion-main');

let isVideoRunning = false;
let detectingInterval = null;
let ctx = null;

let lastPrimaryEmotion = null;
let isStopping = false; // Flag to prevent UI updates during camera stop

function setStatusChip(el, text, mode) {
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('status-loading', mode === 'loading');
    el.classList.toggle('status-on', mode === 'on');
    el.classList.toggle('status-error', mode === 'error');
}

function pulseElement(el, className = 'pulse', ms = 230) {
    if (!el) return;
    el.classList.remove(className);
    // force reflow so animation restarts
    void el.offsetWidth;
    el.classList.add(className);
    window.setTimeout(() => el.classList.remove(className), ms);
}

// Session tracking for "active time" on detection page
let detectionSessionId = null;
let detectionSessionStartedAt = 0;

// Dashboard auto-refresh timer
let dashboardRefreshTimer = null;

// Emotion mapping with emoji and colors
const emotionMap = {
    neutral: { emoji: '😐', color: '#a0aec0' },
    happy: { emoji: '😊', color: '#90ee90' },
    sad: { emoji: '😢', color: '#87ceeb' },
    angry: { emoji: '😠', color: '#ff6b6b' },
    fearful: { emoji: '😨', color: '#daa520' },
    disgusted: { emoji: '🤢', color: '#98d8c8' },
    surprised: { emoji: '😲', color: '#ffd700' }
};

// graph setup
const graphCanvas = document.getElementById('emotion-graph');
let graphCtx = null;
const historyLength = 50;
const emotionHistory = {};
Object.keys(emotionMap).forEach(e => emotionHistory[e] = Array(historyLength).fill(0));

function resizeGraph() {
    if (!graphCanvas) return;
    graphCanvas.width = graphCanvas.clientWidth;
    graphCanvas.height = 150;
}

function drawGraph() {
    if (!graphCtx) return;
    graphCtx.clearRect(0, 0, graphCanvas.width, graphCanvas.height);
    const w = graphCanvas.width;
    const h = graphCanvas.height;
    Object.entries(emotionHistory).forEach(([emotion, hist]) => {
        graphCtx.strokeStyle = emotionMap[emotion].color;
        graphCtx.lineWidth = 2;
        graphCtx.beginPath();
        hist.forEach((val, i) => {
            const x = (i / (historyLength - 1)) * w;
            const y = h - val * h;
            if (i === 0) graphCtx.moveTo(x, y);
            else graphCtx.lineTo(x, y);
        });
        graphCtx.stroke();
    });
}


// Initialize emotions grid
function initEmotionsGrid() {
    emotionsList.innerHTML = '';
    Object.keys(emotionMap).forEach(emotion => {
        const div = document.createElement('div');
        div.className = 'emotion-item';
        div.id = `emotion-${emotion}`;
        div.innerHTML = `
            <div class="indicator"></div>
            <div class="emotion-name">${emotionMap[emotion].emoji}</div>
        `;
        emotionsList.appendChild(div);
    });
}

async function ensureFaceApiLibrary() {
    if (window.faceapi) return;
    const sources = [
        sameOriginPath('/vendor/face-api/face-api.min.js'),
        sameOriginPath('/node_modules/@vladmandic/face-api/dist/face-api.min.js'),
        'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@latest/dist/face-api.min.js'
    ];

    for (const src of sources) {
        const existingScript = document.querySelector(`script[src="${src}"]`);
        if (existingScript) {
            if (window.faceapi) return;
            try {
                await new Promise((resolve, reject) => {
                    const checkLoaded = () => {
                        if (window.faceapi) {
                            resolve();
                        } else {
                            setTimeout(checkLoaded, 100);
                        }
                    };
                    existingScript.addEventListener('load', () => resolve(), { once: true });
                    existingScript.addEventListener('error', () => reject(new Error(`Failed to load face-api script from ${src}`)), { once: true });
                    checkLoaded();
                });
                if (window.faceapi) return;
            } catch (error) {
                console.warn(error);
            }
        }

        try {
            await new Promise((resolve, reject) => {
                const scriptEl = document.createElement('script');
                scriptEl.src = src;
                scriptEl.async = true;
                scriptEl.crossOrigin = 'anonymous';
                scriptEl.onload = () => resolve();
                scriptEl.onerror = () => reject(new Error(`Failed to load face-api script from ${src}`));
                document.head.appendChild(scriptEl);
            });
            if (window.faceapi) return;
        } catch (error) {
            console.warn(error);
        }
    }

    throw new Error('The face-api library could not be loaded. Start the app from the local server and make sure you have internet access or local face-api assets.');
}

// Load face-api models
async function loadModels() {
    if (!window.faceapi) {
        throw new Error('faceapi library is not available. Check that face-api.js loaded successfully.');
    }
    const MODEL_URLS = [
        sameOriginPath('/vendor/face-api-models'),
        sameOriginPath('/models'),
        sameOriginPath('/node_modules/@vladmandic/face-api/model'),
        'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@latest/model/',
        'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@latest/model'
    ];

    try {
        if (loadingIndicator) loadingIndicator.style.display = 'block';
        setStatusChip(modelStatusEl, 'Models: Loading', 'loading');

        let loadedUrl = null;
        let lastError = null;

        for (const url of MODEL_URLS) {
            try {
                const manifestUrl = `${url.replace(/\/$/, '')}/tiny_face_detector_model-weights_manifest.json`;
                const available = await canFetch(manifestUrl);
                if (!available) {
                    console.warn('Model manifest not reachable:', manifestUrl);
                    continue;
                }
                console.log('Attempting to load models from:', url);
                await Promise.all([
                    faceapi.nets.tinyFaceDetector.loadFromUri(url),
                    faceapi.nets.faceLandmark68Net.loadFromUri(url),
                    faceapi.nets.faceExpressionNet.loadFromUri(url)
                ]);
                loadedUrl = url;
                break;
            } catch (error) {
                lastError = error;
                console.warn('Failed to load models from:', url, error);
            }
        }

        if (!loadedUrl) {
            // Try one more time with a delay, in case of temporary network issues
            console.log('Retrying model load after 2 seconds...');
            setStatusChip(modelStatusEl, 'Models: Retrying', 'loading');
            await new Promise(resolve => setTimeout(resolve, 2000));
            
            for (const url of MODEL_URLS) {
                try {
                    const manifestUrl = `${url.replace(/\/$/, '')}/tiny_face_detector_model-weights_manifest.json`;
                    const available = await canFetch(manifestUrl);
                    if (!available) {
                        console.warn('Retry manifest not reachable:', manifestUrl);
                        continue;
                    }
                    console.log('Retry: Attempting to load models from:', url);
                    await Promise.all([
                        faceapi.nets.tinyFaceDetector.loadFromUri(url),
                        faceapi.nets.faceLandmark68Net.loadFromUri(url),
                        faceapi.nets.faceExpressionNet.loadFromUri(url)
                    ]);
                    loadedUrl = url;
                    break;
                } catch (error) {
                    lastError = error;
                    console.warn('Retry failed for:', url, error);
                }
            }
        }

        if (!loadedUrl) {
            throw lastError || new Error('Face API models could not be loaded. Run the app from http://localhost and make sure either internet access works or local model files exist in /models.');
        }

        await faceapi.nets.ssdMobilenetv1.loadFromUri(loadedUrl).catch(error => {
            console.warn('SSD Mobilenet fallback model failed to load:', error);
        });

        console.log('Primary models loaded successfully from:', loadedUrl);
        if (loadingIndicator) loadingIndicator.style.display = 'none';
        toggleBtn.disabled = false;
        setStatusChip(modelStatusEl, 'Models: Ready', 'on');
    } catch (error) {
        console.error('Error loading models:', error);
        const errorMessage = error.message || 'Failed to load emotion detection models. Please check your internet connection and refresh the page.';
        if (loadingIndicator) loadingIndicator.textContent = errorMessage;
        setStatusChip(modelStatusEl, 'Models: Error', 'error');
        toggleBtn.disabled = true;
        throw error; // Re-throw so initialization can handle it
    }
}

// Start webcam
async function startWebcam() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        const message = 'Camera is not supported by this browser. Please use Chrome, Edge, or Firefox on a secure connection (localhost or HTTPS).';
        console.error(message);
        if (loadingIndicator) loadingIndicator.textContent = message;
        setStatusChip(cameraStatusEl, 'Camera: Unsupported', 'error');
        return false;
    }

    // Check if we're on a secure context
    if (!window.isSecureContext && !window.location.hostname.includes('localhost') && !window.location.hostname.includes('127.0.0.1')) {
        const message = 'Camera access requires a secure connection. Please access this page via localhost or HTTPS.';
        console.error(message);
        alert(message);
        if (loadingIndicator) loadingIndicator.textContent = message;
        setStatusChip(cameraStatusEl, 'Camera: Insecure', 'error');
        return false;
    }

    try {
        isStopping = false; // Allow detections to start
        detectionSessionId = (globalThis.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now());
        detectionSessionStartedAt = Date.now();
        if (loadingIndicator) {
            loadingIndicator.style.display = 'block';
            loadingIndicator.textContent = 'Starting camera...';
        }
        const stream = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 800 }, height: { ideal: 600 } },
            audio: false
        });
        video.srcObject = stream;
        if (cameraContainerEl) cameraContainerEl.classList.add('camera-on');
        setStatusChip(cameraStatusEl, 'Camera: On', 'on');
        
        // Setup canvas
        ctx = canvas.getContext('2d');

        const initializeDetection = () => {
            if (video.videoWidth && video.videoHeight) {
                canvas.width = video.videoWidth;
                canvas.height = video.videoHeight;
                if (loadingIndicator) loadingIndicator.style.display = 'none';
                startDetection();
            }
        };

        video.onloadedmetadata = initializeDetection;
        await video.play().catch(() => {});
        isVideoRunning = true;
        if (video.readyState >= 1) {
            initializeDetection();
        }
        return true;
    } catch (error) {
        console.error('Error accessing webcam:', error);
        let message = 'Could not access webcam. ';
        if (error.name === 'NotAllowedError') {
            message += 'Camera permission denied. Please allow camera access in your browser and refresh the page.';
        } else if (error.name === 'NotFoundError') {
            message += 'No camera found. Please connect a camera and try again.';
        } else if (error.name === 'NotReadableError') {
            message += 'Camera is already in use by another application.';
        } else {
            message += 'Please check permissions and use a secure connection (localhost or HTTPS).';
        }
        alert(message);
        if (loadingIndicator) loadingIndicator.textContent = message;
        isVideoRunning = false;
        if (cameraContainerEl) cameraContainerEl.classList.remove('camera-on');
        setStatusChip(cameraStatusEl, 'Camera: Off', null);
        return false;
    }
}

// Stop webcam
function stopWebcam() {
    isStopping = true; // Prevent any pending detections from updating UI
    if (video.srcObject) {
        video.srcObject.getTracks().forEach(track => track.stop());
    }
    isVideoRunning = false;
    if (cameraContainerEl) cameraContainerEl.classList.remove('camera-on');
    setStatusChip(cameraStatusEl, 'Camera: Off', null);
    detectionSessionId = null;
    detectionSessionStartedAt = 0;
    if (detectingInterval) clearInterval(detectingInterval);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    emotionName.textContent = '--';
    emotionConfidence.textContent = '0%';
    lastPrimaryEmotion = null;
    faceCount.textContent = 'Faces Detected: 0';
    initEmotionsGrid();
    // reset graph history
    Object.keys(emotionHistory).forEach(e => {
        emotionHistory[e] = Array(historyLength).fill(0);
    });
    drawGraph();
    // Allow new detections to start again after a brief delay
    setTimeout(() => { isStopping = false; }, 200);
}

// Detect emotions
async function detectEmotions() {
    if (!isVideoRunning || isStopping) return;

    console.log('Detecting emotions...');

    // helper: save last emotion for user
    function saveDetection(emotion) {
        const user = getCurrentUser();
        if (!user) return;
        const key = `logs_${user}`;
        const arr = JSON.parse(localStorage.getItem(key) || '[]');
        arr.push({ time: Date.now(), emotion });
        // keep only last 50
        if (arr.length > 50) arr.shift();
        localStorage.setItem(key, JSON.stringify(arr));
    }

    try {
        const tinyOptions = new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.2 });
        let detections = await faceapi
            .detectAllFaces(video, tinyOptions)
            .withFaceLandmarks()
            .withFaceExpressions();

        if (detections.length === 0 && faceapi.nets.ssdMobilenetv1.isLoaded) {
            console.log('No face detected with TinyFaceDetector, trying SSD Mobilenet fallback');
            detections = await faceapi
                .detectAllFaces(video, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.3 }))
                .withFaceLandmarks()
                .withFaceExpressions();
        }

        // Clear canvas
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // Update face count
        faceCount.textContent = `Faces Detected: ${detections.length}`;

        if (detections.length > 0) {
            // Focus on the first face
            const detection = detections[0];
            const expressions = detection.expressions;

            // Normalize expressions to ensure they sum to 1 (proper probabilities)
            const total = Object.values(expressions).reduce((sum, val) => sum + val, 0);
            if (total > 0) {
                Object.keys(expressions).forEach(key => {
                    expressions[key] /= total;
                });
            }

            // Find dominant emotion with minimum confidence threshold
            let maxEmotion = 'neutral';
            let maxValue = 0;
            const minConfidenceThreshold = 0.1; // Lowered to detect more emotions
            
            Object.entries(expressions).forEach(([emotion, value]) => {
                if (value > maxValue) {
                    maxValue = value;
                    maxEmotion = emotion;
                }
            });

            // Only display emotion if it has sufficient confidence, otherwise show neutral
            if (maxValue < minConfidenceThreshold) {
                maxEmotion = 'neutral';
                maxValue = maxValue; // Use the actual max value instead of neutral's raw value
            }

            // Update main emotion display
            emotionName.textContent = maxEmotion.toUpperCase();
            emotionConfidence.textContent = (maxValue * 100).toFixed(1) + '%';
            if (lastPrimaryEmotion !== maxEmotion) {
                lastPrimaryEmotion = maxEmotion;
                pulseElement(emotionMainEl);
            }
            // record to per-user local history
            saveDetection(maxEmotion);
            // also send to backend
            const elapsedMs = detectionSessionStartedAt ? (Date.now() - detectionSessionStartedAt) : 0;
            apiFetch('/api/logs', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    user: getCurrentUser(),
                    emotion: maxEmotion,
                    sessionId: detectionSessionId,
                    elapsedMs
                })
            }).catch(console.error);

            // Update all emotions
            Object.entries(expressions).forEach(([emotion, confidence]) => {
                const emotionItem = document.getElementById(`emotion-${emotion}`);
                if (emotionItem) {
                    const pct = (confidence * 100).toFixed(1);
                    const indicator = emotionItem.querySelector('.indicator');
                    if (indicator) {
                        indicator.style.width = pct + '%';
                        indicator.style.background = emotionMap[emotion].color;
                    }
                    if (emotion === maxEmotion) {
                        emotionItem.classList.add('active');
                    } else {
                        emotionItem.classList.remove('active');
                    }
                }
                // update history for graph
                if (emotionHistory[emotion]) {
                    emotionHistory[emotion].push(confidence);
                    if (emotionHistory[emotion].length > historyLength) {
                        emotionHistory[emotion].shift();
                    }
                }
            });
            // redraw graph after updating history
            drawGraph();

            // Draw face box and label if bounding box exists
            const box = detection.detection?.box;
            if (box) {
                ctx.strokeStyle = emotionMap[maxEmotion].color;
                ctx.lineWidth = 3;
                ctx.strokeRect(box.x, box.y, box.width, box.height);
                const label = `${emotionMap[maxEmotion].emoji} ${maxEmotion.toUpperCase()} (${(maxValue * 100).toFixed(1)}%)`;
                ctx.fillStyle = emotionMap[maxEmotion].color;
                ctx.font = 'bold 18px Arial';
                ctx.fillText(label, box.x, Math.max(20, box.y - 10));
            }
        } else {
            emotionName.textContent = '--';
            emotionConfidence.textContent = '0%';
            lastPrimaryEmotion = null;
            initEmotionsGrid();
        }
    } catch (error) {
        console.error('Detection error:', error);
    }
}

// Start continuous detection
function startDetection() {
    if (detectingInterval) clearInterval(detectingInterval);
    
    // Check if models are loaded
    if (!faceapi.nets.tinyFaceDetector.isLoaded || !faceapi.nets.faceLandmark68Net.isLoaded || !faceapi.nets.faceExpressionNet.isLoaded) {
        console.error('Models not loaded yet');
        return;
    }
    
    detectingInterval = setInterval(detectEmotions, 100);
}

// Toggle button handler (only exists on detection page)
if (toggleBtn) {
    toggleBtn.addEventListener('click', async () => {
        if (isVideoRunning) {
            stopWebcam();
            toggleBtn.textContent = 'Start Camera';
            toggleBtn.classList.remove('active');
        } else {
            toggleBtn.disabled = true;
            toggleBtn.textContent = 'Starting...';
            toggleBtn.classList.add('active');
            const started = await startWebcam();
            if (started) {
                toggleBtn.textContent = 'Stop Camera';
            } else {
                toggleBtn.textContent = 'Start Camera';
                toggleBtn.classList.remove('active');
            }
            toggleBtn.disabled = false;
        }
    });
}

// Initialize on page load (handles login, dashboard and detection pages)
window.addEventListener('load', async () => {
    if (isFileProtocol()) {
        const message = 'This project must be opened through the local server, not as a file. Use http://localhost:3000/login.html after starting npm.';
        console.error(message);
        const loginErrorEl = document.getElementById('login-error');
        if (loginErrorEl) loginErrorEl.textContent = message;
        if (loadingIndicator) {
            loadingIndicator.style.display = 'block';
            loadingIndicator.textContent = message;
        }
    }

    // handle login page
    const loginForm = document.getElementById('login-form');
    if (loginForm) {
        // if already authenticated, move to dashboard
        if (getCurrentUser()) {
            window.location.href = 'dashboard.html';
            return;
        }

        const userInput = document.getElementById('username');
        const passInput = document.getElementById('password');
        const loginHelper = document.getElementById('login-helper');
        const loginError = document.getElementById('login-error');
        const submitBtn = document.getElementById('login-submit') || loginForm.querySelector('button[type="submit"]');
        bindPasswordToggle(passInput, document.getElementById('login-toggle-password'));
        bindCapsLockWarning(passInput, document.getElementById('login-caps'));

        function renderLoginValidity() {
            const uErr = validateUsernameValue(userInput?.value);
            const pErr = validatePasswordValue(passInput?.value);

            setInputValidity(userInput, !uErr);
            setInputValidity(passInput, !pErr);

            if (loginHelper) {
                loginHelper.textContent = uErr || pErr || '';
            }
            const ok = !uErr && !pErr;
            if (submitBtn) submitBtn.disabled = !ok;
            return ok;
        }

        renderLoginValidity();
        userInput?.addEventListener('input', renderLoginValidity);
        passInput?.addEventListener('input', renderLoginValidity);
        // Some browsers fill fields after onload; re-check shortly after.
        setTimeout(renderLoginValidity, 150);

        loginForm.addEventListener('submit', async e => {
            e.preventDefault();
            if (!renderLoginValidity()) return;

            const user = userInput.value.trim();
            const pass = passInput.value;
            if (loginError) loginError.textContent = '';

            setButtonBusy(submitBtn, true, 'Logging in...');
            try {
                const ok = await loginUser(user, pass);
                if (ok) {
                    showToast('Signed in', 'success');
                    window.location.href = 'dashboard.html';
                } else {
                    if (loginError) loginError.textContent = 'Invalid username or password';
                    showToast('Login failed', 'error');
                }
            } finally {
                setButtonBusy(submitBtn, false);
                renderLoginValidity();
            }
        });
        return; // nothing else to do on login page
    }

    // handle register/forgot/reset pages first (no auth required)
    const registerForm = document.getElementById('register-form');
    if (registerForm) {
        const userInput = document.getElementById('reg-username');
        const passInput = document.getElementById('reg-password');
        const dataInput = document.getElementById('reg-data');
        const helper = document.getElementById('reg-helper');
        const strengthText = document.getElementById('reg-strength-text');
        const strengthBar = document.getElementById('reg-strength-bar');
        const msg = document.getElementById('reg-message');
        const submitBtn = document.getElementById('register-submit') || registerForm.querySelector('button[type="submit"]');

        bindPasswordToggle(passInput, document.getElementById('reg-toggle-password'));

        function renderRegisterValidity() {
            const uErr = validateUsernameValue(userInput?.value);
            const pErr = validatePasswordValue(passInput?.value);
            setInputValidity(userInput, !uErr);
            setInputValidity(passInput, !pErr);

            if (helper) helper.textContent = uErr || pErr || '';

            const { score, label } = scorePasswordStrength(passInput?.value);
            if (strengthText) {
                strengthText.textContent = label ? `Password strength: ${label}` : '';
            }
            if (strengthBar) {
                const widths = [0, 25, 50, 75, 100];
                strengthBar.style.width = `${widths[score] ?? 0}%`;
            }

            const ok = !uErr && !pErr;
            if (submitBtn) submitBtn.disabled = !ok;
            return ok;
        }

        renderRegisterValidity();
        userInput?.addEventListener('input', renderRegisterValidity);
        passInput?.addEventListener('input', renderRegisterValidity);
        setTimeout(renderRegisterValidity, 150);

        registerForm.addEventListener('submit', async e => {
            e.preventDefault();
            if (!renderRegisterValidity()) return;

            const u = userInput.value.trim();
            const p = passInput.value;
            const d = dataInput?.value ?? '';
            if (msg) {
                msg.textContent = '';
                msg.className = '';
            }

            setButtonBusy(submitBtn, true, 'Creating...');
            try {
                const res = await apiFetch('/api/register', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username: u, password: p, data: d })
                });

                if (msg) msg.className = '';
                if (res.ok) {
                    if (msg) {
                        msg.textContent = 'Account created! Redirecting to login...';
                        msg.classList.add('message-success');
                    }
                    showToast('Account created', 'success');
                    setTimeout(() => window.location.href = 'login.html', 2000);
                } else {
                    const err = await getJsonSafe(res);
                    if (msg) {
                        msg.textContent = err.message || 'Error';
                        msg.classList.add('error');
                    }
                    showToast(err.message || 'Registration failed', 'error');
                }
            } catch {
                if (msg) {
                    msg.textContent = 'Network error. Is the server running?';
                    msg.classList.add('error');
                }
                showToast('Network error', 'error');
            } finally {
                setButtonBusy(submitBtn, false);
                renderRegisterValidity();
            }
        });
        return;
    }
    const forgotForm = document.getElementById('forgot-form');
    if (forgotForm) {
        const codePanel = document.getElementById('reset-code-panel');
        const codeInput = document.getElementById('generated-code');
        const toggleBtn = document.getElementById('toggle-code-visibility');
        const copyBtn = document.getElementById('copy-code');
        const continueBtn = document.getElementById('continue-to-reset');

        function showPanel(code) {
            if (codeInput) codeInput.value = code || '';
            if (codePanel) codePanel.classList.remove('hidden');
            if (toggleBtn) toggleBtn.textContent = (codeInput && codeInput.type === 'text') ? 'Hide' : 'Show';
        }

        // If a code was generated earlier, keep it visible (masked) on refresh.
        const savedUser = sessionStorage.getItem('resetUsername');
        const savedCode = sessionStorage.getItem('resetCode');
        if (savedUser && document.getElementById('forgot-username')) {
            document.getElementById('forgot-username').value = savedUser;
        }
        if (savedCode) showPanel(savedCode);

        if (toggleBtn && codeInput) {
            toggleBtn.addEventListener('click', () => {
                codeInput.type = codeInput.type === 'password' ? 'text' : 'password';
                toggleBtn.textContent = codeInput.type === 'text' ? 'Hide' : 'Show';
            });
        }

        if (copyBtn && codeInput) {
            copyBtn.addEventListener('click', async () => {
                const code = codeInput.value || '';
                if (!code) return;
                try {
                    await navigator.clipboard.writeText(code);
                    showToast('Code copied', 'success');
                } catch {
                    codeInput.type = 'text';
                    codeInput.focus();
                    codeInput.select();
                    document.execCommand('copy');
                    codeInput.type = 'password';
                    showToast('Code copied', 'success');
                }
            });
        }

        if (continueBtn) {
            continueBtn.addEventListener('click', () => {
                window.location.href = 'reset.html';
            });
        }

        forgotForm.addEventListener('submit', async e => {
            e.preventDefault();
            const u = document.getElementById('forgot-username').value.trim();
            const submitBtn = forgotForm.querySelector('button[type="submit"]');
            setButtonBusy(submitBtn, true, 'Sending...');
            try {
                const res = await apiFetch('/api/reset-request', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username: u })
                });
                const msg = document.getElementById('forgot-message');
                msg.className = '';
                if (res.ok) {
                    const data = await res.json();
                    // Store for a smoother reset flow (no querystring)
                    sessionStorage.setItem('resetUsername', u);
                    sessionStorage.setItem('resetCode', data.code);

                    showPanel(data.code);
                    msg.textContent = 'Reset code generated. Use the secure panel below.';
                    msg.classList.add('message-success');
                    showToast('Reset code generated', 'success');
                } else {
                    const err = await getJsonSafe(res);
                    msg.textContent = err.message || 'Error';
                    msg.classList.add('error');
                    showToast(err.message || 'Request failed', 'error');
                }
            } catch {
                const msg = document.getElementById('forgot-message');
                msg.className = '';
                msg.textContent = 'Network error. Is the server running?';
                msg.classList.add('error');
                showToast('Network error', 'error');
            } finally {
                setButtonBusy(submitBtn, false);
            }
        });
        return;
    }
    const resetForm = document.getElementById('reset-form');
    if (resetForm) {
        const submitBtn = document.getElementById('reset-submit') || resetForm.querySelector('button[type="submit"]');
        const helper = document.getElementById('reset-helper');
        const msg = document.getElementById('reset-message');

        const passwordInput = document.getElementById('reset-password');
        const codeInput = document.getElementById('reset-code');
        bindPasswordToggle(codeInput, document.getElementById('reset-toggle-code'));
        bindPasswordToggle(passwordInput, document.getElementById('reset-toggle-password'));
        bindCapsLockWarning(passwordInput, document.getElementById('reset-caps'));

        // Auto-fill from Forgot Password page
        const savedUser = sessionStorage.getItem('resetUsername');
        const savedCode = sessionStorage.getItem('resetCode');
        const userInput = document.getElementById('reset-username');
        if (savedUser && userInput && !userInput.value) userInput.value = savedUser;
        if (savedCode && codeInput && !codeInput.value) codeInput.value = savedCode;

        function renderResetValidity() {
            const uErr = validateUsernameValue(userInput?.value);
            const codeErr = String(codeInput?.value ?? '').trim() ? null : 'Reset code is required';
            const pErr = validatePasswordValue(passwordInput?.value);

            setInputValidity(userInput, !uErr);
            setInputValidity(codeInput, !codeErr);
            setInputValidity(passwordInput, !pErr);

            if (helper) helper.textContent = uErr || codeErr || pErr || '';
            const ok = !uErr && !codeErr && !pErr;
            if (submitBtn) submitBtn.disabled = !ok;
            return ok;
        }
        renderResetValidity();
        userInput?.addEventListener('input', renderResetValidity);
        codeInput?.addEventListener('input', renderResetValidity);
        passwordInput?.addEventListener('input', renderResetValidity);
        setTimeout(renderResetValidity, 150);

        resetForm.addEventListener('submit', async e => {
            e.preventDefault();
            if (!renderResetValidity()) return;
            const u = document.getElementById('reset-username').value.trim();
            const code = document.getElementById('reset-code').value.trim();
            const np = document.getElementById('reset-password').value;
            if (msg) {
                msg.textContent = '';
                msg.className = '';
            }

            setButtonBusy(submitBtn, true, 'Changing...');
            try {
                const res = await apiFetch('/api/reset-password', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username: u, code, newPassword: np })
                });
                if (msg) msg.className = '';
                if (res.ok) {
                    sessionStorage.removeItem('resetUsername');
                    sessionStorage.removeItem('resetCode');
                    if (msg) {
                        msg.textContent = 'Password changed. Redirecting to login...';
                        msg.classList.add('message-success');
                    }
                    showToast('Password updated', 'success');
                    setTimeout(() => window.location.href = 'login.html', 2000);
                } else {
                    const err = await getJsonSafe(res);
                    if (msg) {
                        msg.textContent = err.message || 'Error';
                        msg.classList.add('error');
                    }
                    showToast(err.message || 'Reset failed', 'error');
                }
            } catch {
                if (msg) {
                    msg.textContent = 'Network error. Is the server running?';
                    msg.classList.add('error');
                }
                showToast('Network error', 'error');
            } finally {
                setButtonBusy(submitBtn, false);
                renderResetValidity();
            }
        });
        return;
    }

    // pages beyond login require authentication
    requireAuth();

    // add logout button if present
    const logoutBtn = document.getElementById('logout-btn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', logoutUser);
    }

    // dashboard-specific initialization
    const userGreeting = document.getElementById('user-greeting');
    if (userGreeting) {
        const current = getCurrentUser();
        userGreeting.textContent = `Welcome, ${current}`;

        // Live digital clock/date
        const clockTimeEl = document.getElementById('clock-time');
        const clockDateEl = document.getElementById('clock-date');
        function renderClock() {
            const now = new Date();
            if (clockTimeEl) {
                clockTimeEl.textContent = now.toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit'
                });
            }
            if (clockDateEl) {
                clockDateEl.textContent = formatDateOnlyIndian(now);
            }
        }
        renderClock();
        setInterval(renderClock, 1000);

        // Fetch user data
        const userDataEl = document.getElementById('user-data');
        if (userDataEl) {
            const resp = await apiFetch(`/api/userdata?user=${encodeURIComponent(current)}`);
            if (resp.ok) {
                const j = await resp.json();
                userDataEl.textContent = j.data || '—';
            } else {
                userDataEl.textContent = '—';
            }
        }

        function fmtDuration(ms) {
            const totalSec = Math.floor(ms / 1000);
            const h = Math.floor(totalSec / 3600);
            const m = Math.floor((totalSec % 3600) / 60);
            const s = totalSec % 60;
            const hh = String(h).padStart(2, '0');
            const mm = String(m).padStart(2, '0');
            const ss = String(s).padStart(2, '0');
            return `${hh}:${mm}:${ss}`;
        }

        // Fetch logs and render metrics (auto-refresh)
        const logsBody = document.getElementById('emotion-logs-body');
        const activeTodayEl = document.getElementById('active-today');
        const activeTotalEl = document.getElementById('active-total');
        const emotionCountEl = document.getElementById('emotion-count');

        async function fetchAndRenderLogs() {
            try {
                const logResp = await apiFetch(`/api/logs?user=${encodeURIComponent(current)}`);
                if (!logResp.ok) return;
                const j = await logResp.json();
                const logs = Array.isArray(j.logs) ? j.logs : [];

                // Metrics
                if (emotionCountEl) emotionCountEl.textContent = String(logs.length);

                const sessions = new Map();
                // sessionId -> { maxElapsedMs, firstLogTime }
                for (const entry of logs) {
                    const sid = entry.sessionId || null;
                    const elapsed = Number.isFinite(Number(entry.elapsedMs)) ? Number(entry.elapsedMs) : null;
                    if (!sid || elapsed == null) continue;
                    const existing = sessions.get(sid) || { maxElapsedMs: 0, firstLogTime: entry.time };
                    existing.maxElapsedMs = Math.max(existing.maxElapsedMs, elapsed);
                    existing.firstLogTime = Math.min(existing.firstLogTime ?? entry.time, entry.time);
                    sessions.set(sid, existing);
                }

                let totalActiveMs = 0;
                let todayActiveMs = 0;
                const todayKey = formatDateOnlyIndian(new Date());
                for (const s of sessions.values()) {
                    totalActiveMs += s.maxElapsedMs;
                    const dayKey = formatDateOnlyIndian(s.firstLogTime);
                    if (dayKey === todayKey) todayActiveMs += s.maxElapsedMs;
                }
                if (activeTotalEl) activeTotalEl.textContent = fmtDuration(totalActiveMs);
                if (activeTodayEl) activeTodayEl.textContent = fmtDuration(todayActiveMs);

                // Table rows
                if (logsBody) {
                    logsBody.innerHTML = '';
                    const recent = logs.slice(-25).reverse();
                    for (const entry of recent) {
                        const tr = document.createElement('tr');
                        const ts = new Date(entry.time);
                        const when = formatDateIndian(ts);
                        const emotion = String(entry.emotion || '').toUpperCase();
                        const elapsed = Number.isFinite(Number(entry.elapsedMs)) ? fmtDuration(Number(entry.elapsedMs)) : '—';
                        tr.innerHTML = `
                            <td>${when}</td>
                            <td>${emotion}</td>
                            <td>${elapsed}</td>
                        `;
                        logsBody.appendChild(tr);
                    }
                    if (!recent.length) {
                        const tr = document.createElement('tr');
                        tr.innerHTML = `<td colspan="3">No emotion data yet. Go to detection to start logging.</td>`;
                        logsBody.appendChild(tr);
                    }
                }
            } catch {
                // ignore transient refresh errors
            }
        }

        await fetchAndRenderLogs();
        if (dashboardRefreshTimer) clearInterval(dashboardRefreshTimer);
        dashboardRefreshTimer = setInterval(fetchAndRenderLogs, 5000);

        const toDet = document.getElementById('to-detection');
        if (toDet) toDet.addEventListener('click', () => window.location.href = 'index.html');
        const clearBtn = document.getElementById('clear-logs');
        if (clearBtn) {
            clearBtn.addEventListener('click', async () => {
                await apiFetch('/api/clear-logs', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ user: current })
                });
                // reload data
                window.location.reload();
            });
        }
        // done for dashboard
        return;
    }

    // detection page initialization
    // greet user in header
    const headerH1 = document.querySelector('.header h1');
    const current = getCurrentUser();
    if (headerH1 && current) {
        headerH1.textContent = `🎭 Live Emotion Detection System – ${current}`;
    }

    if (headerH1 && current) {
        headerH1.textContent = `Live Emotion Detection System - ${current}`;
    }

    if (emotionsList) initEmotionsGrid();
    if (!toggleBtn) return;
    toggleBtn.disabled = true;
    toggleBtn.textContent = 'Loading Models...';
    // prepare graph
    if (graphCanvas) {
        graphCtx = graphCanvas.getContext('2d');
        resizeGraph();
        window.addEventListener('resize', resizeGraph);
    }
    try {
        await ensureFaceApiLibrary();
        await loadModels();
    } catch (error) {
        console.error(error);
        loadingIndicator.textContent = error.message;
        setStatusChip(modelStatusEl, 'Models: Error', 'error');
        toggleBtn.textContent = 'Start Camera';
        toggleBtn.disabled = true;
        return;
    }
    toggleBtn.textContent = 'Start Camera';
    toggleBtn.disabled = false;
});

// Cleanup on page unload
window.addEventListener('beforeunload', () => {
    if (isVideoRunning) stopWebcam();
    if (dashboardRefreshTimer) {
        clearInterval(dashboardRefreshTimer);
        dashboardRefreshTimer = null;
    }
});