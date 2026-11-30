# My Events — Central Calendar MVP

A responsive, browser-local calendar hub served at `/events/` on the existing iamahsan.org Cloudflare Pages/Workers site.

## Included
- Month, week and agenda views
- Manual event create/edit/delete
- Calendar source filters (Personal, University, Work, Imported)
- Overlap/conflict detection
- `.ics` file import and `.ics` export
- Local browser persistence (localStorage)
- Responsive desktop/tablet/mobile layout

## Current limitations (deliberate and visible)
This first release is local-only. Events stay in the current browser profile and are not uploaded to a backend. Google/Microsoft OAuth, Gmail parsing, CalDAV, live `.ics` URL polling, cross-device sync, inbound email, notifications, and a private hosted subscription feed are not implemented. Those require provider credentials and a secure authenticated database/API. The file importer currently reads basic VEVENT start/end/title/location/description fields; it does not expand RRULE recurrences or process RECURRENCE-ID exceptions.

## Deployment
The app is a static asset under `events/` in the existing `mherub004/iamahsan` repository. The repository's existing Cloudflare Git integration should publish it with the normal deployment. It does not modify the existing homepage Worker or DNS records.