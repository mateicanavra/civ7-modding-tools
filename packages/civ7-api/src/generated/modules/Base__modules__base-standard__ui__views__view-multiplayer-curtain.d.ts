/**
 * @file view-multiplayer-curtain.ts
 * @copyright 2026, Firaxis Games
 * @description The view for the hotseat curtain and multiplayer pause curtain.
 */
import { IGameView, ViewCallback, ViewRules } from "/core/ui/views/view-manager.js";
export declare class MultiplayerCurtainView implements IGameView {
    getName(): string;
    getInputContext(): InputContext;
    getHarnessTemplate(): string;
    enterView(): void;
    exitView(): void;
    addEnterCallback(_func: ViewCallback): void;
    addExitCallback(_func: ViewCallback): void;
    getRules(): ViewRules[];
}
