# FoundryDeck Relay

A WebSocket relay service that brokers communication between the **FoundryDeck Companion** module and the **Foundry VTT** module.

This relay provides a simple API and WebSocket endpoints to allow external clients (like a Stream Deck) to trigger macros and workflows inside Foundry VTT without needing complex port-forwarding on the Foundry host machine.

## 🔗 The FoundryDeck Ecosystem

FoundryDeck is split into three interconnected parts to bypass firewall restrictions and allow seamless remote control:
1. **[FoundryDeck Companion](https://github.com/ErlendT/foundrydeck-companion)**: The Bitfocus Companion plugin that provides the Stream Deck interface.
2. **[FoundryDeck Relay](https://github.com/ErlendT/foundrydeck-relay)** (This repo): A standalone WebSocket server designed to bridge the companion with the Foundry VTT instance.
3. **[FoundryDeck Module](https://github.com/ErlendT/foundrydeck-module)**: The Foundry VTT add-on that receives actions from the relay and executes them in-game.

### How it works:
1. You press a button on your Stream Deck.
2. The **Companion** module sends a WebSocket message to this **Relay**.
3. This **Relay** forwards the message over an established WebSocket connection to the **Foundry Module**.
4. The **Foundry Module** executes the macro, toggles the playlist, or rolls the dice.
