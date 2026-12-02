"""Original synthetic IT guides; no third-party or company documents are used."""

GUIDES = [
    (
        "vpn-disconnect",
        "VPN",
        "VPN connection keeps disconnecting",
        "Diagnose intermittent VPN drops during calls or remote work.",
        [
            "Confirm the internet connection stays stable while the VPN is "
            "disconnected. If Wi-Fi also drops, troubleshoot the local wireless network "
            "first.",
            "Save your work, disconnect the VPN client, wait ten seconds, and reconnect "
            "to the approved remote access gateway.",
            "Check the managed software portal for VPN client updates. Avoid switching "
            "between Wi-Fi and Ethernet during a session.",
            "Record the disconnect time and error code. Ask Network Operations to check "
            "gateway session timeouts if repeated drops continue.",
        ],
    ),
    (
        "vpn-connect",
        "VPN",
        "VPN gateway unreachable or connection timeout",
        "Restore remote access when the VPN cannot establish a connection.",
        [
            "Open a public website to confirm basic internet access before starting the VPN.",
            "Check that the selected remote access gateway is the organization’s "
            "approved address. Do not use gateway settings from unsolicited messages.",
            "Close and reopen the VPN client after saving active work. Check the "
            "service status through approved IT channels.",
            "Share the timeout error and client version with Network Operations. Do not "
            "disable security software or firewall controls.",
        ],
    ),
    (
        "vpn-mfa",
        "VPN",
        "VPN multi-factor sign-in prompts",
        "Handle repeated VPN authentication requests without weakening security.",
        [
            "Confirm your device time is set automatically; an inaccurate clock can "
            "interrupt authentication.",
            "Open a fresh VPN sign-in session and respond only to an authentication "
            "request that you initiated.",
            "If a prompt repeats after approval, record the time and visible error "
            "without copying verification codes into a ticket.",
            "Contact Identity & Access for help. Never share MFA codes or approve "
            "unexpected sign-in requests.",
        ],
    ),
    (
        "wifi-connect",
        "Wi-Fi",
        "Cannot connect to office Wi-Fi",
        "Reconnect a work laptop to the approved wireless network.",
        [
            "Turn off airplane mode and confirm Wi-Fi is enabled on the laptop.",
            "Choose the approved office network. Check that a guest network or saved "
            "personal hotspot was not selected by mistake.",
            "Toggle Wi-Fi off, wait ten seconds, then try connecting again. Move closer "
            "to an access point if the signal is weak.",
            "If connection still fails, report the network name, office location, and "
            "displayed error to Network Operations. Do not share network passwords.",
        ],
    ),
    (
        "wifi-slow",
        "Wi-Fi",
        "Slow or unstable wireless connection",
        "Investigate poor wireless performance and intermittent connectivity.",
        [
            "Check whether several employees in the same room have weak signal or slow "
            "connectivity.",
            "Move to a less obstructed location near an approved access point and retry "
            "a small webpage.",
            "Pause nonessential downloads using approved application controls. Keep "
            "endpoint security protections enabled.",
            "Report the room, network name, and approximate time of slow service. "
            "Network Operations can investigate access point congestion.",
        ],
    ),
    (
        "password-recovery",
        "Password",
        "Forgotten password recovery guidance",
        "Recover a forgotten login password using approved identity verification.",
        [
            "Check Caps Lock and keyboard layout before assuming the password is incorrect.",
            "Navigate to the organization’s official self-service password recovery "
            "portal from a trusted bookmark.",
            "Complete the portal’s identity verification steps. Choose a new password "
            "only inside that official portal.",
            "If recovery is unavailable, contact Identity & Access. Support chat cannot "
            "reset passwords; never share passwords or recovery codes in chat.",
        ],
    ),
    (
        "account-lockout",
        "Password",
        "Account locked after repeated sign-in failures",
        "Get help with a locked account without repeated retry attempts.",
        [
            "Stop repeated sign-in attempts when the account reports that it is locked; "
            "more attempts may prolong the lockout.",
            "Check keyboard layout and whether an old password is still saved in an app "
            "on another device.",
            "Use the approved account recovery portal if it offers an unlock flow. "
            "Follow its identity verification instructions.",
            "Create a support ticket for Identity & Access if the lockout persists. "
            "Account unlocking requires authorized identity verification and is not "
            "performed by this retriever.",
        ],
    ),
    (
        "mfa-recovery",
        "Password",
        "Lost authenticator or replacement phone",
        "Restore access when a registered multi-factor device is unavailable.",
        [
            "Use a previously configured alternative verification method only through "
            "the official sign-in page, if available.",
            "Do not send recovery codes, authenticator exports, or identification "
            "documents in an ordinary support chat.",
            "Contact Identity & Access through the approved support channel for "
            "verification and device replacement procedures.",
            "Report unexpected authentication requests as a security concern. Never "
            "bypass multi-factor authentication controls.",
        ],
    ),
    (
        "outlook-sync",
        "Email",
        "Outlook inbox not syncing or stuck offline",
        "Troubleshoot stale inbox contents and Outlook synchronization errors.",
        [
            "Verify internet connectivity and check whether Outlook displays Work "
            "Offline or Disconnected.",
            "If Work Offline is enabled unintentionally, return Outlook to online mode "
            "using its standard menu.",
            "Save draft messages, close Outlook, reopen it, and compare the inbox with "
            "approved webmail.",
            "If webmail receives new messages but the desktop app does not, record the "
            "Outlook version and sync error for the messaging support team.",
        ],
    ),
    (
        "outlook-login",
        "Email",
        "Outlook repeatedly asks for sign-in",
        "Resolve repeated Outlook credential prompts after account changes.",
        [
            "Check whether the prompt belongs to your organization’s trusted sign-in "
            "page before entering any credentials.",
            "Confirm whether sign-in works in approved webmail. This helps distinguish "
            "account access issues from a desktop app problem.",
            "Save drafts, close Outlook, and reopen it to start a fresh sign-in session.",
            "If prompts continue after a password change, contact the messaging team. "
            "Do not delete managed profiles or share your password with support.",
        ],
    ),
    (
        "email-delivery",
        "Email",
        "Email messages delayed or not delivered",
        "Collect safe details for delayed outgoing and incoming email.",
        [
            "Check Outlook’s Outbox and internet connectivity to see whether a message "
            "is waiting to send.",
            "Review any nondelivery report for its error code without forwarding "
            "sensitive message content to an unapproved channel.",
            "Compare delivery through approved webmail and check published service "
            "notices from your IT team.",
            "Provide a sanitized timestamp and error code to the messaging support "
            "team. Do not resend large messages repeatedly.",
        ],
    ),
    (
        "software-install",
        "Software",
        "Install an approved application",
        "Use the managed software portal for safe work application installation.",
        [
            "Open the organization’s managed software portal from your work device.",
            "Search for the application and verify that it is approved and that any "
            "required license is assigned.",
            "Save your work before starting installation or a required restart. Follow "
            "the managed portal’s instructions.",
            "If the application is not listed, create a software request with the "
            "business purpose. Do not download unapproved installers.",
        ],
    ),
    (
        "software-permission",
        "Software",
        "Installation blocked by administrator permission",
        "Request help when an approved installer requires elevated access.",
        [
            "Record the application name and the exact permission error without "
            "including account credentials.",
            "Check whether a managed installation is available through the software "
            "portal instead of a manual installer.",
            "Submit a ticket to Endpoint Services with the business purpose and license "
            "details if needed.",
            "Wait for an approved deployment. Never bypass device management, obtain "
            "another user’s password, or disable security controls.",
        ],
    ),
    (
        "laptop-slow",
        "Hardware",
        "Laptop running slowly or applications freezing",
        "Diagnose high resource usage and poor laptop performance.",
        [
            "Save your work and close applications and browser tabs that are no longer needed.",
            "Use Task Manager or Activity Monitor to note sustained CPU or memory "
            "usage; do not terminate unfamiliar managed security processes.",
            "Check for pending managed updates and restart at a convenient time after saving work.",
            "If freezes continue, report the device model, affected applications, and "
            "timing to Endpoint Services.",
        ],
    ),
    (
        "laptop-storage",
        "Hardware",
        "Laptop disk almost full",
        "Free space safely when the work laptop reports low storage.",
        [
            "Review the operating system storage overview to understand which folders "
            "use the most space.",
            "Remove only personal temporary files you recognize, following retention "
            "policy. Back up work through approved storage before moving files.",
            "Do not delete system folders, managed software, or another employee’s "
            "files to reclaim space.",
            "Contact Endpoint Services if available disk space stays low or system "
            "updates cannot complete.",
        ],
    ),
    (
        "laptop-overheat",
        "Hardware",
        "Laptop overheating or fan constantly running",
        "Check ventilation and reduce sustained device load safely.",
        [
            "Place the laptop on a stable, hard surface with ventilation openings unobstructed.",
            "Save work and close unnecessary high-load applications. Check for "
            "sustained CPU use with standard system tools.",
            "If the laptop is unusually hot, shuts down unexpectedly, or shows battery "
            "swelling, stop using it and contact IT promptly.",
            "Do not open the device or alter hardware yourself. Endpoint Services "
            "should inspect persistent overheating.",
        ],
    ),
    (
        "network-dns",
        "Wi-Fi",
        "Websites fail by name but network is connected",
        "Diagnose possible DNS or browser connectivity problems.",
        [
            "Check whether the issue affects multiple websites or only one internal service.",
            "Try another approved browser and verify that the required VPN is connected "
            "for internal sites.",
            "Record any name resolution or DNS error shown by the browser. Do not "
            "change managed DNS or proxy settings.",
            "Share the sanitized hostname and time with Network Operations to "
            "investigate DNS resolution or service reachability.",
        ],
    ),
    (
        "network-ethernet",
        "Wi-Fi",
        "Wired network connection unavailable",
        "Check Ethernet cable and docking station connectivity.",
        [
            "Confirm the Ethernet cable is firmly connected to the approved dock or "
            "laptop adapter.",
            "Check the operating system network indicator and whether the dock has power.",
            "If safe and available, reconnect the cable or try another approved cable "
            "after saving active work.",
            "Report the office port location and adapter model to Network Operations. "
            "Do not change managed network settings.",
        ],
    ),
]

EVALUATION_QUERIES = [
    ("Why does my VPN keep disconnecting?", ["kb-vpn-disconnect"]),
    ("My VPN gateway times out and will not connect", ["kb-vpn-connect"]),
    ("VPN asks for multi-factor authentication again and again", ["kb-vpn-mfa"]),
    ("How do I fix Wi-Fi connection problems?", ["kb-wifi-connect"]),
    ("Wireless is slow in the meeting room", ["kb-wifi-slow"]),
    ("I forgot my work password, what is the safe recovery process?", ["kb-password-recovery"]),
    ("What should I do if my account is locked?", ["kb-account-lockout"]),
    ("I lost the phone with my authenticator app", ["kb-mfa-recovery"]),
    ("How do I troubleshoot Outlook? My inbox has stopped syncing", ["kb-outlook-sync"]),
    ("Outlook keeps requesting my credentials after I changed my password", ["kb-outlook-login"]),
    ("An email is delayed and a nondelivery report arrived", ["kb-email-delivery"]),
    ("How can I install an approved application?", ["kb-software-install"]),
    ("The installer requires administrator permission", ["kb-software-permission"]),
    ("My laptop is slow and applications freeze", ["kb-laptop-slow"]),
    ("The laptop says disk storage is almost full", ["kb-laptop-storage"]),
    ("The laptop is overheating and its fan never stops", ["kb-laptop-overheat"]),
    ("Connected to the network but websites fail with DNS errors", ["kb-network-dns"]),
    ("Wired Ethernet through my docking station has no connection", ["kb-network-ethernet"]),
    ("Remote access drops in the middle of video calls", ["kb-vpn-disconnect"]),
    ("I cannot join the approved office wireless network", ["kb-wifi-connect"]),
    ("Repeated login failures locked my account", ["kb-account-lockout"]),
    ("My email client is stuck in Work Offline mode", ["kb-outlook-sync"]),
    ("Where is the managed software portal for new apps?", ["kb-software-install"]),
    ("Low disk space prevents system updates", ["kb-laptop-storage"]),
    ("Laptop gets hot and shuts down unexpectedly", ["kb-laptop-overheat"]),
]
