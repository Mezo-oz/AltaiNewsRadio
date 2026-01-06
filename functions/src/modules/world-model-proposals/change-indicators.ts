/**
 * WORLD MODEL - STRUCTURAL CHANGE INDICATORS
 * 
 * Keywords and detection functions for identifying structural changes in OSINT.
 * 
 * @version 1.0.0
 */

import { WorldModelProposalType } from './types-enums';

// ═══════════════════════════════════════════════════════════════════════════════
// INDICATOR DICTIONARIES
// ═══════════════════════════════════════════════════════════════════════════════

export const APPOINTMENT_INDICATORS = {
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

export const REMOVAL_INDICATORS = {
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

export const REGIME_CHANGE_INDICATORS = {
  english: [
    'overthrown', 'toppled', 'coup', 'seized power', 'took control',
    'revolution', 'collapsed', 'fell', 'regime change'
  ],
  russian: [
    'свергнут', 'переворот', 'захватил власть', 'революция',
    'режим пал', 'пал режим'
  ]
};

export const TERRITORIAL_INDICATORS = {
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

export const PROVISIONAL_INDICATORS = {
  english: ['acting', 'interim', 'temporary', 'provisional', 'caretaker'],
  russian: ['исполняющий обязанности', 'и.о.', 'временный', 'временно']
};

// ═══════════════════════════════════════════════════════════════════════════════
// DETECTION FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════

type IndicatorDict = { english: string[], russian: string[] };

function containsIndicator(text: string, indicators: IndicatorDict): boolean {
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

export function isProvisionalAppointment(text: string): boolean {
  return containsIndicator(text, PROVISIONAL_INDICATORS);
}

export function detectProposalType(text: string): WorldModelProposalType | null {
  if (containsIndicator(text, REGIME_CHANGE_INDICATORS)) {
    return 'REGIME_CHANGE';
  }
  
  if (containsIndicator(text, TERRITORIAL_INDICATORS)) {
    return 'TERRITORIAL_CONTROL_CHANGE';
  }
  
  if (containsIndicator(text, APPOINTMENT_INDICATORS)) {
    return 'LEADERSHIP_APPOINTMENT';
  }
  
  if (containsIndicator(text, REMOVAL_INDICATORS)) {
    return 'LEADERSHIP_REMOVAL';
  }
  
  return null;
}

export function hasAppointmentIndicator(text: string): boolean {
  return containsIndicator(text, APPOINTMENT_INDICATORS);
}

export function hasRemovalIndicator(text: string): boolean {
  return containsIndicator(text, REMOVAL_INDICATORS);
}

export function hasRegimeChangeIndicator(text: string): boolean {
  return containsIndicator(text, REGIME_CHANGE_INDICATORS);
}

export function hasTerritorialIndicator(text: string): boolean {
  return containsIndicator(text, TERRITORIAL_INDICATORS);
}
