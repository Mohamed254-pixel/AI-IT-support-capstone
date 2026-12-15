"""Present a single approved article as a short, offline checklist."""

from backend.schemas import SearchHit

# Shorten only known instructions. Unrecognized text is never rewritten by keyword.
PLAIN_LANGUAGE = {
    "Confirm the internet connection stays stable while the VPN is disconnected.": (
        "Check that your internet stays connected with the VPN off."
    ),
    (
        "Save your work, disconnect the VPN client, wait ten seconds, and reconnect to the "
        "approved remote access gateway."
    ): ("Save your work, disconnect, wait 10 seconds, then reconnect to the approved VPN."),
    "Check the managed software portal for VPN client updates.": (
        "Check your work software portal for VPN updates."
    ),
    "Record the disconnect time and error code.": (
        "Note the time and error code if the VPN drops again."
    ),
    "Open a public website to confirm basic internet access before starting the VPN.": (
        "Open a website to check your internet connection."
    ),
    "Check that the selected remote access gateway is the organization’s approved address.": (
        "Make sure you’re using your organization’s approved VPN server."
    ),
    "Close and reopen the VPN client after saving active work.": (
        "Save your work, then close and reopen the VPN app."
    ),
    "Share the timeout error and client version with Network Operations.": (
        "If it still times out, give Network Operations the error and VPN app version."
    ),
    (
        "Confirm your device time is set automatically; an inaccurate clock can interrupt "
        "authentication."
    ): ("Set your device’s clock to update automatically."),
    (
        "Open a fresh VPN sign-in session and respond only to an authentication request "
        "that you initiated."
    ): ("Sign in again and approve only a request you started."),
    (
        "If a prompt repeats after approval, record the time and visible error without "
        "copying verification codes into a ticket."
    ): ("If the prompt repeats, note the time and error. Leave out verification codes."),
    "Contact Identity & Access for help.": (
        "Contact Identity & Access for help. Never share sign-in codes."
    ),
    (
        "If connection still fails, report the network name, office location, and displayed "
        "error to Network Operations."
    ): ("If it still fails, tell IT the network name, location and error."),
    (
        "Move to a less obstructed location near an approved access point and retry a small "
        "webpage."
    ): ("Move closer to a Wi-Fi access point and try loading a small page."),
    (
        "Navigate to the organization’s official self-service password recovery portal from "
        "a trusted bookmark."
    ): ("Use a trusted bookmark to open your organization’s password recovery page."),
    (
        "Stop repeated sign-in attempts when the account reports that it is locked; more "
        "attempts may prolong the lockout."
    ): ("Stop trying to sign in while your account is locked."),
    (
        "Check keyboard layout and whether an old password is still saved in an app on "
        "another device."
    ): ("Check your keyboard layout and look for saved old passwords on other devices."),
    (
        "Use a previously configured alternative verification method only through the "
        "official sign-in page, if available."
    ): ("On the official sign-in page, try a backup method you already set up."),
    (
        "Do not send recovery codes, authenticator exports, or identification documents in "
        "an ordinary support chat."
    ): ("Keep recovery codes and identity documents out of chat."),
    (
        "Contact Identity & Access through the approved support channel for verification "
        "and device replacement procedures."
    ): ("Contact Identity & Access through an approved channel to verify your identity."),
    (
        "Verify internet connectivity and check whether Outlook displays Work Offline or "
        "Disconnected."
    ): ("Check your internet and look for Work Offline or Disconnected in Outlook."),
    (
        "If Work Offline is enabled unintentionally, return Outlook to online mode using "
        "its standard menu."
    ): ("If Work Offline is on by mistake, switch Outlook back online."),
    (
        "Save draft messages, close Outlook, reopen it, and compare the inbox with approved "
        "webmail."
    ): ("Save drafts, restart Outlook and compare your inbox with work webmail."),
    (
        "If webmail receives new messages but the desktop app does not, record the Outlook "
        "version and sync error for the messaging support team."
    ): ("If only webmail updates, note your Outlook version and sync error for IT."),
    (
        "Check whether the prompt belongs to your organization’s trusted sign-in page "
        "before entering any credentials."
    ): ("Before signing in, make sure you’re on your organization’s trusted sign-in page."),
    (
        "Check Outlook’s Outbox and internet connectivity to see whether a message is "
        "waiting to send."
    ): ("Check your internet and look for stuck messages in Outlook’s Outbox."),
    (
        "Review any nondelivery report for its error code without forwarding sensitive "
        "message content to an unapproved channel."
    ): ("Look for an error code in the delivery report. Keep message contents private."),
    (
        "Compare delivery through approved webmail and check published service notices from "
        "your IT team."
    ): ("Compare with work webmail and check IT service notices."),
    (
        "Search for the application and verify that it is approved and that any required "
        "license is assigned."
    ): ("Check that the app is approved and you have the required license."),
    (
        "Record the application name and the exact permission error without including "
        "account credentials."
    ): ("Note the app name and permission error. Leave out login details."),
    (
        "Check whether a managed installation is available through the software portal "
        "instead of a manual installer."
    ): ("Look for the app in your managed software portal."),
    (
        "Submit a ticket to Endpoint Services with the business purpose and license details "
        "if needed."
    ): ("If needed, send Endpoint Services your business reason and license details."),
    (
        "Use Task Manager or Activity Monitor to note sustained CPU or memory usage; do not "
        "terminate unfamiliar managed security processes."
    ): ("Check CPU and memory usage in Task Manager or Activity Monitor."),
    (
        "If freezes continue, report the device model, affected applications, and timing to "
        "Endpoint Services."
    ): ("If it still freezes, tell IT your device model, the apps involved and when it froze."),
    (
        "Review the operating system storage overview to understand which folders use the "
        "most space."
    ): ("Open storage settings to see which folders take up the most space."),
    (
        "Do not delete system folders, managed software, or another employee’s files to "
        "reclaim space."
    ): ("Leave system folders, managed apps and other people’s files alone."),
    (
        "Contact Endpoint Services if available disk space stays low or system updates "
        "cannot complete."
    ): ("If space stays low or updates fail, contact Endpoint Services."),
    (
        "If the laptop is unusually hot, shuts down unexpectedly, or shows battery "
        "swelling, stop using it and contact IT promptly."
    ): ("If it gets very hot, shuts down or the battery swells, stop using it and contact IT now."),
    (
        "Try another approved browser and verify that the required VPN is connected for "
        "internal sites."
    ): ("Try another approved browser and check your VPN for internal sites."),
    (
        "Share the sanitized hostname and time with Network Operations to investigate DNS "
        "resolution or service reachability."
    ): ("Send Network Operations the sanitized hostname and time of the error."),
    (
        "If safe and available, reconnect the cable or try another approved cable after "
        "saving active work."
    ): ("Save your work first. If safe, reconnect the cable or try another approved one."),
}


def checklist(hit: SearchHit) -> str:
    """Use the highest-ranked article, even when its best chunk is a trailing window."""
    steps = []
    for instruction in hit.article_steps:
        first = instruction.strip().partition(". ")[0].rstrip(".") + "."
        step = PLAIN_LANGUAGE.get(first, first)
        if step not in steps and 1 < len(step) <= 100:
            steps.append(step)
        if len(steps) == 5:
            break
    if len(steps) < 3:
        return "I couldn’t find enough steps to suggest a fix. Please check the linked guide."
    return "\n".join(f"{n}. {step}" for n, step in enumerate(steps, 1))
