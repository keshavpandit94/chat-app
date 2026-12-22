# Karya Chat App — Phase 2 (Audio) & Phase 3 (Video) Calling Plan

> **Architecture & Implementation Plan** for real-time WebRTC peer-to-peer Audio Calling, Video Calling, Socket.IO Signaling, and Midnight Aurora Glass Call UI.

---

## 1. Architecture Overview

Karya Chat App uses **WebRTC (`RTCPeerConnection`)** for low-latency encrypted media transport (`DTLS-SRTP`) and reuses the existing authenticated **Socket.IO** server (`user:<userId>` private rooms) as the signaling plane.

```mermaid
sequenceDiagram
    participant Caller as Caller (User A)
    participant Socket as Socket.IO Server
    participant Callee as Callee (User B)

    Caller->>Socket: call:initiate { targetUserId, conversationId, callType }
    Socket->>Callee: call:incoming { caller, conversationId, callType }
    Callee->>Socket: call:accept { callerId, callType }
    Socket->>Caller: call:accepted { accepterId }
    Caller->>Caller: createOffer() + setLocalDescription()
    Caller->>Socket: call:offer { targetUserId, offer }
    Socket->>Callee: call:offer { fromUserId, offer }
    Callee->>Callee: setRemoteDescription() + createAnswer()
    Callee->>Socket: call:answer { targetUserId, answer }
    Socket->>Caller: call:answer { fromUserId, answer }
    Caller<-->Callee: call:ice-candidate exchange
    Caller<-->Callee: Direct Encrypted Audio / Video Media Stream
    Caller->>Socket: call:end { targetUserId }
    Socket->>Callee: call:ended { fromUserId }
```

---

## 2. Signaling Events Specification (`Socket.IO`)

| Event | Direction | Payload | Purpose |
| :--- | :--- | :--- | :--- |
| `call:initiate` | Client → Server | `{ targetUserId, conversationId, callType }` | Checks blocklist & online presence; rings target user. |
| `call:incoming` | Server → Target | `{ caller, conversationId, callType }` | Triggers incoming call glass overlay + Web Audio ringtone. |
| `call:accept` | Target → Server | `{ callerId, conversationId, callType }` | Notifies caller that callee accepted; triggers SDP offer. |
| `call:accepted` | Server → Caller | `{ accepterId, callType }` | Caller creates `RTCPeerConnection` & sends SDP offer. |
| `call:reject` | Target → Server | `{ callerId, reason }` | Declines call and notifies caller (`call:rejected`). |
| `call:offer` | Peer → Server → Peer | `{ targetUserId, offer }` | Relays WebRTC SDP offer. |
| `call:answer` | Peer → Server → Peer | `{ targetUserId, answer }` | Relays WebRTC SDP answer. |
| `call:ice-candidate` | Peer → Server → Peer | `{ targetUserId, candidate }` | Relays ICE network candidates for NAT traversal. |
| `call:end` | Peer → Server → Peer | `{ targetUserId }` | Terminates call and releases camera/microphone tracks. |

---

## 3. Core Components & Files

1. **Backend Signaling (`Backend/src/socket/socketServer.js`)**:
   - Validates authenticated `socket.userId` on every call event.
   - Enforces `blockedUsers` check before ringing a target user.
   - Checks `presenceService.getUserPresence(targetUserId)` to immediately inform caller if the target user is offline.
2. **Frontend Ringtone Synthesis (`Frontend/src/utils/soundEffects.js`)**:
   - Synthesizes a clean harmonic ringtone loop (`playRingtone()` / `stopRingtone()`) and hangup cue (`playCallEnd()`) via Web Audio API with zero external audio files.
3. **Call Overlay UI (`Frontend/src/components/modals/CallOverlayModal.jsx`)**:
   - Frosted Midnight Aurora Glass modal supporting:
     - **Incoming Call Screen:** Caller avatar with pulsing aurora ring, Audio/Video badge, Accept (`Phone`) and Decline (`PhoneOff`) buttons.
     - **Outgoing / Active Call Screen:** Remote full-stage `<video>`, draggable/corner local Picture-in-Picture `<video>`, live call duration timer (`MM:SS`), **Mute Mic**, **Toggle Camera** (video calls), and **End Call**.
     - **Media Stream Safety:** Properly stops all `MediaStreamTrack` instances (`audio` & `video`) and closes `RTCPeerConnection` on hangup, reject, or unmount.
4. **Dashboard & Drawer Wiring (`DashboardPage.jsx`, `ProfileDetailsDrawer.jsx`)**:
   - `Phone` and `VideoIcon` buttons initiate live 1-to-1 audio or video calls directly from the chat header or contact profile drawer.

---

## 4. Production Hardening Roadmap (Future Enhancements)
- **TURN Server (`coturn`):** Add `TURN` credentials alongside STUN (`stun:stun.l.google.com:19302`) for strict corporate/symmetric NAT firewalls.
- **Call History Persistence:** Store `CallLog` records (`missed`, `completed`, `rejected`, `duration`) in MongoDB and render call event bubbles in the chat stream.
- **Group Mesh / SFU (Mediasoup):** Upgrade 1-to-1 peer connections to an SFU room for multi-participant group audio/video calls.
