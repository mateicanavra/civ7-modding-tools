export declare const MementoSelectClosedEventName: string;
export declare class MementoSelectClosedEvent extends CustomEvent<void> {
    constructor();
}
export interface MementoSelectProps {
    onBack?: () => void;
    onContinue?: () => void;
    isLegacyComponent?: boolean;
}
export declare const MementoSelect: any;
