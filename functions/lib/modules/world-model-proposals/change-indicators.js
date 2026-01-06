"use strict";
/**
 * WORLD MODEL - STRUCTURAL CHANGE INDICATORS
 *
 * Keywords and detection functions for identifying structural changes in OSINT.
 *
 * @version 1.0.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.PROVISIONAL_INDICATORS = exports.TERRITORIAL_INDICATORS = exports.REGIME_CHANGE_INDICATORS = exports.REMOVAL_INDICATORS = exports.APPOINTMENT_INDICATORS = void 0;
exports.isProvisionalAppointment = isProvisionalAppointment;
exports.detectProposalType = detectProposalType;
exports.hasAppointmentIndicator = hasAppointmentIndicator;
exports.hasRemovalIndicator = hasRemovalIndicator;
exports.hasRegimeChangeIndicator = hasRegimeChangeIndicator;
exports.hasTerritorialIndicator = hasTerritorialIndicator;
// ═══════════════════════════════════════════════════════════════════════════════
// INDICATOR DICTIONARIES
// ═══════════════════════════════════════════════════════════════════════════════
exports.APPOINTMENT_INDICATORS = {
    english: [
        'appointed', 'named', 'selected', 'chosen', 'designated',
        'sworn in', 'took office', 'assumed command', 'became',
        'promoted to', 'elevated to', 'installed as'
    ],
    russian: [
        'назначен', 'назначена', 'назначено', 'назначили',
        'стал', 'стала', 'становится', 'вступил в должность',
        'принял командование', 'возглавил', 'возглавила'
    ]
};
exports.REMOVAL_INDICATORS = {
    english: [
        'removed', 'dismissed', 'fired', 'sacked', 'ousted',
        'resigned', 'stepped down', 'retired', 'relieved of',
        'replaced', 'departed', 'left office'
    ],
    russian: [
        'уволен', 'уволена', 'снят', 'снята', 'отстранен',
        'отправлен в отставку', 'ушел в отставку', 'освобожден',
        'заменен', 'заменена', 'покинул пост'
    ]
};
exports.REGIME_CHANGE_INDICATORS = {
    english: [
        'overthrown', 'toppled', 'coup', 'seized power', 'took control',
        'revolution', 'collapsed', 'fell', 'regime change'
    ],
    russian: [
        'свергнут', 'переворот', 'захватил власть', 'революция',
        'режим пал', 'пал режим'
    ]
};
exports.TERRITORIAL_INDICATORS = {
    english: [
        'captured', 'seized', 'liberated', 'occupied', 'withdrew from',
        'advanced into', 'took control of', 'lost control of',
        'retreated from', 'evacuated'
    ],
    russian: [
        'захвачен', 'освобожден', 'оккупирован', 'отступили',
        'продвинулись', 'взяли под контроль', 'потеряли контроль',
        'отошли', 'эвакуировались'
    ]
};
exports.PROVISIONAL_INDICATORS = {
    english: ['acting', 'interim', 'temporary', 'provisional', 'caretaker'],
    russian: ['исполняющий обязанности', 'и.о.', 'временный', 'временно']
};
function containsIndicator(text, indicators) {
    const textLower = text.toLowerCase();
    for (const indicator of indicators.english) {
        if (textLower.includes(indicator.toLowerCase())) {
            return true;
        }
    }
    for (const indicator of indicators.russian) {
        if (text.includes(indicator)) {
            return true;
        }
    }
    return false;
}
function isProvisionalAppointment(text) {
    return containsIndicator(text, exports.PROVISIONAL_INDICATORS);
}
function detectProposalType(text) {
    if (containsIndicator(text, exports.REGIME_CHANGE_INDICATORS)) {
        return 'REGIME_CHANGE';
    }
    if (containsIndicator(text, exports.TERRITORIAL_INDICATORS)) {
        return 'TERRITORIAL_CONTROL_CHANGE';
    }
    if (containsIndicator(text, exports.APPOINTMENT_INDICATORS)) {
        return 'LEADERSHIP_APPOINTMENT';
    }
    if (containsIndicator(text, exports.REMOVAL_INDICATORS)) {
        return 'LEADERSHIP_REMOVAL';
    }
    return null;
}
function hasAppointmentIndicator(text) {
    return containsIndicator(text, exports.APPOINTMENT_INDICATORS);
}
function hasRemovalIndicator(text) {
    return containsIndicator(text, exports.REMOVAL_INDICATORS);
}
function hasRegimeChangeIndicator(text) {
    return containsIndicator(text, exports.REGIME_CHANGE_INDICATORS);
}
function hasTerritorialIndicator(text) {
    return containsIndicator(text, exports.TERRITORIAL_INDICATORS);
}
//# sourceMappingURL=change-indicators.js.map