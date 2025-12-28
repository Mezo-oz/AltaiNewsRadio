export type ScriptType = 'latin' | 'cyrillic' | 'arabic' | 'cjk' | 'mixed' | 'other';
export declare function detectScript(text: string): ScriptType;
export declare function calculateLetterRatio(text: string): number;
export declare function checkContentCleanliness(text: string, source?: string): {
    clean: boolean;
    ratio: number;
    issues: string[];
    script?: ScriptType;
};
//# sourceMappingURL=contentCleanliness.d.ts.map