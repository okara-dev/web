document.addEventListener('DOMContentLoaded', () => {
    const inputText = document.getElementById('inputText');
    const outputText = document.getElementById('outputText');
    const translateBtn = document.getElementById('translateBtn');
    const copyBtn = document.getElementById('copyBtn');
    const statusMsg = document.getElementById('statusMsg');

    // Nur Deutsche Zeichen (inkl. Umlaute und ß)
    const morseCodeDE = {
        'A': '.-', 'B': '-...', 'C': '-.-.', 'D': '-..', 'E': '.', 'F': '..-.',
        'G': '--.', 'H': '....', 'I': '..', 'J': '.---', 'K': '-.-', 'L': '.-..',
        'M': '--', 'N': '-.', 'O': '---', 'P': '.--.', 'Q': '--.-', 'R': '.-.',
        'S': '...', 'T': '-', 'U': '..-', 'V': '...-', 'W': '.--', 'X': '-..-',
        'Y': '-.--', 'Z': '--..',
        'Ä': '.-.-', 'Ö': '---.', 'Ü': '..--', 'ß': '...--',
        '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-',
        '5': '.....', '6': '-....', '7': '--...', '8': '---..', '9': '----.',
        '.': '.-.-.-', ',': '--..--', '?': '..--..', '!': '-.-.--', '-': '-....-',
        '/': '-..-.', '@': '.--.-.', ' ': '/'
    };

    const morseToTextDE = Object.fromEntries(
        Object.entries(morseCodeDE).map(([k, v]) => [v, k])
    );

    const isMorse = (str) => /^[.\-\/\s]+$/.test(str.trim());

    translateBtn.addEventListener('click', () => {
        const input = inputText.value.trim();
        if (!input) {
            statusMsg.textContent = 'Bitte gib etwas ein.';
            return;
        }

        let result = '';
        statusMsg.textContent = '';

        if (isMorse(input)) {
            // Morse to Text
            const words = input.split(' / ');
            result = words.map(word => {
                return word.split(' ').map(char => morseToTextDE[char] || '?').join('');
            }).join(' ');
        } else {
            // Text to Morse
            result = input.toUpperCase().split('').map(char => {
                return morseCodeDE[char] || '';
            }).join(' ').replace(/\s+/g, ' ').trim();
        }

        outputText.value = result;
        copyBtn.disabled = false;
    });

    copyBtn.addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(outputText.value);
            statusMsg.textContent = '► Kopiert!';
            setTimeout(() => { statusMsg.textContent = ''; }, 2000);
        } catch (err) {
            statusMsg.textContent = 'Fehler beim Kopieren.';
        }
    });
});