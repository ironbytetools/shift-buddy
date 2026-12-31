# Laptop server setup

About 15 minutes, once. **Do parts 1 to 3 at home on your own Wi-Fi first.** If it works there, the router is the only new piece at work.

## 1. Start the server on the Mac
1. Double-click `Launch.command` in the Warehouse Shift Hub folder. A Terminal window opens and the dashboard follows at `http://localhost:8788`.
2. If it says Python 3 is missing, run `xcode-select --install`, then start again.
3. If macOS asks whether Python may accept incoming connections, choose **Allow**.
4. Leave the Terminal window open for the shift. Closing it stops the server.

The Mac stays awake while the server runs. Keep the lid open and the charger in: a closed lid still sleeps unless an external screen and power are connected.

## 2. Trust the Mac on the iPhone (once)
1. Update Shift Buddy on the iPhone to v0.33 or newer.
2. On the dashboard choose **Automatic sync**, then **Save certificate**.
3. In Finder, right-click `shift-buddy-laptop.crt` in Downloads, Share, AirDrop, your iPhone.
4. On the iPhone: **Settings, Profile Downloaded, Install**. It says Not Verified, which is expected for a certificate you made.
5. **Settings, General, About, Certificate Trust Settings**: turn on **Shift Buddy laptop**. Sync fails without this step.

## 3. Link the phone (once)
1. Put the iPhone and Mac on the same Wi-Fi.
2. iPhone: Shift Buddy, **Tools**, **Wallboard link**, **Scan laptop code**. Scan the code in the Automatic sync window.
3. The card shows **Synced**. Count a pallet: the dashboard moves within a second or two.
4. Lock the phone, wait a minute, unlock and count again. It should catch up with nothing to scan.

## 4. The mini router
1. Set a network name and a strong password (WPA2 or WPA3). No internet cable is needed.
2. Turn **off** AP isolation, client isolation and guest mode. They stop the phone from seeing the Mac.
3. Join the Mac and the iPhone to it. If the iPhone warns there is no internet, stay on the network.
4. On the iPhone, turn on Auto-Join for the router. Turn it off for any other saved network at work, because iOS can leave a Wi-Fi with no internet for one it knows.
5. Run the lock and unlock check from part 3 again.

Check that the site allows a personal router before you bring it in.

## Every shift
Power the router, join the Mac to it, double-click `Launch.command`, open Shift Buddy on the phone. For the TV, choose Wallboard.

First time only: the dashboard at localhost starts empty. Load your dock map with Wallboard setup, Open layout file. Your older dashboard history stays at the GitHub address.

## What the status means
| Shows | Meaning |
|---|---|
| Phone syncing | The app is open and sending |
| Phone resting | The phone is locked or the app is closed. It catches up on unlock |
| Laptop not reachable (phone) | Different Wi-Fi, or the server is not running. Counts are safe and go out later |
| Server stopped (laptop) | Start `Launch.command` again |

## If it does not sync
1. Same Wi-Fi on both? Is the Terminal window open?
2. On the iPhone, open Safari to `https://YOUR-MAC-NAME.local:8789` (the name is in the Automatic sync window).
   - `Nothing here`: the network and certificate are good. Scan the code again.
   - A certificate warning: redo part 2, step 5.
   - Cannot connect: check isolation on the router and the Mac firewall (System Settings, Network, Firewall).
3. If the name is not found, turn off **Limit IP Address Tracking** for that Wi-Fi on the iPhone and try again.
4. Still stuck mid-shift: Automatic sync, **Use QR pairing instead**.

## Certificate renewal
The dashboard warns 30 days before the certificate runs out (820 days). In Terminal, from the newest folder in `builds`, run `bash run.sh --new-certificate`, then repeat part 2. The code and saved shifts stay the same.

## Where things are
`~/Library/Application Support/Shift Buddy`: certificate, code and one file per shift. Do not share or commit the `tls` folder or `token`.

To remove it all from the iPhone: Tools, Wallboard link, Stop syncing, then Settings, General, VPN & Device Management, and remove the Shift Buddy profile.
