/**
 * Multiplayer Ingame Manager
 * @copyright 2020-2026, Firaxis Games
 *
 * Handles multiplayer related events while ingame.
 * Now with more hotseat.
 */
import "/base-standard/ui-next/screens/hotseat/hotseat-curtain.js";
import "/base-standard/ui/mp-pause/multiplayer-pause-curtain.js";
declare class MultiplayerIngameSingleton {
    private mpPauseDialogID?;
    private lastTurnTimerTick;
    private multiplayerGameAbandonedListener;
    private multiplayerGameLastPlayerListener;
    private localPlayerChangedListener;
    private loadingStartCurtainRemoveListener;
    private gamePauseStateChangedListener;
    private multiplayerPauseHotkeyListener;
    private turnTimerListener;
    /**
     * CTOR
     */
    constructor();
    /**
     * Engine ready, establish callbacks.
     */
    onReady(): void;
    /**
     * Engine Event - multiplayer game has been abandoned (by other players?)
     * @param data
     */
    onMultiplayerGameAbandoned(data: MultiplayerGameAbandonedData): void;
    /**
     * Engine Event - Last player in the game.
     */
    onMultiplayerGameLastPlayer(): void;
    /**
     * @description Primary entry point for logic after the multiplayer pause is toggled
     */
    onMultiplayerPause(): void;
    /**
     * @description Check the visual state of the multiplayer pause curtain and raise it if necessary
     */
    checkMultiplayerPauseCurtain(): void;
    private onTurnTimerUpdated;
    onAbandonedConfirm(): void;
    /**
     * Is the hotseat curtain up (attached to the DOM?)
     * @returns true if up, false otherwise.
     */
    isHotseatCurtainUp(): boolean;
    /**
     * Is the multiplayer pause curtain up (attached to the DOM?)
     * @returns true if up, false otherwise.
     */
    private isMultiplayerPauseCurtainUp;
    private attachHotseatCurtain;
    private attachMultiplayerPauseCurtain;
    private canAttachCurtain;
    /**
     * Local player changed; likely handing off game to another player (hotseat).
     */
    private onLocalPlayerChanged;
    private onLoadingStartCurtainRemove;
}
declare const MultiplayerIngame: MultiplayerIngameSingleton;
export { MultiplayerIngame as default };
