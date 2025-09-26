// Responsive, high‑DPI canvas setup and proportional scaling
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

// Baseline design size from your current HTML (425×210)
const BASE_WIDTH = 425;
const BASE_HEIGHT = 210;
// Global scale factor (updated by resizeCanvas)
let S = 1;

let globalShouldGlow = false;

/**
 * Configuration object for dynamic scaling
 */
let gaugeConfig = {
    maxRPM: 6000,    // maximum RPM your tachometer will show
    rpmStep: 1000,   // step for marking (e.g. every 1000 RPM)
    maxSpeed: 260,   // maximum speed (e.g. in km/h)
    speedStep: 20    // step for speed marks (e.g. 20 km/h)
};

/**
 * Resize canvas to match its CSS size and device pixel ratio.
 */
function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;

    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(dpr, dpr);

    S = rect.height / BASE_HEIGHT;

    if (typeof redraw === 'function') {
        redraw();
    }
}

window.addEventListener('DOMContentLoaded', () => {
    canvas.style.width = '100%';
    canvas.style.height = 'auto';
    resizeCanvas();
});

function deg2Rad(deg) { return deg * (Math.PI / 180); }
function rad2Deg(rad) { return rad * (180 / Math.PI); }

function applyGlow(ctx, color) {
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
}
function clearGlow(ctx) {
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
}

/** Base Circle class (speedometer, tachometer, etc.) */
class Circle {
    constructor(options) {
        this.circleBorderWidth = options.circleBorderWidth;
        this.circleBorderColor = options.circleBorderColor;
        this.circleFillColor = options.circleFillColor;

        this.markFillColor = options.markFillColor;
        this.markStrokeColor = options.markStrokeColor;
        this.markFontColor = options.markFontColor;
        this.markFontSize = Number(options.markFontSize) || 14;
        this.markFontStyle = options.markFontStyle;
        this.markFontFamily = options.markFontFamily;

        this.arrowBodyFillColor = options.arrowBodyFillColor;
        this.arrowBodyStrokeColor = options.arrowBodyStrokeColor;

        this.arrowColor = options.arrowColor;
        this.arrowBaseWidth = options.arrowBaseWidth;
        this.arrowBorderWidth = options.arrowBorderWidth;

        this.dangerColor = options.dangerColor;
        this.dangerZoneWidth = options.dangerZoneWidth;

        this.turnSignalColor = options.turnSignalColor;

        this.speedUnit = options.speedUnit;

        this.icons = options.icons;
        this.turnSignal = options.turnSignal;

        this.startAngle = 0;
        this.endAngle = Math.PI * 2;

        this.radius = (canvas.getBoundingClientRect().height) * 0.35;
    }

    get bw() { return this.circleBorderWidth * S; }
    get markFont() { return `${this.markFontStyle} ${this.markFontSize * S}px ${this.markFontFamily}`; }
    get arrowBW() { return this.arrowBorderWidth * S; }
    get arrowBaseW() { return this.arrowBaseWidth * S; }
    get dangerW() { return this.dangerZoneWidth * S; }

    drawSupport() {
        const rect = canvas.getBoundingClientRect();
        ctx.beginPath();
        ctx.moveTo(this.x, 0);
        ctx.lineTo(this.x, rect.height);
        ctx.moveTo(0, this.y);
        ctx.lineTo(rect.width, this.y);
        ctx.closePath();
        ctx.lineWidth = 2 * S;
        ctx.strokeStyle = this.supportColor;
        ctx.stroke();
    }

    draw() {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.beginPath();
        ctx.arc(0, 0, this.radius, this.startAngle, this.endAngle);
        ctx.closePath();
        ctx.fillStyle = this.circleFillColor;
        ctx.lineWidth = this.bw;
        ctx.strokeStyle = this.circleBorderColor;
        ctx.fill();
        ctx.stroke();
        ctx.restore();
    }

    calcMarksAngles(count, degAngle, startAngle = 0) {
        const addAngle = deg2Rad((degAngle - 180) / 2);
        const radAngle = deg2Rad(degAngle);
        const angles = [];
        for (let i = 0; i < count; i++) {
            const angle = ((i * radAngle / (count - 1)) - addAngle - deg2Rad(startAngle)) * (-1);
            angles.push(angle);
        }
        return angles;
    }

    drawDangerZone(angles, offset, firstNMarks = 0, lastNMarks = 0) {
        const radius = this.radius - this.bw - (offset * S);
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.beginPath();
        if (lastNMarks > 0) {
            ctx.arc(0, 0, radius, angles[lastNMarks - 1], angles[0], false);
        } else if (firstNMarks > 0) {
            ctx.arc(0, 0, radius, angles[firstNMarks - 1], angles[0], false);
        }
        ctx.lineWidth = this.dangerW;
        ctx.strokeStyle = this.dangerColor;
        ctx.stroke();
        ctx.restore();
    }

    drawMark(x1, y1, x2, y2, lineWidth, strokeStyle) {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.closePath();
        ctx.lineWidth = lineWidth;
        ctx.strokeStyle = strokeStyle;
        ctx.stroke();
    }

    drawMarks(angles, length, lineWidth, border = true, offset = 0, firstNMarks = 0, lastNMarks = 0, skip = null, skipFrom = 0, skipTo = 0) {
        const count = angles.length - 1;
        const s = count - firstNMarks;
        const e = count - (count - lastNMarks);
        const sf = count - skipFrom;
        const st = count - skipTo;
        const radius = this.radius - this.bw - (offset * S);

        if (globalShouldGlow) {
            applyGlow(ctx, this.markFillColor);
        } else {
            clearGlow(ctx);
        }

        ctx.save();
        ctx.translate(this.x, this.y);
        for (let angle in angles) {
            const i = Number(angle);
            if (((skip === 'even') && (i % 2 === 1)) ||
                ((skip === 'odd') && (i % 2 === 0)) ||
                (skip === 'all')) {
                if ((sf >= i) && (i >= st)) continue;
            }
            const x1 = Math.cos(angles[i]) * radius;
            const y1 = Math.sin(angles[i]) * radius;
            const x2 = Math.cos(angles[i]) * (radius - (radius / length));
            const y2 = Math.sin(angles[i]) * (radius - (radius / length));

            if (border) this.drawMark(x1, y1, x2, y2, (lineWidth + 1) * S, this.markStrokeColor);
            const color = ((lastNMarks > 0 && i < e) || (firstNMarks > 0 && i > s)) ? this.dangerColor : this.markFillColor;
            this.drawMark(x1, y1, x2, y2, lineWidth * S, color);
        }
        ctx.restore();
    }

    calcTextMarksAngles(count, degAngle, innerOffset, startAngle = 0) {
        const addAngle = deg2Rad((degAngle + innerOffset - 180) / 2);
        const radAngle = deg2Rad(degAngle + innerOffset);
        const angles = [];
        for (let i = -count + 1; i <= 0; i++) {
            const angle = (i * radAngle / (count - 1)) + addAngle + deg2Rad(startAngle);
            angles.push(angle);
        }
        return angles;
    }

    drawTextMark(value, x, y) {
        ctx.font = this.markFont;
        ctx.fillStyle = this.markFontColor;
        ctx.fillText(value, x, y);
        ctx.fill();
    }

    drawTextMarks(angles, step, offset, fractions = false, reverse = false) {
        let value = 0;
        let res = value;
        const radius = this.radius - this.bw - (offset * S);

        if (reverse) angles = angles.reverse();

        ctx.save();
        ctx.translate(this.x, this.y);
        for (let angle in angles) {
            const i = Number(angle);
            const x = Math.cos(angles[i]) * radius - (this.textMarksOffsetX * S);
            const y = Math.sin(angles[i]) * radius + (this.textMarksOffsetY * S);

            if (value !== 0 && fractions) {
                const f = new Fraction(value);
                res = `${f.n}/${f.d}`;
                this.drawTextMark(res, x, y);
            } else {
                this.drawTextMark(value, x, y);
            }
            value += step;
        }
        ctx.restore();
    }

    drawArrowBody() {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.beginPath();
        ctx.arc(0, 0, this.radius / 7.5, 0, Math.PI * 2);
        ctx.closePath();
        ctx.lineWidth = (this.radius / 7.5) / 2.5;
        ctx.strokeStyle = this.arrowBodyStrokeColor;
        ctx.fillStyle = this.arrowBodyFillColor;
        ctx.fill();
        ctx.stroke();
        ctx.restore();
    }

    // `value` here is normalized to [0,1] range for the arrow positioning
    drawArrow(valueNorm, degAngle, offset = 0, startAngle = 0) {
        const addAngle = deg2Rad((degAngle * (-1) - 180) / 2);
        const radAngle = deg2Rad(degAngle * (-1));
        const angle = ((valueNorm * radAngle) - addAngle - deg2Rad(startAngle)) * (-1);
        const radius = this.radius - this.bw - (offset * S);

        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.moveTo(0, -this.arrowBaseW);
        ctx.lineTo(radius, 0);
        ctx.lineTo(0, this.arrowBaseW);
        ctx.fillStyle = this.arrowColor;
        ctx.strokeStyle = this.arrowColor;
        ctx.lineWidth = this.arrowBW;
        ctx.fill();
        ctx.stroke();
        ctx.rotate(-angle);
        ctx.translate(-this.x, -this.y);
        ctx.restore();
    }

    drawIcon(icon, state = 0) {
        const img = document.getElementById('sprite');
        const iconDef = this.icons[icon];
        if (!iconDef) return;

        const maxState = (iconDef.states === 2) ? 2 : 3;
        state = Math.max(0, Math.min(state, maxState - 1));
        const effectiveState = (iconDef.states === 2 && state === 1) ? 2 : state;

        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.drawImage(
            img,
            iconDef.position.x + (150 + 10) * effectiveState,
            iconDef.position.y,
            150, 150,
            - (iconDef.dimensions.width * S) / 2 + (iconDef.offset.x * S),
            - (iconDef.dimensions.height * S) / 2 + (iconDef.offset.y * S),
            iconDef.dimensions.width * S,
            iconDef.dimensions.height * S
        );
        ctx.restore();
    }

    drawTurnSignal(offsetX, offsetY, width, height, enabled = false) {
        const oX = offsetX * S;
        const oY = offsetY * S;
        const w = width * S;
        const h = height * S;

        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.beginPath();
        ctx.moveTo(oX, oY - h + h * 0.25);
        ctx.lineTo(oX + w - w / 1.35, oY - h + h * 0.25);
        ctx.lineTo(oX + w - w / 1.35, oY - h);
        ctx.lineTo(oX + w - w / 2.5, oY - h / 2);
        ctx.lineTo(oX + w - w / 1.35, oY);
        ctx.lineTo(oX + w - w / 1.35, oY - h + h * 0.75);
        ctx.lineTo(oX, oY - h + h * 0.75);
        ctx.closePath();
        ctx.fillStyle = enabled ? this.turnSignalColor : '#161616';
        ctx.fill();
        ctx.restore();
    }

    drawMileage(value, offsetX, offsetY, width, height, radius) {
        const oX = offsetX * S;
        const oY = offsetY * S;
        const w = width * S;
        const h = height * S;
        const r = radius * S;

        const halfWidth = w / 2;
        const halfRadius = r / 2;

        const xPhw = oX + halfWidth;
        const xMhw = oX - halfWidth;

        const xMhwPr = xMhw + r;
        const xPhwMr = xPhw - r;

        const xPhwMhr = xPhw - halfRadius;
        const xMhwPhr = xMhw + halfRadius;

        const yPh = oY + h;
        const yPr = oY + r;
        const yPhr = oY + halfRadius;
        const yPhMhr = yPh - halfRadius;
        const yPhMr = yPh - r;

        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.beginPath();
        ctx.moveTo(oX, yPh);
        ctx.lineTo(xPhwMr, yPh);
        ctx.bezierCurveTo(xPhwMr, yPh, xPhwMhr, yPhMhr, xPhw, yPhMr);
        ctx.lineTo(xPhw, yPr);
        ctx.bezierCurveTo(xPhw, yPr, xPhwMhr, yPhr, xPhwMr, oY);
        ctx.lineTo(xMhwPr, oY);
        ctx.bezierCurveTo(xMhwPr, oY, xMhwPhr, yPhr, xMhw, yPr);
        ctx.lineTo(xMhw, yPhMr);
        ctx.bezierCurveTo(xMhw, yPhMr, xMhwPhr, yPhMhr, xMhwPr, yPh);
        ctx.closePath();
        ctx.fillStyle = '#2b2b2b';
        ctx.fill();

        const str = `${value} ${this.speedUnit}`;
        ctx.font = `normal ${h - (6 * S)}px ${this.markFontFamily}`;
        ctx.fillStyle = this.markFontColor;
        ctx.fillText(str, halfWidth - ctx.measureText(str).width - 4 * S, yPh - 5 * S);
        ctx.restore();
    }

    drawSpeedUnit(speedValue, offsetY) {
        const value = `${(speedValue * 255).toFixed()} ${this.speedUnit}/h`;
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.font = this.markFont;
        ctx.fillStyle = this.markFontColor;
        ctx.fillText(value, -ctx.measureText(value).width / 2, (offsetY * S) - 2 * S);
        ctx.restore();
    }

    drawMultiplier(multiplier, offsetY) {
        const value = `x${(10000 * multiplier * 0.6).toFixed()} rpm`;
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.font = `${this.markFontStyle} ${(this.markFontSize * S) / 1.75}px ${this.markFontFamily}`;
        ctx.fillStyle = this.markFontColor;
        ctx.fillText(value, -ctx.measureText(value).width / 2 - 6 * S, (offsetY * S) - 2 * S);
        ctx.restore();
    }
}

class MainCircle extends Circle {
    constructor(options) {
        super(options);
        this.startAngle = deg2Rad(130);
        this.endAngle = deg2Rad(50);

        const rect = canvas.getBoundingClientRect();
        const cw = rect.width;
        const ch = rect.height;

        this.radius = (ch / 2 +
            (ch / 2 - ch / 2 * Math.sin(deg2Rad(50))) / 2 -
            this.circleBorderWidth * S);

        this.x = cw / 2;
        this.y = (ch / 2 +
            (ch / 2 - this.radius * Math.sin(deg2Rad(50))) -
            this.circleBorderWidth * S);

        this.textMarksOffsetX = 12;
        this.textMarksOffsetY = 0;

        this.supportColor = 'red';
    }
}

class AdditionalCircle extends Circle {
    constructor(options, side, mainCircleRadius) {
        super(options);

        const rect = canvas.getBoundingClientRect();
        const cw = rect.width / 2;
        const x = cw - (cw -
            (mainCircleRadius / 2) -
            this.radius -
            (this.circleBorderWidth * S) / 1.25);

        if (side === 'left') {
            this.x = cw - x;
        } else if (side === 'right') {
            this.x = cw + x;
        } else {
            throw 'Unknown circle side';
        }

        this.y = rect.height / 2 + this.radius / 2 - (this.circleBorderWidth * S) * 2;

        this.textMarksOffsetX = 8;
        this.textMarksOffsetY = 4;

        this.supportColor = 'green';
    }
}

class Icon {
    constructor(offsetX, offsetY, spritePosX, spritePosY, width, height, states) {
        this.offset = { x: offsetX, y: offsetY };
        this.position = { x: spritePosX, y: spritePosY };
        this.dimensions = { width, height };
        this.states = states;
    }
}

class TurnSignal {
    constructor(offsetX, offsetY, width, height) {
        this.offset = { x: offsetX, y: offsetY };
        this.dimensions = { width, height };
    }
}

function clearCanvas() {
    const rect = canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);
}

function drawLeftCircle(options, mainRadius, rpmValue, iconStates) {
    const lCircle = new AdditionalCircle(options, 'left', mainRadius);
    lCircle.draw();

    // Compute how many marks based on config
    const numRpmSteps = gaugeConfig.maxRPM / gaugeConfig.rpmStep;  // e.g. 8000 / 1000 = 8
    const countMain = numRpmSteps + 1;     // include zero
    const countAdd = numRpmSteps;

    const addMarksAngles = lCircle.calcMarksAngles(countAdd, 140, 300);
    const mainMarksAngles = lCircle.calcMarksAngles(countMain, 160, 300);

    lCircle.drawDangerZone(addMarksAngles, 6, 0, 2);
    lCircle.drawDangerZone(mainMarksAngles, 6, 0, 2);

    lCircle.drawMarks(addMarksAngles, 7.5, 2, true, 1, 0, 2);
    lCircle.drawMarks(mainMarksAngles, 6, 3, true, 0, 0, 2);

    const textMarksAngles = lCircle.calcTextMarksAngles(countMain, 160, 5, 300);
    lCircle.drawTextMarks(textMarksAngles, gaugeConfig.rpmStep / 1000, 12.5);
    // We divide by 1000 to show “1,2,3…” not “1000,2000,…”

    lCircle.drawIcon('battery', iconStates['battery']);
    lCircle.drawIcon('oil', iconStates['oil']);
    lCircle.drawIcon('engineFail', iconStates['engineFail']);

    // Normalize rpmValue into [0,1] relative to maxRPM
    lCircle.drawMultiplier(rpmValue, -20);
    lCircle.drawArrow(rpmValue, 160, 5, 300);
    lCircle.drawArrowBody();
}

function drawRightCircle(options, mainRadius, gasValue, iconStates) {
    const rCircle = new AdditionalCircle(options, 'right', mainRadius);
    rCircle.draw();

    const addMarksAngles = rCircle.calcMarksAngles(8, 140, 80);
    const mainMarksAngles = rCircle.calcMarksAngles(9, 160, 80);

    rCircle.drawDangerZone(addMarksAngles, 6, 0, 2);
    rCircle.drawDangerZone(mainMarksAngles, 6, 0, 2);

    rCircle.drawMarks(addMarksAngles, 7.5, 2, true, 1, 0, 2, 'all', 0, 5);
    rCircle.drawMarks(mainMarksAngles, 6, 3, true, 0, 0, 2, 'even', 0, 6);

    const textMarksAngles = rCircle.calcTextMarksAngles(3, 160, -5, 80);
    rCircle.drawTextMarks(textMarksAngles, 0.5, 17.5, true, true);

    rCircle.drawIcon('gas', iconStates['gasIcon']);
    rCircle.drawIcon('trunk', iconStates['trunk']);
    rCircle.drawIcon('bonnet', iconStates['bonnet']);
    rCircle.drawIcon('doors', iconStates['doors']);

    rCircle.drawArrow(Math.abs(gasValue - 1), 160, 5, 80);
    rCircle.drawArrowBody();
}

function draw(speedValue, rpmValue, gasValue, mileage, turnSignals, iconStates, shouldGlow) {
    if (shouldGlow != null) {
        globalShouldGlow = shouldGlow;
    }

    clearCanvas();

    const mCircle = new MainCircle(options);

    drawLeftCircle(options, mCircle.radius, rpmValue, iconStates);
    drawRightCircle(options, mCircle.radius, gasValue, iconStates);

    mCircle.draw();

    // Compute marks for speed dynamically
    const numSpeedSteps = gaugeConfig.maxSpeed / gaugeConfig.speedStep;  // e.g. 200 / 20 = 10
    const countMain = numSpeedSteps + 1;
    const countAdd = numSpeedSteps;

    const addMarksAngles = mCircle.calcMarksAngles(countAdd, 180);
    const mainMarksAngles = mCircle.calcMarksAngles(countMain, 200);

    mCircle.drawMarks(addMarksAngles, 7.5, 2, true, 4, 0, 0);
    mCircle.drawMarks(mainMarksAngles, 7, 3, true, 3);

    const textMarksAngles = mCircle.calcTextMarksAngles(countMain, 200, 7.5);
    mCircle.drawTextMarks(textMarksAngles, gaugeConfig.speedStep, 22.5);

    mCircle.drawTurnSignal(35, -25, 25, 15, turnSignals['right']);
    mCircle.drawTurnSignal(-35, -25, -25, 15, turnSignals['left']);

    mCircle.drawIcon('dippedBeam', iconStates['dippedBeam']);
    mCircle.drawIcon('brake', iconStates['brake']);
    mCircle.drawIcon('drift', iconStates['drift']);
    mCircle.drawIcon('highBeam', iconStates['highBeam']);
    mCircle.drawIcon('lock', iconStates['lock']);
    mCircle.drawIcon('seatBelt', iconStates['seatBelt']);
    mCircle.drawIcon('engineTemp', iconStates['engineTemp']);
    mCircle.drawIcon('stab', iconStates['stab']);
    mCircle.drawIcon('abs', iconStates['abs']);

    mCircle.drawMileage(mileage, 0, 60, 100, 20, 2);
    mCircle.drawSpeedUnit(speedValue, -25);

    // Normalize speedValue to [0,1] for arrow
    mCircle.drawArrow(speedValue, 200, 10);
    mCircle.drawArrowBody();
}

// Icons definition (unchanged)
const icons = {
    'dippedBeam': new Icon(-22.5, 47.5, 10, 150 * 0 + 10 * 1, 17.5, 17.5, 2),
    'brake': new Icon(-80, 47.5, 10, 150 * 1 + 10 * 2, 17.5, 17.5, 2),
    'drift': new Icon(0, 47.5, 10, 150 * 2 + 10 * 3, 17.5, 17.5, 2),
    'highBeam': new Icon(-45, 47.5, 10, 150 * 4 + 10 * 5, 17.5, 17.5, 2),
    'lock': new Icon(80, 47.5, 10, 150 * 6 + 10 * 7, 17.5, 17.5, 2),
    'seatBelt': new Icon(45, 47.5, 10, 150 * 8 + 10 * 9, 17.5, 17.5, 2),
    'engineTemp': new Icon(62.5, 70, 10, 150 * 10 + 10 * 11, 17.5, 17.5, 3),
    'stab': new Icon(22.5, 47.5, 10, 150 * 12 + 10 * 13, 17.5, 17.5, 2),
    'abs': new Icon(-62.5, 70, 10, 150 * 14 + 10 * 15, 17.5, 17.5, 2),
    'gas': new Icon(5, 55, 10, 150 * 3 + 10 * 4, 17.5, 17.5, 3),
    'trunk': new Icon(22.5, 25, 10, 150 * 7 + 10 * 8, 17.5, 17.5, 2),
    'bonnet': new Icon(-5, 25, 10, 150 * 11 + 10 * 12, 17.5, 17.5, 2),
    'doors': new Icon(-17.5, 47.5, 10, 150 * 15 + 10 * 16, 17.5, 17.5, 2),
    'battery': new Icon(17.5, 50, 10, 150 * 5 + 10 * 6, 17.5, 17.5, 3),
    'oil': new Icon(5, 32.5, 10, 150 * 9 + 10 * 10, 17.5, 17.5, 3),
    'engineFail': new Icon(-10, 50, 10, 150 * 13 + 10 * 14, 17.5, 17.5, 3)
};

const turnSignals = {
    'left': new TurnSignal(-17.5, -40, 20, 15),
    'right': new TurnSignal(17.5, -40, 20, 15)
};

// Default theme (night) and drawing wrappers
const dayOptions = {
    circleBorderWidth: 4,
    circleBorderColor: '#2e3b4e',
    circleFillColor: '#f5f5f5',
    markFillColor: '#004d40',
    markStrokeColor: '#00251a',
    markFontColor: '#b92a2aff',
    markFontSize: '14',
    markFontStyle: 'italic',
    markFontFamily: 'Arial, sans-serif',
    arrowBodyFillColor: '#e0e0e0',
    arrowBodyStrokeColor: '#9e9e9e',
    arrowColor: '#d32f2f',
    arrowBaseWidth: 2.5,
    arrowBorderWidth: 3,
    dangerColor: '#c62828',
    dangerZoneWidth: 5,
    turnSignalColor: '#ff9800',
    speedUnit: 'km',
    icons,
    turnSignal: turnSignals
};

const nightOptions = {
    circleBorderWidth: 4,
    circleBorderColor: '#2e3b4e',
    circleFillColor: '#0b0b0b',
    markFillColor: '#861ac4ff',
    markStrokeColor: '#003f4f',
    markFontColor: '#e0e0e0',
    markFontSize: '14',
    markFontStyle: 'italic',
    markFontFamily: 'Arial, sans-serif',
    arrowBodyFillColor: '#1c1c1c',
    arrowBodyStrokeColor: '#444',
    arrowColor: '#ff5722',
    arrowBaseWidth: 2.5,
    arrowBorderWidth: 3,
    dangerColor: '#ff1744',
    dangerZoneWidth: 5,
    turnSignalColor: '#ffc107',
    speedUnit: 'km',
    icons,
    turnSignal: turnSignals
};

let currentTheme = 'night';
let options = nightOptions;

document.getElementById("toggle-theme").addEventListener('click', () => { toggleTheme() });
function toggleTheme() {
    if (currentTheme === 'day') {
        currentTheme = 'night';
        options = dayOptions;
    } else {
        currentTheme = 'day';
        options = nightOptions;
    }
    redraw(globalShouldGlow);
    redraw(globalShouldGlow);
}

function setGlow(shouldGlow) {
    globalShouldGlow = shouldGlow;
    redraw(globalShouldGlow);
    redraw(globalShouldGlow);
}

// You must define or supply a `redraw(...)` wrapper that calls `draw(...)`
// Example:
// function redraw(glow = false) {
//   // Provide current speed, rpm, gas, etc.
//   draw(currentSpeed, currentRPM, currentGas, currentMileage, turnSignalsStates, iconStates, glow);
// }
