const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const cors = require('cors');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

app.use(cors());
app.use(express.json({ limit: '10mb' })); // Support large payloads

// Cache for Foundry data
let appDataCache = { macros: [], playlists: [], sounds: [], tables: [] };

// Connected clients
const foundryClients = new Set();
const companionClients = new Set();

const PORT = process.env.PORT || 3000;
const API_KEY = process.env.API_KEY || '';

// Authentication Middleware for REST
const authMiddleware = (req, res, next) => {
    const providedKey = req.headers['authorization'] || req.headers['x-api-key'];
    if (API_KEY && providedKey !== API_KEY) {
        return res.status(401).json({ error: "Unauthorized: Invalid API Key." });
    }
    next();
};

// --- REST Endpoints for Companion ---

app.get("/api/macros", authMiddleware, (req, res) => res.json(appDataCache.macros));
app.get("/api/playlists", authMiddleware, (req, res) => res.json(appDataCache.playlists));
app.get("/api/sounds", authMiddleware, (req, res) => res.json(appDataCache.sounds));
app.get("/api/tables", authMiddleware, (req, res) => res.json(appDataCache.tables));

// Foundry module pushes data here
app.post("/api/sync", authMiddleware, (req, res) => {
    const { macros = [], playlists = [], sounds = [], tables = [] } = req.body;
    appDataCache = { macros, playlists, sounds, tables };
    console.log(`[Relay] Cache updated: ${macros.length} macros, ${playlists.length} playlists, ${sounds.length} sounds, ${tables.length} tables.`);
    
    // Broadcast cache to connecting Companion instances
    const message = JSON.stringify({ action: "sync", payload: appDataCache });
    companionClients.forEach(client => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(message);
        }
    });

    res.json({ success: true });
});

// Companion triggers actions here (Fallback if REST is used, though WS is preferred)
app.post("/api/execute", authMiddleware, (req, res) => {
    const { action, payload } = req.body;
    if (!action) {
        return res.status(400).json({ error: "Bad Request: Missing action type." });
    }

    console.log(`[Relay] Received action '${action}' from Companion (REST), broadcasting to Foundry.`);

    // Broadcast to all connected Foundry clients
    const message = JSON.stringify({ action, payload });
    let broadcastCount = 0;
    
    foundryClients.forEach(client => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(message);
            broadcastCount++;
        }
    });

    res.json({ success: true, message: `Action dispatched to ${broadcastCount} clients.` });
});


// --- WebSocket Server ---
wss.on('connection', (ws, req) => {
    console.log('[Relay] New WebSocket connection attempt');
    let isAuthenticated = false;

    ws.on('message', (message) => {
        try {
            const data = JSON.parse(message);
            
            // Handle authentication
            if (data.action === "authenticate") {
                if (API_KEY && data.apiKey !== API_KEY) {
                    console.warn('[Relay] WebSocket authentication failed');
                    ws.send(JSON.stringify({ error: "Invalid API Key" }));
                    ws.close(4001, "Unauthorized");
                    return;
                }
                
                isAuthenticated = true;
                if (data.role === "companion") {
                    companionClients.add(ws);
                    console.log('[Relay] Companion client authenticated');
                    ws.send(JSON.stringify({ success: true, message: "Authenticated successfully" }));
                    
                    // Immediately sync cache to Companion upon connection
                    ws.send(JSON.stringify({ action: "sync", payload: appDataCache }));
                } else {
                    foundryClients.add(ws);
                    console.log('[Relay] Foundry client authenticated');
                    ws.send(JSON.stringify({ success: true, message: "Authenticated successfully" }));
                }
            } else if (isAuthenticated) {
                // If the message is a macro execution from Foundry, broadcast to companion
                if (data.action === "macroExecuted") {
                    const msg = JSON.stringify({ action: "macroExecuted", payload: data.payload });
                    companionClients.forEach(c => {
                        if (c.readyState === WebSocket.OPEN) c.send(msg);
                    });
                }
                // If it's an action command from Companion, broadcast to Foundry
                else if (["executeCommand", "executeMacro", "playSound", "togglePlaylist", "rollDice", "rollTable", "adjustVolume", "toggleMute", "adjustZoom", "rotateToken", "cycleToken", "setVolume", "setTokenRotation"].includes(data.action)) {
                    const msg = JSON.stringify({ action: data.action, payload: data.payload });
                    foundryClients.forEach(c => {
                        if (c.readyState === WebSocket.OPEN) c.send(msg);
                    });
                }
            }
        } catch (e) {
            console.error('[Relay] Failed to process message', e);
        }
    });

    ws.on('close', () => {
        console.log('[Relay] WebSocket client disconnected');
        foundryClients.delete(ws);
        companionClients.delete(ws);
    });

    ws.on('error', (err) => {
        console.error('[Relay] WebSocket error:', err);
        foundryClients.delete(ws);
        companionClients.delete(ws);
    });
});

// Start Server
server.listen(PORT, () => {
    console.log(`FoundryDeck Relay Server listening on port ${PORT}`);
    if (!API_KEY) {
        console.warn(`[WARNING] No API_KEY configured in environment. The relay is completely open!`);
    } else {
        console.log(`[Relay] Server is secure. API Key required.`);
    }
});
