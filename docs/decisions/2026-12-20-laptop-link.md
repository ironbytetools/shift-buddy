# 2026-12-20: Live phone-to-laptop link

**Decision:** The phone streams the shift to a laptop dashboard over a direct WebRTC data channel on the same Wi-Fi or the iPhone's hotspot. Pairing is two QR scans (laptop code to phone camera, phone code to laptop camera), with copy and paste as a fallback. No server, no account, no internet.

**Options considered:**
- Bluetooth: Safari on iPhone has no Web Bluetooth. Ruled out.
- A relay server or cloud sync: breaks the no-server rule and needs signal.
- Snapshot file only (AirDrop): works offline but is not live. Kept as the fallback.
- WebRTC with manual signaling (chosen): works on a LAN with no internet. Connection details are compressed to about 100 characters, small enough for a QR code.

**Why:** It is the only live option that keeps every hard rule. The same versioned snapshot (format shift-buddy-snapshot, v1.1) goes over the link and into the file, so the laptop handles both the same way.

**Trade-offs:** Each pairing lasts one session. Locking the phone or leaving the app for a while drops the link, and pairing again takes two scans. Guest or work Wi-Fi that isolates devices blocks it, so use the iPhone hotspot there. The phone stays the source of truth: the laptop keeps its own copy and never writes back.
