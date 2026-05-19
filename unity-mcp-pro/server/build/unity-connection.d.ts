export declare class UnityConnection {
    private wss;
    private client;
    private port;
    private pendingRequests;
    private heartbeatTimer;
    constructor(port?: number);
    /** Start WebSocket server on first available port in range */
    connect(): Promise<void>;
    disconnect(): void;
    isConnected(): boolean;
    getPort(): number;
    sendCommand(method: string, params?: Record<string, unknown>, timeoutMs?: number): Promise<unknown>;
    private handleMessage;
    private rejectAllPending;
    private startHeartbeat;
    private stopHeartbeat;
}
//# sourceMappingURL=unity-connection.d.ts.map