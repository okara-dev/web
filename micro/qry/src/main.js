const tabs = document.querySelectorAll('.tab');
const panels = document.querySelectorAll('.panel');
const qrContainer = document.getElementById('qrcode');
const qrPlaceholder = document.getElementById('qr-placeholder');
const downloadBtn = document.getElementById('download');
const sizeInput = document.getElementById('size');
const sizeValue = document.getElementById('size-value');
const eccSelect = document.getElementById('ecc');
const colorInput = document.getElementById('color');

let qrCodeInstance = null;
let currentPayload = '';
let updateTimeout = null;

// Tab-Wechsel
tabs.forEach(tab => {
    tab.addEventListener('click', () => {
        tabs.forEach(t => t.classList.remove('active'));
        panels.forEach(p => p.classList.remove('active'));
        tab.classList.add('active');
        document.getElementById('panel-' + tab.dataset.tab).classList.add('active');
        triggerUpdate(); // Sofort updaten beim Tab-Wechsel
    });
});

// Slider Anzeige
sizeInput.addEventListener('input', () => {
    sizeValue.textContent = sizeInput.value + ' px';
    triggerUpdate();
});

// Alle Inputs überwachen (für Live-Update)
const inputs = document.querySelectorAll('input[type="text"], textarea, select, input[type="checkbox"], input[type="color"]');
inputs.forEach(input => {
    input.addEventListener('input', triggerUpdate);
    input.addEventListener('change', triggerUpdate);
});

// Payload bauen
function buildPayload() {
    const activeTab = document.querySelector('.tab.active').dataset.tab;

    if (activeTab === 'wlan') {
        const ssid = document.getElementById('wlan-ssid').value.trim();
        const pass = document.getElementById('wlan-pass').value;
        const enc = document.getElementById('wlan-enc').value;
        const hidden = document.getElementById('wlan-hidden').checked;

        if (!ssid) return ''; // Kein Code anzeigen, wenn leer

        const esc = s => s.replace(/([\\;,:"])/g, '\\$1');
        const passPart = enc === 'nopass' ? '' : `P:${esc(pass)};`;
        const hiddenPart = hidden ? 'H:true;' : '';
        return `WIFI:T:${enc};S:${esc(ssid)};${passPart}${hiddenPart};`;
    }

    if (activeTab === 'passwort') {
        return document.getElementById('pw-input').value;
    }

    return document.getElementById('text-input').value.trim();
}

// QR-Code erzeugen (Live)
function generateQR() {
    const payload = buildPayload();
    
    // Wenn leer, Platzhalter zeigen und Code löschen
    if (!payload) {
        qrContainer.innerHTML = '';
        qrPlaceholder.classList.remove('hidden');
        downloadBtn.disabled = true;
        currentPayload = '';
        return;
    }

    // Wenn sich nichts geändert hat, nicht neu rendern
    const size = parseInt(sizeInput.value, 10);
    const ecc = eccSelect.value;
    const color = colorInput.value;
    const settingsHash = `${payload}-${size}-${ecc}-${color}`;
    
    if (settingsHash === currentPayload) return;
    currentPayload = settingsHash;

    qrContainer.innerHTML = '';
    qrPlaceholder.classList.add('hidden');
    downloadBtn.disabled = false;

    try {
        qrCodeInstance = new QRCode(qrContainer, {
            text: payload,
            width: size,
            height: size,
            colorDark: color,
            colorLight: '#ffffff',
            correctLevel: QRCode.CorrectLevel[ecc] || QRCode.CorrectLevel.M
        });
    } catch (e) {
        console.error("QR Fehler:", e);
        // Bei zu langem Text z.B. Fehler abfangen
        qrContainer.innerHTML = `<p style="color:red; font-size:12px; text-align:center;">Text zu lang für QR-Code.</p>`;
        downloadBtn.disabled = true;
    }
}

// Debounce-Funktion, damit nicht bei jedem Tastendruck sofort gerendert wird (Performance)
function triggerUpdate() {
    if (updateTimeout) clearTimeout(updateTimeout);
    updateTimeout = setTimeout(generateQR, 150); // 150ms warten
}

// Download
downloadBtn.addEventListener('click', () => {
    const canvas = qrContainer.querySelector('canvas');
    const img = qrContainer.querySelector('img');

    let dataUrl;
    if (canvas) {
        dataUrl = canvas.toDataURL('image/png');
    } else if (img) {
        dataUrl = img.src;
    } else {
        return;
    }

    const link = document.createElement('a');
    link.download = 'qry-code.png';
    link.href = dataUrl;
    link.click();
});

// Initialer Aufruf, falls Text schon im Feld steht
triggerUpdate();