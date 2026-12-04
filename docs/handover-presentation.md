# Farm Coordination Portal: Handover Presentation (paste into Gamma)

How to use: in Gamma choose Create new > Paste in text, paste everything below the line, pick "Presentation",
set Text content to "Preserve", then add the screenshots listed in each "Screenshot:" line.
Delete the "Screenshot:" lines after you have placed the images. Use sample data in screenshots.

---

# Farm Coordination Portal
Handover to the department
Imo Chicken & Agro

---

# Why this system exists
- One place to record the feed, chick and parent-bird activity that used to be kept in separate files
- Data is saved straight into a Google Sheet, so existing reports and totals keep working
- Every user sees only the pages that belong to their job
- Screenshot: login page or sidebar

---

# What the system covers
- Input: day-to-day data entry (7 pages)
- Reports: read-only views of the saved data (6 pages)
- KPI Overview and Dashboard: summary figures and charts
- Admin: user management and sign-in log (administrators only)
- Screenshot: full sidebar menu

---

# Signing in
- Open the portal link, enter your username and password, press Sign In
- A session lasts 6 hours, after that you sign in again
- 5 wrong passwords lock that username for 10 minutes
- Passwords are never stored as text, only as a salted hash
- Screenshot: sign-in screen

---

# User roles and access
- Admin: sees every page, including the Admin tab
- Input user: sees only the pages given to them
- A page you are not allowed to use is hidden, and the server also refuses saves into it
- Access is changed by an administrator in the Admin tab
- Screenshot: Admin > Users list

---

# Input pages: feed
- Feed Order Sheet: order no, expected delivery date, farm, item, bag quantity (tonnage is calculated)
- Purchase Orders: PO no and date, order no, supplier, item, quantity, unit price, amount
- GRN: enter the order no and details fill in automatically; add GRN no, invoice no, cheque no, value
- Screenshot: Feed Order Sheet entry form

---

# Input pages: chicks
- Chicks Input Plan: forecast per hatch date and hatch no, split by destination (farms, buyback, sale)
- Chicks Distribution: actual hatch details and distribution lines, culls chicks sale, total sale
- Same Hatch No saved again adds to the same forecast row
- Screenshot: Chicks Distribution form

---

# Input pages: parent birds
- Placement Schedule: parent chick forecast by date, with FOC (4%) and FOC (14%) worked out automatically
- Actual Placement: parent birds actually placed
- Saving a year again replaces that year's actual rows, so check before you save
- Screenshot: Placement Schedule form

---

# Reports
- Feed Order Sheet report and Feed Dispatch (from GRN)
- Chicks Input Plan report and Chicks Distribution report (printed hatchery sheet layout)
- Placement Schedule and Actual Placement reports
- All reports are read-only and have From / To date filters
- Screenshot: one report with a date filter

---

# KPI Overview
- Feed Procurement
- Chick Distribution Schedule
- Parent Chick Procurement Plan Compliance (%)
- Click a KPI to see expected vs actual, by week and by month
- Screenshot: KPI Overview, then a KPI detail page

---

# Dashboard
- Actual Feed Dispatch dashboard
- Tonnage by farm type
- Item-wise bags and tonnage
- Chicks count by destination
- Screenshot: Dashboard

---

# Admin tab (administrators only)
- Users: add a user, edit name, role, allowed pages, active or inactive, set a new password
- Sign In Log: last 100 sign-in attempts, success or failed
- Users are never deleted, set them inactive instead
- You cannot deactivate or demote your own account, and one active administrator must always remain
- Screenshot: Admin tab

---

# Where the data lives
- Everything is stored in one Google Sheet, read by the portal through a Google Apps Script
- Tabs: Feed Order Sheet, Feed PO, Feed GRN, C.Dist.Forecast, C.Dist.Actual, C.Parent.For, C.Parent.Act, Master Items, Users, Login Log
- The script finds columns by the header text in row 1, so column order does not matter
- Do not rename headers; after any sheet change run Farm App > Check the sheet tabs
- Share the Google Sheet only with administrators

---

# Daily and weekly routine
- Daily: enter feed orders, POs and GRNs as they happen; enter chick distribution after each hatch
- Weekly: enter or update the chick and parent plans; review reports and KPIs
- Before saving: check order no, dates and quantities
- Month end: review the Dashboard and KPI figures with the team

---

# Admin tasks
- Add a user: Admin > Add User, then set the password
- Reset a password: Admin > Edit user, enter a new password
- Stop a user: set Active to FALSE
- Update the script: paste the new code, then Deploy > Manage deployments > New version
- Host the website on https only

---

# Known limits and next steps
- BANDARAGAMA column in the chicks report stays empty until the sheet has that column
- "Saved By" (username on each saved row) is not recorded yet
- Sessions are kept in Google's cache, so in rare cases you must sign in again
- Reports and dashboards are read-only views of the sheet

---

# Support and questions
- Who to contact for access, errors or changes: (add name, phone, email)
- Common messages: "Could not reach the server" = check the script link and deployment; "No permission to save" = ask an administrator to add the page to your access
- Thank you. Questions?
