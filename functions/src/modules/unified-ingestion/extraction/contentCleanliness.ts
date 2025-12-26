// extraction/contentCleanliness.ts

export type ScriptType =
  | 'latin'
  | 'cyrillic'
  | 'arabic'
  | 'cjk'
  | 'mixed'
  | 'other';

export function detectScript(text: string): ScriptType {
  if (/[А-Яа-я]/.test(text)) return 'cyrillic';
  if (/[؀-ۿ]/.test(text)) return 'arabic';
  if (/[一-龯]/.test(text)) return 'cjk';
  if (/[A-Za-z]/.test(text)) return 'latin';
  return 'other';
}

export function calculateLetterRatio(text: string): number {
  if (!text) return 0;
  const letters = text.match(/\p{L}/gu)?.length || 0;
  return letters / text.length;
}

export function checkContentCleanliness(
  text: string,
  source?: string
): {
  clean: boolean;
  ratio: number;
  issues: string[];
  script?: ScriptType;
} {
  const script = detectScript(text);
  const ratio = calculateLetterRatio(text);
  const issues: string[] = [];

  const threshold =
    script === 'latin' ? 0.55 :
    script === 'cyrillic' ? 0.15 :
    script === 'arabic' ? 0.1 :
    script === 'cjk' ? 0.05 :
    0.2;

  if (ratio < threshold) {
    issues.push(`Low letter ratio: ${(ratio * 100).toFixed(1)}%`);
  }

  return {
    clean: issues.length === 0,
    ratio,
    issues,
    script
  };
}
