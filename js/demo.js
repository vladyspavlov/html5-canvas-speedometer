/**
 * Speedometer demo with dynamic input handling and randomization
 */

// --- State ---
let speed = 0;
let tacho = 0;
let gas = 0;
let mileage = 0;
let glowApplied = false;


const turnSignalsStates = { left: false, right: false };

const iconsStates = {
    dippedBeam: 0, brake: 0, drift: 0, highBeam: 0, lock: 0, seatBelt: 0,
    engineTemp: 0, stab: 0, abs: 0,
    gasIcon: 0, trunk: 0, bonnet: 0, doors: 0,
    battery: 0, oil: 0, engineFail: 0
};

// --- DOM References ---
const elements = {};
const inputsConfig = {
    speed: 'input', tacho: 'input', gas: 'input', mileage: 'input',
    leftSign: 'checkbox', rightSign: 'checkbox',
    ...Object.fromEntries(Object.keys(iconsStates).map(k => [k, 'select']))
};

for (const [id] of Object.entries(inputsConfig)) {
    elements[id] = document.getElementById(id);
}

// --- Redraw ---
function redraw(shouldGlow) {
    draw(speed, tacho, gas, mileage, turnSignalsStates, iconsStates, shouldGlow);
}

// --- Input Binding ---
function bindInput(id, handler, eventType = 'change') {
    if (elements[id]) elements[id].addEventListener(eventType, handler);
}

// Core inputs
bindInput('speed', e => { speed = parseFloat(e.target.value) || 0; redraw(); });
bindInput('tacho', e => { tacho = parseFloat(e.target.value) || 0; redraw(); });
bindInput('gas', e => { gas = parseFloat(e.target.value) || 0; redraw(); });
bindInput('mileage', e => { mileage = parseInt(e.target.value) || 0; redraw(); });

// Turn signals
bindInput('leftSign', e => { turnSignalsStates.left = e.target.checked; redraw(); }, 'change');
bindInput('rightSign', e => { turnSignalsStates.right = e.target.checked; redraw(); }, 'change');

// Icon selects
Object.keys(iconsStates).forEach(key => {
    bindInput(key, e => {
        iconsStates[key] = parseInt(e.target.value) || 0;
        redraw();
    }, 'change');
});

// --- Randomization ---
// --- Randomization with constraints ---
let randomInterval = null;
let targetValues = {};
let stepSize = 0.02; // smoothness factor

function getRandomForInput(el) {
    const min = parseFloat(el.min) || 0;
    const max = parseFloat(el.max) || 1;
    const step = parseFloat(el.step) || 0.01;
    const steps = Math.floor((max - min) / step);
    const randStep = Math.floor(Math.random() * (steps + 1));
    return min + randStep * step;
}

function getRandomForSelect(el) {
    return Math.floor(Math.random() * el.options.length);
}

function getRandomForCheckbox() {
    return Math.random() < 0.5;
}

// Track whether min and max have been used for each field
const extremesHit = {};

function initExtremes() {
    Object.keys(inputsConfig).forEach(id => {
        extremesHit[id] = { min: false, max: false };
    });
}
initExtremes();

function getRandomForInput(el, id) {
    const min = parseFloat(el.min) || 0;
    const max = parseFloat(el.max) || 1;
    const step = parseFloat(el.step) || 0.01;

    // Force min or max if not yet used
    if (!extremesHit[id].min) {
        extremesHit[id].min = true;
        return min;
    }
    if (!extremesHit[id].max) {
        extremesHit[id].max = true;
        return max;
    }

    // Otherwise pick a random stepped value
    const steps = Math.floor((max - min) / step);
    const randStep = Math.floor(Math.random() * (steps + 1));
    return min + randStep * step;
}

function getRandomForSelect(el, id) {
    const maxIndex = el.options.length - 1;
    if (!extremesHit[id].min) {
        extremesHit[id].min = true;
        return 0;
    }
    if (!extremesHit[id].max) {
        extremesHit[id].max = true;
        return maxIndex;
    }
    return Math.floor(Math.random() * (maxIndex + 1));
}

function getRandomForCheckbox(id) {
    // Force both states at least once
    if (!extremesHit[id].min) {
        extremesHit[id].min = true;
        return false;
    }
    if (!extremesHit[id].max) {
        extremesHit[id].max = true;
        return true;
    }
    return Math.random() < 0.5;
}

function pickNewTargets() {
    targetValues.speed = getRandomForInput(elements.speed, 'speed');
    targetValues.tacho = getRandomForInput(elements.tacho, 'tacho');
    targetValues.gas = getRandomForInput(elements.gas, 'gas');
    mileage += Math.floor(Math.random() * 200);

    targetValues.leftSign = getRandomForCheckbox('leftSign');
    targetValues.rightSign = getRandomForCheckbox('rightSign');

    Object.keys(iconsStates).forEach(key => {
        const el = elements[key];
        if (el && el.tagName === 'SELECT') {
            targetValues[key] = getRandomForSelect(el, key);
        }
    });
}


function approach(current, target, step) {
    if (typeof current === 'boolean') return target; // instant toggle
    if (Math.abs(current - target) < step) return target;
    return current + Math.sign(target - current) * step;
}

function updateTowardTargets() {
    speed = approach(speed, targetValues.speed, stepSize);
    tacho = approach(tacho, targetValues.tacho, stepSize);
    gas = approach(gas, targetValues.gas, stepSize);

    // update states
    turnSignalsStates.left = targetValues.leftSign;
    turnSignalsStates.right = targetValues.rightSign;

    Object.keys(iconsStates).forEach(key => {
        iconsStates[key] = targetValues[key];
    });

    // update inputs
    elements.speed.value = speed.toFixed(3);
    elements.tacho.value = tacho.toFixed(3);
    elements.gas.value = gas.toFixed(3);
    elements.mileage.value = mileage;
    elements.leftSign.checked = turnSignalsStates.left;
    elements.rightSign.checked = turnSignalsStates.right;

    Object.keys(iconsStates).forEach(key => {
        if (elements[key]) elements[key].value = iconsStates[key];
    });

    redraw();
}

// --- Randomize Button (toggle) ---
const buttonRandom = document.getElementById('randomize');
buttonRandom.addEventListener('click', () => {
    if (randomInterval == null) {
        pickNewTargets();
        const targetTimer = setInterval(pickNewTargets, 3000);
        randomInterval = setInterval(updateTowardTargets, 100);

        buttonRandom.textContent = 'Stop Randomizing';
        buttonRandom.classList.add('active');
        buttonRandom.dataset.targetTimer = targetTimer;
    } else {
        clearInterval(randomInterval);
        clearInterval(buttonRandom.dataset.targetTimer);
        randomInterval = null;
        buttonRandom.textContent = 'Randomize';
        buttonRandom.classList.remove('active');
    }
});


const glowButton = document.getElementById('glow');
glowButton.addEventListener('click', () => {
    glowApplied = !glowApplied;
    setGlow(glowApplied);
});
