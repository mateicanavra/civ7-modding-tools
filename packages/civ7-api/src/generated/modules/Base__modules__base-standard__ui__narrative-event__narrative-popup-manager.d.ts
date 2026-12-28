import { DisplayHandlerBase, DisplayHideOptions, IDisplayRequestBase } from "/core/ui/context-manager/display-handler.js";
import { NotificationID } from "/base-standard/ui/notification-train/model-notification-train.js";
interface NarrativePopupData {
    storyID: number | null;
    type: number | null;
    playerID: PlayerId;
}
interface NarrativePopupRequest extends NarrativePopupData, IDisplayRequestBase {
}
declare class NarrativePopupManagerImpl extends DisplayHandlerBase<NarrativePopupRequest> {
    private currentNarrativeData;
    private isNotificationPanelRaised;
    private notificationID;
    private classesAllowedDuringPopup;
    private static instance;
    constructor();
    raiseNotificationPanel(notificationId: NotificationID, _activatedBy: PlayerId | null, favorDiscovery: boolean): false | undefined;
    private onInterfaceModeChanged;
    closePopup: () => void;
    /**
     * Adds a CSS class to the set of classes that are allowed during a narrative popup.
     * Panels with these classes will not block the popup from being shown.
     */
    addIgnoredPanelClass(classString: string): void;
    /**
     * @implements {IDisplayHandler}
     * @override {DisplayHandlerBase}
     * Ensure there are no panels being shown that would conflict with a
     * narrative popup being shown.
     */
    canShow(): boolean;
    /**
     * @implements {IDisplayHandler}
     */
    show(request: NarrativePopupRequest): void;
    isShowing(): boolean;
    /**
     * @implements {IDisplayHandler}
     */
    hide(request: NarrativePopupRequest, _options?: DisplayHideOptions): void;
}
export declare const NarrativePopupManager: NarrativePopupManagerImpl;
export {};
