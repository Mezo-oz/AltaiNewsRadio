"use strict";
// extraction/contentCleanliness.ts
Object.defineProperty(exports, "__esModule", { value: true });
exports.detectScript = detectScript;
exports.calculateLetterRatio = calculateLetterRatio;
exports.checkContentCleanliness = checkContentCleanliness;
function detectScript(text) {
    if (/[А-Яа-я]/.test(text))
        return 'cyrillic';
    if (/[؀-ۿ]/.test(text))
        return 'arabic';
    if (/[一-龯]/.test(text))
        return 'cjk';
    if (/[A-Za-z]/.test(text))
        return 'latin';
    return 'other';
}
function calculateLetterRatio(text) {
    var _a;
    if (!text)
        return 0;
    const letters = ((_a = text.match(/\p{L}/gu)) === null || _a === void 0 ? void 0 : _a.length) || 0;
    return letters / text.length;
}
function checkContentCleanliness(text, source) {
    const script = detectScript(text);
    const ratio = calculateLetterRatio(text);
    const issues = [];
    const threshold = script === 'latin' ? 0.55 :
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
//# sourceMappingURL=contentCleanliness.js.map