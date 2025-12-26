"use strict";
// unified-ingestion/context.ts
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleCors = exports.sleep = exports.getCheerio = exports.getAxios = exports.getDb = exports.logger = void 0;
const firebase_functions_1 = require("firebase-functions");
Object.defineProperty(exports, "logger", { enumerable: true, get: function () { return firebase_functions_1.logger; } });
const utils_1 = require("../../utils");
Object.defineProperty(exports, "getDb", { enumerable: true, get: function () { return utils_1.getDb; } });
Object.defineProperty(exports, "getAxios", { enumerable: true, get: function () { return utils_1.getAxios; } });
Object.defineProperty(exports, "getCheerio", { enumerable: true, get: function () { return utils_1.getCheerio; } });
Object.defineProperty(exports, "sleep", { enumerable: true, get: function () { return utils_1.sleep; } });
Object.defineProperty(exports, "handleCors", { enumerable: true, get: function () { return utils_1.handleCors; } });
//# sourceMappingURL=context.js.map