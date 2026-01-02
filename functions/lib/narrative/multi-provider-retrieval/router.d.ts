/**
 * Provider routing logic
 * @module narrative/multi-provider-retrieval/router
 */
import type { RetrievalProvider, RouterResult, BatchRouterResult, RetrievalTask, MarketContext } from './types';
export declare const PROVIDERS: Record<string, RetrievalProvider>;
export declare function routeToProvider(task: RetrievalTask, context: MarketContext): Promise<RouterResult>;
export declare function executeAllTasksWithRouting(context: MarketContext, options?: {
    skipCached?: boolean;
    requiredOnly?: boolean;
}): Promise<BatchRouterResult>;
//# sourceMappingURL=router.d.ts.map